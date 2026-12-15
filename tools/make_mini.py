#!/usr/bin/env python3
"""Generates the Mini Projects missions (v13).

Every expected value is computed by RUNNING the reference solution, then the alternative
solution must reproduce it. Run:  python3 tools/make_mini.py   (rewrites missions/mini-*/ and the region list)
"""
import json, os, re, sqlite3, shutil, sys, copy

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
MISSIONS = os.path.join(ROOT, "missions")
GATE_PY = "py-16-bugfix-5"
SOCRATIC = [
    "What goes in, and what should come out? Say it in one line.",
    "Which tiny case could you check by hand first?",
    "Run the checks: which one fails first, and what does it tell you?",
]
EXPLAIN = "In one sentence: what was the trickiest edge case in this project?"

REGIONS = []   # (id, track, title, blurb, icon, place, story)
OUT = {}       # region -> list of missions


def region(rid, track, title, blurb, icon, place, story):
    REGIONS.append(dict(id=rid, track=track, title=title, blurb=blurb, icon=icon, place=place, story=story))
    OUT[rid] = []


def base(rid, slug, title, story, goal, typ, starter, solution, tests, h1, h2, h3, skills, xp, requires, alt=None, **extra):
    order = len(OUT[rid]) + 1
    m = dict(id=slug, region=rid, order=order, title=title, story=story, goal=goal, type=typ, starter=starter,
             tests=tests, hints=[h1, h2, h3], socratic=SOCRATIC, explain=EXPLAIN, xp=xp,
             skills=["project"] + skills, requires=requires, solution=solution)
    if alt is not None:
        m["alt"] = alt
    m["project"] = True
    m.update(extra)
    OUT[rid].append(m)
    return m


def pymission(rid, slug, title, story, goal, starter, solution, alt, tests, h1, h2, skills, xp=40, requires=None):
    """tests: list of (label, expr, hidden)."""
    def run(code):
        ns = {}
        exec(compile(code, slug, "exec"), ns)
        return ns
    ns = run(solution)
    ns2 = run(alt) if alt else None
    built = []
    for label, expr, hidden in tests:
        exp = repr(eval(expr, ns))
        if ns2 is not None:
            got2 = repr(eval(expr, ns2))
            assert got2 == exp, f"{slug}: alt differs on {label!r}: {got2} vs {exp}"
        t = dict(kind="eval", label=label, expr=expr, expect=exp)
        if hidden:
            t["hidden"] = True
        built.append(t)
    # starter must not pass everything
    try:
        ns3 = run(starter)
        allpass = True
        for label, expr, hidden in tests:
            try:
                if repr(eval(expr, ns3)) != repr(eval(expr, ns)):
                    allpass = False
                    break
            except Exception:
                allpass = False
                break
        assert not allpass, f"{slug}: starter already passes"
    except SyntaxError as e:
        raise SystemExit(f"{slug}: starter syntax error {e}")
    return base(rid, slug, title, story, goal, "write-code", starter, solution, built,
                h1, h2, solution, skills, xp, requires or [GATE_PY], alt)


# =====================================================================================
# 1. PYTHON
# =====================================================================================
region("mini-python", "projects", "Mini Projects: Python", "Seven small tools you could really use: bill splitting, log digest, passwords, streaks, to-do, a text adventure and tic-tac-toe.", "🧰", "The Workbench",
       "Small, finished tools. Each one has a few edge cases that only show up when you test them.")
R = "mini-python"

pymission(R, "mp-01-split", "Split the Bill",
          "Three friends, one bill of Rs 10.00. Floats would lose a paisa, so we count in whole paise.",
          "Write split_bill(total, weights) that splits total paise by weights and always adds up exactly (leftover paise go to the first people, one each). Also write fmt(p) that turns paise into text like 'Rs 3.34'.",
          "def split_bill(total, weights):\n    pass\n\ndef fmt(p):\n    pass\n",
          'def split_bill(total, weights):\n    s = sum(weights)\n    parts = [total * w // s for w in weights]\n    for i in range(total - sum(parts)):\n        parts[i] += 1\n    return parts\n\ndef fmt(p):\n    return f"Rs {p // 100}.{p % 100:02d}"\n',
          'def split_bill(total, weights):\n    s = sum(weights)\n    out = []\n    owed = 0\n    for w in weights:\n        out.append(0)\n    for i, w in enumerate(weights):\n        out[i] = total * w // s\n    left = total - sum(out)\n    i = 0\n    while left:\n        out[i] += 1\n        left -= 1\n        i += 1\n    return out\n\ndef fmt(p):\n    rupees, paise = divmod(p, 100)\n    return "Rs " + str(rupees) + "." + str(paise).zfill(2)\n',
          [("Three equal shares", "split_bill(1000, [1, 1, 1])", False),
           ("Even split", "split_bill(100, [1, 1])", False),
           ("Uneven weights", "split_bill(100, [2, 1])", False),
           ("Always adds up", "sum(split_bill(9999, [3, 5, 7])) == 9999", False),
           ("Formats paise", "[fmt(334), fmt(5), fmt(100000)]", False),
           ("Zero total", "split_bill(0, [1, 2])", True),
           ("One person", "split_bill(7, [1])", True),
           ("Leftover spread", "split_bill(10, [1] * 7)", True)],
          "Floor each share with total * w // sum(weights). What is left over?",
          "The leftover is always smaller than the number of people, so add one paisa to the first few shares.",
          ["integers", "money"])

LOG = ["10.0.0.1 12:01:05 GET /home 200 35", "10.0.0.2 12:01:20 GET /api 500 120", "10.0.0.1 12:01:45 GET /home 200 25",
       "10.0.0.3 12:02:10 POST /api 200 80", "10.0.0.2 12:02:30 GET /home 200 45", "10.0.0.4 12:02:55 GET /about 404 15",
       "10.0.0.3 12:03:05 GET /api 502 300", "10.0.0.5 12:03:40 GET /home 200 30"]
LOG2 = ["1.1.1.1 09:00:00 GET /a 200 10", "1.1.1.1 09:00:30 GET /b 200 20", "1.1.1.2 09:01:00 GET /b 200 20", "1.1.1.2 09:01:10 GET /c 200 20"]
pymission(R, "mp-02-weblog", "Log Digest",
          "The morning report: busiest pages, how many requests failed, and the slowest minute.",
          "Each line is 'ip HH:MM:SS METHOD /path status ms'. Write top_paths(lines, n) (list of (path, count), most hits first, ties by path), error_rate(lines) (percent of 5xx responses, one decimal, 0.0 if empty) and slowest_minute(lines) ('HH:MM' with the highest average ms, earliest on ties).",
          "def top_paths(lines, n):\n    pass\n\ndef error_rate(lines):\n    pass\n\ndef slowest_minute(lines):\n    pass\n",
          'def top_paths(lines, n):\n    counts = {}\n    for line in lines:\n        path = line.split()[3]\n        counts[path] = counts.get(path, 0) + 1\n    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))\n    return ranked[:n]\n\ndef error_rate(lines):\n    if not lines:\n        return 0.0\n    bad = sum(1 for l in lines if int(l.split()[4]) >= 500)\n    return round(100 * bad / len(lines), 1)\n\ndef slowest_minute(lines):\n    sums = {}\n    for l in lines:\n        p = l.split()\n        minute = p[1][:5]\n        tot, cnt = sums.get(minute, (0, 0))\n        sums[minute] = (tot + int(p[5]), cnt + 1)\n    best = None\n    for minute in sorted(sums):\n        avg = sums[minute][0] / sums[minute][1]\n        if best is None or avg > best[0]:\n            best = (avg, minute)\n    return best[1]\n',
          'from collections import Counter\n\ndef top_paths(lines, n):\n    c = Counter(l.split()[3] for l in lines)\n    return sorted(c.items(), key=lambda kv: (-kv[1], kv[0]))[:n]\n\ndef error_rate(lines):\n    codes = [int(l.split()[4]) for l in lines]\n    return round(100 * sum(c >= 500 for c in codes) / len(codes), 1) if codes else 0.0\n\ndef slowest_minute(lines):\n    by = {}\n    for l in lines:\n        p = l.split()\n        by.setdefault(p[1][:5], []).append(int(p[5]))\n    return max(sorted(by), key=lambda m: sum(by[m]) / len(by[m]))\n',
          [("Top two pages", f"top_paths({LOG!r}, 2)", False),
           ("Error rate", f"error_rate({LOG!r})", False),
           ("Slowest minute", f"slowest_minute({LOG!r})", False),
           ("Empty log", "error_rate([])", False),
           ("Ties sorted by path", f"top_paths({LOG2!r}, 3)", True),
           ("No errors at all", f"error_rate({LOG2!r})", True),
           ("Tie goes to the earlier minute", f"slowest_minute({LOG2!r})", True)],
          "Split each line with .split(): the path is field 3, the status field 4, the milliseconds field 5.",
          "For ties, sort with key=lambda kv: (-kv[1], kv[0]). For the slowest minute keep a total and a count per minute.",
          ["dicts", "sorting", "logs"])

pymission(R, "mp-03-password", "Password Checker",
          "Do not just say 'weak'. Say why.",
          "Write check_password(pw) returning (score, issues). The five rules are: at least 8 characters, a lowercase letter, an uppercase letter, a digit, and a symbol (any character that is not a letter or digit). issues lists the failed rules in that order using the words 'too short', 'no lowercase', 'no uppercase', 'no digit', 'no symbol'; score is the number of rules met. If pw.lower() is in COMMON return (0, ['too common']). Also write label(score): 0-2 'weak', 3-4 'ok', 5 'strong'.",
          "COMMON = ['password', '123456', 'qwerty', 'letmein']\n\ndef check_password(pw):\n    pass\n\ndef label(score):\n    pass\n",
          'COMMON = [\'password\', \'123456\', \'qwerty\', \'letmein\']\n\ndef check_password(pw):\n    if pw.lower() in COMMON:\n        return (0, ["too common"])\n    rules = [\n        (len(pw) >= 8, "too short"),\n        (any(c.islower() for c in pw), "no lowercase"),\n        (any(c.isupper() for c in pw), "no uppercase"),\n        (any(c.isdigit() for c in pw), "no digit"),\n        (any(not c.isalnum() for c in pw), "no symbol"),\n    ]\n    issues = [msg for ok, msg in rules if not ok]\n    return (5 - len(issues), issues)\n\ndef label(score):\n    if score <= 2:\n        return "weak"\n    if score <= 4:\n        return "ok"\n    return "strong"\n',
          'COMMON = [\'password\', \'123456\', \'qwerty\', \'letmein\']\n\ndef check_password(pw):\n    if pw.lower() in COMMON:\n        return 0, ["too common"]\n    issues = []\n    if len(pw) < 8:\n        issues.append("too short")\n    if pw.upper() == pw:\n        issues.append("no lowercase")\n    if pw.lower() == pw:\n        issues.append("no uppercase")\n    if not any(ch in "0123456789" for ch in pw):\n        issues.append("no digit")\n    if pw.isalnum():\n        issues.append("no symbol")\n    return 5 - len(issues), issues\n\ndef label(score):\n    return "weak" if score < 3 else "ok" if score < 5 else "strong"\n',
          [("A strong one", "check_password('Tr0ub4dor&3')", False),
           ("Missing a symbol", "check_password('Sunshine42')", False),
           ("Very weak", "check_password('abc')", False),
           ("Too common", "check_password('PassWord')", False),
           ("Labels", "[label(0), label(2), label(3), label(4), label(5)]", False),
           ("Spaces count as symbols", "check_password('Ab1 defgh')", True),
           ("All caps and digits", "check_password('ABCDEFG12345')", True)],
          "Build a list of (passed, message) pairs, then keep the messages whose check failed.",
          "any(c.islower() for c in pw) checks for a lowercase letter. A symbol is a character where c.isalnum() is False.",
          ["strings", "functions"])

