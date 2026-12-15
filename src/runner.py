"""AataKode Python runner. Runs inside Pyodide in the learner's browser.

Learner code is compiled with the filename "<mission>" so the tracer can
(1) stop infinite loops, (2) record step-through snapshots, and
(3) ignore everything that is not the learner's own code.
"""
import sys, io, json, re, builtins

_FN = "<mission>"


class _Limit(Exception):
    pass


def _short(v, n=60):
    try:
        r = repr(v)
    except Exception:
        r = "<unprintable>"
    return r if len(r) <= n else r[: n - 1] + "…"


def _kind(v):
    t = type(v).__name__
    return t if t in ("list", "dict", "set", "tuple", "int", "float", "str", "bool", "NoneType") else "obj"


def _refs(d):
    """name -> {k: kind, i: id as small stable number, r: short repr} for the memory-box view."""
    res = {}
    for k, v in list(d.items()):
        if k.startswith("__") or callable(v) or type(v).__name__ == "module":
            continue
        res[k] = {"k": _kind(v), "i": id(v), "r": _short(v, 40)}
    return res


def _visible(d):
    res = {}
    for k, v in list(d.items()):
        if k.startswith("__") or callable(v) or type(v).__name__ == "module":
            continue
        res[k] = _short(v)
    return res


def _norm(s):
    lines = [l.rstrip() for l in str(s).replace("\r", "").split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines)


def _exec(code, stdin=None, echo=False, trace=False, limit=150000, max_steps=300, inject=None, returns=False):
    buf = io.StringIO()
    ns = {"__name__": "__main__"}
    if inject:
        ns.update(inject)
    queue = list(stdin or [])
    steps = []
    count = [0]

    def fake_input(prompt=""):
        if echo:
            buf.write(str(prompt))
        if not queue:
            raise EOFError("input() was called but there is no input left")
        v = str(queue.pop(0))
        if echo:
            buf.write(v + "\n")
        return v

    def snap(frame, ret=None):
        stack = []
        frames = []
        f = frame
        while f is not None:
            if f.f_code.co_filename == _FN:
                name = f.f_code.co_name
                stack.append("main" if name == "<module>" else name)
                frames.append({"name": stack[-1], "line": f.f_lineno, "vars": _visible(f.f_locals), "refs": _refs(f.f_locals)})
            f = f.f_back
        stack.reverse()
        frames.reverse()
        d = {"line": frame.f_lineno, "vars": _visible(frame.f_locals), "stack": stack, "frames": frames, "out": len(buf.getvalue())}
        if ret is not None:
            d["ret"] = ret[0]
        return d

    def tracer(frame, event, arg):
        if frame.f_code.co_filename != _FN:
            return None
        if event == "return" and returns and trace and len(steps) < max_steps:
            steps.append(snap(frame, (_short(arg),)))
            return tracer
        if event == "line":
            count[0] += 1
            if count[0] > limit:
                raise _Limit()
            if trace and len(steps) < max_steps:
                stack = []
                frames = []
                f = frame
                while f is not None:
                    if f.f_code.co_filename == _FN:
                        name = f.f_code.co_name
                        stack.append("main" if name == "<module>" else name)
                        frames.append({"name": stack[-1], "line": f.f_lineno, "vars": _visible(f.f_locals), "refs": _refs(f.f_locals)})
                    f = f.f_back
                stack.reverse()
                frames.reverse()
                steps.append({
                    "line": frame.f_lineno,
                    "vars": _visible(frame.f_locals),
                    "stack": stack,
                    "frames": frames,
                    "out": len(buf.getvalue()),
                })
        return tracer

    err = None
    old_out, old_in = sys.stdout, builtins.input
    sys.stdout = buf
    builtins.input = fake_input
    try:
        try:
            co = compile(code, _FN, "exec")
        except SyntaxError as e:
            err = {"type": type(e).__name__, "msg": e.msg, "line": e.lineno}
            co = None
        if co is not None:
            sys.settrace(tracer)
            try:
                exec(co, ns)
            finally:
                sys.settrace(None)
    except _Limit:
        err = {"type": "Timeout", "msg": "ran for too long", "line": None}
    except BaseException as e:
        line = None
        tb = e.__traceback__
        while tb is not None:
            if tb.tb_frame.f_code.co_filename == _FN:
                line = tb.tb_lineno
            tb = tb.tb_next
        err = {"type": type(e).__name__, "msg": str(e), "line": line}
    finally:
        sys.stdout = old_out
        builtins.input = old_in
    return {"out": buf.getvalue(), "err": err, "steps": steps, "ns": ns}


