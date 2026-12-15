#!/usr/bin/env python3
"""Generates the Practice Lab missions (v14): Type the Output, Write the Test, Review the Diff, Refactor Clinic.

Every expected value is computed by RUNNING the code. For diffs, the buggy version must fail the probes and the fixed one must pass.
For "write the test" the reference TESTS must kill every mutant and the starter must kill none.
Run:  python3 tools/make_lab.py   (rewrites missions/lab-*/ and the lab regions in regions.json)
"""
import copy, difflib, io, json, os, re, shutil, contextlib

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
MISSIONS = os.path.join(ROOT, "missions")
OUT = {}
REGIONS = []


def region(rid, title, blurb, icon, place, story):
    REGIONS.append(dict(id=rid, track="gym", title=title, blurb=blurb, icon=icon, place=place, story=story, extra=True))
    OUT[rid] = []


def add(rid, slug, **kw):
    m = dict(id=slug, region=rid, order=len(OUT[rid]) + 1)
    m.update(kw)
    OUT[rid].append(m)
    return m


def norm_out(s):
    return "\n".join(l.rstrip() for l in s.replace("\r", "").split("\n")).strip("\n")


def run_out(code):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        exec(compile(code, "<snippet>", "exec"), {})
    return norm_out(buf.getvalue())


# =====================================================================================
# 1. TYPE THE OUTPUT
# =====================================================================================
region("lab-typeout", "Type the Output", "Read the code, then type exactly what it prints. No choices to guess from.", "⌨️", "The Prediction Booth",
       "Experts do not run code to find out what it does. They run it in their head first. Train that muscle.")
TQ = ["Which line changes a value, and which line only reads one?", "Write the value of every variable after each line. Did your answer change?", "Where did your prediction first differ from the real output?"]
TYPEOUT = [
    ("lab-to-01-print", "Print Parade", "py-04-bugfix-1", "Numbers and text behave differently than you expect.",
     ["Python has two divisions: / always gives a decimal, // rounds down, and % is the remainder.", "A string times a number repeats the text. Digits inside quotes are still text."],
     ["x = 7\ny = 2\nprint(x // y, x % y, x / y)", 'name = "tea"\nprint(name * 2 + "!")', 'a = "5"\nb = 3\nprint(a * b)']),
    ("lab-to-02-order", "Order of Operations", "py-04-bugfix-1", "Brackets and operators decide the answer.",
     ["Exponent first, then multiply and divide, then add and subtract. Brackets go before everything.", "n += 5 means n = n + 5. Update n one line at a time."],
     ["print(2 + 3 * 4 ** 2)", "print((2 + 3) * 4 ** 2)", "n = 10\nn += 5\nn *= 2\nprint(n, n - 1)"]),
    ("lab-to-03-truthy", "True or False?", "py-07-bugfix-2", "Conditions hide small surprises.",
     ["Empty things (0, '', []) are False. Anything else, even the text '0', is True.", "Only the first branch whose condition is true runs."],
     ["x = 5\nprint(x > 3 and x < 10, x > 3 and not x < 10)", 'print(bool(0), bool("0"), bool([]))', 'a = 4\nif a > 5:\n    print("big")\nelif a > 3:\n    print("medium")\nelse:\n    print("small")\nprint("done")']),
    ("lab-to-04-branch", "Which Branch?", "py-07-bugfix-2", "The order of the branches matters.",
     ["Python checks the conditions from the top and stops at the first one that is true.", "A line that is not indented belongs to no branch, so it always runs."],
     ['score = 70\nif score >= 90:\n    g = "A"\nelif score >= 60:\n    g = "B"\nelif score >= 70:\n    g = "C"\nelse:\n    g = "D"\nprint(g)', 'x = 3\nif x % 2 == 0:\n    print("even")\nprint("odd?")', "print(1 < 2 < 3, 1 < 3 < 2)"]),
    ("lab-to-05-loops", "Loop Counter", "py-10-bugfix-3", "Follow the counter, one pass at a time.",
     ["range(3) gives 0, 1, 2. It stops BEFORE the number.", "A while loop checks the condition before every pass, so it can overshoot by the step size."],
     ["for i in range(3):\n    print(i * 2)", "total = 0\nfor n in range(1, 5):\n    total += n\nprint(total)", "i = 0\nwhile i < 10:\n    i += 4\nprint(i)"]),
    ("lab-to-06-break", "Break and Continue", "py-10-bugfix-3", "Jump out, or skip ahead.",
     ["break leaves the whole loop. continue skips only the rest of this pass.", "print(x, end=' ') stays on the same line. A nested loop runs completely for every pass of the outer one."],
     ['for n in range(6):\n    if n == 3:\n        break\n    print(n, end=" ")\nprint("|")', "for n in range(5):\n    if n % 2 == 0:\n        continue\n    print(n)", "count = 0\nfor a in range(3):\n    for b in range(2):\n        count += 1\nprint(count)"]),
    ("lab-to-07-slices", "Slices and Splits", "str-boss", "Indexes, slices and methods on text.",
     ["s[a:b] starts at a and stops before b. Negative numbers count from the end.", "[::-1] reverses. [::2] takes every second item."],
     ['s = "python"\nprint(s[1:4], s[-1], len(s))', 'print("a-b-c".split("-"))', 'w = "level"\nprint(w == w[::-1], w[::2])']),
    ("lab-to-08-lists", "Lists Share", "py-13-bugfix-4", "Two names, one list: the classic trap.",
     ["b = a does not copy the list. Both names point at the same list.", "sorted() returns a new list. .sort() changes the list in place."],
     ["a = [1, 2, 3]\nb = a\nb.append(4)\nprint(a)", "a = [1, 2, 3]\nb = a[:]\nb.append(4)\nprint(a, b)", "nums = [3, 1, 2]\nprint(sorted(nums), nums)"]),
    ("lab-to-09-dicts", "Dicts and Sets", "py-13-bugfix-4", "Keys, defaults and duplicates.",
     ["d.get(key, default) never fails. A set keeps one copy of each value.", "Looping over a dict gives the keys, in the order they were added."],
     ['d = {"a": 1}\nd["b"] = d.get("b", 0) + 5\nprint(d)', 'd = {"x": 1, "y": 2}\nfor k in d:\n    print(k, d[k])', "s = {1, 2, 2, 3}\nprint(len(s), 2 in s)"]),
    ("lab-to-10-methods", "Slices and Methods", "py-13-bugfix-4", "Methods that return something, and methods that change the list.",
     ["xs[1:4] holds positions 1, 2 and 3. pop() removes the last item AND gives it back.", "a, b = t unpacks the pair in order."],
     ["xs = [10, 20, 30, 40, 50]\nprint(xs[1:4], xs[-2:], xs[::2])", "xs = [1, 2, 3]\nprint(xs.pop(), xs)", "t = (1, 2)\na, b = t\nprint(b, a)"]),
    ("lab-to-11-functions", "Function Traps", "py-16-bugfix-5", "What a function can and cannot change.",
     ["Numbers are not changed by a function that rebinds its own copy of the name.", "A function with no return gives back None."],
     ["def f(x):\n    x = x + 1\n    return x\nn = 5\nf(n)\nprint(n)", "def g(a, b=2):\n    return a * b\nprint(g(3), g(3, 4), g(b=5, a=1))", 'def h():\n    print("hi")\nr = h()\nprint(r)']),
    ("lab-to-12-scope", "Scope and Defaults", "py-16-bugfix-5", "Three famous surprises.",
     ["A default value like acc=[] is created ONCE, when the function is defined.", "Assigning to a name inside a function makes a new local name."],
     ["def add(x, acc=[]):\n    acc.append(x)\n    return acc\nadd(1)\nprint(add(2))", "x = 10\ndef show():\n    x = 5\n    return x\nprint(show(), x)", "def fact(n):\n    return 1 if n <= 1 else n * fact(n - 1)\nprint(fact(5))"]),
]
for slug, title, gate, story, tips, snippets in TYPEOUT:
    items = [dict(code=c, expect=run_out(c)) for c in snippets]
    for it in items:
        assert it["expect"], (slug, it["code"])
    add("lab-typeout", slug, title=title, story=story,
        goal="Type exactly what each snippet prints, line by line. Capital letters, spaces and brackets all count. Work it out on paper first.",
        type="typeout", lang="python", starter="", tests=[dict(kind="typeout", label="Snippet %d" % (i + 1)) for i in range(len(items))], items=items,
        hints=["Take the first snippet only. Write down each variable after every line.", tips[0] + " " + tips[1], "Use \u201cShow the real output\u201d under a snippet. It costs a hint, and the mistake goes into your Echo review."],
        socratic=TQ, explain="In one sentence: which snippet surprised you, and why?", xp=20, skills=["predicting", "tracing", "reading code"], requires=[gate],
        solution="\n---\n".join(i["expect"] for i in items))