pymission(R, "mp-04-streak", "Streak Keeper",
          "Habit apps live and die on streaks. Count them honestly.",
          "Write streaks(dates, today): dates is a list of 'YYYY-MM-DD' strings (unsorted, may repeat), today is a string. Return (current, longest). longest is the longest run of consecutive days. current is the run that ends on the last date, but only if that date is today or yesterday; otherwise 0. No dates gives (0, 0).",
          "from datetime import date\n\ndef streaks(dates, today):\n    pass\n",
          "from datetime import date\n\ndef streaks(dates, today):\n    days = sorted({date.fromisoformat(d) for d in dates})\n    if not days:\n        return (0, 0)\n    longest = run = 1\n    for a, b in zip(days, days[1:]):\n        run = run + 1 if (b - a).days == 1 else 1\n        longest = max(longest, run)\n    gap = (date.fromisoformat(today) - days[-1]).days\n    return (run if gap in (0, 1) else 0, longest)\n",
          "from datetime import date, timedelta\n\ndef streaks(dates, today):\n    have = {date.fromisoformat(d) for d in dates}\n    if not have:\n        return (0, 0)\n    longest = 0\n    for d in have:\n        if d - timedelta(days=1) not in have:\n            n = 1\n            while d + timedelta(days=n) in have:\n                n += 1\n            longest = max(longest, n)\n    last = max(have)\n    t = date.fromisoformat(today)\n    if (t - last).days not in (0, 1):\n        return (0, longest)\n    cur = 1\n    while last - timedelta(days=cur) in have:\n        cur += 1\n    return (cur, longest)\n",
          [("Three days ending today", "streaks(['2026-03-01', '2026-03-02', '2026-03-03'], '2026-03-03')", False),
           ("Yesterday still counts", "streaks(['2026-03-01', '2026-03-02'], '2026-03-03')", False),
           ("A broken streak", "streaks(['2026-03-01', '2026-03-02', '2026-03-05'], '2026-03-05')", False),
           ("Old streak is over", "streaks(['2026-03-01', '2026-03-02'], '2026-03-09')", False),
           ("Unsorted with repeats", "streaks(['2026-03-03', '2026-03-01', '2026-03-02', '2026-03-02'], '2026-03-03')", True),
           ("Across a month end", "streaks(['2026-01-31', '2026-02-01', '2026-02-02'], '2026-02-02')", True),
           ("Leap day", "streaks(['2028-02-28', '2028-02-29', '2028-03-01'], '2028-03-01')", True),
           ("No dates", "streaks([], '2026-03-01')", True)],
          "date.fromisoformat turns a string into a date. Subtracting two dates gives a timedelta with .days.",
          "Use a set to drop repeats, then sort. Walk through neighbours with zip(days, days[1:]) and reset the run when the gap is not 1.",
          ["dates", "sets"])

pymission(R, "mp-05-todo", "Tiny To-Do",
          "A command-line to-do list, tested without a keyboard: feed it commands, read the screen.",
          "Write run(commands) that starts with an empty list and applies each command: 'add TEXT' (new task, ids count up from 1 and are never reused), 'done ID', 'del ID', 'clear' (removes finished tasks). Unknown ids and blank text are ignored. Return the screen: one line per task like '1. [ ] buy milk' or '2. [x] call mum', joined with newlines, or '(nothing to do)' when empty.",
          "def run(commands):\n    pass\n",
          'def run(commands):\n    tasks, nxt = [], 1\n    for c in commands:\n        cmd, _, arg = c.partition(" ")\n        arg = arg.strip()\n        if cmd == "add" and arg:\n            tasks.append({"id": nxt, "text": arg, "done": False})\n            nxt += 1\n        elif cmd in ("done", "del") and arg.isdigit():\n            n = int(arg)\n            for t in tasks:\n                if t["id"] == n:\n                    if cmd == "done":\n                        t["done"] = True\n                    else:\n                        tasks.remove(t)\n                    break\n        elif cmd == "clear":\n            tasks = [t for t in tasks if not t["done"]]\n    if not tasks:\n        return "(nothing to do)"\n    return "\\n".join(f"{t[\'id\']}. [{\'x\' if t[\'done\'] else \' \'}] {t[\'text\']}" for t in tasks)\n',
          'def run(commands):\n    ids, texts, done = [], {}, set()\n    nxt = 1\n    for c in commands:\n        parts = c.split(None, 1)\n        if not parts:\n            continue\n        cmd = parts[0]\n        arg = parts[1].strip() if len(parts) > 1 else ""\n        if cmd == "add" and arg:\n            ids.append(nxt); texts[nxt] = arg; nxt += 1\n        elif cmd == "done" and arg.isdigit() and int(arg) in texts:\n            done.add(int(arg))\n        elif cmd == "del" and arg.isdigit() and int(arg) in texts:\n            ids.remove(int(arg)); del texts[int(arg)]; done.discard(int(arg))\n        elif cmd == "clear":\n            ids = [i for i in ids if i not in done]\n            done = set()\n    if not ids:\n        return "(nothing to do)"\n    return "\\n".join(str(i) + ". [" + ("x" if i in done else " ") + "] " + texts[i] for i in ids)\n',
          [("Add two", "run(['add buy milk', 'add call mum'])", False),
           ("Mark one done", "run(['add buy milk', 'add call mum', 'done 2'])", False),
           ("Delete", "run(['add a', 'add b', 'del 1'])", False),
           ("Nothing at all", "run([])", False),
           ("Clear finished", "run(['add a', 'add b', 'done 1', 'clear'])", False),
           ("Ids are never reused", "run(['add a', 'del 1', 'add b'])", True),
           ("Bad ids and blank text are ignored", "run(['add x', 'done 9', 'del 7', 'add ', 'done abc'])", True),
           ("Everything cleared", "run(['add a', 'done 1', 'clear'])", True)],
          "str.partition(' ') splits a command into the verb and the rest in one go.",
          "Keep a counter for the next id instead of using len(tasks)+1, so deleted ids are not reused.",
          ["dicts", "state"])

WORLD = {"start": "hall", "locks": {"vault": "key"},
         "rooms": {"hall": {"exits": {"north": "lab", "east": "vault"}, "items": ["key", "lamp"]},
                   "lab": {"exits": {"south": "hall"}, "items": ["map"]},
                   "vault": {"exits": {"west": "hall"}, "items": ["gold"]}}}
pymission(R, "mp-06-adventure", "Text Adventure Engine",
          "Games are mostly data plus a small engine. The data is given; you write the engine.",
          "Write play(world, commands) returning a list of output lines. world has 'start', 'rooms' (each with 'exits' and 'items') and optional 'locks' (room name to the item needed to enter it). Commands: 'go DIR' -> 'You are in the ROOM.' / \"You can't go that way.\" / 'The ROOM is locked.'; 'take ITEM' -> 'Taken: ITEM.' / 'No ITEM here.' (taken items leave the room); 'inv' -> 'You carry: a, b' or 'You carry nothing.'; anything else -> 'Unknown command.' Do not change the world you were given.",
          "def play(world, commands):\n    pass\n",
          'import copy\n\ndef play(world, commands):\n    rooms = copy.deepcopy(world["rooms"])\n    locks = world.get("locks", {})\n    here, bag, out = world["start"], [], []\n    for c in commands:\n        verb, _, arg = c.partition(" ")\n        if verb == "go":\n            dest = rooms[here]["exits"].get(arg)\n            if dest is None:\n                out.append("You can\'t go that way.")\n            elif dest in locks and locks[dest] not in bag:\n                out.append(f"The {dest} is locked.")\n            else:\n                here = dest\n                out.append(f"You are in the {here}.")\n        elif verb == "take":\n            if arg in rooms[here]["items"]:\n                rooms[here]["items"].remove(arg)\n                bag.append(arg)\n                out.append(f"Taken: {arg}.")\n            else:\n                out.append(f"No {arg} here.")\n        elif verb == "inv":\n            out.append("You carry: " + ", ".join(bag) if bag else "You carry nothing.")\n        else:\n            out.append("Unknown command.")\n    return out\n',
          'def play(world, commands):\n    items = {r: list(v["items"]) for r, v in world["rooms"].items()}\n    here = world["start"]\n    bag = []\n    lines = []\n    for c in commands:\n        words = c.split()\n        if len(words) == 2 and words[0] == "go":\n            nxt = world["rooms"][here]["exits"].get(words[1])\n            need = world.get("locks", {}).get(nxt)\n            if nxt is None:\n                lines.append("You can\'t go that way.")\n            elif need and need not in bag:\n                lines.append("The " + nxt + " is locked.")\n            else:\n                here = nxt\n                lines.append("You are in the " + here + ".")\n        elif len(words) == 2 and words[0] == "take":\n            if words[1] in items[here]:\n                items[here].remove(words[1]); bag.append(words[1])\n                lines.append("Taken: " + words[1] + ".")\n            else:\n                lines.append("No " + words[1] + " here.")\n        elif words == ["inv"]:\n            lines.append("You carry: " + ", ".join(bag) if bag else "You carry nothing.")\n        else:\n            lines.append("Unknown command.")\n    return lines\n',
          [("Walk and look around", f"play({WORLD!r}, ['go north', 'go south', 'go west'])", False),
           ("Pick things up", f"play({WORLD!r}, ['take key', 'take key', 'inv'])", False),
           ("Locked door", f"play({WORLD!r}, ['go east', 'take key', 'go east', 'take gold', 'inv'])", False),
           ("Empty bag", f"play({WORLD!r}, ['inv'])", False),
           ("Unknown command", f"play({WORLD!r}, ['dance'])", True),
           ("World is not changed", f"(lambda w: (play(w, ['take key']), w['rooms']['hall']['items']))(__import__('copy').deepcopy({WORLD!r}))", True),
           ("Items stay where you leave them", f"play({WORLD!r}, ['go north', 'take map', 'take map', 'go south', 'go north', 'take map'])", True)],
          "Keep three pieces of state: where you are, what you carry, and what is left in each room.",
          "A lock is checked only when the destination room is in world['locks'] and its item is not in the bag.",
          ["dicts", "state", "games"], 50)

pymission(R, "mp-07-ttt", "Tic-Tac-Toe Referee",
          "The board is three strings. You are the referee.",
          "The board is a list of 3 strings of 3 characters each, using 'X', 'O' and '.'. Write winner(board): 'X' or 'O' if that player has three in a row (any row, column or diagonal), 'draw' if the board is full with no winner, otherwise None. Write next_player(board): X moves first, so it is 'X' when both have the same number of marks and 'O' otherwise.",
          "def winner(board):\n    pass\n\ndef next_player(board):\n    pass\n",
          'LINES = [\n    [(0, 0), (0, 1), (0, 2)], [(1, 0), (1, 1), (1, 2)], [(2, 0), (2, 1), (2, 2)],\n    [(0, 0), (1, 0), (2, 0)], [(0, 1), (1, 1), (2, 1)], [(0, 2), (1, 2), (2, 2)],\n    [(0, 0), (1, 1), (2, 2)], [(0, 2), (1, 1), (2, 0)],\n]\n\ndef winner(board):\n    for line in LINES:\n        a, b, c = (board[r][k] for r, k in line)\n        if a != "." and a == b == c:\n            return a\n    if all("." not in row for row in board):\n        return "draw"\n    return None\n\ndef next_player(board):\n    flat = "".join(board)\n    return "X" if flat.count("X") == flat.count("O") else "O"\n',
          'def winner(board):\n    rows = list(board)\n    cols = ["".join(board[r][c] for r in range(3)) for c in range(3)]\n    diags = ["".join(board[i][i] for i in range(3)), "".join(board[i][2 - i] for i in range(3))]\n    for line in rows + cols + diags:\n        if line in ("XXX", "OOO"):\n            return line[0]\n    if "." not in "".join(board):\n        return "draw"\n    return None\n\ndef next_player(board):\n    s = "".join(board)\n    return "O" if s.count("X") > s.count("O") else "X"\n',
          [("Row win", "winner(['XXX', 'OO.', '...'])", False),
           ("Column win", "winner(['XO.', 'XO.', 'X..'])", False),
           ("Diagonal win", "winner(['XO.', 'OXO', '..X'])", False),
           ("Game still on", "winner(['XO.', '...', '...'])", False),
           ("A full board with no winner", "winner(['XOX', 'XOO', 'OXX'])", False),
           ("Other diagonal", "winner(['..O', '.OX', 'OXX'])", True),
           ("Empty board", "winner(['...', '...', '...'])", True),
           ("Whose turn", "[next_player(['...', '...', '...']), next_player(['X..', '...', '...']), next_player(['XO.', '...', '...'])]", True)],
          "List the eight winning lines once (3 rows, 3 columns, 2 diagonals) and check each one.",
          "A line wins only if its cells are equal and not '.'. Check for a draw only after you have checked every line.",
          ["grids", "games"])

# =====================================================================================
# 2. SRE AND DEVOPS
# =====================================================================================
region("mini-sre", "projects", "Mini Projects: SRE and DevOps", "Seven on-call tools: uptime, error budgets, incident timelines, a config checker, retries, a rate limiter and a cron reader.", "🚨", "The Pager Room",
       "The small tools every on-call engineer ends up writing. Now you write them first.")
R = "mini-sre"