def _guarded(fn, limit=150000):
    count = [0]

    def tr(frame, event, arg):
        if frame.f_code.co_filename != _FN:
            return None
        if event == "line":
            count[0] += 1
            if count[0] > limit:
                raise _Limit()
        return tr

    buf = io.StringIO()
    old = sys.stdout
    sys.stdout = buf
    sys.settrace(tr)
    try:
        return fn()
    finally:
        sys.settrace(None)
        sys.stdout = old


def _coach(code, fn, gen, sizes_json):
    """Count how many learner-code lines run for growing input sizes. Deterministic, so it can be tested."""
    sizes = json.loads(sizes_json)
    ns = {"__name__": "__coach__"}
    try:
        exec(compile(code, _FN, "exec"), ns)
    except BaseException as e:
        return json.dumps({"err": type(e).__name__ + ": " + str(e)})
    f = ns.get(fn)
    if not callable(f):
        return json.dumps({"err": "function " + fn + " not found"})
    out = []
    for n in sizes:
        try:
            args = eval(gen, {"n": n})
        except BaseException as e:
            return json.dumps({"err": "bad generator: " + str(e)})
        count = [0]
        cap = 600000

        def tr(frame, event, arg):
            if frame.f_code.co_filename != _FN:
                return None
            if event == "line":
                count[0] += 1
                if count[0] > cap:
                    raise _Limit()
            return tr

        capped = False
        sys.settrace(tr)
        try:
            f(*args)
        except _Limit:
            capped = True
        except BaseException as e:
            sys.settrace(None)
            return json.dumps({"err": type(e).__name__ + ": " + str(e)})
        finally:
            sys.settrace(None)
        out.append({"n": n, "lines": count[0], "capped": capped})
        if capped:
            break
    return json.dumps({"rows": out})


def _run(code, stdin_json, trace):
    r = _exec(code, json.loads(stdin_json), echo=True, trace=bool(trace), returns=(trace == 2), max_steps=(500 if trace == 2 else 300))
    return json.dumps({"out": r["out"], "err": r["err"], "steps": r["steps"]})


def _res(t, ok, **extra):
    d = {"label": t.get("label") or t.get("kind"), "ok": bool(ok), "hidden": bool(t.get("hidden")), "star": bool(t.get("star"))}
    if not t.get("hidden"):
        d.update({k: v for k, v in extra.items() if v is not None})
    return d