# =====================================================================================
# 2. WRITE THE TEST (mutation testing)
# =====================================================================================
region("lab-tests", "Write the Test", "You get a correct function and three buggy copies. Write test cases that catch every bug.", "🧪", "The Test Bench",
       "Anyone can write a test that passes. A good test fails when the code is wrong. Catch all the bugs.")
STARTER_T = "# Write TESTS as a list of (arguments, expected result) pairs.\n# One argument is written plainly: ('abc', 3) or ([1, 2], 3).  Several arguments go in a tuple: ((2, 3), 5).\n# The correct function is on the left. Three buggy copies are hiding.\nTESTS = [\n    # ((5, 0, 10), 5),\n]\n"
MUT = [
    ("lab-tt-01-clamp", "Clamp", "clamp", "Keeps a number between a low and a high limit.",
     "def clamp(x, lo, hi):\n    return max(lo, min(x, hi))\n",
     [("def clamp(x, lo, hi):\n    return max(lo, min(x, hi - 1))\n", "The high limit was off by one."), ("def clamp(x, lo, hi):\n    return min(x, hi)\n", "The low limit was ignored."), ("def clamp(x, lo, hi):\n    return max(x, lo)\n", "The high limit was ignored.")],
     "TESTS = [\n    ((5, 0, 10), 5),\n    ((-3, 0, 10), 0),\n    ((15, 0, 10), 10),\n    ((10, 0, 10), 10),\n]\n",
     "Try one value below the range, one inside, one above, and one exactly on a limit."),
    ("lab-tt-02-leap", "Leap Years", "is_leap", "True for leap years: divisible by 4, except centuries, except every 400.",
     "def is_leap(year):\n    return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)\n",
     [("def is_leap(year):\n    return year % 4 == 0\n", "Centuries were not treated as special."), ("def is_leap(year):\n    return year % 4 == 0 and year % 100 != 0\n", "The every-400-years exception was forgotten."), ("def is_leap(year):\n    return year % 100 == 0\n", "Only centuries count.")],
     "TESTS = [\n    (2024, True),\n    (2023, False),\n    (1900, False),\n    (2000, True),\n]\n",
     "Think about the four kinds of year: ordinary, divisible by 4, a century, and a century divisible by 400."),
    ("lab-tt-03-fizz", "Fizz and Buzz", "fizz", "Returns 'Fizz' for multiples of 3, 'Buzz' for 5, 'FizzBuzz' for both, otherwise the number as text.",
     "def fizz(n):\n    if n % 15 == 0:\n        return 'FizzBuzz'\n    if n % 3 == 0:\n        return 'Fizz'\n    if n % 5 == 0:\n        return 'Buzz'\n    return str(n)\n",
     [("def fizz(n):\n    if n % 3 == 0:\n        return 'Fizz'\n    if n % 5 == 0:\n        return 'Buzz'\n    if n % 15 == 0:\n        return 'FizzBuzz'\n    return str(n)\n", "The check for both was placed last."), ("def fizz(n):\n    if n % 15 == 0:\n        return 'FizzBuzz'\n    if n % 3 == 0:\n        return 'Fizz'\n    if n % 5 == 0:\n        return 'Buzz'\n    return n\n", "A plain number came back as a number, not text."), ("def fizz(n):\n    if n % 15 == 0:\n        return 'FizzBuzz'\n    if n % 3 == 0:\n        return 'Fizz'\n    return str(n)\n", "Buzz is missing.")],
     "TESTS = [\n    (1, '1'),\n    (3, 'Fizz'),\n    (5, 'Buzz'),\n    (15, 'FizzBuzz'),\n]\n",
     "You need a plain number, a multiple of 3, a multiple of 5, and a multiple of both."),
    ("lab-tt-04-vowels", "Count Vowels", "count_vowels", "Counts the vowels a, e, i, o, u in a text, upper or lower case.",
     "def count_vowels(s):\n    return sum(1 for c in s.lower() if c in 'aeiou')\n",
     [("def count_vowels(s):\n    return sum(1 for c in s if c in 'aeiou')\n", "Capital letters were not counted."), ("def count_vowels(s):\n    return sum(1 for c in s.lower() if c in 'aeiouy')\n", "The letter y was counted."), ("def count_vowels(s):\n    return len({c for c in s.lower() if c in 'aeiou'})\n", "Repeated vowels were counted once."), ("def count_vowels(s):\n    return sum(1 for c in s.lower() if c in 'aeio')\n", "The letter u was forgotten.")],
     "TESTS = [\n    ('AEI', 3),\n    ('rhythm', 0),\n    ('banana', 3),\n    ('sky', 0),\n    ('queue', 4),\n]\n",
     "Try capital letters, a word with repeated vowels, a word with y, and a word with every vowel type."),
    ("lab-tt-05-second", "Second Largest", "second_largest", "The second largest DIFFERENT number, or None if there is none.",
     "def second_largest(xs):\n    u = sorted(set(xs))\n    return u[-2] if len(u) >= 2 else None\n",
     [("def second_largest(xs):\n    return sorted(xs)[-2] if len(xs) >= 2 else None\n", "Repeated numbers were counted twice."), ("def second_largest(xs):\n    u = sorted(set(xs))\n    return u[-2] if len(u) >= 2 else (u[-1] if u else None)\n", "A single value was returned as its own second place."), ("def second_largest(xs):\n    u = sorted(set(xs))\n    return u[0] if len(u) >= 2 else None\n", "The smallest was returned, not the second largest.")],
     "TESTS = [\n    ([3, 1, 2], 2),\n    ([5, 5, 3], 3),\n    ([4], None),\n    ([], None),\n    ([7, 7], None),\n]\n",
     "Think about duplicates, a list with one value, an empty list, and a list longer than two."),
    ("lab-tt-06-average", "Average", "average", "The mean of a list, or 0.0 for an empty list.",
     "def average(xs):\n    return sum(xs) / len(xs) if xs else 0.0\n",
     [("def average(xs):\n    return sum(xs) // len(xs) if xs else 0.0\n", "Whole-number division threw away the decimals."), ("def average(xs):\n    return sum(xs) / (len(xs) + 1) if xs else 0.0\n", "The divisor was one too large."), ("def average(xs):\n    return sum(xs) / len(xs)\n", "An empty list crashed."), ("def average(xs):\n    return sum(xs) / len(xs) if xs else None\n", "An empty list gave None.")],
     "TESTS = [\n    ([1, 2], 1.5),\n    ([4], 4.0),\n    ([], 0.0),\n    ([2, 4, 6], 4.0),\n]\n",
     "Use a list whose average is not a whole number. And do not forget the empty list."),
    ("lab-tt-07-palin", "Palindrome", "is_palindrome", "True if a text reads the same backwards, ignoring case, spaces and punctuation.",
     "def is_palindrome(s):\n    t = [c.lower() for c in s if c.isalnum()]\n    return t == t[::-1]\n",
     [("def is_palindrome(s):\n    t = [c for c in s if c.isalnum()]\n    return t == t[::-1]\n", "Upper and lower case were treated as different."), ("def is_palindrome(s):\n    t = [c.lower() for c in s]\n    return t == t[::-1]\n", "Spaces and punctuation were not ignored."), ("def is_palindrome(s):\n    t = [c.lower() for c in s if c.isalnum()]\n    return len(t) > 0 and t == t[::-1]\n", "The empty text was rejected."), ("def is_palindrome(s):\n    t = [c.lower() for c in s if c.isalnum()]\n    return not t or t[0] == t[-1]\n", "Only the first and last letters were compared.")],
     "TESTS = [\n    ('Racecar', True),\n    ('A man, a plan, a canal: Panama', True),\n    ('', True),\n    ('abca', False),\n    ('hello', False),\n]\n",
     "Try a capital letter, a sentence with punctuation, the empty text, and a word that starts and ends the same but is not a palindrome."),
    ("lab-tt-08-chunk", "Chunk a List", "chunk", "Splits a list into pieces of size n. The last piece may be shorter.",
     "def chunk(xs, n):\n    return [xs[i:i + n] for i in range(0, len(xs), n)]\n",
     [("def chunk(xs, n):\n    return [xs[i:i + n] for i in range(0, len(xs) - n + 1, n)]\n", "The short last piece was dropped."), ("def chunk(xs, n):\n    return [xs[i:i + n - 1] for i in range(0, len(xs), n)]\n", "Each piece was one item too short."), ("def chunk(xs, n):\n    return [xs[i:i + n] for i in range(1, len(xs), n)]\n", "The first item was skipped."), ("def chunk(xs, n):\n    return [xs[i:i + n] for i in range(0, len(xs), n)] or [[]]\n", "An empty list gave [[]].")],
     "TESTS = [\n    (([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]),\n    (([1, 2, 3, 4], 2), [[1, 2], [3, 4]]),\n    (([], 3), []),\n    (([1], 5), [[1]]),\n]\n",
     "Use a list that divides evenly, one that does not, an empty list and a list shorter than n."),
    ("lab-tt-09-discount", "Discount", "discount", "Orders under 100 get no discount. Otherwise take pct percent off and round to 2 decimals.",
     "def discount(price, pct):\n    if price < 100:\n        return price\n    return round(price * (100 - pct) / 100, 2)\n",
     [("def discount(price, pct):\n    if price <= 100:\n        return price\n    return round(price * (100 - pct) / 100, 2)\n", "An order of exactly 100 got no discount."), ("def discount(price, pct):\n    if price < 100:\n        return price\n    return price * (100 - pct) / 100\n", "The result was not rounded."), ("def discount(price, pct):\n    if price < 100:\n        return price\n    return round(price * pct / 100, 2)\n", "It returned the discount, not the new price."), ("def discount(price, pct):\n    return round(price * (100 - pct) / 100, 2)\n", "Small orders were discounted too.")],
     "TESTS = [\n    ((50, 10), 50),\n    ((100, 10), 90.0),\n    ((123.45, 15), 104.93),\n    ((200, 25), 150.0),\n]\n",
     "The boundary is the star here. Also try a price that needs rounding."),
    ("lab-tt-10-pin", "Valid PIN", "valid_pin", "A PIN is valid when it is exactly 4 digits.",
     "def valid_pin(s):\n    return len(s) == 4 and s.isdigit()\n",
     [("def valid_pin(s):\n    return len(s) >= 4 and s.isdigit()\n", "Longer PINs were accepted."), ("def valid_pin(s):\n    return len(s) == 4\n", "Letters were accepted."), ("def valid_pin(s):\n    return s.isdigit()\n", "Any length was accepted."), ("def valid_pin(s):\n    return len(s) == 4 and s.isalnum()\n", "Letters mixed with digits were accepted.")],
     "TESTS = [\n    ('1234', True),\n    ('123', False),\n    ('12345', False),\n    ('abcd', False),\n    ('12a4', False),\n    ('', False),\n]\n",
     "Too short, too long, letters only, and digits mixed with a letter are four different mistakes."),
]