pymission(R, "ms-01-uptime", "Uptime Calculator",
          "Your service is checked once a minute. Was the 99.9% promise kept?",
          "checks is a list of 'up' and 'down' strings, one per minute. Write availability(checks) (percent up, rounded to 3 decimals, 100.0 for an empty list), meets_slo(checks, slo) (True when availability is at least slo) and longest_outage(checks) (the longest run of 'down').",
          "def availability(checks):\n    pass\n\ndef meets_slo(checks, slo):\n    pass\n\ndef longest_outage(checks):\n    pass\n",
          'def availability(checks):\n    if not checks:\n        return 100.0\n    return round(100 * checks.count("up") / len(checks), 3)\n\ndef meets_slo(checks, slo):\n    return availability(checks) >= slo\n\ndef longest_outage(checks):\n    best = run = 0\n    for c in checks:\n        run = run + 1 if c == "down" else 0\n        best = max(best, run)\n    return best\n',
          'from itertools import groupby\n\ndef availability(checks):\n    return round(100 * sum(c == "up" for c in checks) / len(checks), 3) if checks else 100.0\n\ndef meets_slo(checks, slo):\n    return availability(checks) >= slo\n\ndef longest_outage(checks):\n    runs = [len(list(g)) for k, g in groupby(checks) if k == "down"]\n    return max(runs) if runs else 0\n',
          [("Two bad minutes in a thousand", "availability(['up'] * 998 + ['down'] * 2)", False),
           ("Misses 99.9%", "meets_slo(['up'] * 998 + ['down'] * 2, 99.9)", False),
           ("Meets 99.9%", "meets_slo(['up'] * 999 + ['down'], 99.9)", False),
           ("Longest outage", "longest_outage(['up', 'down', 'down', 'up', 'down', 'down', 'down', 'up'])", False),
           ("Empty list", "[availability([]), longest_outage([])]", True),
           ("Never down", "longest_outage(['up'] * 5)", True),
           ("Down at the very end", "longest_outage(['up', 'down', 'down'])", True),
           ("Rounding", "availability(['up', 'up', 'down'])", True)],
          "str.count('up') on a list counts matching items too: checks.count('up').",
          "For the longest run, keep a running counter that resets to 0 on 'up' and remember the best value seen.",
          ["sre", "slo"], 45)

pymission(R, "ms-02-budget", "Error Budget",
          "A 99.9% target means you may fail 0.1% of requests. How much of that have you burned?",
          "Write error_budget(slo, total, failed) returning (allowed, remaining, burn_pct): allowed = round(total * (100 - slo) / 100), remaining = allowed - failed (may be negative), burn_pct = failed / allowed as a percent rounded to 1 decimal. If allowed is 0, burn_pct is 0.0 with no failures and 100.0 otherwise. Write deploy_policy(burn_pct): below 50 'normal', 50 to under 100 'careful', 100 or more 'freeze'.",
          "def error_budget(slo, total, failed):\n    pass\n\ndef deploy_policy(burn_pct):\n    pass\n",
          'def error_budget(slo, total, failed):\n    allowed = round(total * (100 - slo) / 100)\n    remaining = allowed - failed\n    if allowed == 0:\n        burn = 0.0 if failed == 0 else 100.0\n    else:\n        burn = round(100 * failed / allowed, 1)\n    return (allowed, remaining, burn)\n\ndef deploy_policy(burn_pct):\n    if burn_pct >= 100:\n        return "freeze"\n    if burn_pct >= 50:\n        return "careful"\n    return "normal"\n',
          'def error_budget(slo, total, failed):\n    allowed = int(total * (100 - slo) / 100 + 0.5)\n    if allowed:\n        burn = round(failed * 100 / allowed, 1)\n    else:\n        burn = 100.0 if failed else 0.0\n    return allowed, allowed - failed, burn\n\ndef deploy_policy(burn_pct):\n    return "freeze" if burn_pct >= 100 else ("careful" if burn_pct >= 50 else "normal")\n',
          [("A healthy month", "error_budget(99.9, 1000000, 250)", False),
           ("Half burned", "error_budget(99.9, 1000000, 500)", False),
           ("Overspent", "error_budget(99.9, 1000000, 1500)", False),
           ("Policy bands", "[deploy_policy(0.0), deploy_policy(49.9), deploy_policy(50.0), deploy_policy(99.9), deploy_policy(100.0)]", False),
           ("A strict 99.99%", "error_budget(99.99, 2000000, 100)", True),
           ("Tiny traffic", "error_budget(99.0, 10, 0)", True),
           ("No allowance", "[error_budget(100, 1000, 0), error_budget(100, 1000, 3)]", True)],
          "allowed is the number of requests you are allowed to fail: total times the failure percentage.",
          "Guard the division: when allowed is 0 you cannot divide by it. Use the two special results from the goal.",
          ["sre", "slo", "math"], 45)

EV = ["12:01 started", "12:07 detected", "12:12 acked", "13:06 resolved"]
EV2 = ["23:50 started", "00:05 detected", "00:09 acked", "01:20 resolved"]
pymission(R, "ms-03-incident", "Incident Timeline",
          "After the outage, someone has to answer: how long until we noticed, how long until someone picked it up, how long until it was fixed?",
          "events is a list like '12:07 detected' (HH:MM then a kind; kinds are started, detected, acked, resolved, in any order). Write incident_times(events) returning (time to detect, time to ack, time to resolve) in minutes: detected minus started, acked minus detected, resolved minus started. Times can cross midnight. Also write fmt_duration(m): '45m' under an hour, otherwise like '1h 05m'.",
          "def incident_times(events):\n    pass\n\ndef fmt_duration(m):\n    pass\n",
          'def to_min(t):\n    h, m = t.split(":")\n    return int(h) * 60 + int(m)\n\ndef incident_times(events):\n    at = {}\n    for line in events:\n        t, kind = line.split(" ", 1)\n        at[kind.strip()] = to_min(t)\n    return ((at["detected"] - at["started"]) % 1440,\n            (at["acked"] - at["detected"]) % 1440,\n            (at["resolved"] - at["started"]) % 1440)\n\ndef fmt_duration(m):\n    if m < 60:\n        return f"{m}m"\n    return f"{m // 60}h {m % 60:02d}m"\n',
          'def incident_times(events):\n    at = {}\n    for e in events:\n        hhmm, kind = e.split()\n        h, m = map(int, hhmm.split(":"))\n        at[kind] = h * 60 + m\n    d = lambda a, b: (at[b] - at[a]) % (24 * 60)\n    return (d("started", "detected"), d("detected", "acked"), d("started", "resolved"))\n\ndef fmt_duration(m):\n    h, r = divmod(m, 60)\n    return "%dm" % r if h == 0 else "%dh %02dm" % (h, r)\n',
          [("A normal incident", f"incident_times({EV!r})", False),
           ("Events out of order", f"incident_times({list(reversed(EV))!r})", False),
           ("Across midnight", f"incident_times({EV2!r})", False),
           ("Durations", "[fmt_duration(45), fmt_duration(60), fmt_duration(65), fmt_duration(130)]", False),
           ("Zero", "fmt_duration(0)", True),
           ("All at once", "incident_times(['10:00 started', '10:00 detected', '10:00 acked', '10:00 resolved'])", True)],
          "Turn 'HH:MM' into minutes since midnight: hours * 60 + minutes. Store each kind in a dict.",
          "A time that goes backwards has crossed midnight. (b - a) % 1440 fixes that in one step.",
          ["sre", "dates", "dicts"], 45)

CFG_OK = "# service\nhost = api.local\nport = 8080\nenv = prod\n"
CFG_BAD = "host = api.local\nport = 99999\nenv = qa\nthis line is wrong\nhost = again\n"
CFG_MISS = "# only a comment\nport = abc\n\n"
pymission(R, "ms-04-config", "Config Linter",
          "Bad config causes real outages. Catch it before the deploy, with line numbers.",
          "Write lint(text) returning a list of error strings. Lines are 'key = value'; blank lines and lines starting with # are ignored (but they still count for line numbers, which start at 1). Errors in line order: 'line N: expected key = value', 'line N: duplicate key KEY', \"line N: bad port 'VALUE'\" (port must be a whole number from 1 to 65535), \"line N: bad env 'VALUE'\" (env must be dev, staging or prod). Then, for each missing required key in the order host, port, env: 'missing key: KEY'.",
          "def lint(text):\n    pass\n",
          'REQUIRED = ["host", "port", "env"]\n\ndef lint(text):\n    errors, seen = [], {}\n    for n, raw in enumerate(text.splitlines(), start=1):\n        line = raw.strip()\n        if not line or line.startswith("#"):\n            continue\n        if "=" not in line:\n            errors.append(f"line {n}: expected key = value")\n            continue\n        key, value = (p.strip() for p in line.split("=", 1))\n        if key in seen:\n            errors.append(f"line {n}: duplicate key {key}")\n            continue\n        seen[key] = value\n        if key == "port" and not (value.isdigit() and 1 <= int(value) <= 65535):\n            errors.append(f"line {n}: bad port \'{value}\'")\n        if key == "env" and value not in ("dev", "staging", "prod"):\n            errors.append(f"line {n}: bad env \'{value}\'")\n    for key in REQUIRED:\n        if key not in seen:\n            errors.append(f"missing key: {key}")\n    return errors\n',
          'def lint(text):\n    errs = []\n    found = set()\n    for i, line in enumerate(text.split("\\n"), 1):\n        s = line.strip()\n        if s == "" or s[0] == "#":\n            continue\n        if s.count("=") == 0:\n            errs.append("line %d: expected key = value" % i)\n            continue\n        k, v = [x.strip() for x in s.split("=", 1)]\n        if k in found:\n            errs.append("line %d: duplicate key %s" % (i, k))\n            continue\n        found.add(k)\n        if k == "port":\n            if not v.isdigit() or int(v) < 1 or int(v) > 65535:\n                errs.append("line %d: bad port \'%s\'" % (i, v))\n        elif k == "env":\n            if v not in ["dev", "staging", "prod"]:\n                errs.append("line %d: bad env \'%s\'" % (i, v))\n    for k in ["host", "port", "env"]:\n        if k not in found:\n            errs.append("missing key: " + k)\n    return errs\n',
          [("A clean file", f"lint({CFG_OK!r})", False),
           ("Several mistakes", f"lint({CFG_BAD!r})", False),
           ("Missing keys and a comment", f"lint({CFG_MISS!r})", False),
           ("Empty text", "lint('')", False),
           ("Port zero and negative", "lint('host = h\\nport = 0\\nenv = dev')", True),
           ("Spaces around values", "lint('  host =  h  \\n port=443\\nenv =staging')", True),
           ("Value may contain =", "lint('host = a=b\\nport = 1\\nenv = dev')", True)],
          "Use enumerate(text.splitlines(), start=1) so the line numbers match what an editor shows.",
          "Split once with line.split('=', 1). A duplicate key is reported on the later line, and its value is ignored.",
          ["sre", "parsing", "validation"], 45)

pymission(R, "ms-05-retry", "Retry with Backoff",
          "Networks fail. A good client waits, then tries again, waiting longer each time.",
          "Write retry(fn, attempts, base_delay, sleep). Call fn(); if it raises an exception, call sleep(base_delay * 2 ** i) for attempt number i (starting at 0) and try again. Return fn's result on success. After the last attempt fails, re-raise the exception and do not sleep after it. make_flaky and attempt are given: please keep them.",
          "def make_flaky(fails):\n    state = {'n': 0}\n    def fn():\n        state['n'] += 1\n        if state['n'] <= fails:\n            raise ConnectionError('down')\n        return 'ok'\n    return fn\n\ndef attempt(fn):\n    try:\n        return fn()\n    except Exception as e:\n        return type(e).__name__\n\ndef retry(fn, attempts, base_delay, sleep):\n    pass\n",
          "def make_flaky(fails):\n    state = {'n': 0}\n    def fn():\n        state['n'] += 1\n        if state['n'] <= fails:\n            raise ConnectionError('down')\n        return 'ok'\n    return fn\n\ndef attempt(fn):\n    try:\n        return fn()\n    except Exception as e:\n        return type(e).__name__\n\ndef retry(fn, attempts, base_delay, sleep):\n    for i in range(attempts):\n        try:\n            return fn()\n        except Exception:\n            if i == attempts - 1:\n                raise\n            sleep(base_delay * 2 ** i)\n",
          "def make_flaky(fails):\n    state = {'n': 0}\n    def fn():\n        state['n'] += 1\n        if state['n'] <= fails:\n            raise ConnectionError('down')\n        return 'ok'\n    return fn\n\ndef attempt(fn):\n    try:\n        return fn()\n    except Exception as e:\n        return type(e).__name__\n\ndef retry(fn, attempts, base_delay, sleep):\n    last = None\n    for i in range(attempts):\n        try:\n            return fn()\n        except Exception as e:\n            last = e\n            if i < attempts - 1:\n                sleep(base_delay * (2 ** i))\n    raise last\n",
          [("Works first time", "(lambda d: (retry(make_flaky(0), 3, 1, d.append), d))([])", False),
           ("Recovers on the third try", "(lambda d: (retry(make_flaky(2), 5, 1, d.append), d))([])", False),
           ("Gives up and re-raises", "attempt(lambda: retry(make_flaky(9), 3, 1, lambda s: None))", False),
           ("Delays double", "(lambda d: (attempt(lambda: retry(make_flaky(9), 4, 0.5, d.append)), d))([])", False),
           ("One attempt means no sleeping", "(lambda d: (attempt(lambda: retry(make_flaky(1), 1, 1, d.append)), d))([])", True),
           ("The last failure does not sleep", "(lambda d: (attempt(lambda: retry(make_flaky(9), 2, 3, d.append)), d))([])", True)],
          "Loop for i in range(attempts) with try/except around the call to fn().",
          "In the except branch: if this was the last attempt, raise (a bare raise re-raises the same error). Otherwise sleep for base_delay * 2 ** i.",
          ["sre", "exceptions", "reliability"], 45)