def _grade(code, tests_json):
    tests = json.loads(tests_json)
    results = []
    base = None
    for t in tests:
        k = t["kind"]
        if k == "source":
            found = re.search(t["pattern"], code) is not None
            results.append(_res(t, (not found) if t.get("absent") else found))
        elif k == "raises":
            if base is None:
                base = _exec(code, [])
            if base["err"]:
                results.append(_res(t, False, err=base["err"], expect=t["exc"]))
                continue
            try:
                _guarded(lambda: eval(t["expr"], base["ns"]))
                results.append(_res(t, False, got="no error", expect=t["exc"], expr=t["expr"]))
            except _Limit:
                results.append(_res(t, False, err={"type": "Timeout", "msg": "ran for too long", "line": None}, expr=t["expr"]))
            except BaseException as e:
                results.append(_res(t, type(e).__name__ == t["exc"], got=type(e).__name__, expect=t["exc"], expr=t["expr"]))
        elif k == "maxlines":
            n = len([l for l in code.split("\n") if l.strip() and not l.strip().startswith("#")])
            results.append(_res(t, n <= t["max"], got=str(n), expect="at most " + str(t["max"])))
        elif k == "stdout":
            r = _exec(code, t.get("stdin") or [])
            exp = _norm(t["expect"])
            if r["err"]:
                results.append(_res(t, False, err=r["err"], got=_norm(r["out"]), expect=exp, stdin=t.get("stdin")))
            else:
                got = _norm(r["out"])
                results.append(_res(t, got == exp, got=got, expect=exp, stdin=t.get("stdin")))
        elif k == "eval":
            if base is None:
                base = _exec(code, [])
            if base["err"]:
                results.append(_res(t, False, err=base["err"], expect=t["expect"]))
                continue
            try:
                expected = eval(t["expect"], {})
                value = _guarded(lambda: eval(t["expr"], base["ns"]), t.get("limit", 150000))
                results.append(_res(t, value == expected, got=_short(value, 80), expect=_short(expected, 80), expr=t["expr"]))
            except _Limit:
                results.append(_res(t, False, err={"type": "Timeout", "msg": "ran for too long", "line": None}, expr=t["expr"], slow=True))
            except BaseException as e:
                results.append(_res(t, False, err={"type": type(e).__name__, "msg": str(e), "line": None}, expr=t["expr"]))
        else:
            results.append(_res(t, False, got="unknown test kind"))
    return json.dumps(results)


# ---------------------------------------------------------------- "write the test" missions (mutation testing)
import copy


def _load_fn(src, name):
    ns = {}
    exec(compile(src, _FN, "exec"), ns)
    return ns[name]


def _mutants(code, spec_json):
    spec = json.loads(spec_json)
    out = {"err": None, "n": 0, "invalid": [], "killed": [], "dups": 0}
    r = _exec(code, [])
    if r["err"]:
        out["err"] = r["err"]
        return json.dumps(out)
    tests = r["ns"].get("TESTS")
    if not isinstance(tests, (list, tuple)) or not tests:
        out["err"] = {"type": "TESTS", "msg": "Define TESTS as a list of (arguments, expected) pairs, for example TESTS = [((2, 3), 5)].", "line": None}
        return json.dumps(out)
    if len(tests) > 40:
        out["err"] = {"type": "TESTS", "msg": "Use at most 40 cases. Fewer, sharper cases are better.", "line": None}
        return json.dumps(out)
    cases = []
    for i, c in enumerate(tests):
        if not isinstance(c, (list, tuple)) or len(c) != 2:
            out["err"] = {"type": "TESTS", "msg": "Case " + str(i + 1) + " must be a pair: (arguments, expected).", "line": None}
            return json.dumps(out)
        args = c[0] if isinstance(c[0], tuple) else (c[0],)
        cases.append((tuple(args), c[1]))
    out["n"] = len(cases)
    seen = set()
    for a, e in cases:
        k = repr((a, e))
        if k in seen:
            out["dups"] += 1
        seen.add(k)
    ref = _load_fn(spec["impl"], spec["fn"])
    valid = []
    for i, (a, e) in enumerate(cases):
        try:
            got = _guarded(lambda: ref(*copy.deepcopy(a)))
            ok = got == e
        except BaseException as ex:
            got, ok = type(ex).__name__, False
        if ok:
            valid.append((a, e))
        else:
            out["invalid"].append({"i": i + 1, "args": _short(a, 40), "expect": _short(e, 40), "got": _short(got, 40)})
    for src in spec["mutants"]:
        try:
            fn = _load_fn(src, spec["fn"])
        except BaseException:
            out["killed"].append(True)
            continue
        dead = False
        for a, e in valid:
            try:
                got = _guarded(lambda: fn(*copy.deepcopy(a)))
                if got != e:
                    dead = True
                    break
            except BaseException:
                dead = True
                break
        out["killed"].append(dead)
    return json.dumps(out)


# ---------------------------------------------------------------- SQL missions (sqlite3 runs inside the browser too)
import sqlite3


