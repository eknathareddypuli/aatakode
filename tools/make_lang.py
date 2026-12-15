#!/usr/bin/env python3
"""v15 language improvements: shell text tools (awk, find), advanced Python, more Rust, Go concurrency.
Expected values are COMPUTED by running the reference solutions (shell sim via node, Python via exec, Rust/Go via node).
Run: python3 tools/make_lang.py"""
import json, os, shutil, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make_mini as mm
mm.OUT.clear(); mm.REGIONS.clear()
ROOT = mm.ROOT; MISSIONS = mm.MISSIONS
def node(script, payload):
    r = subprocess.run(["node", os.path.join(ROOT, "tools", script)], input=json.dumps(payload), capture_output=True, text=True, cwd=ROOT)
    if r.returncode: raise SystemExit(script + " failed: " + r.stderr[:500])
    return json.loads(r.stdout)
def region(rid, track, title, blurb, icon, place, story, extra=False):
    mm.region(rid, track, title, blurb, icon, place, story)
    if extra: mm.REGIONS[-1]["extra"] = True
    mm.R = rid

# ---------------------------------------------------------------- shell: awk and find
def sh(slug, title, story, goal, files, tests, solution, alt, h1, h2, xp=45, requires=None):
    built = []
    for t in tests:
        f = dict(files); f.update(t.get("files", {}))
        r = node("shrun.js", dict(script=solution, files=f, args=t.get("args", [])))
        assert not r["err"] and r["code"] == 0, (slug, t["label"], r)
        if alt:
            r2 = node("shrun.js", dict(script=alt, files=f, args=t.get("args", [])))
            assert r2["out"] == r["out"], (slug, "alt differs", t["label"], r2, r)
        d = dict(t); d["kind"] = "sh-out"; d["expect"] = r["out"]; built.append(d)
    return mm.shmission(slug, title, story, goal, files, built, solution, alt, h1, h2, xp, requires or ["cp-01-count"])

region("sh-text", "shell", "Text Power Tools", "awk for columns and sums, find for files.", "🧰", "The Text Mill", "Real servers hide their answers in text files. awk and find dig them out.")
LOG = "10.0.0.1 alice 512\n10.0.0.2 bob 2048\n10.0.0.1 alice 128\n10.0.0.3 carol 4096\n10.0.0.2 bob 64\n"
sh("sx-01-column", "Pick a Column", "An access log has an address, a user and the bytes sent.", "Print only the user (second column) of every line of access.log.", {"access.log": LOG},
   [dict(label="five lines"), dict(label="another file", files={"access.log": "1.1.1.1 zed 1\n2.2.2.2 amy 2\n"}, hidden=True)],
   "awk '{print $2}' access.log\n", "cut -d' ' -f2 access.log\n", "awk splits each line on spaces: $1 is the first column, $2 the second.", "awk '{print $2}' file prints the second column of every line.", 30)
sh("sx-02-sum", "Add Up a Column", "How many bytes did the server send in total?", "Print the sum of the third column of access.log, and nothing else.", {"access.log": LOG},
   [dict(label="total bytes"), dict(label="empty log prints 0", files={"access.log": ""}, hidden=True), dict(label="one line", files={"access.log": "9.9.9.9 x 7\n"}, hidden=True)],
   "awk '{s += $3} END {print s + 0}' access.log\n", "t=0\nwhile read ip user n; do\n  t=$((t + n))\ndone < access.log\necho $t\n", "Keep a running total in a variable, then print it in an END block.", "The + 0 makes an empty file print 0 instead of a blank line.", 40, ["sx-01-column"])
CSV = "name,team,score\nAsha,red,72\nRavi,blue,55\nMeena,red,91\nKiran,blue,60\nDev,green,38\n"
sh("sx-03-filter", "Filter Rows", "Who passed? The pass mark is 60.", "From scores.csv (it has a header row), print the names of everyone with a score of 60 or more, in file order.", {"scores.csv": CSV},
   [dict(label="the class"), dict(label="nobody passes", files={"scores.csv": "name,team,score\nA,x,1\n"}, hidden=True), dict(label="exactly 60 passes", files={"scores.csv": "name,team,score\nA,x,60\nB,x,59\n"}, hidden=True)],
   "awk -F, 'NR > 1 && $3 >= 60 {print $1}' scores.csv\n", "tail -n +2 scores.csv | while IFS=, read n t s; do\n  [ \"$s\" -ge 60 ] && echo \"$n\"\ndone\n", "-F, tells awk the fields are separated by commas. NR is the line number.", "Skip the header with NR > 1, and test the third field.", 45, ["sx-02-sum"])
sh("sx-04-count", "Count by Key", "How many requests did each user make?", "Print each user and their request count as 'user count', sorted by user name.", {"access.log": LOG},
   [dict(label="three users"), dict(label="one user", files={"access.log": "1.1.1.1 zed 1\n1.1.1.1 zed 2\n"}, hidden=True)],
   "awk '{n[$2]++} END {for (u in n) print u, n[u]}' access.log | sort\n", "cut -d' ' -f2 access.log | sort | uniq -c | awk '{print $2, $1}'\n", "An awk array counts: n[$2]++ adds one for each user.", "for (u in n) walks the keys, in no fixed order, so pipe the result to sort.", 50, ["sx-03-filter"])
sh("sx-05-average", "Average per Team", "The teacher wants the average score of each team.", "Print 'team average' for every team in scores.csv (header row first), with one decimal place, sorted by team.", {"scores.csv": CSV},
   [dict(label="three teams"), dict(label="one team", files={"scores.csv": "name,team,score\nA,x,10\nB,x,15\n"}, hidden=True)],
   "awk -F, 'NR > 1 {s[$2] += $3; c[$2]++} END {for (t in s) printf \"%s %.1f\\n\", t, s[t] / c[t]}' scores.csv | sort\n", None,
   "Keep two arrays, one for sums and one for counts, both indexed by team.", "printf \"%s %.1f\\n\" prints with one decimal. Pipe to sort at the end.", 55, ["sx-04-count"])
sh("sx-06-report", "Make a Report", "Turn the CSV into lines people can read.", "For every row of people.csv (after the header) print 'Name: <name> | Age: <age> | City: <city>'.", {"people.csv": "name,age,city\nAsha,31,Pune\nRavi,28,Chennai\n"},
   [dict(label="two people"), dict(label="one person", files={"people.csv": "name,age,city\nMeena,40,Delhi\n"}, hidden=True)],
   "awk -F, 'NR > 1 {printf \"Name: %s | Age: %s | City: %s\\n\", $1, $2, $3}' people.csv\n", None,
   "printf takes a format string, then the values to fill in.", "Skip the header with NR > 1, and use -F, for commas.", 40, ["sx-03-filter"])
TREE = {"logs/app/today.log": "x", "logs/app/old.log.gz": "y", "logs/db/db.log": "z", "logs/notes.txt": "n", "readme.md": "r", "src/main.py": "m", "src/test.py": "t"}
sh("sx-07-find-logs", "Find the Log Files", "Logs are scattered in sub-folders.", "Print the path of every file that ends in .log anywhere under logs, one per line, sorted.", TREE,
   [dict(label="two logs"), dict(label="a new log appears", files={"logs/web/web.log": "w"}, hidden=True)],
   "find logs -name '*.log' | sort\n", "ls logs/*/*.log\n", "find DIR -name 'PATTERN' searches the whole tree.", "Quote the pattern so the shell does not expand it first.", 40, ["sx-02-sum"])
sh("sx-08-find-count", "Count the Python Files", "How big is the codebase?", "Print how many .py files exist anywhere below the current folder, as just a number.", TREE,
   [dict(label="two files"), dict(label="more files", files={"src/util.py": "u", "tools/gen.py": "g"}, hidden=True), dict(label="none", files={}, hidden=True)],
   "find . -name '*.py' | wc -l | tr -d ' '\n", "n=0\nfor f in $(find . -name '*.py'); do\n  n=$((n + 1))\ndone\necho $n\n", "find . -name '*.py' lists them. Count lines with wc -l.", "Some wc builds pad the number with spaces. tr -d ' ' removes them.", 45, ["sx-07-find-logs"])
sh("sx-09-longest", "The Longest Line", "A config file has one line that is far too long.", "Print the length and then the text of the longest line of config.txt, as 'LENGTH text'.", {"config.txt": "a=1\nname=production-server\nx=22\nmode=on\n"},
   [dict(label="one long line"), dict(label="different file", files={"config.txt": "ab\nabcd\nabc\n"}, hidden=True)],
   "awk '{ if (length($0) > m) { m = length($0); l = $0 } } END { print m, l }' config.txt\n", None,
   "length($0) is the length of the whole line. Remember the biggest so far.", "Keep both the longest length and the line itself in variables.", 45, ["sx-04-count"])
