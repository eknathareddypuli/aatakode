/* AataKode Rust subset: lexer, parser and static checker. A small, honest slice of Rust that runs in the browser with no compiler.
   Static errors use real rustc codes (E0384, E0596, E0308, E0004, E0425, E0061); the runtime adds E0382 (use after move) and panics.
   Limits are listed in AK.RUST_LIMITS. Runtime lives in rusteval2.js. */
(function (root) {
  "use strict";
  const AK = root.AK || (root.AK = {});
  class RustErr extends Error { constructor(code, msg, line, col, note) { super(msg); this.code = code; this.line = line || 0; this.col = col || 0; this.note = note || ""; } }

  /* ---------------------------------------------------------------- lexer */
  const OPS = ["<<=", ">>=", "..=", "...", "::", "->", "=>", "==", "!=", "<=", ">=", "&&", "||", "+=", "-=", "*=", "/=", "%=", "^=", "&=", "|=", "<<", ">>", ".."];
  function lex(src) {
    const T = []; let i = 0, line = 1, col = 1; const n = src.length;
    const adv = (k) => { for (let j = 0; j < k; j++) { if (src[i] === "\n") { line++; col = 1; } else col++; i++; } };
    while (i < n) {
      const c = src[i];
      if (c === " " || c === "\t" || c === "\r" || c === "\n") { adv(1); continue; }
      if (c === "/" && src[i + 1] === "/") { while (i < n && src[i] !== "\n") adv(1); continue; }
      if (c === "/" && src[i + 1] === "*") { let d = 1; adv(2); while (i < n && d) { if (src[i] === "/" && src[i + 1] === "*") { d++; adv(2); } else if (src[i] === "*" && src[i + 1] === "/") { d--; adv(2); } else adv(1); } continue; }
      const L = line, Cc = col, push = (t, v, extra) => T.push(Object.assign({ t: t, v: v, line: L, col: Cc }, extra || {}));
      if (c === "b" && src[i + 1] === "'") { let k = i + 2, ch; if (src[k] === "\\") { const e = src[k + 1]; ch = e === "n" ? 10 : e === "t" ? 9 : e === "0" ? 0 : e.charCodeAt(0); k += 2; } else { ch = src.charCodeAt(k); k += 1; } if (src[k] === "'") { push("int", ch, { suf: "u8" }); adv(k + 1 - i); continue; } }
      if (/[A-Za-z_]/.test(c)) { let j = i; while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++; push("id", src.slice(i, j)); adv(j - i); continue; }
      if (/[0-9]/.test(c)) {
        const prevDot = T.length && T[T.length - 1].v === "." && T[T.length - 1].t === "op"; let j = i, isF = false, txt;
        if (c === "0" && /[xbo]/.test(src[i + 1] || "")) { j = i + 2; while (j < n && /[0-9a-fA-F_]/.test(src[j])) j++; txt = src.slice(i, j).replace(/_/g, ""); push("int", Number(txt)); adv(j - i); continue; }
        while (j < n && /[0-9_]/.test(src[j])) j++;
        if (!prevDot && src[j] === "." && /[0-9]/.test(src[j + 1] || "")) { isF = true; j++; while (j < n && /[0-9_]/.test(src[j])) j++; }
        if (!prevDot && /[eE]/.test(src[j] || "") && /[0-9+-]/.test(src[j + 1] || "")) { isF = true; j++; if (/[+-]/.test(src[j])) j++; while (j < n && /[0-9]/.test(src[j])) j++; }
        txt = src.slice(i, j).replace(/_/g, ""); let suf = ""; const m = /^(i8|i16|i32|i64|i128|isize|u8|u16|u32|u64|u128|usize|f32|f64)/.exec(src.slice(j)); if (m) { suf = m[1]; j += suf.length; }
        if (suf[0] === "f") isF = true;
        push(isF ? "float" : "int", Number(txt), { suf: suf }); adv(j - i); continue;
      }
      if (c === '"') {
        let j = i + 1, s = "";
        while (j < n && src[j] !== '"') {
          if (src[j] === "\\") { const e = src[j + 1]; if (e === "n") s += "\n"; else if (e === "t") s += "\t"; else if (e === "r") s += "\r"; else if (e === "0") s += "\0"; else if (e === "\n") { j += 2; while (/\s/.test(src[j] || "")) j++; continue; } else s += e; j += 2; } else { s += src[j]; j++; }
        }
        if (j >= n) throw new RustErr("E0765", "unterminated double quote string", L, Cc);
        push("str", s); adv(j + 1 - i); continue;
      }
      if (c === "'") {
        if (src[i + 1] === "\\" && src[i + 3] === "'") { const e = src[i + 2]; push("char", e === "n" ? "\n" : e === "t" ? "\t" : e === "0" ? "\0" : e); adv(4); continue; }
        if (src[i + 2] === "'" && src[i + 1] !== "'") { push("char", src[i + 1]); adv(3); continue; }
        const cp = String.fromCodePoint(src.codePointAt(i + 1)); if (src[i + 1 + cp.length] === "'") { push("char", cp); adv(2 + cp.length); continue; }
        let j = i + 1; while (j < n && /[A-Za-z0-9_]/.test(src[j])) j++; push("life", src.slice(i, j)); adv(j - i); continue;
      }
      let op = OPS.find((o) => src.startsWith(o, i)); if (!op) op = c;
      if (!"+-*/%^!&|=<>@.,;:#?$(){}[]~".includes(op[0])) throw new RustErr("E0000", "unknown start of token: " + c, L, Cc);
      push("op", op); adv(op.length);
    }
    T.push({ t: "eof", v: "<eof>", line: line, col: col }); return T;
  }

  /* ---------------------------------------------------------------- parser */
  function parse(src) {
    const T = lex(src); let p = 0;
    const peek = (k) => T[Math.min(p + (k || 0), T.length - 1)], isOp = (v, k) => { const t = peek(k); return t.t === "op" && t.v === v; }, isId = (v, k) => { const t = peek(k); return t.t === "id" && t.v === v; };
    const err = (msg, t) => { t = t || peek(); return new RustErr("E0000", msg, t.line, t.col); };
    const next = () => T[p++];
    const eatOp = (v) => { if (isOp(v)) { p++; return true; } return false; };
    const eatId = (v) => { if (isId(v)) { p++; return true; } return false; };
    const wantOp = (v) => { if (isOp(v)) return next(); const t = peek(); throw err("expected `" + v + "`, found `" + t.v + "`", t); };
    const wantId = () => { const t = peek(); if (t.t !== "id") throw err("expected identifier, found `" + t.v + "`", t); p++; return t.v; };
    const splitGt = () => { const t = peek(); if (t.t === "op" && (t.v === ">>" || t.v === ">=" || t.v === ">>=")) { T[p] = Object.assign({}, t, { v: t.v.slice(1), col: t.col + 1 }); return true; } return false; };
    const wantGt = () => { if (isOp(">")) { p++; return; } if (splitGt()) return; throw err("expected `>`, found `" + peek().v + "`"); };
    function skipAttrs() { const d = []; while (isOp("#")) { p++; eatOp("!"); wantOp("["); let depth = 1, txt = []; while (depth && peek().t !== "eof") { const t = next(); if (t.v === "[") depth++; else if (t.v === "]") depth--; if (depth) txt.push(t.v); } const s = txt.join(" "); if (/^derive/.test(s)) s.replace(/[A-Z][A-Za-z]*/g, (m) => { d.push(m); return m; }); } return d; }
    function parseType() {
      if (eatOp("&&")) { return "&&" + parseType(); }
      if (eatOp("&")) { if (peek().t === "life") p++; const m = eatId("mut"); return "&" + (m ? "mut " : "") + parseType(); }
      if (eatOp("*")) { eatId("const") || eatId("mut"); return "*" + parseType(); }
      if (eatOp("(")) { const a = []; while (!isOp(")")) { a.push(parseType()); if (!eatOp(",")) break; } wantOp(")"); return a.length === 0 ? "()" : "(" + a.join(", ") + (a.length === 1 ? "," : "") + ")"; }
      if (eatOp("[")) { const e = parseType(); let r = "[" + e; if (eatOp(";")) { r += "; " + parseExpr(0, true) .t; } wantOp("]"); return r + "]"; }
      if (eatOp("!")) return "!";
      if (isId("dyn") || isId("impl")) { p++; let s = parseType(); while (eatOp("+")) { if (peek().t === "life") p++; else parseType(); } return s; }
      if (isId("fn") || isId("Fn") || isId("FnMut") || isId("FnOnce")) { const nm = next().v; wantOp("("); const a = []; while (!isOp(")")) { a.push(parseType()); if (!eatOp(",")) break; } wantOp(")"); let r = nm + "(" + a.join(", ") + ")"; if (eatOp("->")) r += " -> " + parseType(); return r; }
      let s = ""; if (eatOp("::")) s = "::";
      for (;;) {
        s += wantId();
        if (isOp("<")) { p++; const a = []; while (!isOp(">") && !isOp(">>") && !isOp(">=") && !isOp(">>=")) { if (peek().t === "life") { p++; } else if (peek().t === "int") { a.push(String(next().v)); } else { if (peek().t === "id" && isOp("=", 1)) { p += 2; } a.push(parseType()); } if (!eatOp(",")) break; } wantGt(); s += "<" + a.join(", ") + ">"; }
        if (isOp("::") && peek(1).t === "id") { p++; s += "::"; continue; }
        break;
      }
      return s;
    }
    function parseGenerics() { const g = []; if (!isOp("<")) return g; p++; while (!isOp(">")) { if (peek().t === "life") { p++; if (eatOp(":")) { while (peek().t === "life" || isOp("+")) p++; } } else { eatId("const"); g.push(wantId()); if (eatOp(":")) { parseType(); while (eatOp("+")) { if (peek().t === "life") p++; else parseType(); } } if (eatOp("=")) parseType(); } if (!eatOp(",")) break; } wantGt(); return g; }
    function skipWhere() { if (eatId("where")) { while (!isOp("{") && !isOp(";")) { if (peek().t === "life") p++; else parseType(); if (eatOp(":")) { for (;;) { if (peek().t === "life") p++; else parseType(); if (!eatOp("+")) break; } } if (!eatOp(",")) break; } } }

    function parsePat() {
      const first = parsePat1(); if (!isOp("|")) return first;
      const alts = [first]; while (eatOp("|")) alts.push(parsePat1()); return { t: "por", alts: alts, line: first.line };
    }
    function parsePat1() {
      const t = peek(), line = t.line, col = t.col;
      if (t.t === "id" && t.v === "_") { p++; return { t: "pwild", line: line }; }
      if (eatOp("&&")) { return { t: "pref", pat: { t: "pref", pat: parsePat1(), line: line }, line: line }; }
      if (eatOp("&")) { eatId("mut"); return { t: "pref", pat: parsePat1(), line: line }; }
      if (eatOp("(")) { const a = []; while (!isOp(")")) { a.push(parsePat()); if (!eatOp(",")) break; } wantOp(")"); return { t: "ptup", items: a, line: line }; }
      if (eatOp("[")) { const a = []; while (!isOp("]")) { if (eatOp("..")) a.push({ t: "prest" }); else a.push(parsePat()); if (!eatOp(",")) break; } wantOp("]"); return { t: "pslice", items: a, line: line }; }
      const lit = (neg) => { const x = next(); let v = x.v; if (neg) v = -v; return { t: "plit", kind: x.t, v: v, line: line }; };
      const litStart = () => { const q = peek(); return q.t === "int" || q.t === "float" || q.t === "str" || q.t === "char" || (q.t === "id" && (q.v === "true" || q.v === "false")) || (isOp("-") && (peek(1).t === "int" || peek(1).t === "float")); };
      if (litStart()) {
        let a; if (eatOp("-")) a = lit(true); else if (peek().t === "id") { a = { t: "plit", kind: "bool", v: next().v === "true", line: line }; } else a = lit(false);
        if (isOp("..=") || isOp("..") || isOp("...")) { const inc = next().v !== ".."; let hi = null; if (litStart()) { hi = eatOp("-") ? lit(true) : lit(false); } return { t: "prange", lo: a.v, hi: hi ? hi.v : null, incl: inc, line: line }; }
        return a;
      }
      if (t.t === "id" && (t.v === "ref" || t.v === "mut")) { p++; const mu = t.v === "mut"; if (t.v === "ref") eatId("mut"); const nm = wantId(); return { t: "pbind", name: nm, mut: mu, line: line, col: col }; }
      if (t.t === "id") {
        let path = [wantId()]; while (isOp("::")) { p++; if (isOp("<")) { parseType(); continue; } path.push(wantId()); }
        if (isOp("(")) { p++; const a = []; while (!isOp(")")) { if (eatOp("..")) a.push({ t: "prest" }); else a.push(parsePat()); if (!eatOp(",")) break; } wantOp(")"); return { t: "ptuple", path: path, items: a, line: line }; }
        if (isOp("{") ) { p++; const f = []; let rest = false; while (!isOp("}")) { if (eatOp("..")) { rest = true; break; } let mu = eatId("mut"), nm = wantId(); if (eatOp(":")) f.push({ name: nm, pat: parsePat() }); else f.push({ name: nm, pat: { t: "pbind", name: nm, mut: mu, line: line } }); if (!eatOp(",")) break; } wantOp("}"); return { t: "pstruct", path: path, fields: f, rest: rest, line: line }; }
        if (path.length === 1 && !/^[A-Z]/.test(path[0])) { if (eatOp("@")) { const sub = parsePat1(); return { t: "pbind", name: path[0], mut: false, sub: sub, line: line, col: col }; } return { t: "pbind", name: path[0], mut: false, line: line, col: col }; }
        if (isOp("..=") || isOp("..")) { /* const range */ }
        return { t: "ppath", path: path, line: line };
      }
      throw err("expected pattern, found `" + t.v + "`", t);
    }

    const BIN = { "||": [1, 2], "&&": [2, 3], "==": [4, 5], "!=": [4, 5], "<": [4, 5], ">": [4, 5], "<=": [4, 5], ">=": [4, 5], "|": [6, 7], "^": [7, 8], "&": [8, 9], "<<": [9, 10], ">>": [9, 10], "+": [10, 11], "-": [10, 11], "*": [12, 13], "/": [12, 13], "%": [12, 13] };
    const ASSIGN = { "=": 1, "+=": 1, "-=": 1, "*=": 1, "/=": 1, "%=": 1, "^=": 1, "&=": 1, "|=": 1, "<<=": 1, ">>=": 1 };
    function parseExpr(minbp, noStruct) {
      let lhs = parseUnary(noStruct);
      for (;;) {
        const t = peek();
        if (t.t === "id" && t.v === "as") { p++; const ty = parseType(); lhs = { t: "cast", e: lhs, ty: ty, line: t.line, col: t.col }; continue; }
        if (t.t !== "op") break;
        if (ASSIGN[t.v]) { if (minbp > 0) break; p++; const rhs = parseExpr(0, noStruct); lhs = { t: "assign", op: t.v, lhs: lhs, rhs: rhs, line: t.line, col: t.col }; continue; }
        if (t.v === ".." || t.v === "..=") {
          if (minbp > 3) break; p++; let hi = null; const q = peek();
          if (!(q.t === "eof" || (q.t === "op" && [")", "]", "}", ",", ";", "{", "=>"].includes(q.v) && !(q.v === "{" && !noStruct)))) hi = parseExpr(4, noStruct);
          lhs = { t: "range", lo: lhs, hi: hi, incl: t.v === "..=", line: t.line, col: t.col }; continue;
        }
        const bp = BIN[t.v]; if (!bp || bp[0] < minbp) break;
        p++; const rhs = parseExpr(bp[1], noStruct);
        lhs = { t: "bin", op: t.v, l: lhs, r: rhs, line: t.line, col: t.col };
      }
      return lhs;
    }
    function parseUnary(noStruct) {
      const t = peek();
      if (t.t === "op") {
        if (t.v === "-" || t.v === "!" || t.v === "*") { p++; const e = parseUnary(noStruct); return { t: "un", op: t.v, e: e, line: t.line, col: t.col }; }
        if (t.v === "&" || t.v === "&&") { p++; const m = eatId("mut"); const e = parseUnary(noStruct); return { t: "ref", mut: m, e: e, line: t.line, col: t.col }; }
        if (t.v === "..") { p++; const q = peek(); let hi = null; if (!(q.t === "op" && [")", "]", "}", ",", ";"].includes(q.v))) hi = parseExpr(4, noStruct); return { t: "range", lo: null, hi: hi, incl: false, line: t.line, col: t.col }; }
      }
      return parsePostfix(parsePrimary(noStruct), noStruct);
    }
    function parseArgs(close) { const a = []; while (!isOp(close)) { a.push(parseExpr(0)); if (!eatOp(",")) break; } wantOp(close); return a; }
    function parsePostfix(e, noStruct) {
      for (;;) {
        const t = peek();
        if (t.t !== "op") break;
        if (t.v === "(") { p++; const a = parseArgs(")"); e = { t: "call", f: e, args: a, line: t.line, col: t.col }; continue; }
        if (t.v === "[") { p++; const i = parseExpr(0); wantOp("]"); e = { t: "index", e: e, i: i, line: t.line, col: t.col }; continue; }
        if (t.v === "?") { p++; e = { t: "try", e: e, line: t.line, col: t.col }; continue; }
        if (t.v === ".") {
          p++; const n = peek();
          if (n.t === "int") { p++; e = { t: "field", e: e, name: String(n.v), line: n.line, col: n.col }; continue; }
          if (n.t === "float") { p++; const parts = String(n.v).split("."); e = { t: "field", e: { t: "field", e: e, name: parts[0], line: n.line, col: n.col }, name: parts[1] || "0", line: n.line, col: n.col }; continue; }
          const name = wantId(); let targs = null;
          if (isOp("::")) { p++; wantOp("<"); targs = []; while (!isOp(">") && !isOp(">>")) { targs.push(parseType()); if (!eatOp(",")) break; } wantGt(); }
          if (isOp("(")) { p++; const a = parseArgs(")"); e = { t: "mcall", e: e, name: name, args: a, targs: targs, line: n.line, col: n.col }; }
          else e = { t: "field", e: e, name: name, line: n.line, col: n.col };
          continue;
        }
        break;
      }
      return e;
    }
    function parseBlock() {
      const open = wantOp("{"), stmts = []; let tail = null;
      while (!isOp("}")) {
        if (peek().t === "eof") throw err("this file contains an unclosed delimiter", open);
        if (eatOp(";")) continue;
        const st = parseStmt();
        if (st.t === "expr" && !st.semi) { if (isOp("}")) { tail = st.e; break; } if (!BLOCKLIKE[st.e.t]) throw err("expected `;`, found `" + peek().v + "`"); }
        stmts.push(st);
      }
      wantOp("}"); return { t: "block", stmts: stmts, tail: tail, line: open.line, col: open.col };
    }
    const BLOCKLIKE = { if: 1, match: 1, while: 1, loop: 1, for: 1, block: 1 };
    function startsItem() { const t = peek(); if (isOp("#")) return true; if (t.t !== "id") return false; if (["fn", "struct", "enum", "impl", "trait", "use", "const", "static", "mod", "type", "pub"].includes(t.v)) { if (t.v === "const" && peek(1).t === "id" && peek(1).v !== "fn" && !/^[A-Z_0-9]+$/.test(peek(1).v)) return false; return true; } return false; }
    function parseStmt() {
      const t = peek();
      if (isId("let")) {
        p++; const pat = parsePat(); let ty = null, init = null, els = null; if (eatOp(":")) ty = parseType(); if (eatOp("=")) { init = parseExpr(0); if (isId("else")) { p++; els = parseBlock(); } } wantOp(";");
        return { t: "let", pat: pat, ty: ty, init: init, els: els, line: t.line, col: t.col };
      }
      if (startsItem()) { const it = parseItem(); return { t: "item", item: it, line: t.line }; }
      const e = parseExprStmt(); let semi = false; if (eatOp(";")) semi = true;
      return { t: "expr", e: e, semi: semi, line: t.line, col: t.col };
    }
    function parseExprStmt() { const t = peek(); if (t.t === "id" && BLOCKSTART[t.v] || isOp("{")) { const e = parsePrimary(false); if (isOp(".") || isOp("?")) return parseFullFrom(parsePostfix(e, false)); return e; } return parseExpr(0); }
    const BLOCKSTART = { if: 1, match: 1, while: 1, loop: 1, for: 1, unsafe: 1 };
    function parseFullFrom(lhs) { return lhs; }
    function parseIf() {
      const t = next(); let cond;
      if (isId("let")) { p++; const pat = parsePat(); wantOp("="); const e = parseExpr(0, true); cond = { t: "letcond", pat: pat, e: e, line: t.line }; } else cond = parseExpr(0, true);
      const then = parseBlock(); let els = null;
      if (eatId("else")) { if (isId("if")) els = parseIf(); else els = parseBlock(); }
      return { t: "if", cond: cond, then: then, els: els, line: t.line, col: t.col };
    }
    function parsePrimary(noStruct) {
      const t = peek(), line = t.line, col = t.col;
      if (t.t === "int") { p++; return { t: "int", v: t.v, suf: t.suf || "", line: line, col: col }; }
      if (t.t === "float") { p++; return { t: "float", v: t.v, line: line, col: col }; }
      if (t.t === "str") { p++; return { t: "str", v: t.v, line: line, col: col }; }
      if (t.t === "char") { p++; return { t: "char", v: t.v, line: line, col: col }; }
      if (t.t === "life" && isOp(":", 1)) { p += 2; const e = parsePrimary(noStruct); e.label = t.v; return e; }
      if (t.t === "op") {
        if (t.v === "(") { p++; const a = []; let trailing = false; while (!isOp(")")) { a.push(parseExpr(0)); trailing = false; if (eatOp(",")) trailing = true; else break; } wantOp(")"); if (a.length === 1 && !trailing) return { t: "paren", e: a[0], line: line, col: col }; return { t: "tuple", items: a, line: line, col: col }; }
        if (t.v === "[") { p++; if (eatOp("]")) return { t: "array", items: [], line: line, col: col }; const f = parseExpr(0); if (eatOp(";")) { const n = parseExpr(0); wantOp("]"); return { t: "arrayrep", e: f, n: n, line: line, col: col }; } const a = [f]; while (eatOp(",")) { if (isOp("]")) break; a.push(parseExpr(0)); } wantOp("]"); return { t: "array", items: a, line: line, col: col }; }
        if (t.v === "{") { return parseBlock(); }
        if (t.v === "|" || t.v === "||") {
          p++; const params = []; if (t.v === "|") { while (!isOp("|")) { const pat = parsePat1(); let ty = null; if (eatOp(":")) ty = parseType(); params.push({ pat: pat, ty: ty }); if (!eatOp(",")) break; } wantOp("|"); }
          let ret = null; if (eatOp("->")) ret = parseType(); const body = ret ? parseBlock() : parseExpr(0, noStruct); return { t: "closure", params: params, body: body, line: line, col: col };
        }
      }
      if (t.t === "id") {
        const v = t.v;
        if (v === "true" || v === "false") { p++; return { t: "bool", v: v === "true", line: line, col: col }; }
        if (v === "if") return parseIf();
        if (v === "move" && (isOp("|", 1) || isOp("||", 1))) { p++; return parsePrimary(noStruct); }
        if (v === "unsafe" && isOp("{", 1)) { p++; return parseBlock(); }
        if (v === "match") { p++; const sc = parseExpr(0, true); wantOp("{"); const arms = []; while (!isOp("}")) { skipAttrs(); const pat = parsePat(); let guard = null; if (eatId("if")) guard = parseExpr(0); wantOp("=>"); const body = parseExprStmt(); const ar = { pat: pat, guard: guard, body: body, line: pat.line }; arms.push(ar); if (!eatOp(",") && !(BLOCKLIKE[body.t] || isOp("}"))) throw err("expected `,` following `match` arm"); } wantOp("}"); return { t: "match", e: sc, arms: arms, line: line, col: col }; }
        if (v === "while") { p++; let cond; if (isId("let")) { p++; const pat = parsePat(); wantOp("="); const e = parseExpr(0, true); cond = { t: "letcond", pat: pat, e: e, line: line }; } else cond = parseExpr(0, true); const body = parseBlock(); return { t: "while", cond: cond, body: body, line: line, col: col }; }
        if (v === "loop") { p++; return { t: "loop", body: parseBlock(), line: line, col: col }; }
        if (v === "for") { p++; const pat = parsePat(); if (!eatId("in")) throw err("expected `in`"); const it = parseExpr(0, true); const body = parseBlock(); return { t: "for", pat: pat, it: it, body: body, line: line, col: col }; }
        if (v === "return") { p++; let e = null; if (!(isOp(";") || isOp("}") || isOp(")") || isOp(","))) e = parseExpr(0, noStruct); return { t: "return", e: e, line: line, col: col }; }
        if (v === "break") { p++; let label = null; if (peek().t === "life") label = next().v; let e = null; if (!(isOp(";") || isOp("}") || isOp(")") || isOp(","))) e = parseExpr(0, noStruct); return { t: "break", e: e, label: label, line: line, col: col }; }
        if (v === "continue") { p++; let label = null; if (peek().t === "life") label = next().v; return { t: "continue", label: label, line: line, col: col }; }
        /* path, macro, struct literal */
        const path = [wantId()]; let targs = null;
        for (;;) { if (isOp("::")) { p++; if (isOp("<")) { p++; targs = []; while (!isOp(">") && !isOp(">>")) { targs.push(parseType()); if (!eatOp(",")) break; } wantGt(); continue; } path.push(wantId()); continue; } break; }
        if (isOp("!") && path.length === 1 && (isOp("(", 1) || isOp("[", 1) || isOp("{", 1))) {
          p++; const open = next().v, close = open === "(" ? ")" : open === "[" ? "]" : "}";
          if (v === "vec") { if (eatOp(close)) return { t: "macro", name: v, args: [], line: line, col: col }; const f = parseExpr(0); if (eatOp(";")) { const n = parseExpr(0); wantOp(close); return { t: "vecrep", e: f, n: n, line: line, col: col }; } const a = [f]; while (eatOp(",")) { if (isOp(close)) break; a.push(parseExpr(0)); } wantOp(close); return { t: "macro", name: v, args: a, line: line, col: col }; }
          return { t: "macro", name: v, args: parseArgs(close), line: line, col: col };
        }
        if (isOp("{") && !noStruct && /^[A-Z]/.test(path[path.length - 1])) {
          const save = p; p++; const f = []; let base = null, ok = true;
          while (!isOp("}")) { if (eatOp("..")) { base = parseExpr(0); break; } const nt = peek(); if (nt.t !== "id") { ok = false; break; } p++; if (eatOp(":")) f.push({ name: nt.v, e: parseExpr(0), line: nt.line }); else f.push({ name: nt.v, e: { t: "path", path: [nt.v], line: nt.line, col: nt.col }, line: nt.line }); if (!eatOp(",")) break; }
          if (ok && eatOp("}")) return { t: "structlit", path: path, fields: f, base: base, line: line, col: col };
          p = save;
        }
        return { t: "path", path: path, targs: targs, line: line, col: col };
      }
      throw err("expected expression, found `" + t.v + "`", t);
    }

    function parseFn(derives, selfTy) {
      const t = peek(); eatId("const"); eatId("unsafe"); eatId("async"); if (eatId("extern")) { if (peek().t === "str") p++; }
      if (!eatId("fn")) throw err("expected `fn`"); const name = wantId(), gen = parseGenerics(); wantOp("(");
      const params = []; let selfKind = null;
      while (!isOp(")")) {
        skipAttrs();
        if (isOp("&") && (isId("self", 1) || (isId("mut", 1) && isId("self", 2)) || (peek(1).t === "life"))) {
          const save = p; p++; if (peek().t === "life") p++; const mu = eatId("mut");
          if (eatId("self")) { selfKind = mu ? "mutref" : "ref"; if (!eatOp(",")) break; continue; } p = save;
        }
        if (isId("self") || (isId("mut") && isId("self", 1))) { const mu = eatId("mut"); p++; selfKind = "val"; if (mu) selfKind = "valmut"; if (eatOp(":")) parseType(); if (!eatOp(",")) break; continue; }
        const pt = peek(); const pat = parsePat1(); wantOp(":"); const ty = parseType(); params.push({ pat: pat, ty: ty, line: pt.line }); if (!eatOp(",")) break;
      }
      wantOp(")"); let ret = null; if (eatOp("->")) ret = parseType(); skipWhere();
      let body = null; if (isOp("{")) body = parseBlock(); else wantOp(";");
      return { t: "fn", name: name, gen: gen, params: params, selfKind: selfKind, ret: ret, body: body, line: t.line, col: t.col };
    }
    function parseItem() {
      const derives = skipAttrs(); const vis = eatId("pub"); if (vis && isOp("(")) { p++; while (!isOp(")")) p++; p++; }
      const t = peek();
      if (isId("fn") || ((isId("const") || isId("unsafe") || isId("async")) && (isId("fn", 1) || isId("unsafe", 1)))) return parseFn();
      if (eatId("use")) { while (!isOp(";")) p++; p++; return { t: "use" }; }
      if (eatId("mod")) { wantId(); if (isOp("{")) { const b = parseItems("}"); wantOp("}"); return { t: "mod", items: b }; } wantOp(";"); return { t: "use" }; }
      if (eatId("type")) { wantId(); parseGenerics(); wantOp("="); parseType(); wantOp(";"); return { t: "use" }; }
      if (isId("const") || isId("static")) { p++; eatId("mut"); const name = wantId(); wantOp(":"); const ty = parseType(); wantOp("="); const e = parseExpr(0); wantOp(";"); return { t: "const", name: name, ty: ty, e: e, line: t.line }; }
      if (eatId("struct")) {
        const name = wantId(), gen = parseGenerics(); skipWhere();
        if (eatOp(";")) return { t: "struct", name: name, fields: [], tuple: false, unit: true, derives: derives, line: t.line };
        if (isOp("(")) { p++; const f = []; while (!isOp(")")) { skipAttrs(); eatId("pub"); f.push({ name: String(f.length), ty: parseType() }); if (!eatOp(",")) break; } wantOp(")"); skipWhere(); wantOp(";"); return { t: "struct", name: name, fields: f, tuple: true, derives: derives, line: t.line }; }
        wantOp("{"); const f = []; while (!isOp("}")) { skipAttrs(); const v = eatId("pub"); if (v && isOp("(")) { p++; while (!isOp(")")) p++; p++; } const fn = wantId(); wantOp(":"); f.push({ name: fn, ty: parseType() }); if (!eatOp(",")) break; } wantOp("}");
        return { t: "struct", name: name, fields: f, tuple: false, derives: derives, line: t.line };
      }
      if (eatId("enum")) {
        const name = wantId(); parseGenerics(); skipWhere(); wantOp("{"); const vs = [];
        while (!isOp("}")) { skipAttrs(); const vn = wantId(); const v = { name: vn, kind: "unit", fields: [] }; if (isOp("(")) { p++; v.kind = "tuple"; while (!isOp(")")) { v.fields.push(parseType()); if (!eatOp(",")) break; } wantOp(")"); } else if (isOp("{")) { p++; v.kind = "struct"; while (!isOp("}")) { const fn = wantId(); wantOp(":"); v.fields.push({ name: fn, ty: parseType() }); if (!eatOp(",")) break; } wantOp("}"); } if (eatOp("=")) { v.disc = parseExpr(0).v; } vs.push(v); if (!eatOp(",")) break; }
        wantOp("}"); return { t: "enum", name: name, variants: vs, derives: derives, line: t.line };
      }
      if (eatId("trait")) { const name = wantId(); parseGenerics(); if (eatOp(":")) { for (;;) { if (peek().t === "life") p++; else parseType(); if (!eatOp("+")) break; } } skipWhere(); wantOp("{"); const ms = []; while (!isOp("}")) { skipAttrs(); if (isId("type")) { while (!isOp(";")) p++; p++; continue; } ms.push(parseFn()); } wantOp("}"); return { t: "trait", name: name, methods: ms, line: t.line }; }
      if (eatId("impl")) {
        parseGenerics(); let first = parseType(), trait = null, target = first; if (eatId("for")) { trait = first.replace(/<.*$/, "").replace(/^.*::/, ""); target = parseType(); } skipWhere();
        wantOp("{"); const ms = []; while (!isOp("}")) { skipAttrs(); eatId("pub"); if (isId("type")) { while (!isOp(";")) p++; p++; continue; } if (isId("const") && !isId("fn", 1)) { p++; const cn = wantId(); wantOp(":"); const cty = parseType(); wantOp("="); const ce = parseExpr(0); wantOp(";"); ms.push({ t: "const", name: cn, ty: cty, e: ce }); continue; } ms.push(parseFn(null, target)); } wantOp("}");
        return { t: "impl", target: target.replace(/<.*$/, ""), trait: trait, methods: ms, line: t.line };
      }
      throw err("expected item, found `" + t.v + "`", t);
    }
    function parseItems(end) { const a = []; while (!(end ? isOp(end) : peek().t === "eof")) { if (eatOp(";")) continue; a.push(parseItem()); } return a; }
    return { items: parseItems(null) };
  }

  /* ---------------------------------------------------------------- static checker */
  const MUTATORS = new Set(["push", "push_str", "pop", "insert", "remove", "clear", "sort", "sort_by", "sort_by_key", "sort_unstable", "reverse", "extend", "truncate", "swap", "drain", "retain", "dedup", "entry", "iter_mut", "append", "resize", "push_back", "push_front", "pop_front", "pop_back", "get_mut", "values_mut", "last_mut", "first_mut", "swap_remove", "fill"]);
  const DEFAULT_DERIVE = {};
  function check(ast) {
    const errs = []; const fns = {}, enums = {}, structs = {}, mutMethods = new Set();
    const E = (code, msg, line, col, note) => errs.push({ code: code, line: line, col: col, msg: msg, note: note || "" });
    const items = []; (function flat(a) { a.forEach((it) => { if (it.t === "mod") flat(it.items); else items.push(it); }); })(ast.items);
    items.forEach((it) => {
      if (it.t === "fn") fns[it.name] = it;
      else if (it.t === "enum") enums[it.name] = it;
      else if (it.t === "struct") structs[it.name] = it;
      else if (it.t === "impl") it.methods.forEach((m) => { if (m.t === "fn" && m.selfKind === "mutref") mutMethods.add(m.name); });
      else if (it.t === "trait") it.methods.forEach((m) => { if (m.selfKind === "mutref") mutMethods.add(m.name); });
    });
    const consts = {}; items.forEach((it) => { if (it.t === "const") consts[it.name] = 1; });
    const typeNames = new Set(Object.keys(structs).concat(Object.keys(enums)));
    const PRIM = new Set(["i8", "i16", "i32", "i64", "i128", "isize", "u8", "u16", "u32", "u64", "u128", "usize", "f32", "f64", "bool", "char", "String", "str", "Vec", "Option", "Result", "HashMap", "HashSet", "BTreeMap", "BTreeSet", "VecDeque", "Box", "Rc", "RefCell", "Self", "std", "core", "i32::MAX", "fmt"]);
    const BUILTIN_FN = new Set(["Some", "None", "Ok", "Err", "drop", "Box", "String", "Vec", "main"]);
    function scopeStack() { return [new Map()]; }
    function checkFn(fn, selfName) {
      if (!fn.body) return;
      const sc = scopeStack(); const lookup = (n) => { for (let i = sc.length - 1; i >= 0; i--) if (sc[i].has(n)) return sc[i].get(n); return null; };
      const decl = (name, info) => sc[sc.length - 1].set(name, info);
      fn.params.forEach((pr) => bindPat(pr.pat, { mut: !!pr.pat.mut, owned: !/^&/.test(pr.ty), ref: /^&/.test(pr.ty), refMut: /^&mut/.test(pr.ty), param: true }, decl));
      if (fn.selfKind) decl("self", { mut: fn.selfKind === "valmut", owned: fn.selfKind === "val" || fn.selfKind === "valmut", ref: fn.selfKind === "ref" || fn.selfKind === "mutref", refMut: fn.selfKind === "mutref", selfRef: fn.selfKind === "ref", param: true });
      (fn.gen || []).forEach((g) => decl(g, { type: 1 }));
      const retNonUnit = fn.ret && fn.ret !== "()" && fn.ret !== "!";
      if (retNonUnit) checkTail(fn);
      walkBlock(fn.body, true);
      function bindPat(pat, info, d) {
        if (pat.t === "pbind") d(pat.name, Object.assign({}, info, { mut: info.mut || pat.mut })); else if (pat.t === "ptup" || pat.t === "ptuple" || pat.t === "pslice") pat.items.forEach((x) => { if (x.t !== "prest") bindPat(x, Object.assign({}, info, { owned: false, unknown: true }), d); });
        else if (pat.t === "pstruct") pat.fields.forEach((f) => bindPat(f.pat, Object.assign({}, info, { owned: false, unknown: true }), d)); else if (pat.t === "pref") bindPat(pat.pat, info, d); else if (pat.t === "por") pat.alts.forEach((a) => bindPat(a, info, d));
      }
      function checkTail(f) {
        const b = f.body; if (b.tail) return; const last = b.stmts[b.stmts.length - 1];
        if (!last) { E("E0308", "mismatched types", f.line, f.col, "expected `" + f.ret + "`, found `()`"); return; }
        const diverges = (e) => e && (e.t === "return" || e.t === "loop" || (e.t === "macro" && ["panic", "unreachable", "todo", "unimplemented"].includes(e.name)) || (e.t === "if" && e.els && diverges(e.then.tail || (e.then.stmts.length ? e.then.stmts[e.then.stmts.length - 1].e : null)) && (e.els.t === "block" ? diverges(e.els.tail || (e.els.stmts.length ? e.els.stmts[e.els.stmts.length - 1].e : null)) : diverges(e.els))) || (e.t === "match" && e.arms.every((a) => diverges(a.body.t === "block" ? (a.body.tail || (a.body.stmts.length ? a.body.stmts[a.body.stmts.length - 1].e : null)) : a.body))));
        if (last.t === "expr" && diverges(last.e)) return;
        if (last.t === "expr" && (last.e.t === "while" || last.e.t === "for") ) { E("E0308", "mismatched types", f.line, f.col, "expected `" + f.ret + "`, found `()`"); return; }
        if (last.t === "expr" && last.semi) { const l = last.e; E("E0308", "mismatched types", f.line, f.col, "the function body ends in a statement; remove the semicolon after the last expression"); return; }
        if (last.t === "let" || last.t === "item") E("E0308", "mismatched types", f.line, f.col, "expected `" + f.ret + "`, found `()`");
      }
      function walkBlock(b, noScope) {
        if (!noScope) sc.push(new Map()); else sc.push(new Map());
        b.stmts.forEach(walkStmt); if (b.tail) walkE(b.tail); sc.pop();
      }
      function ownedInit(e) {
        if (!e) return "deferred";
        switch (e.t) { case "int": case "float": case "str": case "char": case "bool": case "tuple": case "array": case "arrayrep": case "structlit": case "vecrep": return "owned"; case "macro": return e.name === "vec" || e.name === "format" ? "owned" : "unknown"; case "ref": return "ref"; case "paren": return ownedInit(e.e);
          case "call": if (e.f.t === "path") { const pth = e.f.path; if (pth.length === 2 && ["new", "from", "with_capacity", "default"].includes(pth[1]) && /^(Vec|String|HashMap|HashSet|BTreeMap|BTreeSet|VecDeque)$/.test(pth[0])) return "owned"; if (pth.length === 2 && typeNames.has(pth[0])) return "unknown"; if (pth.length === 1 && fns[pth[0]]) { const r = fns[pth[0]].ret || ""; return r && !/[&<]/.test(r) ? "owned" : "unknown"; } } return "unknown";
          case "mcall": return ["to_string", "to_owned", "clone", "to_uppercase", "to_lowercase"].includes(e.name) ? "owned" : "unknown"; case "bin": return e.op === "+" || e.op === "-" || e.op === "*" || e.op === "/" ? ownedInit(e.l) === "owned" ? "owned" : "unknown" : "owned"; case "un": return e.op === "*" ? "unknown" : "owned"; case "cast": return "owned"; default: return "unknown"; }
      }
      function walkStmt(s) {
        if (s.t === "let") {
          if (s.init) walkE(s.init);
          if (s.ty && s.init) typeCheckLit(s.ty, s.init);
          const kind = ownedInit(s.init);
          bindPat(s.pat, { mut: !!s.pat.mut, owned: kind === "owned", ref: kind === "ref", refMut: kind === "ref" && s.init && s.init.mut, deferred: kind === "deferred", unknown: kind === "unknown" }, decl);
          if (s.els) walkBlock(s.els);
        } else if (s.t === "item") { if (s.item.t === "fn") checkFn(s.item); }
        else if (s.t === "expr") walkE(s.e);
      }
      function typeCheckLit(ty, e) {
        const lit = e.t === "paren" ? e.e : e; const isNum = /^(i8|i16|i32|i64|i128|isize|u8|u16|u32|u64|u128|usize|f32|f64)$/.test(ty), isInt = isNum && ty[0] !== "f";
        let bad = false;
        if ((lit.t === "str") && (isNum || ty === "bool" || ty === "char" || ty === "String")) bad = true;
        else if (lit.t === "int" && (ty === "bool" || ty === "char" || ty === "String" || ty === "&str" || ty[0] === "f" && isNum && !lit.suf)) bad = ty[0] !== "f" ? true : false;
        else if (lit.t === "float" && (isInt || ty === "bool" || ty === "String" || ty === "&str")) bad = true;
        else if (lit.t === "bool" && (isNum || ty === "String" || ty === "&str" || ty === "char")) bad = true;
        else if (lit.t === "char" && (isNum || ty === "String" || ty === "&str" || ty === "bool")) bad = true;
        else if (lit.t === "int" && isNum && ty[0] !== "f" && lit.suf && lit.suf !== ty) bad = true;
        if (bad) E("E0308", "mismatched types", lit.line, lit.col, "expected `" + ty + "`");
      }
      function rootOf(e) { while (e && (e.t === "field" || e.t === "index" || e.t === "paren")) e = e.e; return e; }
      function viaDeref(e) { while (e) { if (e.t === "un" && e.op === "*") return true; if (e.t === "field" || e.t === "index" || e.t === "paren") e = e.e; else return false; } return false; }
      function needMut(root, line, col, what, isAssign, full) {
        if (!root || root.t !== "path" || root.path.length !== 1) return; const nm = root.path[0], info = lookup(nm); if (!info || info.type || info.unknown) return;
        if (info.mut || info.refMut || info.deferred) return;
        if (info.ref && !info.selfRef) { if (info.param && !info.refMut && !isAssign && what === "borrow") { E("E0596", "cannot borrow `*" + nm + "` as mutable, as it is behind a `&` reference", line, col); } return; }
        if (info.selfRef && what === "borrow" ) { E("E0596", "cannot borrow `" + exprText(full) + "` as mutable, as it is behind a `&` reference", line, col); return; }
        if (info.selfRef) { E("E0594", "cannot assign to `" + exprText(full) + "`, which is behind a `&` reference", line, col); return; }
        if (!info.owned) return;
        if (isAssign) { if (full.t === "path") E("E0384", "cannot assign twice to immutable variable `" + nm + "`", line, col); else E("E0594", "cannot assign to `" + exprText(full) + "`, as `" + nm + "` is not declared as mutable", line, col); }
        else E("E0596", "cannot borrow `" + nm + "` as mutable, as it is not declared as mutable", line, col);
      }
      function exprText(e) { if (!e) return "?"; if (e.t === "path") return e.path.join("::"); if (e.t === "field") return exprText(e.e) + "." + e.name; if (e.t === "index") return exprText(e.e) + "[..]"; if (e.t === "paren") return exprText(e.e); if (e.t === "un") return e.op + exprText(e.e); return "value"; }
      function walkE(e) {
        if (!e) return;
        switch (e.t) {
          case "path": {
            if (e.path.length === 1) { const n = e.path[0]; if (!lookup(n) && !fns[n] && !consts[n] && !typeNames.has(n) && !BUILTIN_FN.has(n) && !PRIM.has(n) && !/^[A-Z]/.test(n) && n !== "self") E("E0425", "cannot find value `" + n + "` in this scope", e.line, e.col); }
            break;
          }
          case "assign": {
            walkE(e.rhs); walkE(e.lhs);
            if (e.lhs.t === "path" || e.lhs.t === "field" || e.lhs.t === "index") { if (!viaDeref(e.lhs)) { const root = rootOf(e.lhs); if (root && root.t === "path") { const info = lookup(root.path[0]); if (info && info.deferred && e.lhs.t === "path" && e.op === "=") { info.deferred = false; info.mut = false; info.once = true; } else needMut(root, e.lhs.line, e.lhs.col, "assign", true, e.lhs); } } }
            break;
          }
          case "ref": { walkE(e.e); if (e.mut && !viaDeref(e.e)) { const root = rootOf(e.e); if (root && root.t === "path") needMut(root, e.line, e.col, "borrow", false, e.e); } break; }
          case "mcall": {
            walkE(e.e); e.args.forEach(walkE);
            if (MUTATORS.has(e.name) || mutMethods.has(e.name)) { if (!(e.e.t === "un")) { const root = rootOf(e.e); if (root && root.t === "path" && e.e.t !== "call" && e.e.t !== "mcall") { const info = lookup(root.path[0]); if (info && (e.e.t === "path" || e.e.t === "field" || e.e.t === "index")) { if (!(MUTATORS.has(e.name) && !mutMethods.has(e.name) && info.unknown)) needMut(root, e.line, e.col, "borrow", false, e.e); } } } }
            break;
          }
          case "call": {
            walkE(e.f); e.args.forEach(walkE);
            if (e.f.t === "path" && e.f.path.length === 1 && fns[e.f.path[0]] && !lookup(e.f.path[0])) { const f = fns[e.f.path[0]]; if (f.params.length !== e.args.length) E("E0061", "this function takes " + f.params.length + " argument" + (f.params.length === 1 ? "" : "s") + " but " + e.args.length + " argument" + (e.args.length === 1 ? " was" : "s were") + " supplied", e.line, e.col); }
            break;
          }
          case "let": break;
          case "block": walkBlock(e); break;
          case "if": { walkCond(e.cond, e.then, true); if (e.els) walkE(e.els); break; }
          case "while": walkCond(e.cond, e.body, true); break;
          case "loop": walkBlock(e.body); break;
          case "for": { walkE(e.it); sc.push(new Map()); bindPat(e.pat, { owned: false, unknown: true }, decl); walkBlock(e.body); sc.pop(); break; }
          case "match": {
            walkE(e.e);
            e.arms.forEach((a) => { sc.push(new Map()); bindPat(a.pat, { owned: false, unknown: true }, decl); if (a.guard) walkE(a.guard); walkE(a.body); sc.pop(); });
            checkExhaustive(e); break;
          }
          case "closure": { sc.push(new Map()); e.params.forEach((pp) => bindPat(pp.pat, { owned: false, unknown: true, mut: true }, decl)); walkE(e.body); sc.pop(); break; }
          case "bin": walkE(e.l); walkE(e.r); break;
          case "un": case "paren": case "cast": case "try": case "field": walkE(e.e); break;
          case "index": walkE(e.e); walkE(e.i); break;
          case "tuple": case "array": e.items.forEach(walkE); break;
          case "arrayrep": case "vecrep": walkE(e.e); walkE(e.n); break;
          case "range": walkE(e.lo); walkE(e.hi); break;
          case "macro": e.args.forEach(walkE); break;
          case "structlit": e.fields.forEach((f) => walkE(f.e)); if (e.base) walkE(e.base); break;
          case "return": case "break": walkE(e.e); break;
          default: break;
        }
      }
      function walkCond(cond, body, scoped) {
        if (cond.t === "letcond") { walkE(cond.e); sc.push(new Map()); bindPat(cond.pat, { owned: false, unknown: true }, decl); walkBlock(body); sc.pop(); }
        else { walkE(cond); walkBlock(body); }
      }
      function patPaths(p2, out) { if (p2.t === "por") p2.alts.forEach((a) => patPaths(a, out)); else if (p2.t === "ppath" || p2.t === "ptuple" || p2.t === "pstruct") out.push({ path: p2.path, irrefutable: p2.t !== "ppath" ? p2.items ? p2.items.every(irref) : p2.fields.every((f) => irref(f.pat)) : true }); else if (p2.t === "pbind" && !p2.sub) out.push({ wild: true }); else if (p2.t === "pwild") out.push({ wild: true }); }
      function irref(p2) { return p2.t === "pwild" || (p2.t === "pbind" && !p2.sub) || p2.t === "prest" || (p2.t === "ptup" && p2.items.every(irref)); }
      function checkExhaustive(m) {
        const seen = {}; let wild = false, enumName = null;
        for (const a of m.arms) { if (a.guard) continue; const out = []; patPaths(a.pat, out); for (const o of out) { if (o.wild) { wild = true; } else if (o.path.length === 2 && enums[o.path[0]]) { enumName = o.path[0]; if (o.irrefutable) seen[o.path[1]] = 1; } else if (o.path.length === 1 && (o.path[0] === "Some" || o.path[0] === "None" || o.path[0] === "Ok" || o.path[0] === "Err")) { seen["#" + o.path[0]] = o.irrefutable !== false ? 1 : seen["#" + o.path[0]]; } } }
        if (wild) return;
        if (enumName) { const miss = enums[enumName].variants.filter((v) => !seen[v.name]).map((v) => "`" + enumName + "::" + v.name + (v.kind === "tuple" ? "(_)" : v.kind === "struct" ? " { .. }" : "") + "`"); if (miss.length) E("E0004", "non-exhaustive patterns: " + miss.join(", ") + " not covered", m.line, m.col); return; }
        if (seen["#Some"] && !seen["#None"]) E("E0004", "non-exhaustive patterns: `None` not covered", m.line, m.col);
        else if (seen["#None"] && !seen["#Some"]) E("E0004", "non-exhaustive patterns: `Some(_)` not covered", m.line, m.col);
        else if (seen["#Ok"] && !seen["#Err"]) E("E0004", "non-exhaustive patterns: `Err(_)` not covered", m.line, m.col);
        else if (seen["#Err"] && !seen["#Ok"]) E("E0004", "non-exhaustive patterns: `Ok(_)` not covered", m.line, m.col);
        else if (m.arms.length && m.arms.every((a) => { const o = []; patPaths(a.pat, o); return !o.length; })) { const lits = m.arms.every((a) => a.pat.t === "plit" || a.pat.t === "prange" || a.pat.t === "por"); if (lits) { const b = m.arms.some((a) => a.pat.t === "plit" && a.pat.kind === "bool"); if (!b) E("E0004", "non-exhaustive patterns: `_` not covered", m.line, m.col); } }
      }
    }
    items.forEach((it) => { if (it.t === "fn") checkFn(it); else if (it.t === "impl") it.methods.forEach((m) => { if (m.t === "fn") checkFn(m, it.target); }); else if (it.t === "trait") it.methods.forEach((m) => checkFn(m)); });
    if (!fns.main) E("E0601", "`main` function not found in crate `main`", 1, 1);
    errs.sort((a, b) => a.line - b.line || a.col - b.col); return errs;
  }
  AK.__rust = { RustErr: RustErr, lex: lex, parse: parse, check: check };
  AK.RUST_LIMITS = "A Rust subset: no traits with generics bounds checking, no lifetimes checking, no threads, no unsafe, no integer overflow checks, and borrow conflicts between two references (E0499, E0502) are not detected. Move errors (E0382) are found when the line runs.";
  if (typeof module !== "undefined" && module.exports) module.exports = AK;
})(typeof window !== "undefined" ? window : globalThis);