def _sql_stmts(script):
    out, cur = [], ""
    for line in script.splitlines(True):
        cur += line
        if sqlite3.complete_statement(cur):
            out.append(cur.strip())
            cur = ""
    if cur.strip():
        out.append(cur.strip())
    return out


def _sql_con(setup):
    con = sqlite3.connect(":memory:")
    con.executescript(setup or "")
    ticks = [0]

    def guard():
        ticks[0] += 1
        return 1 if ticks[0] > 6000 else 0

    con.set_progress_handler(guard, 1000)
    return con


def _sql_play(con, query):
    cols = rows = err = None
    try:
        for st in _sql_stmts(query):
            cur = con.execute(st)
            if cur.description is not None:
                cols = [d[0] for d in cur.description]
                rows = cur.fetchall()
    except Exception as e:
        err = {"type": type(e).__name__, "msg": str(e), "line": None}
    return cols, rows, err


def _nrow(r):
    return [round(v, 4) if isinstance(v, float) else v for v in r]


def _fmt_rows(cols, rows, limit=10):
    if rows is None:
        return "(no rows returned)"
    lines = [" | ".join(cols or [])] if cols else []
    for r in rows[:limit]:
        lines.append(" | ".join("NULL" if v is None else str(v) for v in _nrow(r)))
    if len(rows) > limit:
        lines.append("… " + str(len(rows) - limit) + " more rows")
    return "\n".join(lines) if lines else "(empty)"


def _same_rows(got, exp, ordered):
    g = [_nrow(r) for r in (got or [])]
    e = [_nrow(r) for r in exp]
    if not ordered:
        g = sorted(g, key=repr)
        e = sorted(e, key=repr)
    return g == e


def _sql_grade(query, setup, tests_json):
    tests = json.loads(tests_json)
    results = []
    for t in tests:
        k = t["kind"]
        if k == "source":
            found = re.search(t["pattern"], query, re.I | re.S) is not None
            results.append(_res(t, (not found) if t.get("absent") else found))
            continue
        con = _sql_con(t.get("setup") or setup)
        cols, rows, err = _sql_play(con, query)
        if err:
            results.append(_res(t, False, err=err))
            continue
        if k == "rows":
            ok = _same_rows(rows, t["expect"], t.get("ordered", False)) and (not t.get("cols") or [c.lower() for c in (cols or [])] == [c.lower() for c in t["cols"]])
            results.append(_res(t, ok, got=_fmt_rows(cols, rows), expect=_fmt_rows(t.get("cols"), [tuple(r) for r in t["expect"]])))
        elif k == "cols":
            ok = [c.lower() for c in (cols or [])] == [c.lower() for c in t["expect"]]
            results.append(_res(t, ok, got=", ".join(cols or []) or "(no columns)", expect=", ".join(t["expect"])))
        elif k == "after":
            c2, r2, e2 = _sql_play(con, t["query"])
            if e2:
                results.append(_res(t, False, err=e2))
            else:
                ok = _same_rows(r2, t["expect"], t.get("ordered", False))
                results.append(_res(t, ok, got=_fmt_rows(c2, r2), expect=_fmt_rows(c2, [tuple(r) for r in t["expect"]])))
        else:
            results.append(_res(t, False, got="unknown test kind"))
    return json.dumps(results)


def _sql_run(query, setup):
    con = _sql_con(setup)
    cols, rows, err = _sql_play(con, query)
    return json.dumps({"cols": cols, "rows": [_nrow(r) for r in (rows or [])][:200], "count": len(rows or []), "err": err, "hasRows": rows is not None})


def _sql_schema(setup):
    con = _sql_con(setup)
    out = []
    for (name,) in con.execute("select name from sqlite_master where type='table' and name not like 'sqlite_%' order by name").fetchall():
        info = con.execute("pragma table_info(" + name + ")").fetchall()
        rows = con.execute("select * from " + name + " limit 5").fetchall()
        total = con.execute("select count(*) from " + name).fetchone()[0]
        out.append({"name": name, "cols": [{"name": c[1], "type": c[2], "pk": bool(c[5])} for c in info], "rows": [_nrow(r) for r in rows], "total": total})
    return json.dumps(out)