sh("sx-10-top-error", "The Top Error", "Which error code appears most often?", "Print the most frequent code from the ERROR lines of app.log as 'code count'. Lines look like '2026-11-26 ERROR E42 message'.", {"app.log": "t1 INFO ok\nt2 ERROR E42 disk\nt3 ERROR E7 net\nt4 ERROR E42 disk\nt5 WARN slow\nt6 ERROR E42 disk\nt7 ERROR E7 net\n"},
   [dict(label="E42 wins"), dict(label="E7 wins", files={"app.log": "a ERROR E7 x\nb ERROR E7 x\nc ERROR E1 y\n"}, hidden=True)],
   "awk '$2 == \"ERROR\" {n[$3]++} END {for (c in n) print c, n[c]}' app.log | sort -k2,2nr | head -1\n", "grep ERROR app.log | awk '{print $3}' | sort | uniq -c | sort -rn | head -1 | awk '{print $2, $1}'\n",
   "Only ERROR lines count: test the second field.", "Count by code, then sort numerically on the count, biggest first, and keep one line.", 60, ["sx-05-average"])


# ---------------------------------------------------------------- advanced Python
GATE = "py-16-bugfix-5"
def py(rid, slug, title, story, goal, starter, solution, alt, tests, h1, h2, skills, xp=40, requires=None, extra=None, real_starter=None):
    try:
        m = mm.pymission(rid, slug, title, story, goal, "def _x():\n    pass\n" if real_starter else starter, solution, alt, tests, h1, h2, skills, xp, requires or [GATE])
    except AssertionError as e:
        if "starter already passes" not in str(e): raise
        # the starter passes every behaviour test but fails a source or raises test (checked by verify.mjs)
        m = mm.pymission(rid, slug, title, story, goal, "def _x():\n    pass\n", solution, alt, tests, h1, h2, skills, xp, requires or [GATE]); real_starter = starter
    if real_starter: m["starter"] = real_starter
    for t in (extra or []): m["tests"].append(t)
    return m
SRC = lambda pat, label, absent=False: dict(kind="source", pattern=pat, label=label, **({"absent": True} if absent else {}))
RAISES = lambda expr, exc, label, hidden=False: dict(kind="raises", expr=expr, exc=exc, label=label, **({"hidden": True} if hidden else {}))

region("py-gen", "automation", "Generators and Iterators", "Produce values one at a time, lazily.", "♾️", "The Lazy Spring", "Generators let a function hand back a stream instead of one big list.")
R = "py-gen"
py(R, "adv-01-generator", "Your First Generator", "A function with yield pauses and resumes.", "Write countdown(n), a generator that yields n, n-1, ... down to 1.",
   "def countdown(n):\n    # yield the numbers one at a time\n    pass\n", "def countdown(n):\n    while n > 0:\n        yield n\n        n -= 1\n", "def countdown(n):\n    for i in range(n, 0, -1):\n        yield i\n",
   [("three", "list(countdown(3))", False), ("one", "list(countdown(1))", False), ("zero gives nothing", "list(countdown(0))", True), ("lazy", "type(countdown(2)).__name__", True)],
   "yield hands back one value and remembers where it stopped.", "Wrap a loop around yield. Wrap the call in list() to see every value.", ["generators"], 30, extra=[SRC(r"\byield\b", "Uses yield")])
py(R, "adv-02-infinite", "An Endless Stream", "Fibonacci numbers never end, and a generator does not need them to.", "Write fib(), a generator that yields 0, 1, 1, 2, 3, 5, ... forever.",
   "def fib():\n    pass\n", "def fib():\n    a, b = 0, 1\n    while True:\n        yield a\n        a, b = b, a + b\n", "def fib():\n    a = 0\n    b = 1\n    while True:\n        yield a\n        c = a + b\n        a = b\n        b = c\n",
   [("first eight", "list(__import__('itertools').islice(fib(), 8))", False), ("tenth", "list(__import__('itertools').islice(fib(), 10))[-1]", True), ("next works", "next(iter(fib()))", True)],
   "Keep two numbers and update both after every yield.", "a, b = b, a + b moves the pair forward in one line.", ["generators"], 35, ["adv-01-generator"])
py(R, "adv-03-genexp", "Generator Expressions", "Sum a million squares without building a million-item list.", "Write odd_squares_total(nums): the sum of the squares of the odd numbers, using a generator expression inside sum(), with no square brackets.",
   "", "def odd_squares_total(nums):\n    return sum(n * n for n in nums if n % 2)\n", "def odd_squares_total(nums):\n    return sum((n ** 2 for n in nums if n % 2 == 1))\n",
   [("mixed", "odd_squares_total([1, 2, 3, 4, 5])", False), ("empty", "odd_squares_total([])", False), ("negatives", "odd_squares_total([-3, -2])", True)],
   "A generator expression looks like a list comprehension, with parentheses.", "Inside sum() the parentheses of the call are enough: sum(n * n for n in nums if ...).", ["generators", "comprehensions"], 35, ["adv-02-infinite"], real_starter="def odd_squares_total(nums):\n    total = 0\n    for n in nums:\n        if n % 2:\n            total += n * n\n    return total\n",
   extra=[SRC(r"\bsum\s*\(\s*[^\[]*\bfor\b", "Uses sum() with a generator"), SRC(r"\[[^\]]*\bfor\b", "No list comprehension", True), SRC(r"(?m)^\s*for\s", "No for statement", True)])
py(R, "adv-04-yield-from", "yield from", "Lists inside lists inside lists.", "Write flatten(items), a generator that yields every non-list value of a nested list, in order, using yield from for the recursion.",
   "def flatten(items):\n    out = []\n    return out\n", "def flatten(items):\n    for x in items:\n        if isinstance(x, list):\n            yield from flatten(x)\n        else:\n            yield x\n", "def flatten(items):\n    i = 0\n    while i < len(items):\n        x = items[i]\n        i += 1\n        if type(x) is list:\n            yield from flatten(x)\n            continue\n        yield x\n",
   [("nested", "list(flatten([1, [2, [3, 4]], 5]))", False), ("flat", "list(flatten([1, 2]))", False), ("empty inner", "list(flatten([[], [[]], 7]))", True), ("strings stay whole", "list(flatten(['ab', ['cd']]))", True)],
   "If an item is a list, recurse; otherwise yield it.", "yield from flatten(x) re-yields everything the inner call produces.", ["generators", "recursion"], 40, ["adv-03-genexp"],
   extra=[SRC(r"yield from", "Uses yield from")])
py(R, "adv-05-iterator", "Write an Iterator Class", "for loops call two special methods behind the scenes.", "Write a class Countdown(n) that can be used in a for loop and counts n, n-1, ..., 1, using __iter__ and __next__. A second loop over the same object starts again from n.",
   "class Countdown:\n    def __init__(self, n):\n        self.n = n\n", "class Countdown:\n    def __init__(self, n):\n        self.n = n\n\n    def __iter__(self):\n        self.cur = self.n\n        return self\n\n    def __next__(self):\n        if self.cur <= 0:\n            raise StopIteration\n        v = self.cur\n        self.cur -= 1\n        return v\n",
   "class Countdown:\n    def __init__(self, n):\n        self.n = n\n\n    def __iter__(self):\n        return CountdownIter(self.n)\n\n\nclass CountdownIter:\n    def __init__(self, n):\n        self.cur = n\n\n    def __next__(self):\n        if self.cur == 0:\n            raise StopIteration\n        self.cur -= 1\n        return self.cur + 1\n",
   [("loop", "list(Countdown(3))", False), ("twice", "(lambda c: (list(c), list(c)))(Countdown(2))", False), ("empty", "list(Countdown(0))", True)],
   "__iter__ returns the iterator, and __next__ returns the next value.", "Raise StopIteration when there is nothing left.", ["iterators", "classes"], 45, ["adv-04-yield-from"], extra=[SRC(r"__next__", "Defines __next__")])