def mutant_check(impl, fn, mutants, tests_src, starter_src):
    ns = {}
    exec(tests_src, ns)
    tests = ns["TESTS"]
    ref = {}
    exec(impl, ref)
    cases = [((c[0] if isinstance(c[0], tuple) else (c[0],)), c[1]) for c in tests]
    for a, e in cases:
        assert ref[fn](*copy.deepcopy(a)) == e, (fn, a, e)
    for src, _ in mutants:
        mn = {}
        exec(src, mn)
        dead = False
        for a, e in cases:
            try:
                if mn[fn](*copy.deepcopy(a)) != e:
                    dead = True
                    break
            except Exception:
                dead = True
                break
        assert dead, ("mutant survives", fn, src)
    for src, _ in mutants:   # each mutant must differ from the reference on SOME simple input found by the author's tests only; also check non-equivalence loosely
        assert src != impl
    # starter has no cases
    ns2 = {}
    exec(starter_src, ns2)
    assert not ns2["TESTS"]


for slug, title, fn, spec, impl, mutants, sol, hint in MUT:
    mutant_check(impl, fn, mutants, sol, STARTER_T)
    add("lab-tests", slug, title=title,
        story="A teammate rewrote " + fn + " three times. Two of the copies are wrong. You cannot see which, but tests can.",
        goal="Spec: " + fn + " " + spec[0].lower() + spec[1:] + " Write TESTS (a list of (arguments, expected) pairs). Every case must be right for the correct function, and together they must fail every buggy copy.",
        type="mutants", lang="python", fn=fn, impl=impl, mutants=[dict(code=c, note=n) for c, n in mutants], starter=STARTER_T,
        tests=[dict(kind="mutants", label="Every case is right for the correct function")] + [dict(kind="mutants", label="Bug %d is caught" % (i + 1)) for i in range(len(mutants))],
        hints=[hint, "Each bug is a plain mistake: a boundary, a forgotten case, a wrong operator. Which input would make that mistake show?", "Add one case for each kind of input listed in the first hint. Fewer, sharper cases beat many similar ones."],
        socratic=["What is the smallest input that is still interesting?", "Which input sits right on a boundary?", "Which bug escaped, and what input would reveal it?"],
        explain="In one sentence: what kind of case caught the sneakiest bug?", xp=35, skills=["testing", "edge cases", "functions"], requires=["py-16-bugfix-5"], solution=sol)

