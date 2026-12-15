/* AataKode mini awk (v15): the part of awk that real log and CSV one-liners use.
   BEGIN/END, patterns (/re/, comparisons), print/printf, $0 $1 $NF NF NR, -F and -v, variables, arrays with for (k in a),
   if/else, for, while, next, exit, and length substr index split toupper tolower sprintf int sqrt sub gsub match.
   Not supported: getline, user functions, output redirection, multi-dimensional arrays. Loaded in browser and Node. */
(function (root) {
  "use strict";
  const AK = typeof module !== "undefined" && module.exports ? require("./engine.js") : root.AK;
  class F { constructor(s) { this.s = s; } }           // a string that came from input (compares as a number when it looks like one)
  class AwkErr extends Error { constructor(m) { super(m); this.awk = true; } }
  class Next extends Error { } class Exit extends Error { constructor(c) { super("exit"); this.code = c; } }
  const NUMRE = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/;
  const toStr = (v) => (v === undefined || v === null ? "" : v instanceof F ? v.s : typeof v === "number" ? (Number.isInteger(v) && Math.abs(v) < 1e16 ? String(v) : String(Number(v.toPrecision(6)))) : String(v));
  const toNum = (v) => { if (v === undefined || v === null) return 0; if (typeof v === "number") return v; const m = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(toStr(v)); return m ? Number(m[0]) : 0; };
  const isNumLike = (v) => typeof v === "number" || v === undefined || (v instanceof F && NUMRE.test(v.s));
  const truthy = (v) => (v instanceof F ? (NUMRE.test(v.s) ? toNum(v) !== 0 : v.s !== "") : typeof v === "number" ? v !== 0 : toStr(v) !== "");

  function lex(src) {
    const t = []; let i = 0, prev = null;
    const regexOk = () => !prev || (prev.t === "op" && !/^[)\]]$/.test(prev.v)) || (prev.t === "kw");
    while (i < src.length) {
      const c = src[i];
      if (c === " " || c === "\t" || c === "\r") { i++; continue; }
      if (c === "\\" && src[i + 1] === "\n") { i += 2; continue; }
      if (c === "#") { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (c === "\n") { t.push(prev = { t: "op", v: ";", nl: true }); i++; continue; }
      if (/[0-9.]/.test(c) && (c !== "." || /[0-9]/.test(src[i + 1] || ""))) { const m = /^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(src.slice(i)); t.push(prev = { t: "num", v: Number(m[0]) }); i += m[0].length; continue; }
      if (c === '"') { let s = ""; i++; while (i < src.length && src[i] !== '"') { if (src[i] === "\\") { i++; const e = src[i]; s += e === "n" ? "\n" : e === "t" ? "\t" : e === "r" ? "\r" : e === "\\" ? "\\" : e === '"' ? '"' : e === "/" ? "/" : "\\" + e; i++; } else s += src[i++]; } if (i >= src.length) throw new AwkErr("non-terminated string"); i++; t.push(prev = { t: "str", v: s }); continue; }
      if (c === "/" && regexOk()) { let s = ""; i++; while (i < src.length && src[i] !== "/") { if (src[i] === "\\" && src[i + 1] === "/") { s += "/"; i += 2; } else if (src[i] === "\\") { s += src[i] + (src[i + 1] || ""); i += 2; } else s += src[i++]; } if (i >= src.length) throw new AwkErr("non-terminated regular expression"); i++; t.push(prev = { t: "re", v: s }); continue; }
      if (/[A-Za-z_]/.test(c)) { let j = i + 1; while (j < src.length && /[A-Za-z0-9_]/.test(src[j])) j++; const w = src.slice(i, j); i = j; t.push(prev = { t: /^(BEGIN|END|print|printf|if|else|for|while|in|next|exit|do|delete|getline|function)$/.test(w) ? "kw" : "id", v: w }); continue; }
      const ops = ["+=", "-=", "*=", "/=", "%=", "^=", "==", "!=", "<=", ">=", "&&", "||", "++", "--", "!~", ">>", "**"];
      const o2 = src.slice(i, i + 2); if (ops.includes(o2)) { t.push(prev = { t: "op", v: o2 === "**" ? "^" : o2 }); i += 2; continue; }
      t.push(prev = { t: "op", v: c }); i++;
    }
    t.push({ t: "eof", v: "" });
    return t;
  }

  function parse(src) {
    const toks = lex(src); let p = 0, noGt = 0, noIn = 0;
    const peek = () => toks[p], isOp = (v) => toks[p].t === "op" && toks[p].v === v, isKw = (v) => toks[p].t === "kw" && toks[p].v === v;
    const err = (m) => { throw new AwkErr(m || "syntax error"); };
    const expectOp = (v) => { if (!isOp(v)) err("syntax error: expected " + v); p++; };
    const skipSemi = () => { while (isOp(";")) p++; };
    const FUNCS = new Set(["length", "substr", "index", "split", "toupper", "tolower", "sprintf", "int", "sqrt", "sub", "gsub", "match", "sin", "cos", "exp", "log", "atan2", "rand", "srand"]);
    function primary() {
      const tk = peek();
      if (tk.t === "num") { p++; return { k: "num", v: tk.v }; }
      if (tk.t === "str") { p++; return { k: "str", v: tk.v }; }
      if (tk.t === "re") { p++; return { k: "match0", re: tk.v }; }
      if (isOp("$")) { p++; const e = incdec(); return { k: "field", e: e }; }
      if (isOp("(")) { p++; const sv = noGt, si = noIn; noGt = 0; noIn = 0; const e = expr(); noGt = sv; noIn = si; expectOp(")"); return { k: "group", e: e }; }
      if (isOp("-")) { p++; return { k: "neg", e: unaryArg() }; }
      if (isOp("+")) { p++; return { k: "pos", e: unaryArg() }; }
      if (isOp("!")) { p++; return { k: "not", e: unaryArg() }; }
      if (tk.t === "id") {
        p++;
        if (FUNCS.has(tk.v) && isOp("(")) { p++; const args = []; const sv = noGt, si = noIn; noGt = 0; noIn = 0; if (!isOp(")")) { for (;;) { args.push(expr()); if (isOp(",")) { p++; continue; } break; } } noGt = sv; noIn = si; expectOp(")"); return { k: "call", f: tk.v, args: args }; }
        if (tk.v === "length" ) return { k: "call", f: "length", args: [] };
        if (isOp("[")) { p++; const sv = noGt; noGt = 0; const ix = expr(); noGt = sv; expectOp("]"); return { k: "idx", name: tk.v, ix: ix }; }
        return { k: "var", name: tk.v };
      }
      if (tk.t === "kw" && tk.v === "length") { p++; return { k: "call", f: "length", args: [] }; }
      err("syntax error near " + (tk.v === "" ? "end of program" : JSON.stringify(String(tk.v))));
    }
    function unaryArg() { return pow(); }
    function incdec() {
      if (isOp("++") || isOp("--")) { const op = toks[p++].v; const t = primary(); return { k: "pre", op: op, t: t }; }
      let e = primary();
      if ((isOp("++") || isOp("--")) && (e.k === "var" || e.k === "idx" || e.k === "field")) { const op = toks[p++].v; e = { k: "post", op: op, t: e }; }
      return e;
    }
    function pow() { const l = incdec(); if (isOp("^")) { p++; const r = pow(); return { k: "bin", op: "^", l: l, r: r }; } return l; }
    function mul() { let l = pow(); while (isOp("*") || isOp("/") || isOp("%")) { const op = toks[p++].v; l = { k: "bin", op: op, l: l, r: pow() }; } return l; }
    function add() { let l = mul(); while (isOp("+") || isOp("-")) { const op = toks[p++].v; l = { k: "bin", op: op, l: l, r: mul() }; } return l; }
    function concat() {
      let l = add();
      for (;;) { const tk = peek(); if (tk.t === "num" || tk.t === "str" || tk.t === "id" || (tk.t === "op" && (tk.v === "$" || tk.v === "(")) || (tk.t === "kw" && tk.v === "length")) l = { k: "cat", l: l, r: add() }; else return l; }
    }
    function cmp() {
      let l = concat();
      for (;;) {
        const tk = peek();
        if (tk.t === "op" && (tk.v === "<" || tk.v === "<=" || tk.v === "==" || tk.v === "!=" || tk.v === ">=" || (tk.v === ">" && !noGt))) { p++; l = { k: "cmp", op: tk.v, l: l, r: concat() }; continue; }
        if (tk.t === "op" && (tk.v === "~" || tk.v === "!~")) { p++; l = { k: "rx", neg: tk.v === "!~", l: l, r: concat() }; continue; }
        if (!noIn && tk.t === "kw" && tk.v === "in") { p++; const a = peek(); if (a.t !== "id") err(); p++; l = { k: "in", key: l, name: a.v }; continue; }
        return l;
      }
    }
    function and() { let l = cmp(); while (isOp("&&")) { p++; skipNl(); l = { k: "and", l: l, r: cmp() }; } return l; }
    function or() { let l = and(); while (isOp("||")) { p++; skipNl(); l = { k: "or", l: l, r: and() }; } return l; }
    function skipNl() { while (isOp(";") && toks[p].nl) p++; }
    function ternary() { const c = or(); if (isOp("?")) { p++; const a = ternary(); expectOp(":"); const b = ternary(); return { k: "tern", c: c, a: a, b: b }; } return c; }
    function expr() {
      const l = ternary();
      if (peek().t === "op" && /^(=|\+=|-=|\*=|\/=|%=|\^=)$/.test(peek().v) && (l.k === "var" || l.k === "idx" || l.k === "field")) { const op = toks[p++].v; const r = expr(); return { k: "assign", op: op, t: l, e: r }; }
      return l;
    }
    function simple() {
      if (isKw("print") || isKw("printf")) {
        const kind = toks[p++].v; const args = []; noGt++;
        if (!(isOp(";") || isOp("}") || peek().t === "eof")) { for (;;) { args.push(expr()); if (isOp(",")) { p++; skipNl(); continue; } break; } }
        noGt--;
        if (isOp(">") || isOp(">>") || isOp("|")) err("output redirection is not supported here");
        return { k: kind, args: args };
      }
      if (isKw("next")) { p++; return { k: "next" }; }
      if (isKw("exit")) { p++; let e = null; if (!(isOp(";") || isOp("}") || peek().t === "eof")) e = expr(); return { k: "exit", e: e }; }
      if (isKw("delete")) { p++; const a = peek(); p++; if (isOp("[")) { p++; const ix = expr(); expectOp("]"); return { k: "delete", name: a.v, ix: ix }; } return { k: "delete", name: a.v, ix: null }; }
      if (isKw("getline") || isKw("function")) err(peek().v + " is not supported here");
      return { k: "expr", e: expr() };
    }
    function stmt() {
      skipSemi();
      if (isOp("{")) return block();
      if (isKw("if")) { p++; expectOp("("); const c = expr(); expectOp(")"); skipSemi(); const a = stmt(); const save = p; skipSemi(); if (isKw("else")) { p++; skipSemi(); const b = stmt(); return { k: "if", c: c, a: a, b: b }; } p = save; return { k: "if", c: c, a: a, b: null }; }
      if (isKw("while")) { p++; expectOp("("); const c = expr(); expectOp(")"); skipSemi(); return { k: "while", c: c, body: stmt() }; }
      if (isKw("for")) {
        p++; expectOp("(");
        if (peek().t === "id" && toks[p + 1].t === "kw" && toks[p + 1].v === "in" && toks[p + 3] && toks[p + 3].v === ")") { const v = toks[p].v, a = toks[p + 2].v; p += 4; skipSemi(); return { k: "forin", v: v, a: a, body: stmt() }; }
        let init = null, c = null, step = null;
        if (!isOp(";")) init = simple(); expectOp(";"); if (!isOp(";")) c = expr(); expectOp(";"); if (!isOp(")")) step = simple(); expectOp(")"); skipSemi();
        return { k: "for", init: init, c: c, step: step, body: stmt() };
      }
      const s = simple();
      if (!(isOp(";") || isOp("}") || peek().t === "eof")) err("syntax error near " + JSON.stringify(String(peek().v)));
      return s;
    }
    function block() { expectOp("{"); const body = []; for (;;) { skipSemi(); if (isOp("}")) { p++; break; } if (peek().t === "eof") err("missing }"); body.push(stmt()); } return { k: "block", body: body }; }
    const items = [];
    for (;;) {
      skipSemi(); if (peek().t === "eof") break;
      if (isKw("BEGIN")) { p++; items.push({ when: "begin", body: block() }); continue; }
      if (isKw("END")) { p++; items.push({ when: "end", body: block() }); continue; }
      let pat = null, pat2 = null;
      if (!isOp("{")) { pat = expr(); if (isOp(",")) { p++; pat2 = expr(); } }
      if (isOp("{")) items.push({ when: "main", pat: pat, pat2: pat2, body: block() }); else items.push({ when: "main", pat: pat, pat2: pat2, body: { k: "block", body: [{ k: "print", args: [] }] } });
    }
    return items;
  }

  function sprintf(args) {
    const fmt = toStr(args[0]); let ai = 1;
    return fmt.replace(/%([-+ 0#]*)(\d+|\*)?(?:\.(\d+))?([diouxXeEfgGcs%])/g, (m, fl, w, pr, c) => {
      if (c === "%") return "%";
      if (w === "*") w = String(toNum(args[ai++]));
      const a = args[ai++]; let s;
      if (c === "d" || c === "i") { const n = Math.trunc(toNum(a)); s = String(Math.abs(n)); if (pr != null) s = s.padStart(Number(pr), "0"); s = (n < 0 ? "-" : fl.includes("+") ? "+" : fl.includes(" ") ? " " : "") + s; }
      else if (c === "u") s = String(Math.abs(Math.trunc(toNum(a))));
      else if (c === "o") s = Math.trunc(toNum(a)).toString(8);
      else if (c === "x") s = Math.trunc(toNum(a)).toString(16);
      else if (c === "X") s = Math.trunc(toNum(a)).toString(16).toUpperCase();
      else if (c === "f") { const n = toNum(a); s = n.toFixed(pr == null ? 6 : Number(pr)); if (fl.includes("+") && n >= 0) s = "+" + s; }
      else if (c === "e" || c === "E") { s = toNum(a).toExponential(pr == null ? 6 : Number(pr)).replace(/e([+-])(\d)$/, "e$10$2"); if (c === "E") s = s.toUpperCase(); }
      else if (c === "g" || c === "G") s = String(Number(toNum(a).toPrecision(pr == null ? 6 : Math.max(1, Number(pr)))));
      else if (c === "c") s = typeof a === "number" ? String.fromCharCode(a) : toStr(a).slice(0, 1);
      else { s = toStr(a); if (pr != null) s = s.slice(0, Number(pr)); }
      const wn = w ? Number(w) : 0;
      if (s.length < wn) s = fl.includes("-") ? s.padEnd(wn) : (fl.includes("0") && "dfeEgGiuxXo".includes(c) ? (/^[-+ ]/.test(s) ? s[0] + s.slice(1).padStart(wn - 1, "0") : s.padStart(wn, "0")) : s.padStart(wn));
      return s;
    });
  }

  function run(src, text, opts) {
    opts = opts || {};
    let items; try { items = parse(src); } catch (e) { if (e.awk) return { out: "", err: "awk: " + e.message + "\n", code: 2 }; throw e; }
    const vars = Object.create(null), arrs = Object.create(null); let out = "", steps = 0;
    Object.keys(opts.vars || {}).forEach((k) => { vars[k] = new F(String(opts.vars[k])); });
    vars.OFS = " "; vars.FS = opts.fs != null ? opts.fs : " "; vars.NR = 0; vars.NF = 0; vars.ORS = "\n"; vars.OFMT = "%.6g";
    let rec = "", fields = [];
    const tick = () => { if (++steps > 400000) throw new AwkErr("program ran too long (stopped)"); };
    function splitRec(s) {
      const fs = toStr(vars.FS);
      if (fs === " ") return s.split(/[ \t\n]+/).filter((x, i, a) => x !== "" || (false && i === 0 && a.length === 1));
      if (fs === "\t") return s.split("\t");
      if (fs.length === 1 && !/[\\^$.|?*+()\[\]{}]/.test(fs)) return s.split(fs);
      if (fs.length === 1) return s.split(fs);
      return s.split(new RegExp(fs));
    }
    function setRec(s) { rec = s; fields = s === "" ? [] : splitRec(s); vars.NF = fields.length; }
    function rebuild() { rec = fields.join(toStr(vars.OFS)); vars.NF = fields.length; }
    const getField = (n) => { n = Math.trunc(n); if (n === 0) return new F(rec); if (n < 0) throw new AwkErr("trying to access out of range field " + n); return n <= fields.length ? new F(fields[n - 1]) : undefined; };
    const setField = (n, v) => { n = Math.trunc(n); if (n === 0) { setRec(toStr(v)); return; } while (fields.length < n) fields.push(""); fields[n - 1] = toStr(v); rebuild(); };
    const A = (name) => arrs[name] || (arrs[name] = Object.create(null));
    const key = (v) => toStr(v);
    function lv(t) { return t; }
    function getv(t) {
      if (t.k === "var") { if (t.name === "NF") return vars.NF; return vars[t.name]; }
      if (t.k === "idx") return A(t.name)[key(ev(t.ix))];
      if (t.k === "field") return getField(toNum(ev(t.e)));
    }
    function setv(t, v) {
      if (t.k === "var") { vars[t.name] = v; if (t.name === "NF") { const n = Math.trunc(toNum(v)); while (fields.length < n) fields.push(""); fields.length = n; rebuild(); } return; }
      if (t.k === "idx") { A(t.name)[key(ev(t.ix))] = v; return; }
      if (t.k === "field") setField(toNum(ev(t.e)), v);
    }
    const reCache = {};
    const re = (s) => reCache[s] || (reCache[s] = new RegExp(s));
    function compare(op, a, b) {
      let c;
      if (isNumLike(a) && isNumLike(b)) { const x = toNum(a), y = toNum(b); c = x < y ? -1 : x > y ? 1 : 0; } else { const x = toStr(a), y = toStr(b); c = x < y ? -1 : x > y ? 1 : 0; }
      return op === "<" ? c < 0 : op === "<=" ? c <= 0 : op === "==" ? c === 0 : op === "!=" ? c !== 0 : op === ">" ? c > 0 : c >= 0;
    }
    function ev(e) {
      tick();
      switch (e.k) {
        case "num": return e.v; case "str": return e.v; case "group": return ev(e.e);
        case "var": case "idx": case "field": return getv(e);
        case "match0": return re(e.re).test(rec) ? 1 : 0;
        case "neg": return -toNum(ev(e.e)); case "pos": return toNum(ev(e.e)); case "not": return truthy(ev(e.e)) ? 0 : 1;
        case "cat": return toStr(ev(e.l)) + toStr(ev(e.r));
        case "bin": { const a = toNum(ev(e.l)), b = toNum(ev(e.r)); switch (e.op) { case "+": return a + b; case "-": return a - b; case "*": return a * b; case "/": if (b === 0) throw new AwkErr("division by zero"); return a / b; case "%": if (b === 0) throw new AwkErr("division by zero in %"); return a % b; case "^": return Math.pow(a, b); } break; }
        case "cmp": return compare(e.op, ev(e.l), ev(e.r)) ? 1 : 0;
        case "rx": { const s = toStr(ev(e.l)); const r = e.r.k === "match0" ? e.r.re : toStr(ev(e.r)); const m = re(r).test(s); return (e.neg ? !m : m) ? 1 : 0; }
        case "in": return Object.prototype.hasOwnProperty.call(A(e.name), key(ev(e.key))) ? 1 : 0;
        case "and": return truthy(ev(e.l)) && truthy(ev(e.r)) ? 1 : 0;
        case "or": return truthy(ev(e.l)) || truthy(ev(e.r)) ? 1 : 0;
        case "tern": return truthy(ev(e.c)) ? ev(e.a) : ev(e.b);
        case "assign": { let v; if (e.op === "=") v = ev(e.e); else { const a = toNum(getv(e.t)), b = toNum(ev(e.e)); v = e.op === "+=" ? a + b : e.op === "-=" ? a - b : e.op === "*=" ? a * b : e.op === "/=" ? a / b : e.op === "%=" ? a % b : Math.pow(a, b); } setv(e.t, v); return v; }
        case "pre": { const v = toNum(getv(e.t)) + (e.op === "++" ? 1 : -1); setv(e.t, v); return v; }
        case "post": { const o = toNum(getv(e.t)); setv(e.t, o + (e.op === "++" ? 1 : -1)); return o; }
        case "call": return call(e);
      }
      throw new AwkErr("cannot evaluate " + e.k);
    }
    function call(e) {
      const a = e.args, s0 = () => toStr(ev(a[0]));
      switch (e.f) {
        case "length": if (!a.length) return rec.length; if (a[0].k === "var" && arrs[a[0].name] && !(a[0].name in vars)) return Object.keys(arrs[a[0].name]).length; return s0().length;
        case "substr": { const s = s0(); let st = Math.round(toNum(ev(a[1]))), n = a.length > 2 ? Math.round(toNum(ev(a[2]))) : Infinity; if (st < 1) { n += st - 1; st = 1; } return n <= 0 ? "" : s.substr(st - 1, n === Infinity ? undefined : n); }
        case "index": return s0().indexOf(toStr(ev(a[1]))) + 1;
        case "toupper": return s0().toUpperCase(); case "tolower": return s0().toLowerCase();
        case "int": return Math.trunc(toNum(ev(a[0]))); case "sqrt": return Math.sqrt(toNum(ev(a[0]))); case "sin": return Math.sin(toNum(ev(a[0]))); case "cos": return Math.cos(toNum(ev(a[0]))); case "exp": return Math.exp(toNum(ev(a[0]))); case "log": return Math.log(toNum(ev(a[0]))); case "atan2": return Math.atan2(toNum(ev(a[0])), toNum(ev(a[1]))); case "rand": return 0.5; case "srand": return 0;
        case "sprintf": return sprintf(a.map(ev));
        case "split": { const s = s0(); const name = a[1].name; const arr = {}; const sep = a.length > 2 ? (a[2].k === "match0" ? a[2].re : toStr(ev(a[2]))) : toStr(vars.FS); const parts = s === "" ? [] : sep === " " ? s.split(/[ \t\n]+/).filter(Boolean) : sep.length === 1 ? s.split(sep) : s.split(new RegExp(sep)); parts.forEach((x, i) => { arr[String(i + 1)] = new F(x); }); arrs[name] = Object.assign(Object.create(null), arr); return parts.length; }
        case "sub": case "gsub": { const r = a[0].k === "match0" ? a[0].re : toStr(ev(a[0])); const rep = toStr(ev(a[1])).replace(/\\&/g, "\u0001").replace(/&/g, "$&").replace(/\u0001/g, "&"); const target = a[2] || { k: "field", e: { k: "num", v: 0 } }; const cur = toStr(getv(target)); let n = 0; const rg = new RegExp(r, e.f === "gsub" ? "g" : ""); const res = cur.replace(rg, (...m) => { n++; return rep.replace(/\$&/g, m[0]); }); if (n) setv(target, res); return n; }
        case "match": { const s = s0(); const r = a[1].k === "match0" ? a[1].re : toStr(ev(a[1])); const m = new RegExp(r).exec(s); vars.RSTART = m ? m.index + 1 : 0; vars.RLENGTH = m ? m[0].length : -1; return vars.RSTART; }
      }
      throw new AwkErr("function " + e.f + " is not supported");
    }
    function fmtOut(v) { return typeof v === "number" ? (Number.isInteger(v) ? String(v) : sprintf(["%.6g", v])) : toStr(v); }
    function exec(s) {
      tick();
      switch (s.k) {
        case "block": s.body.forEach(exec); return;
        case "expr": ev(s.e); return;
        case "print": out += (s.args.length ? s.args.map((x) => fmtOut(ev(x))).join(toStr(vars.OFS)) : rec) + toStr(vars.ORS); return;
        case "printf": { const v = s.args.map(ev); out += sprintf(v); return; }
        case "if": if (truthy(ev(s.c))) exec(s.a); else if (s.b) exec(s.b); return;
        case "while": while (truthy(ev(s.c))) exec(s.body); return;
        case "for": if (s.init) exec(s.init); while (!s.c || truthy(ev(s.c))) { exec(s.body); if (s.step) exec(s.step); } return;
        case "forin": Object.keys(A(s.a)).forEach((k) => { vars[s.v] = isNaN(Number(k)) ? k : new F(k); exec(s.body); }); return;
        case "next": throw new Next();
        case "exit": throw new Exit(s.e ? toNum(ev(s.e)) : 0);
        case "delete": if (s.ix) delete A(s.name)[key(ev(s.ix))]; else arrs[s.name] = Object.create(null); return;
      }
      throw new AwkErr("cannot run " + s.k);
    }
    let code = 0;
    try {
      const begin = items.filter((i) => i.when === "begin"), main = items.filter((i) => i.when === "main"), end = items.filter((i) => i.when === "end");
      const ranges = new Map();
      try { begin.forEach((i) => exec(i.body)); } catch (e) { if (e instanceof Exit) { code = e.code; throw new Exit(code); } throw e; }
      if (main.length || end.length) {
        const lines = text === "" ? [] : text.split("\n"); if (lines.length && lines[lines.length - 1] === "") lines.pop();
        try {
          for (const ln of lines) {
            vars.NR = toNum(vars.NR) + 1; setRec(ln);
            try {
              for (const it of main) {
                let hit;
                if (!it.pat) hit = true;
                else if (it.pat2) { let on = ranges.get(it); if (!on) { if (truthy(ev(it.pat))) { on = true; } } if (on) { hit = true; ranges.set(it, !truthy(ev(it.pat2))); } else hit = false; }
                else hit = truthy(ev(it.pat));
                if (hit) exec(it.body);
              }
            } catch (e) { if (!(e instanceof Next)) throw e; }
          }
        } catch (e) { if (!(e instanceof Exit)) throw e; code = e.code; }
        try { end.forEach((i) => exec(i.body)); } catch (e) { if (e instanceof Exit) code = e.code; else throw e; }
      }
    } catch (e) {
      if (e instanceof Exit) code = e.code; else if (e && e.awk) return { out: out, err: "awk: " + e.message + "\n", code: 2 }; else throw e;
    }
    return { out: out, err: "", code: code };
  }
  AK.awkRun = run;
})(typeof window !== "undefined" ? window : globalThis);