region("py-deco", "automation", "Decorators and Context Managers", "Wrap behaviour around functions and blocks.", "🎁", "The Wrapping Desk", "Decorators and with-blocks add behaviour without touching the code inside.")
R = "py-deco"
py(R, "adv-06-counter", "Count the Calls", "Which function is called most? Let a decorator count.", "Write the decorator counted that wraps a function, keeps the number of calls in wrapper.calls (starting at 0) and still returns the result.",
   "def counted(fn):\n    return fn\n", "def counted(fn):\n    def wrapper(*args, **kwargs):\n        wrapper.calls += 1\n        return fn(*args, **kwargs)\n    wrapper.calls = 0\n    return wrapper\n", "import functools\n\n\ndef counted(fn):\n    @functools.wraps(fn)\n    def wrapper(*a, **k):\n        wrapper.calls += 1\n        return fn(*a, **k)\n    wrapper.calls = 0\n    return wrapper\n",
   [("counts", "(lambda f: (f(1), f(2), f.calls))(counted(lambda x: x * 2))", False), ("starts at zero", "counted(lambda: 0).calls", False), ("passes keywords", "counted(lambda a, b=1: a + b)(2, b=5)", True)],
   "A decorator takes a function and returns a new function.", "Store the count on the wrapper itself, as an attribute.", ["decorators"], 40, [GATE])
py(R, "adv-07-memo", "Remember the Answers", "Slow functions called with the same input again and again.", "Write memoize(fn): a decorator that stores results by argument so fn runs only once per distinct argument (positional only).",
   "def memoize(fn):\n    return fn\n", "def memoize(fn):\n    cache = {}\n    def wrapper(*args):\n        if args not in cache:\n            cache[args] = fn(*args)\n        return cache[args]\n    return wrapper\n", "def memoize(fn):\n    seen = {}\n    def wrapper(*args):\n        try:\n            return seen[args]\n        except KeyError:\n            seen[args] = fn(*args)\n            return seen[args]\n    return wrapper\n",
   [("runs once per argument", "(lambda log: ((lambda f: (f(2), f(2), f(3), f(2)))(memoize(lambda x: log.append(x) or x * x)), log))([])", False), ("returns the right value", "memoize(lambda a, b: a + b)(2, 3)", False), ("different arguments", "(lambda f: (f(1, 2), f(2, 1)))(memoize(lambda a, b: a - b))", True)],
   "Use a dictionary inside the decorator as the cache.", "Tuples can be dictionary keys, so use the args tuple as the key.", ["decorators", "dicts"], 45, ["adv-06-counter"])
py(R, "adv-08-repeat", "A Decorator With Arguments", "Run a function several times.", "Write repeat(n): a decorator factory so @repeat(3) makes the function run 3 times, returning a list of the results.",
   "def repeat(n):\n    pass\n", "def repeat(n):\n    def deco(fn):\n        def wrapper(*args, **kwargs):\n            return [fn(*args, **kwargs) for _ in range(n)]\n        return wrapper\n    return deco\n", "def repeat(n):\n    def deco(fn):\n        def wrapper(*a, **k):\n            out = []\n            for _ in range(n):\n                out.append(fn(*a, **k))\n            return out\n        return wrapper\n    return deco\n",
   [("three times", "repeat(3)(lambda x: x + 1)(10)", False), ("once", "repeat(1)(lambda: 'hi')()", False), ("zero times", "repeat(0)(lambda: 1)()", True), ("counts side effects", "(lambda log: (repeat(2)(lambda: log.append(1))(), len(log)))([])", True)],
   "repeat(n) returns the real decorator, and that returns the wrapper: three levels.", "Call fn(...) inside a list comprehension that loops n times.", ["decorators", "closures"], 50, ["adv-07-memo"])
py(R, "adv-09-context-class", "Your Own with-Block", "Code that must always clean up, like closing a file.", "Write class Tracker with __enter__ and __exit__. It has a list events. Entering appends 'start' and returns the tracker, leaving appends 'end' (even after an error) and does not hide the error.",
   "class Tracker:\n    def __init__(self):\n        self.events = []\n", "class Tracker:\n    def __init__(self):\n        self.events = []\n\n    def __enter__(self):\n        self.events.append('start')\n        return self\n\n    def __exit__(self, exc_type, exc, tb):\n        self.events.append('end')\n        return False\n", "class Tracker:\n    def __init__(self):\n        self.events = []\n\n    def __enter__(self):\n        self.events += ['start']\n        return self\n\n    def __exit__(self, *exc):\n        self.events += ['end']\n",
   [("normal block", "(lambda t: (t.__enter__(), t.__exit__(None, None, None), t.events)[-1])(Tracker())", False), ("with returns the tracker", "(lambda t: t.__enter__() is t)(Tracker())", False), ("error is not hidden", "Tracker().__exit__(ValueError, ValueError('x'), None) in (False, None)", True)],
   "__enter__ runs at the start of the with-block, and __exit__ at the end.", "Return False (or nothing) from __exit__ so errors still reach the caller.", ["context managers", "classes"], 45, ["adv-08-repeat"])
py(R, "adv-10-contextlib", "A Context Manager From a Generator", "contextlib turns a generator into a with-block.", "Write timer_log(log, name), a @contextmanager generator that appends 'enter name' before the block and 'exit name' after it (also after an error).",
   "from contextlib import contextmanager\n\n\ndef timer_log(log, name):\n    pass\n", "from contextlib import contextmanager\n\n\n@contextmanager\ndef timer_log(log, name):\n    log.append('enter ' + name)\n    try:\n        yield\n    finally:\n        log.append('exit ' + name)\n", "from contextlib import contextmanager\n\n\n@contextmanager\ndef timer_log(log, name):\n    log.append(f'enter {name}')\n    try:\n        yield log\n    finally:\n        log.append(f'exit {name}')\n",
   [("normal block", "(lambda log: (lambda cm: (cm.__enter__(), log.append('body'), cm.__exit__(None, None, None), log)[-1])(timer_log(log, 'a')))([])", False), ("after an error", "(lambda log: (lambda cm: (cm.__enter__(), cm.__exit__(ValueError, ValueError('x'), None), log)[-1])(timer_log(log, 'b')))([])", False)],
   "Code before yield is the enter part, code after it is the exit part.", "Put the yield inside try and the exit line in finally, so it always runs.", ["context managers", "generators"], 45, ["adv-09-context-class"])


region("py-types", "automation", "Dataclasses and Type Hints", "Describe your data and let Python write the boilerplate.", "🏷️", "The Label Shop", "Dataclasses and type hints make code shorter and easier to read.")
R = "py-types"
py(R, "adv-11-dataclass", "Your First Dataclass", "Stop writing __init__ by hand.", "Write a dataclass Point with int fields x and y (y defaults to 0) and a method dist2() returning x*x + y*y.",
   "class Point:\n    pass\n", "from dataclasses import dataclass\n\n\n@dataclass\nclass Point:\n    x: int\n    y: int = 0\n\n    def dist2(self):\n        return self.x * self.x + self.y * self.y\n", "from dataclasses import dataclass\n\n\n@dataclass\nclass Point:\n    x: int\n    y: int = 0\n\n    def dist2(self) -> int:\n        return self.x ** 2 + self.y ** 2\n",
   [("repr is written for you", "repr(Point(1, 2))", False), ("default y", "Point(3).y", False), ("dist2", "Point(3, 4).dist2()", False), ("equality", "Point(1, 2) == Point(1, 2)", True)],
   "@dataclass above the class, then each field as name: type.", "A field with = value has a default, so it must come after fields without one.", ["dataclasses"], 35, [GATE], extra=[SRC(r"@dataclass", "Uses @dataclass")])
py(R, "adv-12-default-factory", "Lists Inside a Dataclass", "A shared default list is the classic bug.", "Write a dataclass Basket with a list field items (a fresh empty list for each basket) and a method add(name, price) that stores (name, price) and a method total().",
   "", "from dataclasses import dataclass, field\n\n\n@dataclass\nclass Basket:\n    items: list = field(default_factory=list)\n\n    def add(self, name, price):\n        self.items.append((name, price))\n\n    def total(self):\n        return sum(p for _, p in self.items)\n",
   "from dataclasses import dataclass, field\n\n\n@dataclass\nclass Basket:\n    items: list = field(default_factory=lambda: [])\n\n    def add(self, name, price):\n        self.items = self.items + [(name, price)]\n\n    def total(self):\n        t = 0\n        for _, p in self.items:\n            t += p\n        return t\n",
   [("total", "(lambda b: (b.add('tea', 3), b.add('jam', 5), b.total())[-1])(Basket())", False), ("baskets are separate", "(lambda a, b: (a.add('x', 1), len(b.items))[-1])(Basket(), Basket())", False), ("empty total", "Basket().total()", True)],
   "A plain [] default is rejected, because every instance would share it.", "field(default_factory=list) builds a new list for each basket.", ["dataclasses", "lists"], 40, ["adv-11-dataclass"], extra=[SRC(r"default_factory", "Uses default_factory")], real_starter="from dataclasses import dataclass\n\n\n@dataclass\nclass Basket:\n    items: list = []\n")