pymission(R, "ms-06-ratelimit", "Token Bucket Rate Limiter",
          "An API lets 3 requests burst through, then refills one token per second. Classic, and common in interviews too.",
          "Write class TokenBucket(capacity, rate): it starts full (capacity tokens). allow(now) refills (now - last call time) * rate tokens, never above capacity, then spends one token and returns True if it has at least 1, else False. Time is passed in as a number of seconds, so no real clock is needed. The first call's 'last time' is 0.",
          "class TokenBucket:\n    def __init__(self, capacity, rate):\n        pass\n\n    def allow(self, now):\n        pass\n",
          "class TokenBucket:\n    def __init__(self, capacity, rate):\n        self.capacity = capacity\n        self.rate = rate\n        self.tokens = capacity\n        self.last = 0\n\n    def allow(self, now):\n        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)\n        self.last = now\n        if self.tokens >= 1:\n            self.tokens -= 1\n            return True\n        return False\n",
          "class TokenBucket:\n    def __init__(self, capacity, rate):\n        self.cap, self.rate = capacity, rate\n        self.level, self.t = float(capacity), 0\n\n    def allow(self, now):\n        gained = (now - self.t) * self.rate\n        self.level = self.cap if self.level + gained > self.cap else self.level + gained\n        self.t = now\n        if self.level < 1:\n            return False\n        self.level -= 1\n        return True\n",
          [("Burst of three then blocked", "(lambda b: [b.allow(0) for _ in range(5)])(TokenBucket(3, 1))", False),
           ("Refills over time", "(lambda b: [b.allow(t) for t in (0, 0, 0, 0, 1, 1.5, 2)])(TokenBucket(3, 1))", False),
           ("Capacity is a cap", "(lambda b: [b.allow(100) for _ in range(5)])(TokenBucket(3, 1))", False),
           ("Faster refill", "(lambda b: [b.allow(t) for t in (0, 0, 0, 0.5, 0.5)])(TokenBucket(2, 2))", True),
           ("Each bucket has its own tokens", "(lambda a, b: [a.allow(0), a.allow(0), b.allow(0)])(TokenBucket(1, 1), TokenBucket(1, 1))", True)],
          "Track the number of tokens and the time of the last call.",
          "On each call: tokens = min(capacity, tokens + elapsed * rate). Then if tokens >= 1, subtract 1 and allow.",
          ["sre", "classes", "rate-limit"], 50)

pymission(R, "ms-07-cron", "Cron Reader",
          "'*/15 9-17 * * 1-5' looks like noise. Teach the computer to read it.",
          "Write expand(field, lo, hi): the sorted list of numbers a cron field matches. A field is comma-separated parts; each part is '*', a number, a range 'a-b', optionally followed by '/step' ('*/15', '10-20/5'); a number with a step ('5/15') means from 5 to hi. Write matches(expr, minute, hour, dow) for a 5-field expression (minute hour day-of-month month day-of-week): True when minute, hour and weekday (0-6) all match; ignore day-of-month and month. Write runs_per_day(expr): minutes matched times hours matched.",
          "def expand(field, lo, hi):\n    pass\n\ndef matches(expr, minute, hour, dow):\n    pass\n\ndef runs_per_day(expr):\n    pass\n",
          'def expand(field, lo, hi):\n    out = set()\n    for part in field.split(","):\n        step = 1\n        if "/" in part:\n            part, s = part.split("/")\n            step = int(s)\n        if part == "*":\n            a, b = lo, hi\n        elif "-" in part:\n            a, b = (int(x) for x in part.split("-"))\n        else:\n            a = int(part)\n            b = hi if step > 1 else a\n        out.update(range(a, b + 1, step))\n    return sorted(out)\n\ndef matches(expr, minute, hour, dow):\n    f = expr.split()\n    return (minute in expand(f[0], 0, 59) and hour in expand(f[1], 0, 23)\n            and dow in expand(f[4], 0, 6))\n\ndef runs_per_day(expr):\n    f = expr.split()\n    return len(expand(f[0], 0, 59)) * len(expand(f[1], 0, 23))\n',
          'def expand(field, lo, hi):\n    values = []\n    for part in field.split(","):\n        rng, _, step = part.partition("/")\n        step = int(step) if step else 1\n        if rng == "*":\n            start, end = lo, hi\n        elif "-" in rng:\n            start, end = map(int, rng.split("-"))\n        else:\n            start = int(rng)\n            end = hi if step != 1 else start\n        values.extend(range(start, end + 1, step))\n    return sorted(set(values))\n\ndef matches(expr, minute, hour, dow):\n    m, h, _, _, w = expr.split()\n    return minute in expand(m, 0, 59) and hour in expand(h, 0, 23) and dow in expand(w, 0, 6)\n\ndef runs_per_day(expr):\n    m, h = expr.split()[:2]\n    return len(expand(m, 0, 59)) * len(expand(h, 0, 23))\n',
          [("Every 15 minutes", "expand('*/15', 0, 59)", False),
           ("A list and a range", "expand('1,3-5', 0, 6)", False),
           ("Range with a step", "expand('10-20/5', 0, 59)", False),
           ("Weekday office hours", "[matches('*/15 9-17 * * 1-5', 30, 10, 2), matches('*/15 9-17 * * 1-5', 31, 10, 2), matches('*/15 9-17 * * 1-5', 30, 10, 6), matches('*/15 9-17 * * 1-5', 0, 18, 2)]", False),
           ("Runs per day", "[runs_per_day('0 * * * *'), runs_per_day('*/15 9-17 * * *'), runs_per_day('30 2 * * *')]", False),
           ("Start with a step", "expand('5/20', 0, 59)", True),
           ("Overlapping parts are not repeated", "expand('1-3,2-4', 0, 9)", True),
           ("Star", "expand('*', 0, 3)", True)],
          "Split the field on commas first, then handle each part on its own.",
          "For '10-20/5' split off the step with '/', then the range with '-'. range(a, b + 1, step) does the stepping.",
          ["sre", "parsing", "cron"], 50)

# =====================================================================================
# 3. DATA AND AUTOMATION
# =====================================================================================
region("mini-data", "automation", "Mini Projects: Data and Automation", "Four scripts that save real time: a CSV cleaner, an invoice, a grade book and a link shortener's core.", "🧹", "The Spreadsheet Shed",
       "Messy input in, tidy output out.")
R = "mini-data"

CSV1 = "name,email,joined,amount\n Asha ,ASHA@Mail.com,05/03/2026, 120.50\nRavi,ravi@mail.com,2026-03-06,80\nbad,not-an-email,2026-03-07,10\nMeena,meena@mail.com,2026-03-08,abc\nAsha Again,asha@mail.com,2026-03-09,15\n"
CSV2 = "name,email,joined,amount\nA,a@x.io,1/2/2026,1\nB,B@X.IO,2026-02-01,2\n"
pymission(R, "md-01-csvclean", "CSV Cleaner",
          "The export from the old system is a mess. Clean it, and report what you could not use.",
          "Write clean_rows(text). text is CSV with the header name,email,joined,amount. For each data row: strip spaces, lowercase the email, and convert a joined date written D/M/YYYY into YYYY-MM-DD (zero-padded; dates already in YYYY-MM-DD stay). A row is BAD if the email has no '@' or the amount is not a number. Skip rows whose (cleaned) email was already seen. Return (good, bad): good is a list of tuples (name, email, joined, amount as float); bad is the list of file line numbers of bad rows (the header is line 1).",
          "import csv, io\n\ndef clean_rows(text):\n    pass\n",
          'import csv, io\n\ndef clean_rows(text):\n    good, bad, seen = [], [], set()\n    for n, row in enumerate(csv.DictReader(io.StringIO(text.strip())), start=2):\n        name = row["name"].strip()\n        email = row["email"].strip().lower()\n        joined = row["joined"].strip()\n        try:\n            amount = float(row["amount"].strip())\n        except ValueError:\n            bad.append(n)\n            continue\n        if "@" not in email:\n            bad.append(n)\n            continue\n        if "/" in joined:\n            d, m, y = joined.split("/")\n            joined = f"{y}-{m.zfill(2)}-{d.zfill(2)}"\n        if email in seen:\n            continue\n        seen.add(email)\n        good.append((name, email, joined, amount))\n    return good, bad\n',
          'import csv, io\n\ndef clean_rows(text):\n    rows = list(csv.reader(io.StringIO(text.strip())))\n    good, bad, seen = [], [], set()\n    for n, r in enumerate(rows[1:], 2):\n        name, email, joined, amt = [c.strip() for c in r]\n        email = email.lower()\n        if "@" not in email:\n            bad.append(n); continue\n        try:\n            amt = float(amt)\n        except ValueError:\n            bad.append(n); continue\n        if joined.count("/") == 2:\n            d, m, y = joined.split("/")\n            joined = "-".join([y, m.rjust(2, "0"), d.rjust(2, "0")])\n        if email not in seen:\n            seen.add(email)\n            good.append((name, email, joined, amt))\n    return good, bad\n',
          [("Mixed bag", f"clean_rows({CSV1!r})", False),
           ("Dates and duplicate emails", f"clean_rows({CSV2!r})", False),
           ("Header only", "clean_rows('name,email,joined,amount\\n')", False),
           ("Everything bad", "clean_rows('name,email,joined,amount\\nx,y,2026-01-01,1\\nz,z@z.z,2026-01-01,q\\n')", True),
           ("Amounts become floats", "clean_rows('name,email,joined,amount\\nA,a@b.c,2026-01-01,7\\n')", True)],
          "csv.DictReader(io.StringIO(text)) gives you one dict per row, keyed by the header.",
          "enumerate(reader, start=2) gives the line number. Check bad rows first, then skip duplicates, so a bad row is never counted as seen.",
          ["csv", "cleaning", "dates"], 45)

ITEMS = [("Tea", 2, 2000), ("Biscuit", 1, 2550)]
pymission(R, "md-02-invoice", "Invoice Maker",
          "Print an invoice a customer can read, with tax that is rounded the way accountants expect.",
          "Write money(p) ('Rs 65.50' from 6550 paise) and invoice(items, gst_pct). items are tuples (name, qty, unit price in paise). Lines, joined by newlines, each written as the label padded to 12 characters, a space, then the amount: one line per item ('Tea x2'), then 'Subtotal', then 'GST 5%' (the tax percent as a whole number), then 'Total'. Tax is subtotal * gst_pct / 100 rounded to the nearest paisa with halves rounding UP; use whole-number arithmetic, not floats.",
          "def money(p):\n    pass\n\ndef invoice(items, gst_pct):\n    pass\n",
          'def money(p):\n    return f"Rs {p // 100}.{p % 100:02d}"\n\ndef invoice(items, gst_pct):\n    lines = []\n    subtotal = 0\n    for name, qty, unit in items:\n        amount = qty * unit\n        subtotal += amount\n        lines.append(f"{name + \' x\' + str(qty):<12} {money(amount)}")\n    tax = (subtotal * gst_pct + 50) // 100\n    lines.append(f"{\'Subtotal\':<12} {money(subtotal)}")\n    lines.append(f"{\'GST \' + str(gst_pct) + \'%\':<12} {money(tax)}")\n    lines.append(f"{\'Total\':<12} {money(subtotal + tax)}")\n    return "\\n".join(lines)\n',
          'def money(p):\n    rupees, paise = divmod(p, 100)\n    return "Rs %d.%02d" % (rupees, paise)\n\ndef invoice(items, gst_pct):\n    rows = [("%s x%d" % (n, q), q * u) for n, q, u in items]\n    sub = sum(a for _, a in rows)\n    tax = (sub * gst_pct * 2 + 100) // 200\n    rows += [("Subtotal", sub), ("GST %d%%" % gst_pct, tax), ("Total", sub + tax)]\n    return "\\n".join(label.ljust(12) + " " + money(a) for label, a in rows)\n',
          [("Two items at 5% GST", f"invoice({ITEMS!r}, 5)", False),
           ("Money formatting", "[money(6550), money(5), money(0), money(123456)]", False),
           ("Halves round up", "invoice([('A', 1, 1010)], 5)", False),
           ("No tax", "invoice([('Pen', 3, 500)], 0)", True),
           ("A long item name", "invoice([('Notebook', 10, 12000)], 18)", True),
           ("No items", "invoice([], 5)", True)],
          "Count money in paise (integers). Use divmod(p, 100) or // and % to get rupees and paise.",
          "Rounding half up with integers: (subtotal * pct + 50) // 100. A format spec like f'{label:<12}' pads on the right.",
          ["strings", "money", "formatting"], 45)