# =====================================================================================
# 3. REVIEW THE DIFF
# =====================================================================================
region("lab-review", "Review the Diff", "A teammate opened a pull request. Flag the lines that carry the mistake, and leave the harmless ones alone.", "🧐", "The Review Desk",
       "Reading a diff is a daily skill. Real reviewers find bugs without running anything.")
MARK = "  #! "


def split_marks(src):
    lines, notes = [], {}
    for i, l in enumerate(src.rstrip("\n").split("\n")):
        if MARK in l:
            l, n = l.split(MARK, 1)
            notes[i] = n
        lines.append(l)
    return lines, notes


def build_diff(old_src, new_src):
    old, onotes = split_marks(old_src)
    new, nnotes = split_marks(new_src)
    sm = difflib.SequenceMatcher(None, old, new, autojunk=False)
    out = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for k in range(i1, i2):
                out.append((" ", old[k], None))
        else:
            for k in range(i1, i2):
                out.append(("-", old[k], onotes.get(k)))
            for k in range(j1, j2):
                out.append(("+", new[k], nnotes.get(k)))
    return out, "\n".join(new) + "\n"


def run_probes(code, probes):
    ns = {}
    exec(compile(code, "<review>", "exec"), ns)
    res = []
    for p in probes:
        try:
            v = eval(p["expr"], ns)
            if p["kind"] == "raises":
                res.append(False)
            else:
                res.append(v == eval(p["expect"], {}))
        except BaseException as e:
            res.append(p["kind"] == "raises" and type(e).__name__ == p["exc"])
    return res