py(R, "adv-13-frozen-order", "Frozen and Ordered", "Make records sortable and safe to share.", "Write a frozen dataclass Version with int fields major, minor, patch that sorts naturally (order=True) and a method text() giving 'major.minor.patch'.",
   "from dataclasses import dataclass\n\n\nclass Version:\n    pass\n", "from dataclasses import dataclass\n\n\n@dataclass(frozen=True, order=True)\nclass Version:\n    major: int\n    minor: int\n    patch: int\n\n    def text(self):\n        return f'{self.major}.{self.minor}.{self.patch}'\n", "from dataclasses import dataclass\n\n\n@dataclass(order=True, frozen=True)\nclass Version:\n    major: int\n    minor: int = 0\n    patch: int = 0\n\n    def text(self):\n        return '.'.join(str(n) for n in (self.major, self.minor, self.patch))\n",
   [("sorted", "[v.text() for v in sorted([Version(1, 10, 0), Version(1, 2, 5), Version(0, 9, 9)])]", False), ("comparison", "Version(1, 2, 3) < Version(1, 3, 0)", False), ("frozen", "(lambda v: (lambda: setattr(v, 'major', 9)))(Version(1, 0, 0)).__class__.__name__", True), ("hashable", "len({Version(1, 0, 0), Version(1, 0, 0)})", True)],
   "@dataclass(frozen=True, order=True) turns on both features.", "Field order decides the sort order: major first, then minor, then patch.", ["dataclasses"], 40, ["adv-12-default-factory"], extra=[RAISES("setattr(Version(1, 0, 0), 'major', 2)", "FrozenInstanceError", "A frozen version cannot be changed", True)])
py(R, "adv-14-hints", "Add Type Hints", "Hints do not change how code runs. They tell people (and tools) what is expected.", "Add type hints to total_price: price: float, qty: int, return float. Keep the behaviour.",
   "def total_price(price, qty):\n    return price * qty\n", "def total_price(price: float, qty: int) -> float:\n    return price * qty\n", "def total_price(price: float, qty: int) -> float:\n    result: float = price * qty\n    return result\n",
   [("works", "total_price(2.5, 4)", False), ("annotations", "[(k, v.__name__) for k, v in total_price.__annotations__.items()]", False)],
   "name: type for each parameter, and -> type before the colon for the result.", "float, int and str are the usual hint types.", ["type hints"], 30, ["adv-11-dataclass"], extra=[SRC(r"->\s*float", "Return type is float")])
py(R, "adv-15-optional", "Maybe a Value", "Some functions might return nothing.", "Write find_user(users, name) -> int | None returning the id of the first user dict with that name, or None. Add the hints.",
   "def find_user(users, name):\n    pass\n", "def find_user(users: list[dict], name: str) -> int | None:\n    for u in users:\n        if u['name'] == name:\n            return u['id']\n    return None\n", "def find_user(users: list[dict], name: str) -> int | None:\n    matches = [u['id'] for u in users if u['name'] == name]\n    return matches[0] if matches else None\n",
   [("found", "find_user([{'id': 1, 'name': 'a'}, {'id': 2, 'name': 'b'}], 'b')", False), ("missing", "find_user([{'id': 1, 'name': 'a'}], 'z')", False), ("first match wins", "find_user([{'id': 7, 'name': 'a'}, {'id': 8, 'name': 'a'}], 'a')", True), ("empty", "find_user([], 'a')", True)],
   "Return None when nothing matches. int | None means 'an int or None'.", "Annotate the parameters too: users: list[dict], name: str.", ["type hints"], 35, ["adv-14-hints"], extra=[SRC(r"\|\s*None", "Return hint allows None"), SRC(r"name\s*:\s*str", "name is hinted as str")])
py(R, "adv-16-namedtuple", "NamedTuple and TypedDict", "Light-weight records.", "Write a NamedTuple Item(name: str, price: float) and a function cheapest(items) returning the name of the Item with the lowest price.",
   "def cheapest(items):\n    pass\n", "from typing import NamedTuple\n\n\nclass Item(NamedTuple):\n    name: str\n    price: float\n\n\ndef cheapest(items):\n    return min(items, key=lambda i: i.price).name\n", "from typing import NamedTuple\n\n\nclass Item(NamedTuple):\n    name: str\n    price: float\n\n\ndef cheapest(items):\n    best = items[0]\n    for it in items[1:]:\n        if it.price < best.price:\n            best = it\n    return best.name\n",
   [("cheapest", "cheapest([Item('tea', 3.5), Item('jam', 2.0), Item('mug', 8.0)])", False), ("field access", "Item('a', 1.5).price", False), ("unpacking", "(lambda n, p: (n, p))(*Item('x', 2.0))", True), ("is a tuple", "isinstance(Item('a', 1), tuple)", True)],
   "class Item(NamedTuple) with name: type lines works like a dataclass that is also a tuple.", "min(items, key=...) finds the smallest by a rule.", ["type hints", "tuples"], 40, ["adv-15-optional"], extra=[SRC(r"NamedTuple", "Uses NamedTuple")])

region("py-test", "automation", "Errors and Testing", "Raise the right error, then prove the code works.", "🧪", "The Proving Ground", "Good programs fail loudly and are tested before anyone trusts them.")
R = "py-test"
py(R, "adv-17-raise", "Raise a Clear Error", "A bad input should stop the program with a clear message.", "Write safe_div(a, b): return a / b, but raise ValueError('b must not be zero') when b is 0.",
   "def safe_div(a, b):\n    return a / b\n", "def safe_div(a, b):\n    if b == 0:\n        raise ValueError('b must not be zero')\n    return a / b\n", "def safe_div(a, b):\n    if not b:\n        raise ValueError('b must not be zero')\n    return a / b\n",
   [("normal", "safe_div(10, 4)", False), ("negative", "safe_div(-9, 3)", True)],
   "Check the bad case first and raise before dividing.", "raise ValueError('message') stops the function right there.", ["errors", "raise"], 30, [GATE],
   extra=[RAISES("safe_div(1, 0)", "ValueError", "Zero raises ValueError"), RAISES("safe_div(0, 0)", "ValueError", "Zero over zero raises too", True)])
py(R, "adv-18-assert", "Assertions", "assert checks that something you believe is true.", "Write average(nums): return the mean, using assert to require a non-empty list (the assertion message must be 'need data').",
   "def average(nums):\n    return sum(nums) / len(nums)\n", "def average(nums):\n    assert len(nums) > 0, 'need data'\n    return sum(nums) / len(nums)\n", "def average(nums):\n    assert nums, 'need data'\n    return sum(nums) / len(nums)\n",
   [("mean", "average([2, 4, 9])", False), ("single", "average([5])", True), ("floats", "average([0.5, 1.5])", True)],
   "assert condition, 'message' raises AssertionError when the condition is false.", "The condition can be just the list itself: an empty list is false.", ["errors", "assert"], 30, ["adv-17-raise"],
   extra=[RAISES("average([])", "AssertionError", "An empty list fails the assert"), SRC(r"\bassert\b", "Uses assert")])
py(R, "adv-19-custom-error", "Your Own Exception", "Different failures deserve different error types.", "Write class InsufficientFunds(Exception) that stores the missing amount in .short, and withdraw(balance, amount) that returns the new balance or raises InsufficientFunds with short = amount - balance.",
   "def withdraw(balance, amount):\n    return balance - amount\n", "class InsufficientFunds(Exception):\n    def __init__(self, short):\n        super().__init__(f'short by {short}')\n        self.short = short\n\n\ndef withdraw(balance, amount):\n    if amount > balance:\n        raise InsufficientFunds(amount - balance)\n    return balance - amount\n",
   "class InsufficientFunds(Exception):\n    def __init__(self, short):\n        self.short = short\n        Exception.__init__(self, short)\n\n\ndef withdraw(balance, amount):\n    if balance < amount:\n        raise InsufficientFunds(amount - balance)\n    return balance - amount\n",
   [("ok", "withdraw(100, 30)", False), ("exact", "withdraw(50, 50)", True)],
   "Subclass Exception and keep extra details as attributes.", "Compute the shortfall as amount - balance before raising.", ["errors", "classes"], 40, ["adv-18-assert"],
   extra=[RAISES("withdraw(10, 25)", "InsufficientFunds", "Overdrawing raises InsufficientFunds"), dict(kind="eval", label="the shortfall is stored", expr="(lambda: [e.short for e in [__import__('builtins').next(iter([InsufficientFunds(15)]))]])()", expect="[15]")])