class RobotError(Exception):
    pass


def _grid_run(code, grid_json):
    """Robot maze: runs learner code against a map and returns the recorded actions for the animation."""
    g = json.loads(grid_json)
    rows = g["rows"]
    H, W = len(rows), len(rows[0])
    facing = {"N": 0, "E": 1, "S": 2, "W": 3}[g.get("facing", "E")]
    walls, coins, start, goal = set(), set(), None, None
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c == "#":
                walls.add((x, y))
            elif c == "S":
                start = (x, y)
            elif c == "G":
                goal = (x, y)
            elif c == "o":
                coins.add((x, y))
    total = len(coins)
    st = {"x": start[0], "y": start[1], "d": facing, "got": 0}
    acts = []
    DX, DY = [0, 1, 0, -1], [-1, 0, 1, 0]
    maxact = int(g.get("max") or 400) * 3
    ahead = lambda k=0: (st["x"] + DX[(st["d"] + k) % 4], st["y"] + DY[(st["d"] + k) % 4])
    free = lambda p: 0 <= p[0] < W and 0 <= p[1] < H and p not in walls

    def log(a):
        acts.append({"a": a, "x": st["x"], "y": st["y"], "d": st["d"], "got": st["got"]})
        if len(acts) > maxact:
            raise RobotError("The parrot ran out of energy (too many steps). Is there a loop that never ends?")

    def move():
        p = ahead()
        if not free(p):
            raise RobotError("Bump! There is a wall in front of the parrot. Check front_clear() first.")
        st["x"], st["y"] = p
        log("move")

    def turn_left():
        st["d"] = (st["d"] + 3) % 4
        log("left")

    def turn_right():
        st["d"] = (st["d"] + 1) % 4
        log("right")

    def pick_coin():
        p = (st["x"], st["y"])
        if p in coins:
            coins.discard(p)
            st["got"] += 1
            log("coin")

    api = {
        "move": move, "turn_left": turn_left, "turn_right": turn_right, "pick_coin": pick_coin,
        "front_clear": lambda: free(ahead()), "left_clear": lambda: free(ahead(3)), "right_clear": lambda: free(ahead(1)),
        "at_goal": lambda: (st["x"], st["y"]) == goal, "coin_here": lambda: (st["x"], st["y"]) in coins,
    }
    r = _exec(code, [], echo=True, inject=api)
    return json.dumps({"err": r["err"], "out": r["out"], "acts": acts, "reached": (st["x"], st["y"]) == goal, "coins": st["got"], "total": total,
                       "start": list(start), "goal": list(goal), "facing": facing})


# ---------------------------------------------------------------- Bot Arena ("Seed Grab")
_DIRS = {"N": (0, -1), "E": (1, 0), "S": (0, 1), "W": (-1, 0), "STAY": (0, 0)}


def _arena_board(seed, size, walls_n):
    import random
    rnd = random.Random(seed)
    c = size - 1
    walls = set()
    tries = 0
    while len(walls) < walls_n * 2 and tries < 200:
        tries += 1
        x, y = rnd.randrange(1, size - 1), rnd.randrange(1, size - 1)
        p, q = (x, y), (c - x, c - y)
        if p == q or p in ((1, 1), (c - 1, c - 1)) or q in ((1, 1), (c - 1, c - 1)):
            continue
        trial = walls | {p, q}
        seen, todo = {(1, 1)}, [(1, 1)]
        while todo:
            a, b = todo.pop()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                n = (a + dx, b + dy)
                if 0 <= n[0] < size and 0 <= n[1] < size and n not in trial and n not in seen:
                    seen.add(n)
                    todo.append(n)
        if len(seen) == size * size - len(trial):
            walls = trial
    return rnd, walls