PRS = [
    ("lab-rd-01-average", "Simplify average", "Maya tidied up the scores helper. 'Same behaviour, fewer lines,' she says.",
     "def average(scores):\n    if not scores:  #! The empty-list guard was deleted. average([]) now divides by zero.\n        return 0  #! The fallback value went with it.\n    return sum(scores) / len(scores)\n",
     "def average(scores):\n    return sum(scores) / len(scores)\n",
     "def average(scores):\n    if not scores:\n        return 0\n    return sum(scores) / len(scores)\n",
     [dict(kind="eval", expr="average([2, 4])", expect="3.0"), dict(kind="eval", expr="average([])", expect="0")]),
    ("lab-rd-02-pages", "Page numbers", "Ravi added a helper that lists the page numbers for a book with a given number of pages.",
     "def page_numbers(total):\n    return list(range(1, total + 1))\n",
     "def page_numbers(total):\n    pages = list(range(1, total))  #! range stops before total, so the last page is missing.\n    return pages\n",
     "def page_numbers(total):\n    pages = list(range(1, total + 1))\n    return pages\n",
     [dict(kind="eval", expr="page_numbers(3)", expect="[1, 2, 3]"), dict(kind="eval", expr="page_numbers(1)", expect="[1]")]),
    ("lab-rd-03-close", "Compare prices", "Meena replaced a tolerance check with a simpler comparison.",
     "def same_price(a, b):\n    return abs(a - b) < 1e-9\n",
     "def same_price(a, b):\n    # compare the two prices\n    return a == b  #! Floats such as 0.1 + 0.2 and 0.3 are not exactly equal. The tolerance check was lost.\n",
     "def same_price(a, b):\n    # compare the two prices\n    return abs(a - b) < 1e-9\n",
     [dict(kind="eval", expr="same_price(0.1 + 0.2, 0.3)", expect="True"), dict(kind="eval", expr="same_price(1, 2)", expect="False")]),
    ("lab-rd-04-cart", "Shopping cart", "Kiran made the cart list optional so callers can skip it.",
     "def add_item(item, cart=None):\n    if cart is None:\n        cart = []\n    cart.append(item)\n    return cart\n",
     "def add_item(item, cart=[]):  #! The default list is created once and shared by every call.\n    cart.append(item)\n    return cart\n",
     "def add_item(item, cart=None):\n    if cart is None:\n        cart = []\n    cart.append(item)\n    return cart\n",
     [dict(kind="eval", expr="(add_item('a'), add_item('b'))", expect="(['a'], ['b'])")]),
    ("lab-rd-05-top", "Top scores", "Divya added a function that returns the best n scores from a sorted list.",
     "def top(scores, n):\n    return scores[:n]\n",
     "def top(scores, n):\n    count = n - 1  #! Taking n - 1 items returns one score too few.\n    return scores[:count]\n",
     "def top(scores, n):\n    count = n\n    return scores[:count]\n",
     [dict(kind="eval", expr="top([9, 8, 7, 6], 2)", expect="[9, 8]"), dict(kind="eval", expr="top([5], 1)", expect="[5]")]),
    ("lab-rd-06-middle", "Binary search middle", "Asha changed how the middle index is computed in a search helper.",
     "def middle(lo, hi):\n    return (lo + hi) // 2\n",
     "def middle(lo, hi):\n    return (lo + hi) / 2  #! A single slash gives a decimal, which cannot be a list index.\n",
     "def middle(lo, hi):\n    return (lo + hi) // 2\n",
     [dict(kind="eval", expr="middle(0, 5)", expect="2"), dict(kind="eval", expr="middle(4, 4)", expect="4")]),
    ("lab-rd-07-email", "Normalize emails", "Zoya cleaned up the email helper used before looking users up.",
     "def normalize(email):\n    return email.strip().lower()\n",
     "def normalize(email):\n    clean = email.strip()  #! The .lower() call was dropped, so A@B.com and a@b.com now look different.\n    return clean\n",
     "def normalize(email):\n    clean = email.strip().lower()\n    return clean\n",
     [dict(kind="eval", expr="normalize('  A@B.Com ')", expect="'a@b.com'")]),
    ("lab-rd-08-vote", "Voting age", "Bhavya fixed a typo in the voting check. The rule is: 18 and over may vote.",
     "def can_vote(age):\n    return age >= 18\n",
     "def can_vote(age):\n    return age > 18  #! Someone who is exactly 18 can no longer vote.\n",
     "def can_vote(age):\n    return age >= 18\n",
     [dict(kind="eval", expr="[can_vote(17), can_vote(18), can_vote(40)]", expect="[False, True, True]")]),
    ("lab-rd-09-readint", "Read a number", "Kiran made read_int 'more robust'. The contract is: bad text must raise ValueError.",
     "def read_int(text):\n    return int(text)\n",
     "def read_int(text):\n    try:\n        return int(text)\n    except:  #! A bare except hides every error.\n        return 0  #! Bad input now silently becomes 0 instead of raising ValueError.\n",
     "def read_int(text):\n    return int(text)\n",
     [dict(kind="eval", expr="read_int('42')", expect="42"), dict(kind="raises", expr="read_int('forty')", exc="ValueError")]),
    ("lab-rd-10-order", "Order total", "Meena removed 'unneeded' checks while tidying the order total.",
     "def total(qty, price):\n    if qty <= 0:\n        raise ValueError('qty must be positive')\n    return qty * price\n",
     "def total(qty, price):\n    # multiply\n    return qty * price\n",
     "def total(qty, price):\n    if qty <= 0:\n        raise ValueError('qty must be positive')\n    return qty * price\n",
     [dict(kind="eval", expr="total(2, 5)", expect="10"), dict(kind="raises", expr="total(0, 5)", exc="ValueError"), dict(kind="raises", expr="total(-1, 5)", exc="ValueError")]),
]
# For PRs 1, 2, 3, 5, 6, 7, 8, 9 the first source is the OLD version and the second the NEW (buggy) one, and the fixed version is the third.
# Review 10 removes a check; mark its removed lines in the OLD source.
PRS[9] = ("lab-rd-10-order", "Order total", "Meena removed 'unneeded' checks while tidying the order total.",
          "def total(qty, price):\n    if qty <= 0:  #! This validation line was deleted.\n        raise ValueError('qty must be positive')  #! Without it, zero or negative quantities give a zero or negative total.\n    return qty * price\n",
          "def total(qty, price):\n    # multiply\n    return qty * price\n",
          "def total(qty, price):\n    if qty <= 0:\n        raise ValueError('qty must be positive')\n    return qty * price\n",
          PRS[9][6])