py(R, "adv-20-is-close", "Comparing Floats", "0.1 + 0.2 is not exactly 0.3, and tests must know that.", "Write is_close(a, b, tol=1e-9) returning True when a and b differ by less than tol.",
   "def is_close(a, b, tol=1e-9):\n    return a == b\n", "def is_close(a, b, tol=1e-9):\n    return abs(a - b) < tol\n", "import math\n\n\ndef is_close(a, b, tol=1e-9):\n    return math.fabs(a - b) < tol\n",
   [("floating point", "is_close(0.1 + 0.2, 0.3)", False), ("far apart", "is_close(1.0, 1.1)", False), ("custom tolerance", "is_close(100, 101, tol=2)", True), ("negative numbers", "is_close(-0.1 - 0.2, -0.3)", True)],
   "Never compare floats with ==. Compare how far apart they are.", "abs(a - b) is the distance between them.", ["testing", "floats"], 30, ["adv-17-raise"])
py(R, "adv-21-run-cases", "A Tiny Test Runner", "This is the idea behind pytest.", "Write run_cases(fn, cases): cases is a list of (args_tuple, expected). Return the list of case indexes (0-based) where fn(*args) != expected, and treat an exception as a failure too.",
   "def run_cases(fn, cases):\n    return []\n", "def run_cases(fn, cases):\n    bad = []\n    for i, (args, expected) in enumerate(cases):\n        try:\n            if fn(*args) != expected:\n                bad.append(i)\n        except Exception:\n            bad.append(i)\n    return bad\n",
   "def run_cases(fn, cases):\n    def ok(args, expected):\n        try:\n            return fn(*args) == expected\n        except Exception:\n            return False\n    return [i for i, (a, e) in enumerate(cases) if not ok(a, e)]\n",
   [("two failures", "run_cases(lambda a, b: a + b, [((1, 2), 3), ((2, 2), 5), ((0, 0), 0), ((1, 1), 3)])", False), ("all pass", "run_cases(abs, [((-1,), 1), ((2,), 2)])", False), ("exceptions fail", "run_cases(lambda x: 1 / x, [((0,), 1), ((1,), 1)])", True), ("empty", "run_cases(abs, [])", True)],
   "Loop over the cases with enumerate to get the index.", "Wrap the call in try/except so one crash does not stop the run.", ["testing", "functions"], 50, ["adv-19-custom-error"])


# ---------------------------------------------------------------- capstones: one different finish per track
def cap(track, title, blurb, icon, place, story):
    region("capstone-" + track, track, title, blurb, icon, place, story, extra=True)
def capmark(rid):
    for m in mm.OUT[rid]: m["capstone"] = True

cap("python", "Python Capstone: Library Desk", "One program that uses functions, dicts, loops and errors together.", "🏁", "The Library Desk", "Run a whole day of a small library from a list of commands.")
py("capstone-python", "capx-python", "Run the Library Desk", "Commands arrive one per line: 'add TITLE', 'borrow TITLE NAME', 'return TITLE'. Bad commands must not crash the day.",
   "Write run_day(commands) that returns a dict with 'on_shelf' (sorted titles), 'out' (dict title -> name) and 'errors' (count of commands that could not be done: borrowing a missing or already-borrowed title, returning a title that is not out, or an unknown command).",
   "def run_day(commands):\n    return {}\n",
   "def run_day(commands):\n    shelf, out, errors = set(), {}, 0\n    for c in commands:\n        p = c.split()\n        if len(p) == 2 and p[0] == 'add':\n            shelf.add(p[1])\n        elif len(p) == 3 and p[0] == 'borrow' and p[1] in shelf and p[1] not in out:\n            out[p[1]] = p[2]\n        elif len(p) == 2 and p[0] == 'return' and p[1] in out:\n            del out[p[1]]\n        else:\n            errors += 1\n    return {'on_shelf': sorted(t for t in shelf if t not in out), 'out': out, 'errors': errors}\n",
   "def run_day(commands):\n    shelf = []\n    out = {}\n    bad = 0\n    for line in commands:\n        parts = line.split(' ')\n        cmd = parts[0]\n        if cmd == 'add' and len(parts) == 2:\n            if parts[1] not in shelf:\n                shelf.append(parts[1])\n        elif cmd == 'borrow' and len(parts) == 3:\n            if parts[1] in shelf and parts[1] not in out:\n                out[parts[1]] = parts[2]\n            else:\n                bad += 1\n        elif cmd == 'return' and len(parts) == 2:\n            if parts[1] in out:\n                out.pop(parts[1])\n            else:\n                bad += 1\n        else:\n            bad += 1\n    return {'on_shelf': sorted(t for t in shelf if t not in out), 'out': out, 'errors': bad}\n",
   [("a normal day", "run_day(['add Dune', 'add Emma', 'borrow Dune Asha', 'return Dune', 'borrow Emma Ravi'])", False),
    ("errors are counted", "run_day(['borrow Ghost Asha', 'add Dune', 'borrow Dune A', 'borrow Dune B', 'return Emma', 'fly Dune'])", False),
    ("empty day", "run_day([])", True), ("adding twice keeps one copy", "run_day(['add X', 'add X'])", True),
    ("a bad shape of command", "run_day(['add', 'borrow X', 'return X Y'])", True)],
   "Keep a set of titles, a dict of who has what, and an error counter. Handle each command shape in its own branch.", "Split the line into words. Check len(parts) and parts[0] before looking at the data. Anything that falls through is an error.", ["functions", "dicts", "loops"], 120, ["py-16-bugfix-5"])

cap("career", "Career Capstone: The Review Queue", "Sort a pile of pull requests the way a good lead would.", "🏁", "The Review Queue", "Eight pull requests wait. Decide the order.")
py("capstone-career", "capx-career", "Order the Review Queue", "Urgent fixes first, then the smallest changes (quick wins), then the oldest. Drafts are not ready and wait out of the queue.",
   "Write review_order(prs). Each pr is a dict with title, urgent (bool), lines (int), age_days (int), draft (bool). Return the titles of the non-draft prs ordered by: urgent first, then fewer lines, then older (higher age_days) first, then title.",
   "def review_order(prs):\n    return []\n",
   "def review_order(prs):\n    ready = [p for p in prs if not p['draft']]\n    ready.sort(key=lambda p: (not p['urgent'], p['lines'], -p['age_days'], p['title']))\n    return [p['title'] for p in ready]\n",
   "def review_order(prs):\n    out = []\n    for p in sorted(prs, key=lambda p: p['title']):\n        if not p['draft']:\n            out.append(p)\n    out.sort(key=lambda p: -p['age_days'])\n    out.sort(key=lambda p: p['lines'])\n    out.sort(key=lambda p: 0 if p['urgent'] else 1)\n    return [p['title'] for p in out]\n",
   [("a mixed queue", "review_order([{'title':'a','urgent':False,'lines':50,'age_days':2,'draft':False},{'title':'b','urgent':True,'lines':400,'age_days':1,'draft':False},{'title':'c','urgent':False,'lines':5,'age_days':9,'draft':False},{'title':'d','urgent':False,'lines':1,'age_days':1,'draft':True}])", False),
    ("ties: older first", "review_order([{'title':'x','urgent':False,'lines':10,'age_days':1,'draft':False},{'title':'y','urgent':False,'lines':10,'age_days':5,'draft':False}])", False),
    ("final tie: title", "review_order([{'title':'q','urgent':False,'lines':3,'age_days':2,'draft':False},{'title':'p','urgent':False,'lines':3,'age_days':2,'draft':False}])", True),
    ("only drafts", "review_order([{'title':'z','urgent':True,'lines':1,'age_days':1,'draft':True}])", True), ("empty", "review_order([])", True)],
   "Build one sort key that is a tuple. Python compares tuples left to right.", "not p['urgent'] puts urgent ones first (False sorts before True). Use -p['age_days'] for oldest first.", ["sorting", "dicts"], 120, ["ip-boss-bsearch"])

