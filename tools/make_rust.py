#!/usr/bin/env python3
"""v15: more Rust missions (region rust-more). Expected values come from running the reference in the in-browser Rust interpreter."""
import json, os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import make_mini as mm
import make_lang as ml   # reuses write helper (does not rewrite its own output unless run as main)
ROOT = mm.ROOT
def vals(src, exprs):
    r = subprocess.run(["node", os.path.join(ROOT, "tools", "rsrun.js")], input=json.dumps(dict(src=src if "fn main" in src else src + "\nfn main() {}\n", exprs=exprs)), capture_output=True, text=True, cwd=ROOT)
    if r.returncode: raise SystemExit(r.stderr[:500])
    return json.loads(r.stdout)["vals"]
mm.OUT.clear(); mm.REGIONS.clear()
ml.region("rust-more", "rust", "Rust Tidepools", "Option, Result, iterators, traits and lifetimes in small programs.", "🐚", "The Tidepools", "Small pools, each holding one idea from the Rust reef.", extra=False)
PREV = ["rw-10-words"]
def rs(slug, title, story, goal, sig_stub, solution, tests, h1, h2, xp=40, alt=None, skills=None):
    """tests: list of (label, expr, hidden)."""
    src = solution
    ev = vals(src, [t[1] for t in tests])
    for (l, e, h), v in zip(tests, ev): assert not v.startswith("ERR"), (slug, e, v)
    if alt:
        ev2 = vals(alt, [t[1] for t in tests]); assert ev2 == ev, (slug, "alt differs", ev2, ev)
    built = [dict(kind="rust-call", label=l, expr=e, expect=v, **({"hidden": True} if h else {})) for (l, e, h), v in zip(tests, ev)]
    starter = sig_stub + "\n\nfn main() {\n    // try your function here\n}\n"
    if alt and 'fn main' not in alt: alt += '\nfn main() {}\n'
    m = mm.base("rust-more", slug, title, story, goal, "rustcode", starter, solution + "\nfn main() {}\n" if "fn main" not in solution else solution, built, h1, h2, solution, skills or ["rust-own"], xp, list(PREV), alt, lang="rust")
    m["explain"] = "In one sentence: what did you learn from this one?"
    m.pop("project", None); m["skills"] = [x for x in m["skills"] if x != "project"]
    PREV[:] = [slug]
    return m
rs("rm-01-largest", "The Largest Number", "Find the biggest in a slice, or say there is none.", "Write largest(v: &[i32]) -> Option<i32>.",
   "fn largest(v: &[i32]) -> Option<i32> {\n    None\n}", "fn largest(v: &[i32]) -> Option<i32> {\n    let mut best: Option<i32> = None;\n    for &n in v {\n        best = match best {\n            Some(b) if b >= n => Some(b),\n            _ => Some(n),\n        };\n    }\n    best\n}",
   [("a few numbers", "largest(&[3, 9, 2])", 0), ("one number", "largest(&[5])", 0), ("empty gives None", "largest(&[])", 1), ("negatives", "largest(&[-5, -2, -9])", 1)],
   "Return None for an empty slice. Otherwise keep the best so far.", "Match on the current best: Some(b) with b >= n stays, otherwise n replaces it.", 35)
rs("rm-02-parse", "Parse or Fail", "Strings from users are not always numbers.", "Write parse_age(s: &str) -> Result<u32, String>: Ok(age) for a whole number 0 to 150, otherwise Err with the text \"not a valid age\".",
   "fn parse_age(s: &str) -> Result<u32, String> {\n    Err(String::from(\"todo\"))\n}", "fn parse_age(s: &str) -> Result<u32, String> {\n    match s.trim().parse::<u32>() {\n        Ok(n) if n <= 150 => Ok(n),\n        _ => Err(String::from(\"not a valid age\")),\n    }\n}",
   [("a good age", "parse_age(\"42\")", 0), ("not a number", "parse_age(\"abc\")", 0), ("too old", "parse_age(\"200\")", 0), ("spaces are trimmed", "parse_age(\" 7 \")", 1), ("negative", "parse_age(\"-3\")", 1)],
   "str::parse::<u32>() returns a Result.", "Match on it: Ok(n) with a guard n <= 150, and everything else is the error.", 40, skills=["rust-own", "result"])