SC = {"Asha": [90, 80, 85], "Ravi": [70, 75, 80], "Meena": [90, 80, 85], "Kiran": [30, 40], "Zoya": []}
pymission(R, "md-03-grades", "Grade Book",
          "Averages, grade letters and a leaderboard where ties share a rank.",
          "Write grade(avg): 'A' for 85 and up, 'B' for 70+, 'C' for 55+, 'D' for 40+, otherwise 'F'. Write report(scores) where scores maps a name to a list of marks. Return a list of (rank, name, avg, grade), best average first, ties sorted by name. avg is the mean rounded to 1 decimal (0.0 for no marks). Ranks are competition ranks: people with equal averages share a rank and the next rank skips (1, 2, 2, 4).",
          "def grade(avg):\n    pass\n\ndef report(scores):\n    pass\n",
          'def grade(avg):\n    for cut, letter in ((85, "A"), (70, "B"), (55, "C"), (40, "D")):\n        if avg >= cut:\n            return letter\n    return "F"\n\ndef report(scores):\n    rows = []\n    for name, marks in scores.items():\n        avg = round(sum(marks) / len(marks), 1) if marks else 0.0\n        rows.append((name, avg))\n    rows.sort(key=lambda r: (-r[1], r[0]))\n    out = []\n    for i, (name, avg) in enumerate(rows):\n        rank = out[-1][0] if out and out[-1][2] == avg else i + 1\n        out.append((rank, name, avg, grade(avg)))\n    return out\n',
          'def grade(avg):\n    if avg >= 85: return "A"\n    if avg >= 70: return "B"\n    if avg >= 55: return "C"\n    if avg >= 40: return "D"\n    return "F"\n\ndef report(scores):\n    avgs = {n: (round(sum(m) / len(m), 1) if m else 0.0) for n, m in scores.items()}\n    order = sorted(avgs, key=lambda n: (-avgs[n], n))\n    result = []\n    for i, n in enumerate(order):\n        better = sum(1 for o in avgs.values() if o > avgs[n])\n        result.append((better + 1, n, avgs[n], grade(avgs[n])))\n    return result\n',
          [("Grade bands", "[grade(100), grade(85), grade(84.9), grade(70), grade(55), grade(40), grade(39.9)]", False),
           ("Full report with a tie", f"report({SC!r})", False),
           ("One student", "report({'Solo': [60, 61]})", False),
           ("Nobody", "report({})", True),
           ("Three way tie", "report({'C': [50], 'A': [50], 'B': [50]})", True),
           ("Tie then skip", "report({'a': [90], 'b': [90], 'c': [80], 'd': [80], 'e': [70]})", True)],
          "Compute (name, average) pairs first, sort them, and only then work out ranks.",
          "Walking down the sorted list: if this average equals the previous one, reuse the previous rank; otherwise the rank is the position (i + 1).",
          ["dicts", "sorting", "data"], 45)

pymission(R, "md-04-base62", "Short Link Core",
          "Every URL shortener turns a number into a short code. Build the core, with no duplicates.",
          "ALPHABET is '0-9', then 'a-z', then 'A-Z' (62 characters). Write encode(n) (number to base 62 text, 0 is '0') and decode(s) (back). Write class Shortener: add(url) returns the code for that URL (ids start at 125; adding the same URL again returns the same code) and get(code) returns the URL or None.",
          "ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'\n\ndef encode(n):\n    pass\n\ndef decode(s):\n    pass\n\nclass Shortener:\n    pass\n",
          "ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'\n\ndef encode(n):\n    if n == 0:\n        return ALPHABET[0]\n    out = ''\n    while n:\n        n, r = divmod(n, 62)\n        out = ALPHABET[r] + out\n    return out\n\ndef decode(s):\n    n = 0\n    for ch in s:\n        n = n * 62 + ALPHABET.index(ch)\n    return n\n\nclass Shortener:\n    def __init__(self):\n        self.next_id = 125\n        self.by_url = {}\n        self.by_code = {}\n\n    def add(self, url):\n        if url in self.by_url:\n            return self.by_url[url]\n        code = encode(self.next_id)\n        self.next_id += 1\n        self.by_url[url] = code\n        self.by_code[code] = url\n        return code\n\n    def get(self, code):\n        return self.by_code.get(code)\n",
          "ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'\n\ndef encode(n):\n    digits = []\n    while True:\n        digits.append(ALPHABET[n % 62])\n        n //= 62\n        if n == 0:\n            break\n    return ''.join(reversed(digits))\n\ndef decode(s):\n    total = 0\n    for c in s:\n        total = total * 62 + ALPHABET.find(c)\n    return total\n\nclass Shortener:\n    def __init__(self):\n        self.urls = []\n\n    def add(self, url):\n        if url not in self.urls:\n            self.urls.append(url)\n        return encode(125 + self.urls.index(url))\n\n    def get(self, code):\n        i = decode(code) - 125\n        return self.urls[i] if 0 <= i < len(self.urls) else None\n",
          [("Encoding", "[encode(0), encode(61), encode(62), encode(125), encode(3844)]", False),
           ("Decoding", "[decode('0'), decode('Z'), decode('10'), decode('21')]", False),
           ("Round trip", "all(decode(encode(n)) == n for n in range(0, 5000))", False),
           ("Add and get", "(lambda s: [s.add('a.com'), s.add('b.com'), s.add('a.com'), s.get('21'), s.get('22'), s.get('zz')])(Shortener())", False),
           ("Big numbers", "[encode(10 ** 9), decode(encode(10 ** 12))]", True),
           ("Separate shorteners are independent", "(lambda a, b: [a.add('x'), a.add('y'), b.add('z')])(Shortener(), Shortener())", True)],
          "Like converting to binary, but dividing by 62: collect divmod(n, 62) remainders, last remainder first.",
          "Keep two dicts, url to code and code to url. Only hand out a new id when the URL is new.",
          ["classes", "dicts", "encoding"], 50)

# =====================================================================================
# 4. GAMES
# =====================================================================================
region("mini-games", "games", "Mini Projects: Games", "Four classic games as pure logic: a Wordle scorer, Conway's Game of Life, a maze solver and hangman.", "🎮", "The Arcade Back Room",
       "Games make good tests: the rules are exact, and the edge cases are fun.")
R = "mini-games"

pymission(R, "mg-01-wordle", "Wordle Scorer",
          "Repeated letters are where everyone gets Wordle scoring wrong.",
          "Write score(guess, answer) for two 5-letter words, returning 5 characters: 'G' if the letter is right and in the right place, 'Y' if it is in the answer elsewhere AND that copy of the letter is not already used up, otherwise '-'. Exact matches (greens) are decided first and use up their letters; then yellows are handed out left to right while copies remain.",
          "def score(guess, answer):\n    pass\n",
          'def score(guess, answer):\n    result = ["-"] * 5\n    left = {}\n    for i in range(5):\n        if guess[i] == answer[i]:\n            result[i] = "G"\n        else:\n            left[answer[i]] = left.get(answer[i], 0) + 1\n    for i in range(5):\n        if result[i] == "-" and left.get(guess[i], 0) > 0:\n            result[i] = "Y"\n            left[guess[i]] -= 1\n    return "".join(result)\n',
          'from collections import Counter\n\ndef score(guess, answer):\n    out = list("-----")\n    spare = Counter(a for g, a in zip(guess, answer) if g != a)\n    for i, (g, a) in enumerate(zip(guess, answer)):\n        if g == a:\n            out[i] = "G"\n    for i, g in enumerate(guess):\n        if out[i] != "G" and spare[g]:\n            out[i] = "Y"\n            spare[g] -= 1\n    return "".join(out)\n',
          [("All green", "score('crane', 'crane')", False),
           ("No matches", "score('fuzzy', 'abide')", False),
           ("Yellows", "score('trace', 'crate')", False),
           ("Repeated letters in the guess", "score('allow', 'local')", False),
           ("A letter that appears once in the answer", "score('eerie', 'crane')", True),
           ("Green uses up the letter", "score('speed', 'abide')", True),
           ("Double letters both right", "score('hello', 'hello')", True),
           ("Double letters, one copy", "score('geese', 'delve')", True)],
          "Make two passes. First mark the greens and count the answer's letters that were NOT matched.",
          "In the second pass, give a 'Y' only while that letter's spare count is above zero, and subtract one each time.",
          ["games", "strings", "counting"], 50)

BLINK = [".....", "..#..", "..#..", "..#..", "....."]
BLOCK = ["....", ".##.", ".##.", "...."]
GLIDER = [".#...", "..#..", "###..", ".....", "....."]
pymission(R, "mg-02-life", "Game of Life",
          "A cell lives, dies or is born, depending only on its eight neighbours.",
          "A grid is a list of strings of '.' (empty) and '#' (alive). Write step(grid) returning the next generation: a living cell with 2 or 3 living neighbours survives; a dead cell with exactly 3 becomes alive; everything else is dead. The edges are walls (no wrapping). Write is_still(grid): True when step(grid) equals grid.",
          "def step(grid):\n    pass\n\ndef is_still(grid):\n    pass\n",
          'def step(grid):\n    rows, cols = len(grid), len(grid[0])\n    out = []\n    for r in range(rows):\n        line = ""\n        for c in range(cols):\n            n = 0\n            for dr in (-1, 0, 1):\n                for dc in (-1, 0, 1):\n                    if (dr or dc) and 0 <= r + dr < rows and 0 <= c + dc < cols and grid[r + dr][c + dc] == "#":\n                        n += 1\n            alive = grid[r][c] == "#"\n            line += "#" if (n == 3 or (alive and n == 2)) else "."\n        out.append(line)\n    return out\n\ndef is_still(grid):\n    return step(grid) == list(grid)\n',
          'def step(grid):\n    h, w = len(grid), len(grid[0])\n    def alive(r, c):\n        return 0 <= r < h and 0 <= c < w and grid[r][c] == "#"\n    new = []\n    for r in range(h):\n        row = []\n        for c in range(w):\n            n = sum(alive(r + a, c + b) for a in (-1, 0, 1) for b in (-1, 0, 1)) - alive(r, c)\n            row.append("#" if n == 3 or (n == 2 and alive(r, c)) else ".")\n        new.append("".join(row))\n    return new\n\ndef is_still(grid):\n    return list(grid) == step(grid)\n',
          [("A blinker flips", f"step({BLINK!r})", False),
           ("A block stays put", f"[is_still({BLOCK!r}), is_still({BLINK!r})]", False),
           ("A glider moves", f"step({GLIDER!r})", False),
           ("Empty stays empty", "step(['...', '...'])", False),
           ("Two blinker steps return home", f"step(step({BLINK!r})) == {BLINK!r}", True),
           ("A lonely cell dies", "step(['...', '.#.', '...'])", True),
           ("Corners count their neighbours", "step(['##', '#.'])", True)],
          "Count the neighbours of one cell first and test that function on its own.",
          "Loop dr and dc over -1, 0, 1 but skip (0, 0), and check the bounds before reading grid[r + dr][c + dc].",
          ["games", "grids", "simulation"], 50)

MAZE = ["S.#....", "..#.##.", "..#..#.", "....#E.", "#.....#"]
MAZE2 = ["S#E", ".#.", ".#."]
MAZE3 = ["SE"]
pymission(R, "mg-03-maze", "Maze Solver",
          "Breadth-first search finds the shortest way out. Write it from scratch.",
          "The maze is a list of strings: 'S' start, 'E' exit, '#' wall, '.' floor. You move up, down, left or right. Write solve(maze): the number of steps on a shortest path from S to E, or -1 when there is none. Write reachable(maze): how many cells (including S) can be reached from S.",
          "def solve(maze):\n    pass\n\ndef reachable(maze):\n    pass\n",
          'from collections import deque\n\ndef find(maze, ch):\n    for r, row in enumerate(maze):\n        if ch in row:\n            return (r, row.index(ch))\n\ndef bfs(maze):\n    start = find(maze, "S")\n    dist = {start: 0}\n    q = deque([start])\n    while q:\n        r, c = q.popleft()\n        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):\n            nr, nc = r + dr, c + dc\n            if 0 <= nr < len(maze) and 0 <= nc < len(maze[0]) and maze[nr][nc] != "#" and (nr, nc) not in dist:\n                dist[(nr, nc)] = dist[(r, c)] + 1\n                q.append((nr, nc))\n    return dist\n\ndef solve(maze):\n    dist = bfs(maze)\n    return dist.get(find(maze, "E"), -1)\n\ndef reachable(maze):\n    return len(bfs(maze))\n',
          'def solve(maze):\n    H, W = len(maze), len(maze[0])\n    for r in range(H):\n        for c in range(W):\n            if maze[r][c] == "S":\n                start = (r, c)\n    seen = {start}\n    frontier = [start]\n    steps = 0\n    while frontier:\n        nxt = []\n        for r, c in frontier:\n            if maze[r][c] == "E":\n                return steps\n            for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):\n                if 0 <= nr < H and 0 <= nc < W and maze[nr][nc] != "#" and (nr, nc) not in seen:\n                    seen.add((nr, nc))\n                    nxt.append((nr, nc))\n        frontier = nxt\n        steps += 1\n    return -1\n\ndef reachable(maze):\n    H, W = len(maze), len(maze[0])\n    start = next((r, c) for r in range(H) for c in range(W) if maze[r][c] == "S")\n    seen, stack = {start}, [start]\n    while stack:\n        r, c = stack.pop()\n        for nr, nc in ((r + 1, c), (r - 1, c), (r, c + 1), (r, c - 1)):\n            if 0 <= nr < H and 0 <= nc < W and maze[nr][nc] != "#" and (nr, nc) not in seen:\n                seen.add((nr, nc))\n                stack.append((nr, nc))\n    return len(seen)\n',
          [("The sample maze", f"solve({MAZE!r})", False),
           ("Walled off", f"[solve({MAZE2!r}), reachable({MAZE2!r})]", False),
           ("Start next to the exit", f"solve({MAZE3!r})", False),
           ("Reachable cells", f"reachable({MAZE!r})", False),
           ("A long corridor", "solve(['S' + '.' * 30 + 'E'])", True),
           ("A detour is needed", "solve(['S.#E', '..#.', '....'])", True)],
          "BFS: a queue of cells plus a dict from cell to distance. The first time you reach E is the shortest way.",
          "Mark cells as seen when you ADD them to the queue, not when you take them out, or the same cell is queued many times.",
          ["games", "graphs", "bfs"], 55)