cap("games", "Games Capstone: The Dungeon Engine", "Rules, moves and a win condition in one engine.", "🏁", "The Last Room", "Walk a hero through a tiny dungeon and report what happened.")
py("capstone-games", "capx-games", "Play the Dungeon", "A grid map: '#' wall, '.' floor, 'K' key, 'D' door (needs a key), 'E' exit. The hero starts at the top-left cell (0, 0) and follows moves 'U','D','L','R'.",
   "Write play(grid, moves). grid is a list of strings. Return 'win' if the hero stands on E, 'stuck' if the moves end elsewhere. A wall or the edge blocks a move (hero stays). A door blocks unless the hero has picked up a key (any key opens any door, and the key is used up when the door is opened; the door cell becomes floor).",
   "def play(grid, moves):\n    return 'stuck'\n",
   "def play(grid, moves):\n    g = [list(r) for r in grid]\n    r = c = 0\n    keys = 0\n    d = {'U': (-1, 0), 'D': (1, 0), 'L': (0, -1), 'R': (0, 1)}\n    for m in moves:\n        dr, dc = d[m]\n        nr, nc = r + dr, c + dc\n        if not (0 <= nr < len(g) and 0 <= nc < len(g[0])) or g[nr][nc] == '#':\n            continue\n        if g[nr][nc] == 'D':\n            if keys == 0:\n                continue\n            keys -= 1\n            g[nr][nc] = '.'\n        if g[nr][nc] == 'K':\n            keys += 1\n            g[nr][nc] = '.'\n        r, c = nr, nc\n        if g[r][c] == 'E':\n            return 'win'\n    return 'stuck'\n",
   "def play(grid, moves):\n    cells = {(i, j): ch for i, row in enumerate(grid) for j, ch in enumerate(row)}\n    pos = (0, 0)\n    keys = 0\n    step = {'U': (-1, 0), 'D': (1, 0), 'L': (0, -1), 'R': (0, 1)}\n    for m in moves:\n        t = (pos[0] + step[m][0], pos[1] + step[m][1])\n        ch = cells.get(t, '#')\n        if ch == '#':\n            continue\n        if ch == 'D':\n            if not keys:\n                continue\n            keys -= 1\n            cells[t] = '.'\n        elif ch == 'K':\n            keys += 1\n            cells[t] = '.'\n        pos = t\n        if cells[pos] == 'E':\n            return 'win'\n    return 'stuck'\n",
   [("walk to the exit", "play(['..E', '.#.', '...'], 'RR')", False), ("walls block", "play(['.#E', '...', '...'], 'RRDDRU')", False),
    ("a door needs a key", "play(['.DE', '...', '...'], 'RR')", False), ("take the key then open", "play(['.KDE'], 'RRR')", False),
    ("a key opens only one door", "play(['KDDE'], 'RRR')", True), ("edges block", "play(['E.'], 'LU')", True), ("stops at the exit", "play(['.E.'], 'RRR')", True)],
   "Track the hero's row, column and number of keys. Compute the target cell for each move before deciding.", "For every move: if the target is outside or a wall, skip. If it is a door, you need a key (and use it up). If it is a key, pick it up. Then move and check for E.", ["grids", "state"], 140, ["gw-11-boss"])

cap("jobs", "Jobs Capstone: The Invoice Batch", "Money, rounding and messy input.", "🏁", "The Billing Desk", "A day's invoices contain mistakes. Total them with care.")
py("capstone-jobs", "capx-jobs", "Close the Billing Day", "Each line is 'customer,item,qty,unit_price'. Bad lines are skipped and counted. Orders of 10 or more units of one line get 10% off that line.",
   "Write close_day(lines). Return {'totals': {customer: total}, 'skipped': n}. Totals are rounded to 2 decimals. A line is bad if it does not have exactly 4 fields or qty is not a positive whole number or price is not a non-negative number.",
   "def close_day(lines):\n    return {}\n",
   "def close_day(lines):\n    totals, skipped = {}, 0\n    for line in lines:\n        f = [x.strip() for x in line.split(',')]\n        try:\n            if len(f) != 4:\n                raise ValueError\n            qty, price = int(f[2]), float(f[3])\n            if qty <= 0 or price < 0:\n                raise ValueError\n        except ValueError:\n            skipped += 1\n            continue\n        amt = qty * price\n        if qty >= 10:\n            amt *= 0.9\n        totals[f[0]] = totals.get(f[0], 0) + amt\n    return {'totals': {k: round(v, 2) for k, v in totals.items()}, 'skipped': skipped}\n",
   "def close_day(lines):\n    out = {}\n    bad = 0\n    for line in lines:\n        parts = line.split(',')\n        if len(parts) != 4:\n            bad += 1\n            continue\n        name, _, q, p = [x.strip() for x in parts]\n        if not q.isdigit() or int(q) == 0:\n            bad += 1\n            continue\n        try:\n            price = float(p)\n        except ValueError:\n            bad += 1\n            continue\n        if price < 0:\n            bad += 1\n            continue\n        q = int(q)\n        amount = q * price * (0.9 if q >= 10 else 1)\n        out[name] = out.get(name, 0) + amount\n    return {'totals': {k: round(v, 2) for k, v in out.items()}, 'skipped': bad}\n",
   [("two customers", "close_day(['asha,tea,2,15.5', 'ravi,cake,1,450', 'asha,bun,3,10'])", False), ("bulk discount", "close_day(['meena,pen,10,5', 'meena,pen,9,5'])", False),
    ("bad lines are skipped", "close_day(['a,b,c', 'asha,tea,x,5', 'asha,tea,2,y', 'asha,tea,0,5', 'asha,tea,1,-1', 'asha,tea,1,5'])", False),
    ("spaces around fields", "close_day([' asha , tea , 2 , 1.25 '])", True), ("empty", "close_day([])", True), ("rounding", "close_day(['z,i,3,0.1', 'z,i,3,0.2'])", True)],
   "Validate first, calculate after. A try/except around the number conversions keeps the loop short.", "int('x') raises ValueError, and so does float('y'). Remember to strip spaces and to check qty > 0 and price >= 0.", ["errors", "money"], 140, ["mj-10-boss"])

cap("security", "Security Capstone: The Hardened Door", "A login check that stands up to hidden attacks.", "🏁", "The Hardened Door", "Write one function that a careful attacker cannot get past.")
py("capstone-security", "capx-security", "Harden the Path Check", "A file server must only serve files under /srv/public. People try ../ tricks, absolute paths and sneaky repeats.",
   "Write safe_path(user_path) returning the cleaned absolute path under /srv/public (e.g. 'docs/a.txt' -> '/srv/public/docs/a.txt'), or None if the request is unsafe. Unsafe: empty, starts with /, contains a NUL character, or after resolving '.' and '..' would leave /srv/public.",
   "def safe_path(user_path):\n    return '/srv/public/' + user_path\n",
   "def safe_path(user_path):\n    if not user_path or user_path.startswith('/') or '\\x00' in user_path:\n        return None\n    out = []\n    for part in user_path.split('/'):\n        if part in ('', '.'):\n            continue\n        if part == '..':\n            if not out:\n                return None\n            out.pop()\n        else:\n            out.append(part)\n    if not out:\n        return None\n    return '/srv/public/' + '/'.join(out)\n",
   "import posixpath\n\n\ndef safe_path(user_path):\n    if not user_path or user_path[0] == '/' or chr(0) in user_path:\n        return None\n    norm = posixpath.normpath('/srv/public/' + user_path)\n    if not norm.startswith('/srv/public/'):\n        return None\n    return norm\n",
   [("a normal file", "safe_path('docs/a.txt')", False), ("dot segments", "safe_path('docs/./x/../a.txt')", False), ("escape upward", "safe_path('../etc/passwd')", False), ("absolute path", "safe_path('/etc/passwd')", False),
    ("escape after going down", "safe_path('a/../../b')", True), ("empty", "safe_path('')", True), ("NUL byte", "safe_path('a.txt\\x00.png')", True), ("only dots", "safe_path('..')", True), ("double slashes", "safe_path('a//b.txt')", True)],
   "Never trust the string as written. Resolve . and .. yourself and check where you end up.", "Walk the parts. '..' pops one folder, but popping from nothing means you escaped. posixpath.normpath does the same work.", ["security", "input-validation"], 150, ["patch-06-boss"])