# PR 1 also removes lines: the guard lines are in the OLD source for it.
PRS[0] = ("lab-rd-01-average", "Simplify average", "Maya tidied up the scores helper. 'Same behaviour, fewer lines,' she says.",
          "def average(scores):\n    if not scores:  #! The empty-list guard was deleted. average([]) now divides by zero.\n        return 0  #! The fallback value went with it.\n    return sum(scores) / len(scores)\n",
          "def average(scores):\n    return sum(scores) / len(scores)\n",
          "def average(scores):\n    if not scores:\n        return 0\n    return sum(scores) / len(scores)\n",
          PRS[0][6])
RQ = ["Which lines did this pull request actually change?", "For each changed line, what behaviour was true before and is different now?", "Can you name an input that would show the problem?"]
for slug, title, story, old, new, fixed, probes in PRS:
    # PRs 1 and 10 carry the markers in the OLD source; the others carry them in the NEW source.
    if "#!" in new:
        oldsrc, newsrc = old, new
    else:
        oldsrc, newsrc = old, new
    diff, new_clean = build_diff(oldsrc, newsrc)
    bad = [i + 1 for i, (t, s, n) in enumerate(diff) if n]
    assert bad, slug
    notes = {str(i + 1): n for i, (t, s, n) in enumerate(diff) if n}
    # probes: fixed passes, buggy fails
    pr_probes = [dict(p, label=p["expr"]) for p in probes]
    assert all(run_probes(fixed, pr_probes)), (slug, "fixed fails", run_probes(fixed, pr_probes))
    assert not all(run_probes(new_clean, pr_probes)), (slug, "buggy passes all probes")
    add("lab-review", slug, title=title, story=story,
        goal="Pull request: " + title + ". Tap the line or lines that carry the mistake. A bad added (+) line counts, and so does a removed (-) line when removing it was the mistake. Harmless changes are traps.",
        type="diffreview", lang="python", starter="", diff=[dict(t=t, s=s) for t, s, n in diff], bad=bad, notes=notes, buggy=new_clean, fixed=fixed,
        probes=pr_probes, tests=[dict(kind="flags", label="Every problem line is flagged"), dict(kind="flags", label="No harmless line is flagged")],
        hints=["There " + ("is 1 problem line" if len(bad) == 1 else "are %d problem lines" % len(bad)) + " in this diff. Ignore the context lines that did not change.",
               "Ask of each changed line: what did the code do before, and what does it do now? Try one tricky input in your head.",
               "The problem lines are number " + " and ".join(str(b) for b in bad) + " in the diff."],
        socratic=RQ, explain="In one sentence: what would you write as the review comment?", xp=30, skills=["code review", "reading code", "edge cases"], requires=["py-16-bugfix-5"],
        solution="flag lines " + ", ".join(str(b) for b in bad))

# =====================================================================================
# 4. REFACTOR CLINIC
# =====================================================================================
region("lab-refactor", "Refactor Clinic", "The code already works. Make it shorter or clearer, and keep every test green.", "🩺", "The Clinic",
       "Making working code better is a different skill from making code work.")


def refactor(slug, title, story, goal, starter, solution, alt, tests, h1, h2):
    def check(code, label):
        ns = {}
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            exec(compile(code, "<m>", "exec"), ns)
        beh, con = True, True
        for t in tests:
            k = t["kind"]
            if k == "eval":
                ok = eval(t["expr"], ns) == eval(t["expect"], {})
                beh = beh and ok
            elif k == "source":
                found = re.search(t["pattern"], code) is not None
                con = con and ((not found) if t.get("absent") else found)
            elif k == "maxlines":
                n = len([l for l in code.split("\n") if l.strip() and not l.strip().startswith("#")])
                con = con and n <= t["max"]
            else:
                raise SystemExit("unsupported " + k)
        return beh, con
    b, c = check(starter, "starter")
    assert b, (slug, "starter must already pass the behaviour tests")
    assert not c, (slug, "starter must break a style rule")
    for name, code in (("solution", solution), ("alt", alt)):
        b, c = check(code, name)
        assert b and c, (slug, name, b, c)
    add("lab-refactor", slug, title=title, story=story, goal=goal, type="write-code", starter=starter, tests=tests,
        hints=[h1, h2, solution], socratic=["What does this code do, in one sentence?", "Which part repeats or says more than it needs to?", "What must stay exactly the same?"],
        explain="In one sentence: why is your version easier to read?", xp=30, skills=["refactor", "clean code", "readability"], requires=["py-16-bugfix-5"], solution=solution, alt=alt)