pymission(R, "mg-04-hangman", "Hangman Engine",
          "No screen, no input(): just a class that holds the game and says what happened.",
          "Write class Hangman(word, max_wrong=6). guess(letter) (case-insensitive) returns 'hit' when the letter is in the word, 'miss' when it is not, and 'repeat' when the letter was guessed before (a repeat never costs anything). display() shows the word as letters and underscores separated by single spaces, like 'a _ _ l e'. status() is 'won' when every letter is found, 'lost' when wrong guesses reach max_wrong, otherwise 'playing'.",
          "class Hangman:\n    def __init__(self, word, max_wrong=6):\n        pass\n",
          "class Hangman:\n    def __init__(self, word, max_wrong=6):\n        self.word = word.lower()\n        self.max_wrong = max_wrong\n        self.tried = set()\n        self.wrong = 0\n\n    def guess(self, letter):\n        letter = letter.lower()\n        if letter in self.tried:\n            return 'repeat'\n        self.tried.add(letter)\n        if letter in self.word:\n            return 'hit'\n        self.wrong += 1\n        return 'miss'\n\n    def display(self):\n        return ' '.join(c if c in self.tried else '_' for c in self.word)\n\n    def status(self):\n        if all(c in self.tried for c in self.word):\n            return 'won'\n        if self.wrong >= self.max_wrong:\n            return 'lost'\n        return 'playing'\n",
          "class Hangman:\n    def __init__(self, word, max_wrong=6):\n        self.secret = word.lower()\n        self.limit = max_wrong\n        self.hits = []\n        self.misses = []\n\n    def guess(self, letter):\n        ch = letter.lower()\n        if ch in self.hits or ch in self.misses:\n            return 'repeat'\n        if ch in self.secret:\n            self.hits.append(ch)\n            return 'hit'\n        self.misses.append(ch)\n        return 'miss'\n\n    def display(self):\n        return ' '.join(ch if ch in self.hits else '_' for ch in self.secret)\n\n    def status(self):\n        if len(self.misses) >= self.limit:\n            return 'lost'\n        if set(self.secret) <= set(self.hits):\n            return 'won'\n        return 'playing'\n",
          [("A game in progress", "(lambda g: [g.guess(c) for c in 'aexa'] + [g.display(), g.status()])(Hangman('apple', 3))", False),
           ("Winning", "(lambda g: [g.guess(c) for c in 'cat'] + [g.display(), g.status()])(Hangman('cat'))", False),
           ("Losing", "(lambda g: [g.guess(c) for c in 'xy'] + [g.display(), g.status()])(Hangman('cat', 2))", False),
           ("Repeated misses are free", "(lambda g: [g.guess('x'), g.guess('x'), g.guess('X'), g.status()])(Hangman('cat', 2))", True),
           ("Upper case words and guesses", "(lambda g: [g.guess('r'), g.guess('E'), g.display()])(Hangman('REED'))", True),
           ("Won beats lost on the last letter", "(lambda g: [g.guess(c) for c in 'xyz'] + [g.status()])(Hangman('ab', 3))", True)],
          "Keep a set of letters tried and a counter of wrong guesses.",
          "display() joins letters with spaces: ' '.join(c if c in tried else '_' for c in word). status() checks 'won' first.",
          ["games", "classes", "state"], 50)

# =====================================================================================
# 5. INTERVIEW-GRADE BUILDS
# =====================================================================================
region("mini-build", "gym", "Mini Projects: Build It Yourself", "Four things interviewers ask you to build: an LRU cache, an autocomplete trie, a key-value store with expiry and an event scheduler.", "🏗", "The Whiteboard Annex",
       "Not one function: a small data structure with several methods that must work together.")
R = "mini-build"

pymission(R, "mb-01-lru", "LRU Cache",
          "A cache that forgets the thing you used longest ago.",
          "Write class LRUCache(capacity) with get(key) (the value, or -1 if missing; reading makes the key most recently used) and put(key, value) (insert or update; the key becomes most recently used; if the cache is over capacity, drop the least recently used key). get and put should take constant time on average.",
          "class LRUCache:\n    def __init__(self, capacity):\n        pass\n",
          "from collections import OrderedDict\n\nclass LRUCache:\n    def __init__(self, capacity):\n        self.cap = capacity\n        self.data = OrderedDict()\n\n    def get(self, key):\n        if key not in self.data:\n            return -1\n        self.data.move_to_end(key)\n        return self.data[key]\n\n    def put(self, key, value):\n        if key in self.data:\n            self.data.move_to_end(key)\n        self.data[key] = value\n        if len(self.data) > self.cap:\n            self.data.popitem(last=False)\n",
          "class LRUCache:\n    def __init__(self, capacity):\n        self.cap = capacity\n        self.d = {}\n\n    def get(self, key):\n        if key not in self.d:\n            return -1\n        v = self.d.pop(key)\n        self.d[key] = v\n        return v\n\n    def put(self, key, value):\n        if key in self.d:\n            self.d.pop(key)\n        elif len(self.d) >= self.cap:\n            del self.d[next(iter(self.d))]\n        self.d[key] = value\n",
          [("The classic sequence", "(lambda c: [c.put(1, 1), c.put(2, 2), c.get(1), c.put(3, 3), c.get(2), c.put(4, 4), c.get(1), c.get(3), c.get(4)])(LRUCache(2))", False),
           ("Missing keys", "LRUCache(1).get('x')", False),
           ("Updating a key refreshes it", "(lambda c: [c.put('a', 1), c.put('b', 2), c.put('a', 10), c.put('c', 3), c.get('a'), c.get('b'), c.get('c')])(LRUCache(2))", True),
           ("Capacity one", "(lambda c: [c.put(1, 'x'), c.put(2, 'y'), c.get(1), c.get(2)])(LRUCache(1))", True),
           ("Reading protects a key", "(lambda c: [c.put(1, 1), c.put(2, 2), c.put(3, 3), c.get(1), c.put(4, 4), c.get(1), c.get(2), c.get(3), c.get(4)])(LRUCache(3))", True)],
          "Python dicts remember insertion order. OrderedDict also has move_to_end and popitem(last=False).",
          "Treat the END of the order as most recent. On get and on update, move the key to the end. When you are over capacity, remove from the front.",
          ["design", "hash-map", "cache"], 55)

pymission(R, "mb-02-trie", "Autocomplete Trie",
          "Type 'ca' and see 'car', 'cart', 'cat'. A trie is the structure behind that.",
          "Write class Trie with insert(word), contains(word) (whole word present), starts_with(prefix) (True if any inserted word begins with prefix), and autocomplete(prefix, limit) (up to limit inserted words that start with prefix, in alphabetical order). The empty prefix matches every word.",
          "class Trie:\n    def __init__(self):\n        pass\n",
          "class Trie:\n    def __init__(self):\n        self.root = {}\n\n    def insert(self, word):\n        node = self.root\n        for ch in word:\n            node = node.setdefault(ch, {})\n        node['$'] = True\n\n    def _find(self, prefix):\n        node = self.root\n        for ch in prefix:\n            if ch not in node:\n                return None\n            node = node[ch]\n        return node\n\n    def contains(self, word):\n        node = self._find(word)\n        return bool(node and '$' in node)\n\n    def starts_with(self, prefix):\n        return self._find(prefix) is not None\n\n    def autocomplete(self, prefix, limit):\n        node = self._find(prefix)\n        out = []\n        def walk(n, path):\n            if len(out) >= limit:\n                return\n            if '$' in n:\n                out.append(path)\n            for ch in sorted(k for k in n if k != '$'):\n                walk(n[ch], path + ch)\n        if node is not None:\n            walk(node, prefix)\n        return out[:limit]\n",
          "class Trie:\n    def __init__(self):\n        self.words = set()\n\n    def insert(self, word):\n        self.words.add(word)\n\n    def contains(self, word):\n        return word in self.words\n\n    def starts_with(self, prefix):\n        return any(w.startswith(prefix) for w in self.words)\n\n    def autocomplete(self, prefix, limit):\n        return sorted(w for w in self.words if w.startswith(prefix))[:limit]\n",
          [("Whole words and prefixes", "(lambda t: [t.insert(w) for w in ('car', 'cart', 'cat')] and [t.contains('car'), t.contains('ca'), t.starts_with('ca'), t.starts_with('d')])(Trie())", False),
           ("Autocomplete", "(lambda t: [t.insert(w) for w in ('cart', 'cat', 'car', 'dog')] and t.autocomplete('ca', 2))(Trie())", False),
           ("No matches", "(lambda t: [t.insert('dog')] and t.autocomplete('x', 5))(Trie())", False),
           ("Empty prefix", "(lambda t: [t.insert(w) for w in ('b', 'a', 'c')] and t.autocomplete('', 10))(Trie())", True),
           ("A word that is also a prefix", "(lambda t: [t.insert(w) for w in ('car', 'carpet')] and [t.autocomplete('car', 5), t.contains('carp')])(Trie())", True),
           ("Inserting twice is harmless", "(lambda t: [t.insert('a'), t.insert('a')] and t.autocomplete('', 5))(Trie())", True)],
          "A trie node can be a dict from a letter to the next node. Mark where a word ends, for example with a '$' key.",
          "For autocomplete, walk down to the prefix node, then do a depth-first walk visiting the children in sorted order and collect the nodes marked as word ends.",
          ["design", "trie", "recursion"], 55)

pymission(R, "mb-03-kvttl", "Key-Value Store with Expiry",
          "Redis in miniature: values that disappear after a time-to-live. The clock is passed in, so tests are fast.",
          "Write class KV with set(key, value, now, ttl=None) (ttl is seconds; with no ttl the key never expires), get(key, now) (the value, or None if missing or expired; a key set at time t with ttl T is gone at time t + T and later), delete(key) (returns True if it existed), and count(now) (the number of live keys).",
          "class KV:\n    def __init__(self):\n        pass\n",
          "class KV:\n    def __init__(self):\n        self.data = {}\n\n    def set(self, key, value, now, ttl=None):\n        self.data[key] = (value, None if ttl is None else now + ttl)\n\n    def _live(self, key, now):\n        item = self.data.get(key)\n        if item is None:\n            return None\n        if item[1] is not None and now >= item[1]:\n            del self.data[key]\n            return None\n        return item\n\n    def get(self, key, now):\n        item = self._live(key, now)\n        return None if item is None else item[0]\n\n    def delete(self, key):\n        return self.data.pop(key, None) is not None\n\n    def count(self, now):\n        return sum(1 for k in list(self.data) if self._live(k, now) is not None)\n",
          "class KV:\n    def __init__(self):\n        self.values = {}\n        self.expires = {}\n\n    def set(self, key, value, now, ttl=None):\n        self.values[key] = value\n        if ttl is None:\n            self.expires.pop(key, None)\n        else:\n            self.expires[key] = now + ttl\n\n    def alive(self, key, now):\n        return key in self.values and (key not in self.expires or now < self.expires[key])\n\n    def get(self, key, now):\n        return self.values[key] if self.alive(key, now) else None\n\n    def delete(self, key):\n        existed = key in self.values\n        self.values.pop(key, None)\n        self.expires.pop(key, None)\n        return existed\n\n    def count(self, now):\n        return sum(self.alive(k, now) for k in self.values)\n",
          [("Set and get", "(lambda s: [s.set('a', 1, 0), s.get('a', 5), s.get('b', 5)])(KV())", False),
           ("Expiry", "(lambda s: [s.set('a', 1, 10, ttl=5), s.get('a', 14), s.get('a', 15), s.get('a', 99)])(KV())", False),
           ("Counting live keys", "(lambda s: [s.set('a', 1, 0, ttl=10), s.set('b', 2, 0), s.set('c', 3, 0, ttl=3), s.count(1), s.count(5), s.count(10)])(KV())", False),
           ("Delete", "(lambda s: [s.set('a', 1, 0), s.delete('a'), s.delete('a'), s.get('a', 0)])(KV())", True),
           ("Overwriting resets the ttl", "(lambda s: [s.set('a', 1, 0, ttl=5), s.set('a', 2, 4, ttl=5), s.get('a', 6), s.get('a', 9)])(KV())", True),
           ("Overwriting without ttl makes it permanent", "(lambda s: [s.set('a', 1, 0, ttl=5), s.set('a', 2, 1), s.get('a', 100)])(KV())", True)],
          "Store (value, expires_at) for each key, with expires_at = None for never.",
          "Write one helper that decides if a key is alive at time now (missing, or now >= expires_at means gone) and use it in get and count.",
          ["design", "hash-map", "time"], 55)