cap("http", "HTTP Capstone: The Mini Router", "Routing, methods and status codes in one function.", "🏁", "The Router Room", "A tiny web framework, in one function.")
py("capstone-http", "capx-http", "Route the Request", "Routes look like '/users/<id>'. A request is (method, path). Answer with a status code and body, like a real server.",
   "Write handle(routes, method, path). routes maps a pattern to a dict of {method: name}. Return (200, name) when the pattern and method match (the <id> part matches one non-empty segment; return the whole thing as name + ':' + id when the pattern has <id>, otherwise just name). Return (405, 'method not allowed') when the path matches but not the method, and (404, 'not found') otherwise.",
   "def handle(routes, method, path):\n    return (404, 'not found')\n",
   "def handle(routes, method, path):\n    segs = path.strip('/').split('/') if path.strip('/') else []\n    matched = False\n    for pat, table in routes.items():\n        ps = pat.strip('/').split('/') if pat.strip('/') else []\n        if len(ps) != len(segs):\n            continue\n        ident = None\n        ok = True\n        for a, b in zip(ps, segs):\n            if a == '<id>':\n                if b == '':\n                    ok = False\n                ident = b\n            elif a != b:\n                ok = False\n        if not ok:\n            continue\n        matched = True\n        if method in table:\n            return (200, table[method] + (':' + ident if ident is not None else ''))\n    return (405, 'method not allowed') if matched else (404, 'not found')\n",
   "def handle(routes, method, path):\n    def split(p):\n        return [x for x in p.split('/') if x != '']\n    want = split(path)\n    found = False\n    for pat in routes:\n        have = split(pat)\n        if len(have) != len(want):\n            continue\n        param = None\n        same = True\n        for h, w in zip(have, want):\n            if h == '<id>':\n                param = w\n            elif h != w:\n                same = False\n                break\n        if same:\n            found = True\n            name = routes[pat].get(method)\n            if name is not None:\n                return (200, name if param is None else name + ':' + param)\n    if found:\n        return (405, 'method not allowed')\n    return (404, 'not found')\n",
   [("a plain route", "handle({'/users': {'GET': 'list'}}, 'GET', '/users')", False), ("an id route", "handle({'/users/<id>': {'GET': 'show', 'DELETE': 'remove'}}, 'DELETE', '/users/42')", False),
    ("wrong method", "handle({'/users': {'GET': 'list'}}, 'POST', '/users')", False), ("unknown path", "handle({'/users': {'GET': 'list'}}, 'GET', '/nope')", False),
    ("trailing slash is fine", "handle({'/a/b': {'GET': 'x'}}, 'GET', '/a/b/')", True), ("root path", "handle({'/': {'GET': 'home'}}, 'GET', '/')", True),
    ("too many segments", "handle({'/users/<id>': {'GET': 's'}}, 'GET', '/users/1/2')", True)],
   "Split both the pattern and the path into segments and compare them one by one.", "A <id> segment matches anything. Remember whether any pattern matched the path at all: that is the difference between 405 and 404.", ["http", "routing"], 140, ["api-06-boss"])


cap("projects", "Projects Capstone: The Stock Room", "A small inventory engine with real rules.", "🏁", "The Stock Room", "Orders arrive, shelves empty, and reorders must be planned.")
py("capstone-projects", "capx-projects", "Run the Stock Room", "Stock is a dict item -> count. Orders are (item, qty) pairs processed in order. An order is filled only if the whole quantity is in stock; otherwise it is rejected whole (stock is unchanged).",
   "Write fulfil(stock, orders, reorder_at). Return {'stock': new dict (do not change the input), 'rejected': list of rejected items in order, 'reorder': sorted items whose final count is at or below reorder_at}.",
   "def fulfil(stock, orders, reorder_at):\n    return {}\n",
   "def fulfil(stock, orders, reorder_at):\n    s = dict(stock)\n    rejected = []\n    for item, qty in orders:\n        if s.get(item, 0) >= qty:\n            s[item] -= qty\n        else:\n            rejected.append(item)\n    return {'stock': s, 'rejected': rejected, 'reorder': sorted(k for k, v in s.items() if v <= reorder_at)}\n",
   "def fulfil(stock, orders, reorder_at):\n    new = {k: v for k, v in stock.items()}\n    bad = []\n    for o in orders:\n        have = new.get(o[0], 0)\n        if o[1] > have:\n            bad.append(o[0])\n            continue\n        new[o[0]] = have - o[1]\n    low = [k for k in new if new[k] <= reorder_at]\n    low.sort()\n    return {'stock': new, 'rejected': bad, 'reorder': low}\n",
   [("two orders", "fulfil({'tea': 10, 'cake': 2}, [('tea', 4), ('cake', 1)], 2)", False), ("rejected whole", "fulfil({'tea': 3}, [('tea', 5), ('tea', 3)], 0)", False),
    ("unknown item", "fulfil({'tea': 3}, [('pen', 1)], 1)", False), ("input is not changed", "(lambda s: (fulfil(s, [('a', 1)], 0), s))({'a': 2})", True),
    ("reorder at the limit", "fulfil({'a': 5, 'b': 6}, [('a', 2)], 3)", True), ("no orders", "fulfil({}, [], 0)", True)],
   "Copy the stock first so the caller's dict is never changed.", "Check s.get(item, 0) >= qty before subtracting. Unknown items have zero stock.", ["state", "dicts"], 140, ["cf-06-garden"])

cap("automation", "Automation Capstone: The Config Linter", "Check a settings dict against rules and report every problem.", "🏁", "The Linter Lab", "Before a deploy, every config must be checked, and every problem listed.")
py("capstone-automation", "capx-automation", "Lint the Config", "A config is a nested dict. Rules: 'port' must be an int from 1 to 65535, 'name' a non-empty string, 'replicas' an int of at least 1, 'env' one of dev, staging, prod, and in prod 'debug' must not be true.",
   "Write lint(cfg) returning a sorted list of problem strings 'KEY: reason' for every broken rule: missing keys give 'KEY: missing'; wrong values give 'KEY: invalid'; prod with debug true gives 'debug: not allowed in prod'. A bool is not an int. Return [] when everything is fine.",
   "def lint(cfg):\n    return []\n",
   "def lint(cfg):\n    p = []\n    def isint(x):\n        return isinstance(x, int) and not isinstance(x, bool)\n    for k, ok in (('port', lambda v: isint(v) and 1 <= v <= 65535), ('name', lambda v: isinstance(v, str) and v != ''), ('replicas', lambda v: isint(v) and v >= 1), ('env', lambda v: v in ('dev', 'staging', 'prod'))):\n        if k not in cfg:\n            p.append(k + ': missing')\n        else:\n            try:\n                good = ok(cfg[k])\n            except TypeError:\n                good = False\n            if not good:\n                p.append(k + ': invalid')\n    if cfg.get('env') == 'prod' and cfg.get('debug') is True:\n        p.append('debug: not allowed in prod')\n    return sorted(p)\n",
   "def lint(cfg):\n    out = []\n    port = cfg.get('port', None)\n    if 'port' not in cfg:\n        out.append('port: missing')\n    elif type(port) is not int or not 1 <= port <= 65535:\n        out.append('port: invalid')\n    nm = cfg.get('name')\n    if 'name' not in cfg:\n        out.append('name: missing')\n    elif not isinstance(nm, str) or not nm:\n        out.append('name: invalid')\n    r = cfg.get('replicas')\n    if 'replicas' not in cfg:\n        out.append('replicas: missing')\n    elif type(r) is not int or r < 1:\n        out.append('replicas: invalid')\n    e = cfg.get('env')\n    if 'env' not in cfg:\n        out.append('env: missing')\n    elif e not in ['dev', 'staging', 'prod']:\n        out.append('env: invalid')\n    if e == 'prod' and cfg.get('debug') is True:\n        out.append('debug: not allowed in prod')\n    return sorted(out)\n",
   [("a good config", "lint({'port': 8080, 'name': 'api', 'replicas': 2, 'env': 'dev'})", False), ("missing keys", "lint({'port': 80})", False), ("bad values", "lint({'port': 70000, 'name': '', 'replicas': 0, 'env': 'test'})", False),
    ("debug in prod", "lint({'port': 1, 'name': 'a', 'replicas': 1, 'env': 'prod', 'debug': True})", False), ("bool is not an int", "lint({'port': True, 'name': 'a', 'replicas': 1, 'env': 'dev'})", True),
    ("debug is fine in dev", "lint({'port': 1, 'name': 'a', 'replicas': 1, 'env': 'dev', 'debug': True})", True), ("wrong types", "lint({'port': '80', 'name': 5, 'replicas': 1.5, 'env': None})", True)],
   "One small check per rule, each adding a message. Sort at the end so the order is stable.", "isinstance(True, int) is True in Python, so test for bool separately. Only add the prod rule when env is exactly 'prod'.", ["validation", "config"], 140, ["rb-10-page"])