rs("rm-03-question", "The ? Operator", "Chain two fallible steps without nested matches.", "Write add_strs(a: &str, b: &str) -> Result<i32, std::num::ParseIntError> that parses both and returns the sum, using ?.",
   "fn add_strs(a: &str, b: &str) -> Result<i32, std::num::ParseIntError> {\n    Ok(0)\n}", "fn add_strs(a: &str, b: &str) -> Result<i32, std::num::ParseIntError> {\n    let x: i32 = a.trim().parse()?;\n    let y: i32 = b.trim().parse()?;\n    Ok(x + y)\n}",
   [("two numbers", "add_strs(\"2\", \"40\")", 0), ("first is bad", "add_strs(\"x\", \"1\").is_err()", 0), ("second is bad", "add_strs(\"1\", \"y\").is_err()", 1), ("negative", "add_strs(\"-5\", \" 2 \")", 1)],
   "A ? after a Result returns the error early, or gives you the Ok value.", "let x: i32 = a.trim().parse()?; then the same for b, then Ok(x + y).", 45, skills=["rust-own", "result"])
rs("rm-04-iter-sum", "Iterator Chains", "Squares of the even numbers, summed, in one chain.", "Write even_squares(v: &[i32]) -> i32: the sum of squares of the even numbers.",
   "fn even_squares(v: &[i32]) -> i32 {\n    0\n}", "fn even_squares(v: &[i32]) -> i32 {\n    v.iter().filter(|n| **n % 2 == 0).map(|n| n * n).sum()\n}",
   [("mixed", "even_squares(&[1, 2, 3, 4])", 0), ("none even", "even_squares(&[1, 3])", 0), ("empty", "even_squares(&[])", 1), ("negative evens", "even_squares(&[-2, 3])", 1)],
   "iter(), filter(), map(), sum() read like a sentence.", "filter takes a reference to a reference, so use **n inside the closure.", 40, alt="fn even_squares(v: &[i32]) -> i32 {\n    let mut t = 0;\n    for &n in v {\n        if n % 2 == 0 {\n            t += n * n;\n        }\n    }\n    t\n}")
rs("rm-05-wordcount", "Count Words", "A HashMap counts anything.", "Write count(words: &[&str]) -> usize: the number of distinct words (case-sensitive).",
   "use std::collections::HashMap;\n\nfn count(words: &[&str]) -> usize {\n    0\n}", "use std::collections::HashMap;\n\nfn count(words: &[&str]) -> usize {\n    let mut m: HashMap<&str, i32> = HashMap::new();\n    for w in words {\n        *m.entry(w).or_insert(0) += 1;\n    }\n    m.len()\n}",
   [("repeats", "count(&[\"a\", \"b\", \"a\"])", 0), ("all different", "count(&[\"x\", \"y\", \"z\"])", 0), ("case matters", "count(&[\"A\", \"a\"])", 1), ("empty", "count(&[])", 1)],
   "A HashMap key appears once however many times you insert it.", "entry(w).or_insert(0) gives you a counter you can += into. m.len() is the number of keys.", 40, skills=["rust-own", "hashmap"])
rs("rm-06-struct", "A Struct and Its Methods", "Group data and behaviour.", "Write struct Rect { w: u32, h: u32 } with methods area(&self) -> u32 and is_square(&self) -> bool.",
   "struct Rect {\n    w: u32,\n    h: u32,\n}\n\nimpl Rect {\n}", "struct Rect {\n    w: u32,\n    h: u32,\n}\n\nimpl Rect {\n    fn area(&self) -> u32 {\n        self.w * self.h\n    }\n    fn is_square(&self) -> bool {\n        self.w == self.h\n    }\n}",
   [("area", "Rect { w: 3, h: 4 }.area()", 0), ("not square", "Rect { w: 3, h: 4 }.is_square()", 0), ("square", "Rect { w: 5, h: 5 }.is_square()", 1), ("zero", "Rect { w: 0, h: 9 }.area()", 1)],
   "Methods live inside impl Rect { ... } and take &self.", "Use self.w and self.h. Return without a semicolon.", 40, skills=["rust-own", "structs"])