pymission(R, "mb-04-scheduler", "Event Scheduler",
          "A queue where the next thing to happen is always at the front. Heaps were made for this.",
          "Write class Scheduler with add(time, name), run_until(t) (remove and return the names of all events with time <= t, in time order; events with the same time come out in the order they were added) and pending() (how many events are waiting). Use heapq.",
          "import heapq\n\nclass Scheduler:\n    def __init__(self):\n        pass\n",
          "import heapq\n\nclass Scheduler:\n    def __init__(self):\n        self.heap = []\n        self.n = 0\n\n    def add(self, time, name):\n        heapq.heappush(self.heap, (time, self.n, name))\n        self.n += 1\n\n    def run_until(self, t):\n        out = []\n        while self.heap and self.heap[0][0] <= t:\n            out.append(heapq.heappop(self.heap)[2])\n        return out\n\n    def pending(self):\n        return len(self.heap)\n",
          "import heapq\n\nclass Scheduler:\n    def __init__(self):\n        self.items = []\n        self.counter = 0\n\n    def add(self, time, name):\n        self.counter += 1\n        heapq.heappush(self.items, [time, self.counter, name])\n\n    def run_until(self, t):\n        done = []\n        while len(self.items) > 0 and self.items[0][0] <= t:\n            time, _, name = heapq.heappop(self.items)\n            done.append(name)\n        return done\n\n    def pending(self):\n        return len(self.items)\n",
          [("Events come out in time order", "(lambda s: [s.add(5, 'c'), s.add(1, 'a'), s.add(3, 'b'), s.run_until(4), s.pending(), s.run_until(10), s.pending()])(Scheduler())", False),
           ("Ties keep the order they were added", "(lambda s: [s.add(2, 'x'), s.add(2, 'y'), s.add(2, 'z'), s.run_until(2)])(Scheduler())", False),
           ("Nothing is due yet", "(lambda s: [s.add(9, 'late'), s.run_until(1), s.pending()])(Scheduler())", False),
           ("Can add after running", "(lambda s: [s.add(1, 'a'), s.run_until(1), s.add(2, 'b'), s.run_until(5)])(Scheduler())", True),
           ("Empty scheduler", "(lambda s: [s.run_until(100), s.pending()])(Scheduler())", True)],
          "heapq.heappush(heap, (time, ...)) keeps the smallest tuple at heap[0].",
          "Ties in time would compare the next tuple item. Put a counter second, (time, counter, name), so earlier additions win and names are never compared.",
          ["design", "heap", "scheduling"], 55)

# =====================================================================================
# 6. SQL
# =====================================================================================
region("mini-sql", "sql", "Mini Projects: SQL Reports", "Three real reports: customer spend, a ranked leaderboard and a signup funnel.", "📊", "The Report Room",
       "Managers ask for numbers. You answer with one query.")
R = "mini-sql"
SQLGATE = ["sqa-04-cte"]


def sqlmission(slug, title, story, goal, setup, starter, solution, alt, cols, expect_ordered, extra_setup, source_pattern, source_label, h1, h2, xp=50, requires=None):
    def q(sql, extra=""):
        con = sqlite3.connect(":memory:")
        con.executescript(setup + extra)
        cur = con.execute(sql)
        rows = [[round(v, 4) if isinstance(v, float) else v for v in r] for r in cur.fetchall()]
        return rows
    exp = q(solution)
    assert q(alt) == exp, f"{slug}: alt differs"
    hid_setup = setup + "\n" + extra_setup
    exp_h = q(solution, "\n" + extra_setup)
    assert q(alt, "\n" + extra_setup) == exp_h, f"{slug}: alt differs on hidden data"
    assert exp != exp_h, f"{slug}: hidden data should change the answer"
    tests = [dict(kind="rows", label="Returns the right rows", expect=exp, ordered=expect_ordered, cols=cols),
             dict(kind="source", label=source_label, pattern=source_pattern),
             dict(kind="rows", label="Hidden check on other data", hidden=True, setup=hid_setup, expect=exp_h, ordered=expect_ordered)]
    return base(R, slug, title, story, goal, "sql", starter, solution, tests, h1, h2, solution, ["sql", "reporting"], xp, requires or SQLGATE, alt, setup=setup)


BAKERY = """CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, city TEXT);
INSERT INTO customers VALUES (1,'Asha','Hyderabad'),(2,'Ravi','Guntur'),(3,'Meena','Hyderabad'),(4,'Kiran','Tirupati'),(5,'Divya','Guntur');
CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT, price REAL);
INSERT INTO products VALUES (1,'Bread',40.0),(2,'Cake',450.0),(3,'Bun',15.0),(4,'Cookies',120.0);
CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INTEGER, product_id INTEGER, qty INTEGER, status TEXT);
INSERT INTO orders VALUES (1,1,1,2,'delivered'),(2,1,2,1,'delivered'),(3,2,3,10,'delivered'),(4,2,4,2,'cancelled'),(5,3,1,1,'pending'),(6,3,4,3,'delivered'),(7,1,3,4,'delivered'),(8,5,2,1,'cancelled');"""
sqlmission("msq-01-shopreport", "Customer Spend Report",
           "The owner wants to see every customer, including the ones who bought nothing, with what they actually received.",
           "For every customer show name, orders (how many DELIVERED orders) and spent (sum of qty * price over delivered orders, 0 if none). Most spent first, ties by name. Customers with no delivered orders must still appear.",
           BAKERY, "SELECT ;",
           "SELECT c.name, COUNT(o.id) AS orders, COALESCE(SUM(o.qty * p.price), 0) AS spent\nFROM customers c\nLEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'delivered'\nLEFT JOIN products p ON p.id = o.product_id\nGROUP BY c.id\nORDER BY spent DESC, c.name;",
           "WITH delivered AS (\n  SELECT o.customer_id, o.id, o.qty * p.price AS amount\n  FROM orders o JOIN products p ON p.id = o.product_id\n  WHERE o.status = 'delivered'\n)\nSELECT c.name, COUNT(d.id) AS orders, COALESCE(SUM(d.amount), 0) AS spent\nFROM customers c LEFT JOIN delivered d ON d.customer_id = c.id\nGROUP BY c.id, c.name\nORDER BY spent DESC, c.name;",
           ["name", "orders", "spent"], True,
           "INSERT INTO customers VALUES (6,'Zoya','Guntur'),(7,'Bhavya','Tirupati'); INSERT INTO orders VALUES (9,6,2,2,'delivered'),(10,7,1,5,'cancelled'),(11,4,3,2,'delivered');",
           r"LEFT\s+JOIN", "Uses LEFT JOIN",
           "A customer with no delivered orders vanishes with a plain JOIN. Which join keeps them?",
           "Put the status test in the ON clause of the LEFT JOIN, not in WHERE, otherwise the customers without orders are filtered out again.")

SCORES = """CREATE TABLE scores (id INTEGER PRIMARY KEY, player TEXT, game TEXT, points INTEGER);
INSERT INTO scores VALUES (1,'Asha','quiz',40),(2,'Asha','maze',30),(3,'Ravi','quiz',50),(4,'Ravi','maze',20),(5,'Meena','quiz',35),(6,'Meena','maze',25),(7,'Kiran','quiz',90),(8,'Divya','maze',10),(9,'Divya','quiz',15);"""
sqlmission("msq-02-leaderboard", "Leaderboard with Ties",
           "Two players on 70 points should both be rank 1. A plain row number would put one of them second.",
           "Show player, total (sum of points) and rank, where players with the same total share a rank and the next rank is skipped (1, 2, 2, 4). Order by rank, then player.",
           SCORES, "SELECT ;",
           "SELECT player, total, RANK() OVER (ORDER BY total DESC) AS rank\nFROM (SELECT player, SUM(points) AS total FROM scores GROUP BY player)\nORDER BY rank, player;",
           "WITH totals AS (\n  SELECT player, SUM(points) AS total FROM scores GROUP BY player\n)\nSELECT t.player, t.total,\n       1 + (SELECT COUNT(*) FROM totals u WHERE u.total > t.total) AS rank\nFROM totals t\nORDER BY rank, t.player;",
           ["player", "total", "rank"], True,
           "INSERT INTO scores VALUES (10,'Zoya','quiz',70),(11,'Bhavya','maze',60),(12,'Bhavya','quiz',10),(13,'Kiran','maze',5);",
           r"RANK\s*\(|COUNT\s*\(\s*\*\s*\)", "Counts better players or uses RANK",
           "Sum the points per player first (GROUP BY), then rank those totals.",
           "RANK() OVER (ORDER BY total DESC) gives ties the same number and skips the next one. DENSE_RANK would not skip.",
           requires=["sqa-07-partition"])

FUN = """CREATE TABLE steps (step TEXT PRIMARY KEY, pos INTEGER);
INSERT INTO steps VALUES ('signup',1),('verify',2),('first_order',3),('repeat_order',4);
CREATE TABLE events (id INTEGER PRIMARY KEY, user_id INTEGER, step TEXT, ts TEXT);
INSERT INTO events VALUES (1,1,'signup','2026-03-01'),(2,2,'signup','2026-03-01'),(3,3,'signup','2026-03-02'),(4,4,'signup','2026-03-02'),(5,5,'signup','2026-03-03'),(6,6,'signup','2026-03-03'),
(7,1,'verify','2026-03-01'),(8,2,'verify','2026-03-02'),(9,3,'verify','2026-03-02'),(10,4,'verify','2026-03-03'),(11,5,'verify','2026-03-03'),
(12,1,'first_order','2026-03-02'),(13,2,'first_order','2026-03-04'),(14,3,'first_order','2026-03-05'),
(15,1,'repeat_order','2026-03-09'),(16,1,'repeat_order','2026-03-12'),(17,3,'repeat_order','2026-03-10');"""
sqlmission("msq-03-funnel", "Signup Funnel",
           "Of everyone who signed up, how many verified, ordered once and came back? Where do we lose people?",
           "Show step, users (DISTINCT users who reached the step) and pct (users as a percent of the signup users, rounded to 1 decimal). One row for every step in the steps table, in funnel order (its pos), even if nobody reached it.",
           FUN, "SELECT ;",
           "SELECT s.step,\n       COUNT(DISTINCT e.user_id) AS users,\n       ROUND(100.0 * COUNT(DISTINCT e.user_id) / (SELECT COUNT(DISTINCT user_id) FROM events WHERE step = 'signup'), 1) AS pct\nFROM steps s LEFT JOIN events e ON e.step = s.step\nGROUP BY s.step, s.pos\nORDER BY s.pos;",
           "WITH base AS (SELECT COUNT(DISTINCT user_id) AS n FROM events WHERE step = 'signup'),\nreached AS (SELECT step, COUNT(DISTINCT user_id) AS users FROM events GROUP BY step)\nSELECT s.step, COALESCE(r.users, 0) AS users,\n       ROUND(100.0 * COALESCE(r.users, 0) / base.n, 1) AS pct\nFROM steps s LEFT JOIN reached r ON r.step = s.step, base\nORDER BY s.pos;",
           ["step", "users", "pct"], True,
           "INSERT INTO steps VALUES ('review',5); INSERT INTO events VALUES (18,7,'signup','2026-03-04'),(19,7,'verify','2026-03-04'),(20,2,'repeat_order','2026-03-11');",
           r"DISTINCT", "Counts DISTINCT users",
           "One user can appear on a step more than once (see repeat_order). COUNT(DISTINCT user_id) counts each user once.",
           "Compute the signup total in a subquery or CTE and divide by it. Use 100.0 (not 100) so the division is not whole-number division.", 55)

# =====================================================================================
# 7. GIT
# =====================================================================================
region("mini-git", "git", "Mini Projects: Git in Practice", "Three team situations: a real merge conflict across files, hunting a bad commit, and cutting a patch release.", "🔧", "The Release Dock",
       "Real git work is rarely one command. These are short scenarios you will meet on a team.")