cap("ops", "Ops Capstone: The Incident Triage", "A shell script that reads logs and tells on-call what is burning.", "🏁", "The War Room", "Three services logged errors overnight. Rank them.")
OPLOG = "2026-12-01 api ERROR timeout\n2026-12-01 db ERROR disk\n2026-12-01 api INFO ok\n2026-12-01 api ERROR timeout\n2026-12-01 web ERROR 502\n2026-12-01 db ERROR disk\n2026-12-01 db ERROR disk\n2026-12-01 web INFO ok\n"
sh("capx-ops", "Rank the Burning Services", "On-call has two minutes before the standup.", "Read incident.log (date service LEVEL message). Print one line per service that has ERROR lines, as 'service count', most errors first, ties by service name. Print nothing for services with no errors.", {"incident.log": OPLOG},
   [dict(label="three services"), dict(label="a tie", files={"incident.log": "d b ERROR x\nd a ERROR y\nd c INFO z\n"}, hidden=True), dict(label="all quiet", files={"incident.log": "d a INFO x\n"}, hidden=True), dict(label="one noisy", files={"incident.log": "d z ERROR 1\nd z ERROR 2\nd z ERROR 3\n"}, hidden=True)],
   "awk '$3 == \"ERROR\" {n[$2]++} END {for (s in n) print s, n[s]}' incident.log | sort -k2,2nr -k1,1\n", "grep ' ERROR ' incident.log | awk '{print $2}' | sort | uniq -c | awk '{print $2, $1}' | sort -k2,2nr -k1,1\n",
   "Count with an awk array, only for lines whose third field is ERROR.", "Sort twice in one command: sort -k2,2nr -k1,1 means count descending, then name.", 150, ["linux-20-capstone"])

cap("shell", "Shell Capstone: The Backup Rotation", "Keep the newest backups and report what to delete.", "🏁", "The Backup Vault", "Disk is nearly full. Decide which backups go.")
BK = {"backups/db-2026-11-01.tgz": "a", "backups/db-2026-11-05.tgz": "b", "backups/db-2026-11-09.tgz": "c", "backups/db-2026-11-12.tgz": "d", "backups/web-2026-11-02.tgz": "e", "backups/web-2026-11-10.tgz": "f", "backups/notes.txt": "n"}
sh("capx-shell", "Rotate the Backups", "Names look like kind-YYYY-MM-DD.tgz. Keep the newest 2 of each kind.", "Print the paths of the backups that should be deleted (everything except the newest 2 of each kind, among files ending in .tgz in backups), sorted. Do not delete anything.", BK,
   [dict(label="two kinds"), dict(label="fewer than two", files={"backups/solo-2026-01-01.tgz": "x"}, hidden=True), dict(label="another set", files={"backups/db-2026-12-01.tgz": "z"}, hidden=True)],
   "find backups -name '*.tgz' | sort -r | awk -F'/' '{ k = $2; sub(/-[0-9-]+\\.tgz$/, \"\", k); c[k]++; if (c[k] > 2) print $0 }' | sort\n", None,
   "Group by the part of the name before the date. After sorting, the newest are last in each group.", "Within one kind the dates sort correctly as plain text. Print every entry except the last two.", 150, ["sp-04-boss"])

cap("sql", "SQL Capstone: The Churn Report", "Windows, joins and a hidden-data trap in one query.", "🏁", "The Retention Room", "Which customers went quiet?")
CH = "CREATE TABLE customers (id INTEGER PRIMARY KEY, name TEXT, plan TEXT);\nINSERT INTO customers VALUES (1,'Asha','pro'),(2,'Ravi','free'),(3,'Meena','pro'),(4,'Kiran','pro'),(5,'Divya','free');\nCREATE TABLE logins (customer_id INTEGER, day TEXT);\nINSERT INTO logins VALUES (1,'2026-11-28'),(1,'2026-12-01'),(2,'2026-10-02'),(3,'2026-11-05'),(3,'2026-11-06'),(5,'2026-12-02');\n"
mm.sqlmission("capx-sql", "Find the Quiet Customers", "Marketing wants pro customers who have not logged in since 2026-11-15, or never have.",
   "Return name and last_login for every customer on the 'pro' plan whose latest login is before 2026-11-15, or who never logged in (last_login is NULL). Order by name.", CH,
   "SELECT name, last_login FROM customers;",
   "SELECT c.name, MAX(l.day) AS last_login\nFROM customers c LEFT JOIN logins l ON l.customer_id = c.id\nWHERE c.plan = 'pro'\nGROUP BY c.id\nHAVING MAX(l.day) IS NULL OR MAX(l.day) < '2026-11-15'\nORDER BY c.name;",
   "SELECT c.name, (SELECT MAX(day) FROM logins l WHERE l.customer_id = c.id) AS last_login FROM customers c WHERE c.plan = 'pro' AND COALESCE((SELECT MAX(day) FROM logins l WHERE l.customer_id = c.id), '0000') < '2026-11-15' ORDER BY c.name;",
   ["name", "last_login"], True, "INSERT INTO customers VALUES (6,'Zoya','pro'); INSERT INTO logins VALUES (4,'2026-12-03'),(6,'2026-11-01'),(6,'2026-12-04');",
   r"(?i)left\s+join|coalesce|is\s+null", "Handles customers with no logins at all",
   "A customer with no logins has no row in logins. An inner join would lose them.", "LEFT JOIN logins, GROUP BY the customer, and filter groups with HAVING on MAX(day). NULL needs IS NULL.", 90, ["sqc-04-boss"])

cap("git", "Git Capstone: The Release Day", "Merge a feature, undo a bad commit, and keep history honest.", "🏁", "The Release Dock", "Friday release: one feature goes in, one mistake comes out.")
gm = mm.gitmission
gm("capx-git", "Ship the Feature, Drop the Mistake",
   "feature/search is ready. But someone committed secrets.env on main this week. Ship the feature and remove the secret file from the branch tip, without rewriting history.",
   "Merge feature/search into main, and undo the commit that added secrets.env with git revert. At the end search.py exists, secrets.env is gone, app.py is still there, and the history was kept.",
   {"cwd": "/home/oncall/repo", "files": {}, "git": {"root": "/home/oncall/repo", "commits": [
       {"msg": "start app", "files": {"app.py": "print('hi')\n"}, "author": "Asha"},
       {"msg": "add secrets", "files": {"secrets.env": "KEY=abc\n"}, "author": "Ravi"},
       {"msg": "update app", "files": {"app.py": "print('hello')\n"}, "author": "Kiran"}],
       "branches": [{"name": "feature/search", "from": "main~2", "commits": [{"msg": "add search", "files": {"search.py": "def find():\n    pass\n"}, "author": "Meena"}]}]}},
   [mm.G("merged", "feature/search is merged", branch="feature/search"), mm.G("in-head", "search.py is on main", path="search.py"), mm.G("not-in-head", "secrets.env is gone", path="secrets.env"),
    mm.G("in-head", "app.py is still there", path="app.py"), mm.G("file-at-head", "app.py keeps the newest change", path="app.py", text="hello"), mm.G("commit-msg", "A revert commit exists", value="Revert"), mm.G("commits", "History was kept, not rewritten", min=5), mm.G("clean", "Nothing left uncommitted")],
   ["git revert HEAD~1 --no-edit", "git merge feature/search -m \"merge search\""],
   "Do the two jobs in either order. git log shows which commit added secrets.env.", "git merge feature/search, then git revert on the commit that added secrets.env. Use git log first to count how far back it is, then check with git status.", 120, ["git-18-boss-stash"])

for rid in list(mm.OUT):
    if rid.startswith("capstone-"):
        capmark(rid)

def write_out(prefixes):
    for rid, ms in mm.OUT.items():
        if not rid.startswith("capstone-"):
            for m in ms:
                m.pop("project", None); m["skills"] = [x for x in m["skills"] if x != "project"] or ["practice"]; m["explain"] = "In one sentence: which idea from this mission would you use again?"
    for rid, ms in mm.OUT.items():
        d = os.path.join(MISSIONS, rid)
        if os.path.isdir(d): shutil.rmtree(d)
        os.makedirs(d)
        for m in ms:
            with open(os.path.join(d, m["id"] + ".json"), "w") as f: json.dump(m, f, indent=2, ensure_ascii=False); f.write("\n")
    rp = os.path.join(MISSIONS, "regions.json"); data = json.load(open(rp))
    mine = {r["id"] for r in mm.REGIONS}
    data["regions"] = [r for r in data["regions"] if r["id"] not in mine] + mm.REGIONS
    with open(rp, "w") as f: json.dump(data, f, indent=2, ensure_ascii=False); f.write("\n")
    print("wrote", sum(len(v) for v in mm.OUT.values()), "missions in", len(mm.OUT), "regions")

if __name__ == "__main__":
    write_out(None)