rs("rm-07-trait", "Make a Trait", "Different shapes, one interface.", "Write trait Shape { fn area(&self) -> f64; } and implement it for Circle { r: f64 } (3.0 * r * r for this exercise) and Square { s: f64 }.",
   "trait Shape {\n    fn area(&self) -> f64;\n}\n\nstruct Circle {\n    r: f64,\n}\n\nstruct Square {\n    s: f64,\n}", "trait Shape {\n    fn area(&self) -> f64;\n}\n\nstruct Circle {\n    r: f64,\n}\n\nstruct Square {\n    s: f64,\n}\n\nimpl Shape for Circle {\n    fn area(&self) -> f64 {\n        3.0 * self.r * self.r\n    }\n}\n\nimpl Shape for Square {\n    fn area(&self) -> f64 {\n        self.s * self.s\n    }\n}",
   [("circle", "Circle { r: 2.0 }.area()", 0), ("square", "Square { s: 3.0 }.area()", 0), ("zero circle", "Circle { r: 0.0 }.area()", 1), ("square of 1.5", "Square { s: 1.5 }.area()", 1)],
   "impl Shape for Circle { ... } fills in the trait for one type.", "Write one impl block per type, each with fn area(&self) -> f64.", 45, skills=["rust-own", "traits"])
rs("rm-08-lifetime", "Which Reference Lives Long Enough?", "Returning a reference needs a lifetime name.", "Write longest<'a>(a: &'a str, b: &'a str) -> &'a str that returns the longer string (a on a tie).",
   "fn longest<'a>(a: &'a str, b: &'a str) -> &'a str {\n    a\n}", "fn longest<'a>(a: &'a str, b: &'a str) -> &'a str {\n    if b.len() > a.len() {\n        b\n    } else {\n        a\n    }\n}",
   [("second is longer", "longest(\"hi\", \"hello\")", 0), ("first is longer", "longest(\"hello\", \"hi\")", 0), ("tie gives the first", "longest(\"ab\", \"cd\")", 1), ("empty", "longest(\"\", \"x\")", 1)],
   "The 'a says: the result lives as long as both inputs.", "Compare lengths with .len(). On a tie, return a.", 40, skills=["rust-own", "lifetimes"])
rs("rm-09-vecmut", "Change a Vector in Place", "A mutable borrow lets a function edit the caller's data.", "Write double_all(v: &mut Vec<i32>) that doubles every number in place, then call it via the tests (they use a helper).",
   "fn double_all(v: &mut Vec<i32>) {\n}\n\nfn doubled(mut v: Vec<i32>) -> Vec<i32> {\n    double_all(&mut v);\n    v\n}", "fn double_all(v: &mut Vec<i32>) {\n    for x in v.iter_mut() {\n        *x *= 2;\n    }\n}\n\nfn doubled(mut v: Vec<i32>) -> Vec<i32> {\n    double_all(&mut v);\n    v\n}",
   [("a few", "doubled(vec![1, 2, 3])", 0), ("empty", "doubled(vec![])", 0), ("negatives", "doubled(vec![-4, 0, 5])", 1)],
   "iter_mut() gives &mut i32 items.", "Write *x *= 2 to change the value behind the reference.", 40, skills=["rust-own", "borrowing"])