R = "mini-git"


def gitmission(slug, title, story, goal, starter, tests, solution_cmds, h1, h2, xp=55, requires=None):
    return base(R, slug, title, story, goal, "terminal", starter, {"commands": solution_cmds}, tests,
                h1, h2, "Run:\n" + "\n".join(solution_cmds), ["git", "teamwork"], xp, requires or ["gtw-01-topic"], None, tool="git")


def G(check, label, **kw):
    d = dict(kind="git", check=check, label=label)
    d.update(kw)
    return d


gitmission("mgit-01-conflict", "Merge Two Teams' Work",
           "Asha changed the port. Ravi, on a branch, changed the port too and added a log line. Now both must live in main.",
           "Merge feature/logging into main. The merge will conflict in config.ini. Keep port = 9000 (Ravi's) AND keep both Asha's line retries = 3 and Ravi's line log = on. Remove every conflict marker and finish the merge commit.",
           {"cwd": "/home/oncall/repo", "files": {}, "git": {"root": "/home/oncall/repo", "commits": [
               {"msg": "base config", "files": {"config.ini": "port = 8000\n", "README.md": "svc\n"}, "author": "Asha"},
               {"msg": "retries and port", "files": {"config.ini": "port = 8080\nretries = 3\n"}, "author": "Asha"}],
               "branches": [{"name": "feature/logging", "from": "main~1", "commits": [
                   {"msg": "turn logging on", "files": {"config.ini": "port = 9000\nlog = on\n"}, "author": "Ravi"},
                   {"msg": "notes", "files": {"NOTES.md": "logging added\n"}, "author": "Ravi"}]}]}},
           [G("merged", "feature/logging is merged", branch="feature/logging"),
            G("no-conflict", "No conflict markers remain"),
            G("file", "port = 9000 kept", path="config.ini", text="port = 9000"),
            G("file", "retries = 3 kept", path="config.ini", text="retries = 3"),
            G("file", "log = on kept", path="config.ini", text="log = on"),
            G("file-not", "Old port is gone", path="config.ini", text="8080"),
            G("in-head", "NOTES.md came across", path="NOTES.md"),
            G("merging", "The merge is finished", value=False),
            G("parents", "A real merge commit", n=2)],
           ["git merge feature/logging", "echo 'port = 9000' > config.ini", "echo 'retries = 3' >> config.ini", "echo 'log = on' >> config.ini", "git add config.ini", "git commit -m \"merge feature/logging\""],
           "Run git merge feature/logging, then open config.ini and read between <<<<<<< and >>>>>>>.",
           "Write the final file by hand with all three lines, git add config.ini, then git commit. git status shows what is left.")

gitmission("mgit-02-bad-commit", "Hunt the Bad Commit",
           "The app broke sometime this week. One commit switched debug mode on. The messages do not tell you which, so read the changes.",
           "Find the commit that adds debug.cfg with debug = on and undo just that commit with git revert, keeping every other change. A revert commit must exist, debug.cfg must be gone, and notes.txt, cache.py and api.py must still be there.",
           {"cwd": "/home/oncall/repo", "files": {}, "git": {"root": "/home/oncall/repo", "commits": [
               {"msg": "start service", "files": {"api.py": "def get():\n    return 1\n"}, "author": "Asha"},
               {"msg": "add notes", "files": {"notes.txt": "v1\n"}, "author": "Ravi"},
               {"msg": "tidy settings", "files": {"debug.cfg": "debug = on\n"}, "author": "Kiran"},
               {"msg": "add cache", "files": {"cache.py": "CACHE = {}\n"}, "author": "Meena"},
               {"msg": "update notes", "files": {"notes.txt": "v2\n"}, "author": "Ravi"}]}},
           [G("not-in-head", "debug.cfg is gone", path="debug.cfg"),
            G("in-head", "cache.py is still there", path="cache.py"),
            G("in-head", "api.py is still there", path="api.py"),
            G("file-at-head", "notes.txt keeps v2", path="notes.txt", text="v2"),
            G("commit-msg", "A revert commit exists", value="Revert"),
            G("commits", "History was kept, not rewritten", min=6),
            G("clean", "Nothing left uncommitted")],
           ["git log --stat", "git revert HEAD~2 --no-edit"],
           "git log --stat lists the files each commit touched. Which commit added debug.cfg?",
           "Counting back from HEAD: HEAD is the newest. git revert HEAD~2 --no-edit undoes the third newest commit with a new commit. Check the answer with git log first.",
           requires=["git-16-revert"])

gitmission("mgit-03-patch-release", "Cut a Patch Release",
           "v1.0 is live. A hotfix branch fixes a crash. Ship it as v1.0.1 without dragging in the unfinished work on main.",
           "Create the branch release/1.0.1 from the v1.0 tag, merge hotfix/crash into it, and tag the result v1.0.1. The unfinished work (wip.py) must NOT be on the release branch. Stay on release/1.0.1.",
           {"cwd": "/home/oncall/repo", "files": {}, "git": {"root": "/home/oncall/repo", "commits": [
               {"msg": "version 1.0", "files": {"app.py": "run()\n", "VERSION": "1.0\n"}, "author": "Asha"},
               {"msg": "start new feature", "files": {"wip.py": "# unfinished\n"}, "author": "Ravi"}],
               "tags": {"v1.0": "main~1"},
               "branches": [{"name": "hotfix/crash", "from": "main~1", "commits": [
                   {"msg": "fix crash on empty input", "files": {"app.py": "run(safe=True)\n"}, "author": "Meena"}]}]}},
           [G("branch-is", "You are on release/1.0.1", value="release/1.0.1"),
            G("merged", "The hotfix is in", branch="hotfix/crash"),
            G("file-at-head", "The fix is in app.py", path="app.py", text="safe=True"),
            G("not-in-head", "wip.py is NOT on the release", path="wip.py"),
            G("tag", "Tag v1.0.1 exists", name="v1.0.1"),
            G("head-is", "v1.0.1 points at the release", rev="v1.0.1"),
            G("clean", "Nothing left uncommitted")],
           ["git switch -c release/1.0.1 v1.0", "git merge hotfix/crash", "git tag v1.0.1"],
           "A branch can start from a tag: git switch -c NAME TAG.",
           "Merge the hotfix into your new branch, then tag. Because the hotfix branched from v1.0 the merge is simple.", 55,
           requires=["gtw-05-release"])

# =====================================================================================
# 8. CLI
# =====================================================================================
region("mini-cli", "shell", "Mini Projects: Command Line", "Two scripts you would really run: a safe cleanup and a disk-usage report.", "🖥", "The Ops Terminal",
       "Short bash scripts with a dry-run mode and clean output.")
R = "mini-cli"


def shmission(slug, title, story, goal, files, tests, solution, alt, h1, h2, xp=50, requires=None):
    return base(R, slug, title, story, goal, "shell", "# write your script here\n", solution, tests, h1, h2, solution, ["shell", "automation"], xp,
                requires or ["cp-01-count"], alt, lang="bash", files=files)


CLEAN_FILES = {"a.tmp": "x", "b.bak": "yy", "keep.txt": "important", "c.tmp": "z", "notes.md": "n"}
shmission("mcli-01-cleanup", "Safe Cleanup Script",
          "Disk is filling up with leftover .tmp and .bak files. Remove them, but let people see what will happen first.",
          "Write a script that deletes every *.tmp and *.bak file in the current folder. For each one, in alphabetical order, print 'removed NAME', then 'N files removed'. With the argument -n (dry run) delete nothing: print 'would remove NAME' for each, then 'N files would be removed'. After that, in both modes, print 'keep NAME' for every file that is still there, alphabetically.",
          CLEAN_FILES,
          [dict(label="real run", kind="sh-out", expect="removed a.tmp\nremoved b.bak\nremoved c.tmp\n3 files removed\nkeep keep.txt\nkeep notes.md\n"),
           dict(label="dry run changes nothing", kind="sh-out", args=["-n"], expect="would remove a.tmp\nwould remove b.bak\nwould remove c.tmp\n3 files would be removed\nkeep a.tmp\nkeep b.bak\nkeep c.tmp\nkeep keep.txt\nkeep notes.md\n"),
           dict(label="more files, real run", kind="sh-out", files={"d.bak": "1", "zz.txt": "z"}, expect="removed a.tmp\nremoved b.bak\nremoved c.tmp\nremoved d.bak\n4 files removed\nkeep keep.txt\nkeep notes.md\nkeep zz.txt\n", hidden=True),
           dict(label="more files, dry run", kind="sh-out", args=["-n"], files={"e.tmp": "1"}, expect="would remove a.tmp\nwould remove b.bak\nwould remove c.tmp\nwould remove e.tmp\n4 files would be removed\nkeep a.tmp\nkeep b.bak\nkeep c.tmp\nkeep e.tmp\nkeep keep.txt\nkeep notes.md\n", hidden=True)],
          "dry=0\n[ \"$1\" = \"-n\" ] && dry=1\nn=0\nfor f in *; do\n  case \"$f\" in\n    *.tmp|*.bak)\n      n=$((n + 1))\n      if [ $dry -eq 1 ]; then\n        echo \"would remove $f\"\n      else\n        rm \"$f\"\n        echo \"removed $f\"\n      fi\n      ;;\n  esac\ndone\nif [ $dry -eq 1 ]; then\n  echo \"$n files would be removed\"\nelse\n  echo \"$n files removed\"\nfi\nfor f in *; do\n  echo \"keep $f\"\ndone\n",
          None,
          "Loop over everything with for f in * and use case \"$f\" in *.tmp|*.bak) ... esac so the names come out in alphabetical order.",
          "Count with n=$((n + 1)). Read the flag from $1. In dry-run mode the files still exist, so the final keep loop lists them too.")

DU_FILES = {"app.log": "x" * 120, "db.dump": "y" * 900, "notes.txt": "z" * 15, "img.png": "w" * 450, "tiny": "q"}
shmission("mcli-02-diskusage", "Disk Usage Report",
          "Who is eating the disk? Print the biggest files first.",
          "Write a script that prints the 3 largest files in the current folder as 'BYTES NAME' (largest first, ties by name), then a line 'total BYTES' adding up ALL the files. Use wc -c to get sizes.",
          DU_FILES,
          [dict(label="top three and total", kind="sh-out", expect="900 db.dump\n450 img.png\n120 app.log\ntotal 1486\n"),
           dict(label="a new biggest file", kind="sh-out", files={"huge": "h" * 2000}, expect="2000 huge\n900 db.dump\n450 img.png\ntotal 3486\n", hidden=True),
           dict(label="ties are sorted by name", kind="sh-out", files={"aa": "x" * 450}, expect="900 db.dump\n450 aa\n450 img.png\ntotal 1936\n", hidden=True),
           dict(label="small files do not reach the top", kind="sh-out", files={"b1": "12", "b2": "123"}, expect="900 db.dump\n450 img.png\n120 app.log\ntotal 1491\n", hidden=True)],
          "total=0\nfor f in *; do\n  [ -f \"$f\" ] || continue\n  s=$(wc -c < \"$f\")\n  total=$((total + s))\n  echo \"$s $f\"\ndone | sort -k1,1nr -k2,2 | head -3\nfor f in *; do\n  [ -f \"$f\" ] || continue\n  total=$((total + $(wc -c < \"$f\")))\ndone\necho \"total $total\"\n",
          None,
          "wc -c < file prints just the number of bytes. Make 'size name' lines in a loop and pipe them to sort.",
          "sort -k1,1nr -k2,2 sorts by the first field numerically and descending, then by name. head -3 keeps three. A pipe may run in a subshell, so add up the total in a separate loop.")

# =====================================================================================
# write everything
# =====================================================================================
CLASS_GATED = {"ms-06-ratelimit", "md-04-base62", "mg-04-hangman", "mb-01-lru", "mb-02-trie", "mb-03-kvttl", "mb-04-scheduler"}


def main():
    for rid in OUT:
        for m in OUT[rid]:
            if m["id"] in CLASS_GATED:
                m["requires"] = ["ob-boss"]
    # clean old output
    for rid in OUT:
        d = os.path.join(MISSIONS, rid)
        if os.path.isdir(d):
            shutil.rmtree(d)
        os.makedirs(d)
        for m in OUT[rid]:
            with open(os.path.join(d, m["id"] + ".json"), "w") as f:
                json.dump(m, f, indent=2, ensure_ascii=False)
                f.write("\n")
    rp = os.path.join(MISSIONS, "regions.json")
    data = json.load(open(rp))
    keep = [r for r in data["regions"] if not r["id"].startswith("mini-")]
    data["regions"] = keep + REGIONS
    with open(rp, "w") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print("wrote", sum(len(v) for v in OUT.values()), "missions in", len(OUT), "regions")


if __name__ == "__main__":
    main()