def _arena_run(code, opp_code, cfg_json):
    """Run a whole match. cfg: seed, size, turns, walls, every, start_seeds, swap (learner starts bottom-right).
    Seeds appear one at a time at random cells (shared pot), so every seed is a race."""
    cfg = json.loads(cfg_json)
    size, turns = cfg.get("size", 11), cfg.get("turns", 40)
    seed, every = cfg.get("seed", 1), cfg.get("every", 4)
    rnd, walls = _arena_board(seed, size, cfg.get("walls", 0))
    c = size - 1
    starts = [(1, 1), (c - 1, c - 1)]
    if cfg.get("swap"):
        starts.reverse()
    seeds = set()
    respawn, mind = cfg.get("respawn", False), cfg.get("min_dist", 0)
    cur = list(starts)

    def spawn(n):
        k = 0
        while k < n:
            p = (rnd.randrange(size), rnd.randrange(size))
            if p in walls or p in starts or p in seeds or False:
                continue
            if mind and min(abs(p[0] - q[0]) + abs(p[1] - q[1]) for q in cur) < mind:
                continue
            seeds.add(p)
            k += 1
    spawn(cfg.get("start_seeds", 3))

    out = {"err": None, "who": None}
    fns = []
    for i, src in enumerate((code, opp_code)):
        r = _exec(src, [], echo=True)
        if r["err"]:
            out["err"], out["who"] = r["err"], i
            fns.append(None)
        else:
            f = r["ns"].get("play")
            if not callable(f):
                out["err"], out["who"] = {"type": "NameError", "msg": "define a function: def play(state):", "line": None}, i
            fns.append(f if callable(f) else None)
    if out["err"]:
        return json.dumps({"err": out["err"], "who": out["who"], "frames": [], "score": [0, 0], "winner": -1})

    pos = [starts[0], starts[1]]
    score = [0, 0]
    frames = [{"t": 0, "pos": [list(p) for p in pos], "seeds": sorted(list(s) for s in seeds), "score": list(score), "mv": ["STAY", "STAY"]}]
    wl = sorted(list(w) for w in walls)
    for t in range(1, turns + 1):
        mv = []
        for i in (0, 1):
            st = {"turn": t, "turns": turns, "size": size, "me": list(pos[i]), "foe": list(pos[1 - i]),
                  "seeds": sorted(list(s) for s in seeds), "walls": wl, "score": [score[i], score[1 - i]]}
            try:
                d = _guarded(lambda: fns[i](st), limit=20000)
            except _Limit:
                out["err"], out["who"] = {"type": "Timeout", "msg": "play() took too long on turn %d" % t, "line": None}, i
                d = "STAY"
            except BaseException as e:
                out["err"], out["who"] = {"type": type(e).__name__, "msg": "%s (turn %d)" % (e, t), "line": None}, i
                d = "STAY"
            d = str(d).upper() if isinstance(d, str) else "STAY"
            mv.append(d if d in _DIRS else "STAY")
            if out["err"] and out["who"] == i:
                break
        if out["err"]:
            break
        tg = []
        for i in (0, 1):
            dx, dy = _DIRS[mv[i]]
            n = (pos[i][0] + dx, pos[i][1] + dy)
            tg.append(n if 0 <= n[0] < size and 0 <= n[1] < size and n not in walls else pos[i])
        if tg[0] == tg[1]:
            if cfg.get("share_turns"):
                w = t % 2                      # ties are won in turns, so nobody is blocked forever
                if pos[1 - w] != tg[w]:
                    tg[1 - w] = pos[1 - w]
                else:
                    tg = list(pos)
            else:
                tg = list(pos)
        pos = tg
        cur[:] = pos
        taken = 0
        for i in (0, 1):
            if pos[i] in seeds:
                seeds.discard(pos[i])
                score[i] += 1
                taken += 1
        if respawn and taken:
            spawn(taken)
        if every and t % every == 0:
            spawn(1)
        frames.append({"t": t, "pos": [list(p) for p in pos], "seeds": sorted(list(s) for s in seeds), "score": list(score), "mv": mv})
    winner = 0 if score[0] > score[1] else 1 if score[1] > score[0] else -1
    if out["err"] and out["who"] == 0:
        winner = 1
    return json.dumps({"err": out["err"], "who": out["who"], "frames": frames, "walls": wl, "size": size, "score": score, "winner": winner})