rs("rm-10-enum", "Enums with Data", "A shape can be one of several things.", "Write enum Cmd { Add(i32), Mul(i32), Reset } and apply(c: Cmd, acc: i32) -> i32: Add adds, Mul multiplies, Reset gives 0.",
   "enum Cmd {\n    Add(i32),\n    Mul(i32),\n    Reset,\n}\n\nfn apply(c: Cmd, acc: i32) -> i32 {\n    acc\n}", "enum Cmd {\n    Add(i32),\n    Mul(i32),\n    Reset,\n}\n\nfn apply(c: Cmd, acc: i32) -> i32 {\n    match c {\n        Cmd::Add(n) => acc + n,\n        Cmd::Mul(n) => acc * n,\n        Cmd::Reset => 0,\n    }\n}",
   [("add", "apply(Cmd::Add(5), 10)", 0), ("multiply", "apply(Cmd::Mul(3), 4)", 0), ("reset", "apply(Cmd::Reset, 99)", 1), ("multiply by negative", "apply(Cmd::Mul(-2), 6)", 1)],
   "match must cover every variant.", "Cmd::Add(n) => acc + n, and so on for Mul and Reset.", 40, skills=["rust-own", "enums"])
rs("rm-11-split", "Parse a Line", "Split, parse, and sum a line of numbers, ignoring bad ones.", "Write sum_valid(line: &str) -> i32: split on commas, add the pieces that parse as i32, skip the rest.",
   "fn sum_valid(line: &str) -> i32 {\n    0\n}", "fn sum_valid(line: &str) -> i32 {\n    line.split(',').filter_map(|p| p.trim().parse::<i32>().ok()).sum()\n}",
   [("clean", "sum_valid(\"1,2,3\")", 0), ("with junk", "sum_valid(\"4,x,6\")", 0), ("empty", "sum_valid(\"\")", 1), ("spaces and negatives", "sum_valid(\" -2 , 10 \")", 1)],
   "split(',') gives pieces. parse() may fail.", "filter_map with .ok() keeps only the Some values.", 40, alt="fn sum_valid(line: &str) -> i32 {\n    let mut t = 0;\n    for p in line.split(',') {\n        if let Ok(n) = p.trim().parse::<i32>() {\n            t += n;\n        }\n    }\n    t\n}")
rs("rm-12-boss", "Tidepool Boss: A Tiny Bank", "Put it together: a struct, a Result and a rule.", "Write struct Account { bal: i32 } with withdraw(&mut self, n: i32) -> Result<i32, String>: Err(\"insufficient\") if n > bal, otherwise reduce and return Ok(new balance). The tests use a helper that makes an account and withdraws twice.",
   "struct Account {\n    bal: i32,\n}\n\nimpl Account {\n    fn withdraw(&mut self, n: i32) -> Result<i32, String> {\n        Ok(self.bal)\n    }\n}\n\nfn twice(bal: i32, a: i32, b: i32) -> (Result<i32, String>, Result<i32, String>) {\n    let mut acc = Account { bal };\n    let r1 = acc.withdraw(a);\n    let r2 = acc.withdraw(b);\n    (r1, r2)\n}",
   "struct Account {\n    bal: i32,\n}\n\nimpl Account {\n    fn withdraw(&mut self, n: i32) -> Result<i32, String> {\n        if n > self.bal {\n            return Err(String::from(\"insufficient\"));\n        }\n        self.bal -= n;\n        Ok(self.bal)\n    }\n}\n\nfn twice(bal: i32, a: i32, b: i32) -> (Result<i32, String>, Result<i32, String>) {\n    let mut acc = Account { bal };\n    let r1 = acc.withdraw(a);\n    let r2 = acc.withdraw(b);\n    (r1, r2)\n}",
   [("both fine", "twice(100, 30, 20)", 0), ("second fails", "twice(50, 30, 30)", 0), ("first fails", "twice(10, 20, 5)", 1), ("exactly the balance", "twice(40, 40, 0)", 1)],
   "A method that changes the struct takes &mut self.", "Check n > self.bal first and return Err early. Then subtract and return Ok(self.bal).", 70, skills=["rust-own", "structs", "result"])
for m in mm.OUT["rust-more"]: m["starter"] = m["starter"]
ml.mm = mm
if __name__ == "__main__":
    ml.write_out(None)