E = lambda expr, expect, hidden=False, label=None: dict(kind="eval", label=label or expr, expr=expr, expect=expect, **({"hidden": True} if hidden else {}))
S = lambda pat, label, absent=False: dict(kind="source", label=label, pattern=pat, **({"absent": True} if absent else {}))
ML = lambda n: dict(kind="maxlines", max=n, label=str(n) + " lines of code or fewer")

refactor("lab-rf-01-ladder", "Retire the elif Ladder", "Six branches say almost the same thing.",
         "Keep day_type working but remove every elif and fit in 8 lines of code or fewer.",
         "def day_type(d):\n    if d == 'sat':\n        return 'weekend'\n    elif d == 'sun':\n        return 'weekend'\n    elif d == 'mon':\n        return 'weekday'\n    elif d == 'tue':\n        return 'weekday'\n    elif d == 'wed':\n        return 'weekday'\n    elif d == 'thu':\n        return 'weekday'\n    elif d == 'fri':\n        return 'weekday'\n    else:\n        return 'unknown'\n",
         "WEEKEND = {'sat', 'sun'}\nWEEKDAYS = {'mon', 'tue', 'wed', 'thu', 'fri'}\n\ndef day_type(d):\n    if d in WEEKEND:\n        return 'weekend'\n    if d in WEEKDAYS:\n        return 'weekday'\n    return 'unknown'\n",
         "def day_type(d):\n    kinds = {'sat': 'weekend', 'sun': 'weekend', 'mon': 'weekday', 'tue': 'weekday', 'wed': 'weekday', 'thu': 'weekday', 'fri': 'weekday'}\n    return kinds.get(d, 'unknown')\n",
         [E("day_type('sat')", "'weekend'"), E("day_type('wed')", "'weekday'"), E("day_type('xyz')", "'unknown'"), E("day_type('')", "'unknown'", True), E("day_type('SUN')", "'unknown'", True), S(r"\belif\b", "No elif left", True), ML(8)],
         "Two groups of days share an answer. Which data structure answers 'is this day in the group?'", "A set of weekend days and a set of weekdays, with plain ifs, removes the ladder. A dictionary lookup with .get(key, default) also works.")
refactor("lab-rf-02-comp", "Sum with a Comprehension", "Four lines to add up some squares.",
         "Rewrite total_even_squares so the function body is one line, using sum() and no explicit for statement.",
         "def total_even_squares(nums):\n    total = 0\n    for n in nums:\n        if n % 2 == 0:\n            total = total + n * n\n    return total\n",
         "def total_even_squares(nums):\n    return sum(n * n for n in nums if n % 2 == 0)\n",
         "def total_even_squares(nums):\n    return sum([n ** 2 for n in nums if n % 2 == 0])\n",
         [E("total_even_squares([1, 2, 3, 4])", "20"), E("total_even_squares([])", "0"), E("total_even_squares([5, 7])", "0", True), E("total_even_squares([-2, 2])", "8", True), S(r"\bsum\s*\(", "Uses sum()"), S(r"(?m)^\s*for\s", "No for statement", True), ML(2)],
         "sum() can add up the results of an expression written inside it.", "sum(n * n for n in nums if n % 2 == 0) adds the squares of the even numbers without a loop statement.")
refactor("lab-rf-03-bool", "Return the Condition", "An if that returns True or False is just a condition in disguise.",
         "Shorten is_adult to a single return line, with no if at all.",
         "def is_adult(age):\n    if age >= 18:\n        return True\n    else:\n        return False\n",
         "def is_adult(age):\n    return age >= 18\n",
         "def is_adult(age):\n    return not age < 18\n",
         [E("is_adult(18)", "True"), E("is_adult(17)", "False"), E("is_adult(99)", "True", True), S(r"\bif\b", "No if", True), ML(2)],
         "age >= 18 already is True or False.", "return age >= 18")
refactor("lab-rf-04-early", "Flatten with Early Returns", "Nested branches hide the real rule.",
         "Make shipping flat: remove every else: and handle the bad case first with an early return.",
         "def shipping(weight, express):\n    if weight > 0:\n        if express:\n            cost = 50\n        else:\n            cost = 20\n        return cost + weight * 2\n    else:\n        return 0\n",
         "def shipping(weight, express):\n    if weight <= 0:\n        return 0\n    base = 50 if express else 20\n    return base + weight * 2\n",
         "def shipping(weight, express):\n    if weight <= 0:\n        return 0\n    if express:\n        return 50 + weight * 2\n    return 20 + weight * 2\n",
         [E("shipping(2, True)", "54"), E("shipping(3, False)", "26"), E("shipping(0, True)", "0"), E("shipping(-1, False)", "0", True), E("shipping(1, True)", "52", True), S(r"\belse\s*:", "No else: branches", True)],
         "Which input is the odd one out? Deal with it first and return.", "if weight <= 0: return 0. After that the rest needs no else.")
refactor("lab-rf-05-enum", "Use enumerate", "range(len(...)) is a sign something simpler exists.",
         "Rewrite label_items without range(len(...)), using enumerate.",
         "def label_items(items):\n    out = []\n    for i in range(len(items)):\n        out.append(str(i + 1) + '. ' + items[i])\n    return out\n",
         "def label_items(items):\n    return [f'{i}. {item}' for i, item in enumerate(items, 1)]\n",
         "def label_items(items):\n    out = []\n    for i, item in enumerate(items, start=1):\n        out.append(str(i) + '. ' + item)\n    return out\n",
         [E("label_items(['tea', 'jam'])", "['1. tea', '2. jam']"), E("label_items([])", "[]"), E("label_items(['x'])", "['1. x']", True), S(r"range\s*\(\s*len", "No range(len(...))", True), S(r"enumerate", "Uses enumerate")],
         "enumerate(items) gives you the position and the item together.", "enumerate(items, 1) starts counting at 1, which is what the labels need.")
refactor("lab-rf-06-fstring", "Say it with an f-string", "Plus signs and str() make this hard to read.",
         "Rewrite receipt with an f-string and no + operator.",
         "def receipt(name, qty, price):\n    return name + ' x' + str(qty) + ' = ' + str(qty * price)\n",
         "def receipt(name, qty, price):\n    return f'{name} x{qty} = {qty * price}'\n",
         "def receipt(name, qty, price):\n    return '{} x{} = {}'.format(name, qty, qty * price) if False else f'{name} x{qty} = {qty * price}'\n",
         [E("receipt('tea', 2, 15)", "'tea x2 = 30'"), E("receipt('jam', 1, 40)", "'jam x1 = 40'"), E("receipt('x', 0, 5)", "'x x0 = 0'", True), S(r"\+", "No + operator", True), S(r"\bf['\"]", "Uses an f-string")],
         "An f-string starts with f before the quote and puts values inside {braces}.", "f'{name} x{qty} = {qty * price}'")
refactor("lab-rf-07-set", "A Set Instead of a Chain of ors", "Five comparisons for one idea.",
         "Rewrite is_vowel without the word or. It must still reject text longer than one letter.",
         "def is_vowel(c):\n    if c == 'a' or c == 'e' or c == 'i' or c == 'o' or c == 'u':\n        return True\n    return False\n",
         "def is_vowel(c):\n    return c in {'a', 'e', 'i', 'o', 'u'}\n",
         "VOWELS = ('a', 'e', 'i', 'o', 'u')\n\ndef is_vowel(c):\n    return c in VOWELS\n",
         [E("is_vowel('a')", "True"), E("is_vowel('b')", "False"), E("is_vowel('ae')", "False", True), E("is_vowel('')", "False", True), S(r"\bor\b", "No or", True), ML(3)],
         "Is the letter a member of a small group? Python has the word in for that.", "Careful: 'ae' in 'aeiou' is True for text, but 'ae' in {'a','e','i','o','u'} is False.")
refactor("lab-rf-08-counter", "Count with Less Code", "A classic counting loop that can lose its if/else.",
         "Rewrite word_counts without any else: and in 5 lines of code or fewer.",
         "def word_counts(words):\n    counts = {}\n    for w in words:\n        if w in counts:\n            counts[w] = counts[w] + 1\n        else:\n            counts[w] = 1\n    return counts\n",
         "from collections import Counter\n\ndef word_counts(words):\n    return dict(Counter(words))\n",
         "def word_counts(words):\n    counts = {}\n    for w in words:\n        counts[w] = counts.get(w, 0) + 1\n    return counts\n",
         [E("word_counts(['a', 'b', 'a'])", "{'a': 2, 'b': 1}"), E("word_counts([])", "{}"), E("word_counts(['x'] * 3)", "{'x': 3}", True), S(r"\belse\s*:", "No else:", True), ML(5)],
         "dict.get(key, 0) returns 0 for a missing key, so one line can replace the if/else.", "counts[w] = counts.get(w, 0) + 1, or collections.Counter.")
refactor("lab-rf-09-names", "Give Things Names", "Nobody can read single-letter names.",
         "Keep the function name f, but rename every parameter and variable to a descriptive name. No single letters from a to e may remain.",
         "def f(a, b, c):\n    d = a * b\n    e = d * c / 100\n    return d - e\n",
         "def f(price, qty, discount_pct):\n    subtotal = price * qty\n    discount = subtotal * discount_pct / 100\n    return subtotal - discount\n",
         "def f(unit_price, quantity, percent_off):\n    gross = unit_price * quantity\n    saving = gross * percent_off / 100\n    return gross - saving\n",
         [E("f(10, 3, 10)", "27.0"), E("f(5, 2, 0)", "10.0"), E("f(100, 1, 50)", "50.0", True), S(r"\b[a-e]\b", "No single-letter names a to e", True)],
         "What does each letter stand for? The formula is price times quantity, minus a percentage.", "price, qty, discount_pct, subtotal, discount")
refactor("lab-rf-10-minmax", "Let the Built-ins Work", "Two hand-made loops reinvent min and max.",
         "Rewrite stats so it has no for statement and fits in 2 lines of code.",
         "def stats(nums):\n    smallest = nums[0]\n    for n in nums:\n        if n < smallest:\n            smallest = n\n    largest = nums[0]\n    for n in nums:\n        if n > largest:\n            largest = n\n    return smallest, largest\n",
         "def stats(nums):\n    return min(nums), max(nums)\n",
         "def stats(nums):\n    return (min(nums), max(nums))\n",
         [E("stats([3, 1, 2])", "(1, 3)"), E("stats([5])", "(5, 5)"), E("stats([-2, -9, 4])", "(-9, 4)", True), S(r"(?m)^\s*for\s", "No for statement", True), ML(2)],
         "Python already has functions that find the smallest and the largest.", "return min(nums), max(nums)")


def main():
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
    data["regions"] = [r for r in data["regions"] if not r["id"].startswith("lab-")] + REGIONS
    with open(rp, "w") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print("wrote", sum(len(v) for v in OUT.values()), "missions in", len(OUT), "regions")


if __name__ == "__main__":
    main()
