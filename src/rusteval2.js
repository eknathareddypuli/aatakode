/* AataKode Rust subset: runtime. Tree-walking interpreter with ownership tracking (moves), references, Vec, String, HashMap,
   Option and Result, structs, enums, traits (dynamic), closures and lazy iterators. See rusteval.js for the parser and checker. */
(function (root) {
  "use strict";
  const AK = root.AK; if (!AK || !AK.__rust) return;
  const { RustErr, parse, check } = AK.__rust;
  class Panic extends Error { constructor(msg, line, col) { super(msg); this.line = line || 0; this.col = col || 0; } }
  class Ctl { constructor(k, v, label) { this.k = k; this.v = v; this.label = label || null; } }
  class Fl { constructor(v) { this.v = v; } }
  class Ch { constructor(c) { this.c = c; } }
  class RS { constructor(s) { this.s = s; } }
  const SAFE = Number.MAX_SAFE_INTEGER;
  const some = (x) => ({ k: "en", n: "Option", v: "Some", a: [x] }), none = () => ({ k: "en", n: "Option", v: "None", a: [] });
  const ok = (x) => ({ k: "en", n: "Result", v: "Ok", a: [x] }), errv = (x) => ({ k: "en", n: "Result", v: "Err", a: [x] });
  const isRef = (v) => v && v.k === "ref";
  const dr = (v) => { while (v && v.k === "ref") v = v.get(); return v; };
  const mkVec = (a, fixed) => ({ k: "vec", a: a, fixed: !!fixed }), mkTup = (a) => ({ k: "tup", a: a });
  const strOf = (v) => (typeof v === "string" ? v : v instanceof RS ? v.s : null);
  const INTS = { i8: [-128, 127], i16: [-32768, 32767], i32: [-2147483648, 2147483647], i64: [-9223372036854775808, 9223372036854775807], isize: [-9223372036854775808, 9223372036854775807], u8: [0, 255], u16: [0, 65535], u32: [0, 4294967295], u64: [0, 18446744073709551615], usize: [0, 18446744073709551615], i128: [-Infinity, Infinity], u128: [0, Infinity] };
  const compileText = (errs) => errs.slice(0, 8).map((e) => "error[" + e.code + "]: " + e.msg + "\n --> src/main.rs:" + e.line + ":" + e.col + (e.note ? "\n  = note: " + e.note : "")).join("\n\n") + (errs.length > 1 ? "\n\nerror: aborting due to " + errs.length + " previous errors" : "\n\nerror: aborting due to 1 previous error");

  function makeRt(ast, opts) {
    opts = opts || {}; let out = "", steps = 0, depth = 0; const MAXSTEPS = opts.maxSteps || 4000000;
    const fns = {}, structs = {}, enums = {}, consts = {}, methods = {}, traitDefs = {}, constVals = {}, implConsts = {};
    const items = []; (function flat(a) { a.forEach((it) => { if (it.t === "mod") flat(it.items); else items.push(it); }); })(ast.items);
    items.forEach((it) => { if (it.t === "fn") fns[it.name] = it; else if (it.t === "struct") structs[it.name] = it; else if (it.t === "enum") enums[it.name] = it; else if (it.t === "const") consts[it.name] = it; else if (it.t === "trait") traitDefs[it.name] = it; });
    items.forEach((it) => {
      if (it.t !== "impl") return; const tn = it.target.replace(/^&(mut )?/, "").replace(/<.*$/, ""); methods[tn] = methods[tn] || {};
      it.methods.forEach((m) => { if (m.t === "const") implConsts[tn + "::" + m.name] = m; else { methods[tn][m.name] = { fn: m, trait: it.trait }; if (m.name === "fmt" && it.trait === "Display") methods[tn].fmt = { fn: m, trait: it.trait }; } });
      if (it.trait && traitDefs[it.trait]) traitDefs[it.trait].methods.forEach((m) => { if (m.body && !methods[tn][m.name]) methods[tn][m.name] = { fn: m, trait: it.trait }; });
    });
    const err = (code, msg, line, col, note) => new RustErr(code, msg, line, col, note);
    const panic = (msg, e) => new Panic(msg, e ? e.line : 0, e ? e.col : 0);
    const tick = (e) => { if (++steps > MAXSTEPS) throw new Panic("this program ran for too long (an infinite loop?)", e && e.line, e && e.col); };
    const emit = (s) => { out += s; if (out.length > 60000) throw new Panic("the output is too long"); };

    /* ---------- values */
    function isCopy(v) {
      if (v === null || v === undefined || typeof v === "number" || typeof v === "boolean" || typeof v === "string" || v instanceof Fl || v instanceof Ch) return true;
      if (v instanceof RS) return false; if (v.k === "ref") return !v.mut;
      if (v.k === "tup") return v.a.every(isCopy); if (v.k === "vec") return v.fixed && v.a.every(isCopy);
      if (v.k === "st") { const d = structs[v.n]; return !!(d && d.derives.indexOf("Copy") >= 0); }
      if (v.k === "en") { if (v.n === "Option" || v.n === "Result") return v.a.every(isCopy); const d = enums[v.n]; return !!(d && d.derives.indexOf("Copy") >= 0); }
      if (v.k === "rng" || v.k === "fn" || v.k === "fnitem") return true; return false;
    }
    function clone(v) {
      if (v === null || typeof v !== "object" || v instanceof Fl || v instanceof Ch) return v; if (v instanceof RS) return new RS(v.s);
      switch (v.k) { case "vec": return mkVec(v.a.map(clone), v.fixed); case "tup": return mkTup(v.a.map(clone)); case "st": { const f = {}; for (const n in v.f) f[n] = clone(v.f[n]); return { k: "st", n: v.n, f: f }; }
        case "en": return { k: "en", n: v.n, v: v.v, a: v.a.map(clone), f: v.f ? Object.assign({}, v.f) : undefined }; case "map": { const m = new Map(); v.m.forEach((e, k) => m.set(k, [e[0], clone(e[1])])); return { k: "map", m: m, sorted: v.sorted, set: v.set }; } default: return v; }
    }
    const copyOut = (v) => (v && typeof v === "object" && isCopy(v) && (v.k === "tup" || v.k === "st" || v.k === "en" || v.k === "vec") ? clone(v) : v);
    function keyOf(v) { v = dr(v); if (typeof v === "number") return "i" + v; if (v instanceof Fl) return "f" + v.v; if (typeof v === "string") return "s" + v; if (v instanceof RS) return "s" + v.s; if (v instanceof Ch) return "c" + v.c; if (typeof v === "boolean") return "b" + v; if (v === null) return "u"; if (v.k === "tup" || v.k === "vec") return "[" + v.a.map(keyOf).join(",") + "]"; if (v.k === "en") return "e" + v.n + v.v + "(" + v.a.map(keyOf).join(",") + ")"; if (v.k === "st") return "t" + v.n + Object.keys(v.f).map((n) => keyOf(v.f[n])).join(","); return "?"; }
    function eq(a, b) {
      a = dr(a); b = dr(b); const sa = strOf(a), sb = strOf(b); if (sa !== null && sb !== null) return sa === sb;
      if (a instanceof Fl || b instanceof Fl) return a instanceof Fl && b instanceof Fl && a.v === b.v; if (a instanceof Ch || b instanceof Ch) return a instanceof Ch && b instanceof Ch && a.c === b.c;
      if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return a === b;
      if (a.k !== b.k) return false;
      if (a.k === "vec" || a.k === "tup") return a.a.length === b.a.length && a.a.every((x, i) => eq(x, b.a[i]));
      if (a.k === "en") return a.n === b.n && a.v === b.v && a.a.length === b.a.length && a.a.every((x, i) => eq(x, b.a[i])) && (!a.f || Object.keys(a.f).every((n) => eq(a.f[n], b.f[n])));
      if (a.k === "st") return a.n === b.n && Object.keys(a.f).every((n) => eq(a.f[n], b.f[n]));
      if (a.k === "map") return a.m.size === b.m.size && Array.from(a.m.keys()).every((k) => b.m.has(k) && eq(a.m.get(k)[1], b.m.get(k)[1])); return a === b;
    }
    function cmp(a, b, e) {
      a = dr(a); b = dr(b); const sa = strOf(a), sb = strOf(b); if (sa !== null && sb !== null) return sa < sb ? -1 : sa > sb ? 1 : 0;
      if (typeof a === "number" && typeof b === "number") return a < b ? -1 : a > b ? 1 : 0; if (a instanceof Fl && b instanceof Fl) return a.v < b.v ? -1 : a.v > b.v ? 1 : 0; if (a instanceof Ch && b instanceof Ch) return a.c < b.c ? -1 : a.c > b.c ? 1 : 0; if (typeof a === "boolean") return a === b ? 0 : a ? 1 : -1;
      if (a && b && (a.k === "tup" || a.k === "vec")) { for (let i = 0; i < Math.min(a.a.length, b.a.length); i++) { const c = cmp(a.a[i], b.a[i], e); if (c) return c; } return a.a.length - b.a.length; }
      if (a && b && a.k === "en" && b.k === "en") { if (a.n === "Option" && a.v !== b.v) return a.v === "None" ? -1 : 1; if (a.n === "Result" && a.v !== b.v) return a.v === "Ok" ? -1 : 1; const d = enums[a.n]; if (d && a.v !== b.v) return d.variants.findIndex((x) => x.name === a.v) - d.variants.findIndex((x) => x.name === b.v); for (let i = 0; i < a.a.length; i++) { const c = cmp(a.a[i], b.a[i], e); if (c) return c; } return 0; }
      if (a && b && a.k === "st") { for (const n in a.f) { const c = cmp(a.f[n], b.f[n], e); if (c) return c; } return 0; }
      throw panic("cannot compare these values", e);
    }

    /* ---------- formatting */
    const escStr = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(/\r/g, "\\r");
    function flStr(x) { if (Number.isNaN(x)) return "NaN"; if (x === Infinity) return "inf"; if (x === -Infinity) return "-inf"; let s = String(x); if (/e/.test(s)) { const m = /^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/.exec(s); if (m) { const ex = Number(m[4]), dg = m[2] + (m[3] || ""); if (ex >= 0) s = m[1] + dg + "0".repeat(Math.max(0, ex + 1 - dg.length)); else s = m[1] + "0." + "0".repeat(-ex - 1) + dg; } } return s; }
    function display(v, e) {
      v = dr(v); if (v === null) return "()"; if (typeof v === "number") return String(v); if (typeof v === "boolean") return String(v); if (typeof v === "string") return v; if (v instanceof RS) return v.s; if (v instanceof Ch) return v.c; if (v instanceof Fl) return flStr(v.v);
      if ((v.k === "st" || v.k === "en") && methods[v.n] && methods[v.n].fmt) { const f = { k: "fmt", buf: "" }; const r = callUserSelf(methods[v.n].fmt.fn, [f], v, e); if (r && r.v === "Err") throw panic("a Display implementation returned an error unexpectedly", e); return f.buf; }
      if (v.k === "en" && v.n === "Result" && v.v === "Err") throw panic("Result does not implement Display here", e);
      if (v.k === "en" && !v.a.length && !v.f) return v.v; throw panic("this value cannot be printed with {} (it needs Display; use {:?})", e);
    }
    function debug(v, pretty, ind) {
      v = dr(v); ind = ind || ""; const ni = ind + "    ";
      if (v === null) return "()"; if (typeof v === "number" || typeof v === "boolean") return String(v); if (typeof v === "string") return '"' + escStr(v) + '"'; if (v instanceof RS) return '"' + escStr(v.s) + '"'; if (v instanceof Ch) return "'" + (v.c === "'" ? "\\'" : v.c === "\n" ? "\\n" : v.c) + "'";
      if (v instanceof Fl) { const s = flStr(v.v); return /^-?\d+$/.test(s) ? s + ".0" : s; }
      const list = (open, close, parts) => (!parts.length ? open + close : pretty ? open + "\n" + parts.map((p) => ni + p + ",\n").join("") + ind + close : open + parts.join(", ") + close);
      switch (v.k) {
        case "vec": return list("[", "]", v.a.map((x) => debug(x, pretty, ni))); case "tup": return v.a.length === 1 && !pretty ? "(" + debug(v.a[0]) + ",)" : list("(", ")", v.a.map((x) => debug(x, pretty, ni)));
        case "st": { const d = structs[v.n]; if (d && d.tuple) return v.n + list("(", ")", Object.keys(v.f).map((n) => debug(v.f[n], pretty, ni))); const names = Object.keys(v.f); if (!names.length) return v.n; return pretty ? v.n + " {\n" + names.map((n) => ni + n + ": " + debug(v.f[n], true, ni) + ",\n").join("") + ind + "}" : v.n + " { " + names.map((n) => n + ": " + debug(v.f[n])).join(", ") + " }"; }
        case "en": { if (v.f) { const names = Object.keys(v.f); return pretty ? v.v + " {\n" + names.map((n) => ni + n + ": " + debug(v.f[n], true, ni) + ",\n").join("") + ind + "}" : v.v + " { " + names.map((n) => n + ": " + debug(v.f[n])).join(", ") + " }"; } return v.a.length ? v.v + list("(", ")", v.a.map((x) => debug(x, pretty, ni))) : v.v; }
        case "map": { const es = mapEntries(v); return v.set ? list("{", "}", es.map((x) => debug(x[0], pretty, ni))) : pretty ? (es.length ? "{\n" + es.map((x) => ni + debug(x[0]) + ": " + debug(x[1], true, ni) + ",\n").join("") + ind + "}" : "{}") : "{" + es.map((x) => debug(x[0]) + ": " + debug(x[1])).join(", ") + "}"; }
        case "rng": return (v.lo === null ? "" : display(v.lo)) + (v.incl ? "..=" : "..") + (v.hi === null ? "" : display(v.hi)); default: return "<" + v.k + ">";
      }
    }
    function mapEntries(m) { const es = Array.from(m.m.values()); if (m.sorted) es.sort((a, b) => cmp(a[0], b[0])); return es; }
    function pad(s, spec) {
      if (spec.width === undefined) return s; const w = spec.width, len = Array.from(s).length; if (len >= w) return s; const fill = spec.fill || " ", n = w - len;
      const al = spec.align || (spec.numeric ? ">" : "<"); if (spec.zero && !spec.align) { const sg = /^[+-]/.test(s) ? s[0] : ""; return sg + "0".repeat(n) + s.slice(sg.length); }
      if (al === "<") return s + fill.repeat(n); if (al === ">") return fill.repeat(n) + s; const l = Math.floor(n / 2); return fill.repeat(l) + s + fill.repeat(n - l);
    }
    function fmtOne(v, spec, e) {
      const d = dr(v); let s;
      if (spec.ty === "?") s = debug(d, spec.alt); else if (spec.ty === "x") s = (spec.alt ? "0x" : "") + Number(d).toString(16); else if (spec.ty === "X") s = (spec.alt ? "0x" : "") + Number(d).toString(16).toUpperCase(); else if (spec.ty === "b") s = (spec.alt ? "0b" : "") + (d < 0 ? (d >>> 0) : d).toString(2); else if (spec.ty === "o") s = Number(d).toString(8); else if (spec.ty === "e") s = Number(d instanceof Fl ? d.v : d).toExponential().replace("e+", "e");
      else if (d instanceof Fl && spec.prec !== undefined) s = d.v.toFixed(spec.prec); else if (typeof d === "number" && spec.prec !== undefined && false) s = String(d); else if ((strOf(d) !== null) && spec.prec !== undefined) s = Array.from(strOf(d)).slice(0, spec.prec).join(""); else s = display(d, e);
      if (spec.ty === "?" && d instanceof Fl && spec.prec !== undefined) s = d.v.toFixed(spec.prec);
      if (spec.sign && (typeof d === "number" || d instanceof Fl) && !/^-/.test(s)) s = "+" + s;
      const userDisp = d && (d.k === "st" || d.k === "en") && spec.ty !== "?" && methods[d.n] && methods[d.n].fmt;
      spec.numeric = typeof d === "number" || d instanceof Fl; return userDisp ? s : pad(s, spec);
    }
    function format(fmt, args, env, e) {
      let res = "", ai = 0, i = 0; const named = {};
      while (i < fmt.length) {
        const c = fmt[i];
        if (c === "{") {
          if (fmt[i + 1] === "{") { res += "{"; i += 2; continue; } const j = fmt.indexOf("}", i); if (j < 0) throw err("E0000", "invalid format string: expected `}` but string was terminated", e.line, e.col);
          const body = fmt.slice(i + 1, j); i = j + 1; const ci = body.indexOf(":"), name = (ci < 0 ? body : body.slice(0, ci)).trim(), sp = ci < 0 ? "" : body.slice(ci + 1);
          const spec = {}; const m = /^(?:(.)?([<^>]))?([+-])?(#)?(0)?(\d+|[A-Za-z_]\w*\$)?(?:\.(\d+|\*|[A-Za-z_]\w*\$))?([?xXbeo]|#\?)?$/.exec(sp);
          if (!m) throw err("E0000", "invalid format string: unknown format spec `" + sp + "`", e.line, e.col);
          if (m[2]) { spec.align = m[2]; spec.fill = m[1]; } if (m[3] === "+") spec.sign = true; if (m[4]) spec.alt = true; if (m[5]) spec.zero = true;
          const argVal = (nm) => { if (/^\d+$/.test(nm)) { if (Number(nm) >= args.length) throw err("E0000", "invalid reference to positional argument " + nm, e.line, e.col); return args[Number(nm)]; } if (named[nm] !== undefined) return named[nm]; const s = env && env.get(nm); if (!s) throw err("E0425", "cannot find value `" + nm + "` in this scope", e.line, e.col); return s.v; };
          if (m[6]) spec.width = /\$$/.test(m[6]) ? Number(dr(argVal(m[6].slice(0, -1)))) : Number(m[6]); if (m[7] !== undefined) spec.prec = m[7] === "*" ? Number(dr(args[ai++])) : /\$$/.test(m[7]) ? Number(dr(argVal(m[7].slice(0, -1)))) : Number(m[7]);
          if (m[8]) { if (m[8] === "#?") { spec.ty = "?"; spec.alt = true; } else spec.ty = m[8]; }
          let v; if (name === "") { if (ai >= args.length) throw err("E0000", "format string wants more arguments than were given", e.line, e.col); v = args[ai++]; } else v = argVal(name);
          res += fmtOne(v, spec, e); continue;
        }
        if (c === "}") { if (fmt[i + 1] === "}") { res += "}"; i += 2; continue; } throw err("E0000", "invalid format string: unmatched `}` found", e.line, e.col); }
        res += c; i++;
      }
      return res;
    }

    /* ---------- environment */
    class Env { constructor(p) { this.m = new Map(); this.p = p || null; } get(n) { for (let e = this; e; e = e.p) { const s = e.m.get(n); if (s) return s; } return null; } def(n, v, line) { const s = { v: v, moved: false, name: n, line: line || 0 }; this.m.set(n, s); return s; } }
    const typeName = (v) => (typeof v === "number" ? "int" : v instanceof Fl ? "f64" : typeof v === "string" || v instanceof RS ? "String" : v instanceof Ch ? "char" : typeof v === "boolean" ? "bool" : v && v.n ? v.n : v && v.k === "vec" ? "Vec" : "?");
    const wrapInt = (n, ty) => { const r = INTS[ty]; if (!r || !isFinite(r[1])) return n; if (ty.endsWith("64") || ty === "usize" || ty === "isize") return n; const span = r[1] - r[0] + 1; return ((((n - r[0]) % span) + span) % span) + r[0]; };

    /* ---------- patterns */
    function matchPat(p, v, env) {
      switch (p.t) {
        case "pwild": return true;
        case "pbind": { if (p.sub && !matchPat(p.sub, v, env)) return false; env.def(p.name, copyOut(v), p.line); return true; }
        case "plit": { const d = dr(v); if (p.kind === "int") return typeof d === "number" && d === p.v; if (p.kind === "float") return d instanceof Fl && d.v === p.v; if (p.kind === "str") return strOf(d) === p.v; if (p.kind === "char") return d instanceof Ch && d.c === p.v; if (p.kind === "bool") return d === p.v; return false; }
        case "prange": { const d = dr(v); const val = d instanceof Ch ? d.c : d instanceof Fl ? d.v : d, lo = p.lo, hi = p.hi; if (typeof val === "string") return val >= lo && (hi === null || (p.incl ? val <= hi : val < hi)); return val >= lo && (hi === null || (p.incl ? val <= hi : val < hi)); }
        case "pref": return matchPat(p.pat, dr(v), env);
        case "por": for (const a of p.alts) { if (matchPat(a, v, env)) return true; } return false;
        case "ptup": { const d = dr(v); if (!d || d.k !== "tup") return false; return matchSeq(p.items, d.a, env); }
        case "pslice": { const d = dr(v); if (!d || d.k !== "vec") return false; return matchSeq(p.items, d.a, env); }
        case "ppath": { const d = dr(v), nm = p.path[p.path.length - 1]; if (d && d.k === "en") return d.v === nm && (p.path.length === 1 || d.n === p.path[p.path.length - 2] || d.n === "Option" || d.n === "Result"); if (d && d.k === "st") return d.n === nm; if (consts[nm]) return eq(constVal(nm), d); return false; }
        case "ptuple": { const d = dr(v), nm = p.path[p.path.length - 1]; if (d && d.k === "en") { if (d.v !== nm || (p.path.length > 1 && d.n !== p.path[p.path.length - 2] && d.n !== "Option" && d.n !== "Result")) return false; return matchSeq(p.items, d.a, env); } if (d && d.k === "st" && d.n === nm) return matchSeq(p.items, Object.keys(d.f).map((n) => d.f[n]), env); return false; }
        case "pstruct": { const d = dr(v), nm = p.path[p.path.length - 1]; const f = d && d.k === "st" && d.n === nm ? d.f : d && d.k === "en" && d.v === nm ? d.f : null; if (!f) return false; for (const fp of p.fields) { if (!(fp.name in f)) return false; if (!matchPat(fp.pat, f[fp.name], env)) return false; } return true; }
        default: return false;
      }
    }
    function matchSeq(pats, vals, env) {
      const ri = pats.findIndex((x) => x.t === "prest"); if (ri < 0) { if (pats.length !== vals.length) return false; return pats.every((p, i) => matchPat(p, vals[i], env)); }
      const after = pats.length - ri - 1; if (vals.length < ri + after) return false;
      for (let i = 0; i < ri; i++) if (!matchPat(pats[i], vals[i], env)) return false; for (let i = 0; i < after; i++) if (!matchPat(pats[ri + 1 + i], vals[vals.length - after + i], env)) return false; return true;
    }

    /* ---------- places and references */
    function checkMoved(s, e, ctx) { if (s.moved) throw err("E0382", (ctx === "borrow" ? "borrow" : "use") + " of moved value: `" + s.name + "`", e.line, e.col, "value moved on line " + s.moved.line + " and not copied (use `.clone()` or borrow with `&`)"); }
    function place(e, env) {
      switch (e.t) {
        case "path": { if (e.path.length === 1) { const s = env.get(e.path[0]); if (s) { return { get: () => { checkMoved(s, e, "borrow"); return s.v; }, set: (v) => { s.v = v; s.moved = false; }, slot: s }; } } const v = ev(e, env); return { get: () => v, set: () => { throw panic("cannot assign to this", e); } }; }
        case "paren": return place(e.e, env);
        case "field": { const bp = place(e.e, env); const base = dr(bp.get()); if (!base || (base.k !== "st" && base.k !== "tup" && base.k !== "en")) throw panic("no field `" + e.name + "` on this value", e); if (base.k === "tup") { const i = Number(e.name); return { get: () => base.a[i], set: (v) => { base.a[i] = v; } }; } const f = base.k === "en" ? base.f : base.f; if (!f || !(e.name in f)) throw err("E0609", "no field `" + e.name + "` on type `" + base.n + "`", e.line, e.col); return { get: () => f[e.name], set: (v) => { f[e.name] = v; } }; }
        case "index": { const bp = place(e.e, env); const base = dr(bp.get()); const idx = dr(ev(e.i, env)); if (strOf(base) !== null && idx && idx.k === "rng") { const str = strOf(base), lo = idx.lo === null ? 0 : idx.lo, hi = idx.hi === null ? str.length : idx.incl ? idx.hi + 1 : idx.hi; if (lo > hi || hi > str.length) throw panic("byte index " + hi + " is out of bounds of `" + str + "`", e); const sub = str.slice(lo, hi); return { get: () => sub, set: () => { throw panic("cannot assign to a str slice", e); } }; } if (base && base.k === "map") { const k = keyOf(idx); return { get: () => { const en = base.m.get(k); if (!en) throw panic("key not found in map", e); return en[1]; }, set: (v) => { const en = base.m.get(k); if (en) en[1] = v; else base.m.set(k, [idx, v]); } }; } if (!base || base.k !== "vec") throw panic("cannot index into this value", e); if (typeof idx !== "number") { return { get: () => sliceOf(base, idx, e), set: () => { throw panic("cannot assign to a slice", e); } }; } if (idx < 0 || idx >= base.a.length) throw panic("index out of bounds: the len is " + base.a.length + " but the index is " + idx, e); return { get: () => base.a[idx], set: (v) => { base.a[idx] = v; } }; }
        case "un": if (e.op === "*") { const r = ev(e.e, env, 0, true); if (isRef(r)) return { get: () => r.get(), set: (v) => r.set(v) }; return { get: () => r, set: () => { throw panic("cannot assign through a non-reference", e); } }; } break;
        default: break;
      }
      const v = ev(e, env); return { get: () => v, set: () => { throw panic("cannot assign to this expression", e); } };
    }
    function sliceOf(base, rng, e) {
      rng = dr(rng); if (!rng || rng.k !== "rng") throw panic("cannot index with this value", e); const n = base.a.length, lo = rng.lo === null ? 0 : rng.lo, hi = rng.hi === null ? n : rng.incl ? rng.hi + 1 : rng.hi;
      if (lo > hi) throw panic("slice index starts at " + lo + " but ends at " + hi, e); if (hi > n) throw panic("range end index " + hi + " out of range for slice of length " + n, e); return mkVec(base.a.slice(lo, hi));
    }
    function mkRefTo(p, mut) { return { k: "ref", mut: !!mut, get: p.get, set: p.set }; }

    /* ---------- functions */
    function bindParams(pats, args, env, line) { pats.forEach((pr, i) => { if (!matchPat(pr.pat, args[i], env)) throw panic("refutable pattern in parameter", { line: line, col: 0 }); }); }
    function callUser(fn, args, selfVal, hintTy, e) {
      if (depth > 400) throw new Panic("thread 'main' has overflowed its stack", e && e.line, e && e.col);
      const env = new Env(null); let a = args; if (fn.selfKind) env.def("self", selfVal, fn.line); if (fn.params.length !== a.length) throw err("E0061", "this function takes " + fn.params.length + " argument" + (fn.params.length === 1 ? "" : "s") + " but " + a.length + " argument" + (a.length === 1 ? " was" : "s were") + " supplied", e ? e.line : fn.line, e ? e.col : 0);
      bindParams(fn.params, a, env, fn.line); depth++;
      try { if (!fn.body) return null; const r = evBlock(fn.body, env, fn.ret); return r; } catch (x) { if (x instanceof Ctl && x.k === "return") return x.v; throw x; } finally { depth--; }
    }
    function callFn(f, args, e) {
      f = dr(f);
      if (f && f.k === "fn") { const env = new Env(f.env); f.params.forEach((pr, i) => { if (!matchPat(pr.pat, args[i], env)) throw panic("closure pattern did not match", e); }); depth++; try { return ev(f.body, env); } catch (x) { if (x instanceof Ctl && x.k === "return") return x.v; throw x; } finally { depth--; } }
      if (f && f.k === "fnitem") return callUser(f.fn, args, null, null, e); if (f && f.k === "native") return f.fn(args, e);
      throw panic("this value is not callable", e);
    }
    const constVal = (n) => { if (!(n in constVals)) constVals[n] = ev(consts[n].e, new Env(null)); return constVals[n]; };

    /* ---------- evaluation */
    function evBlock(b, env, retTy) {
      const e2 = new Env(env);
      b.stmts.forEach((s) => { if (s.t === "item" && s.item.t === "fn") e2.def(s.item.name, { k: "fnitem", fn: s.item }, s.line); });
      for (const s of b.stmts) execStmt(s, e2);
      return b.tail ? ev(b.tail, e2, retTy) : null;
    }
    function execStmt(s, env) {
      tick(s);
      if (s.t === "let") {
        if (!s.init) { if (s.pat.t === "pbind") { const sl = env.def(s.pat.name, undefined, s.line); sl.moved = false; } return; }
        const v = ev(s.init, env, s.ty);
        if (s.els) { const tmp = new Env(env); if (!matchPat(s.pat, v, tmp)) { const r = evBlockCtl(s.els, env); return r; } tmp.m.forEach((sl, n) => env.m.set(n, sl)); return; }
        if (!matchPat(s.pat, v, env)) throw panic("refutable pattern in let", s); return;
      }
      if (s.t === "expr") { ev(s.e, env); return; }
    }
    function evBlockCtl(b, env) { return evBlock(b, env); }
    function loopCtl(x, label) { if (x instanceof Ctl && (x.k === "break" || x.k === "continue") && (!x.label || x.label === label)) return x; throw x; }
    function ev(e, env, hint, noMove) {
      tick(e);
      switch (e.t) {
        case "int": { if (e.suf && e.suf[0] === "f") return new Fl(e.v); if (hint && /^f(32|64)$/.test(hint)) return new Fl(e.v); return e.v; }
        case "float": return new Fl(e.v);
        case "str": return e.v;
        case "char": return new Ch(e.v);
        case "bool": return e.v;
        case "paren": return ev(e.e, env, hint, noMove);
        case "path": return evPath(e, env, noMove);
        case "block": { if (e.label) { try { return evBlock(e, env, hint); } catch (x) { if (x instanceof Ctl && x.k === "break" && x.label === e.label) return x.v; throw x; } } return evBlock(e, env, hint); }
        case "tuple": return e.items.length ? mkTup(e.items.map((x) => ev(x, env))) : null;
        case "array": return mkVec(e.items.map((x) => ev(x, env, hint && /^\[([^;\]]+)/.exec(hint) ? /^\[([^;\]]+)/.exec(hint)[1] : undefined)), true);
        case "arrayrep": { const n = Number(dr(ev(e.n, env))), v = ev(e.e, env); const a = []; for (let i = 0; i < n; i++) a.push(i ? clone(v) : v); return mkVec(a, true); }
        case "vecrep": { const n = Number(dr(ev(e.n, env))), v = ev(e.e, env); const a = []; for (let i = 0; i < n; i++) a.push(i ? clone(v) : v); return mkVec(a); }
        case "range": { const lo = e.lo ? dr(ev(e.lo, env)) : null, hi = e.hi ? dr(ev(e.hi, env)) : null; return { k: "rng", lo: lo, hi: hi, incl: e.incl }; }
        case "un": return evUnary(e, env, hint);
        case "ref": { if (e.e.t === "path" || e.e.t === "field" || e.e.t === "index" || (e.e.t === "un" && e.e.op === "*")) { const p = place(e.e, env); if (e.e.t === "path" && e.e.path.length === 1) { const s = env.get(e.e.path[0]); if (s) checkMoved(s, e.e, "borrow"); } return mkRefTo(p, e.mut); } const v = ev(e.e, env); return { k: "ref", mut: e.mut, get: () => v, set: () => { throw panic("cannot assign through this reference", e); } }; }
        case "bin": return evBinary(e, env, hint);
        case "assign": return evAssign(e, env);
        case "cast": return evCast(e, env);
        case "if": return evIf(e, env, hint);
        case "match": return evMatch(e, env, hint);
        case "while": return evWhile(e, env);
        case "loop": { for (;;) { try { evBlock(e.body, env); } catch (x) { const c = loopCtl(x, e.label); if (c.k === "break") return c.v; } tick(e); } }
        case "for": return evFor(e, env);
        case "return": throw new Ctl("return", e.e ? ev(e.e, env, hint) : null);
        case "break": throw new Ctl("break", e.e ? ev(e.e, env) : null, e.label);
        case "continue": throw new Ctl("continue", null, e.label);
        case "call": return evCall(e, env, hint);
        case "mcall": return evMethod(e, env, hint);
        case "field": { const p = place(e, env); const v = p.get(); return noMove ? v : (e.e.t === "path" || e.e.t === "field") && !isCopy(dr(v)) && !isRef(dr(env.get && 0)) ? v : copyOut(v); }
        case "index": { const p = place(e, env); return copyOut(p.get()); }
        case "try": { const v = dr(ev(e.e, env)); if (v && v.k === "en") { if (v.v === "Some" || v.v === "Ok") return v.a[0]; if (v.v === "None") throw new Ctl("return", none()); if (v.v === "Err") throw new Ctl("return", errv(v.a[0])); } throw panic("the `?` operator can only be used on Option or Result", e); }
        case "closure": return { k: "fn", params: e.params, body: e.body, env: env };
        case "structlit": return evStructLit(e, env);
        case "macro": return evMacro(e, env, hint);
        case "letcond": throw panic("`let` expressions are only valid in if and while", e);
        default: throw panic("unsupported expression: " + e.t, e);
      }
    }
    function evPath(e, env, noMove) {
      const p = e.path;
      if (p.length === 1) {
        const n = p[0], s = env.get(n);
        if (s) { checkMoved(s, e, noMove ? "borrow" : "use"); const v = s.v; if (v === undefined) throw err("E0381", "used binding `" + n + "` isn't initialized", e.line, e.col); if (!noMove && !isCopy(dr(v)) && !isRef(v)) s.moved = { line: e.line }; else if (!noMove) return copyOut(v); return v; }
        if (fns[n]) return { k: "fnitem", fn: fns[n] }; if (consts[n]) return constVal(n);
        if (n === "None") return none(); if (n === "Some") return { k: "native", fn: (a) => some(a[0]) }; if (n === "Ok") return { k: "native", fn: (a) => ok(a[0]) }; if (n === "Err") return { k: "native", fn: (a) => errv(a[0]) };
        if (structs[n] && structs[n].unit) return { k: "st", n: n, f: {} }; if (structs[n] && structs[n].tuple) return { k: "native", fn: (a) => ({ k: "st", n: n, f: Object.fromEntries(a.map((x, i) => [String(i), x])) }) };
        throw err("E0425", "cannot find value `" + n + "` in this scope", e.line, e.col);
      }
      const tn = p[p.length - 2] === "Self" ? (env.get("#Self") ? env.get("#Self").v : p[p.length - 2]) : p[p.length - 2], last = p[p.length - 1];
      if (enums[tn]) { const vr = enums[tn].variants.find((x) => x.name === last); if (vr) { if (vr.kind === "unit") return { k: "en", n: tn, v: last, a: [] }; return { k: "native", fn: (a) => ({ k: "en", n: tn, v: last, a: a }) }; } }
      if (methods[tn] && methods[tn][last]) return { k: "fnitem", fn: methods[tn][last].fn };
      if (implConsts[tn + "::" + last]) return ev(implConsts[tn + "::" + last].e, new Env(null));
      const std = stdPath(tn, last, e); if (std !== undefined) return std;
      throw err("E0433", "failed to resolve: use of undeclared type or path `" + p.join("::") + "`", e.line, e.col);
    }
    const fromStr = (x) => (typeof x === "string" ? new RS(x) : x instanceof RS ? new RS(x.s) : x);
    function stdPath(tn, last, e) {
      const key = tn + "::" + last;
      switch (key) {
        case "String::new": return { k: "native", fn: () => new RS("") }; case "String::from": return { k: "native", fn: (a) => new RS(display(a[0])) }; case "String::with_capacity": return { k: "native", fn: () => new RS("") };
        case "Vec::new": case "Vec::with_capacity": return { k: "native", fn: () => mkVec([]) }; case "Vec::from": return { k: "native", fn: (a) => mkVec(dr(a[0]).a.slice()) };
        case "HashMap::new": case "HashMap::with_capacity": return { k: "native", fn: () => ({ k: "map", m: new Map(), sorted: false }) }; case "BTreeMap::new": return { k: "native", fn: () => ({ k: "map", m: new Map(), sorted: true }) };
        case "HashSet::new": return { k: "native", fn: () => ({ k: "map", m: new Map(), sorted: false, set: true }) }; case "BTreeSet::new": return { k: "native", fn: () => ({ k: "map", m: new Map(), sorted: true, set: true }) };
        case "Box::new": case "Rc::new": return { k: "native", fn: (a) => a[0] }; case "Some::from": return undefined;
        case "std::process::exit": case "process::exit": return { k: "native", fn: (a) => { throw new Ctl("exit", dr(a[0])); } };
        case "char::from_digit": return { k: "native", fn: (a) => { const d = dr(a[0]), r = dr(a[1]); return d < r ? some(new Ch(d.toString(r))) : none(); } }; case "char::from_u32": return { k: "native", fn: (a) => some(new Ch(String.fromCodePoint(dr(a[0])))) }; case "char::from": return { k: "native", fn: (a) => new Ch(String.fromCodePoint(dr(a[0]))) };
        case "std::cmp::max": case "cmp::max": return { k: "native", fn: (a) => (cmp(a[0], a[1], e) >= 0 ? a[0] : a[1]) }; case "std::cmp::min": case "cmp::min": return { k: "native", fn: (a) => (cmp(a[0], a[1], e) <= 0 ? a[0] : a[1]) };
        case "mem::swap": case "std::mem::swap": return { k: "native", fn: (a) => { const x = a[0].get(), y = a[1].get(); a[0].set(y); a[1].set(x); return null; } };
        case "mem::replace": case "std::mem::replace": return { k: "native", fn: (a) => { const old = a[0].get(); a[0].set(a[1]); return old; } }; case "mem::take": return { k: "native", fn: (a) => { const old = a[0].get(); a[0].set(old instanceof RS ? new RS("") : old && old.k === "vec" ? mkVec([]) : 0); return old; } };
        case "io::stdin": return { k: "native", fn: () => ({ k: "stdin" }) };
        case "f64::from": case "f32::from": return { k: "native", fn: (a) => new Fl(Number(dr(a[0]))) }; case "i64::from": case "i32::from": case "u32::from": case "u64::from": case "usize::from": return { k: "native", fn: (a) => { const d = dr(a[0]); return d instanceof Ch ? d.c.codePointAt(0) : d === true ? 1 : d === false ? 0 : d; } };
        case "f64::consts::PI": case "consts::PI": return new Fl(Math.PI); case "f64::consts::E": return new Fl(Math.E);
        default: break;
      }
      if (INTS[tn]) { const r = INTS[tn]; if (last === "MAX") return r[1]; if (last === "MIN") return r[0]; if (last === "from_str_radix") return { k: "native", fn: (a) => { const s = strOf(dr(a[0])), n = parseInt(s, dr(a[1])); return Number.isNaN(n) ? errv(parseErrInt("InvalidDigit")) : ok(n); } }; if (["abs", "pow", "min", "max", "to_string", "signum"].includes(last)) return { k: "native", fn: (a) => intMethod(dr(a[0]), last, a.slice(1).map(dr), e, tn) }; }
      if (tn === "f64" || tn === "f32") { if (last === "MAX") return new Fl(Number.MAX_VALUE); if (last === "MIN") return new Fl(-Number.MAX_VALUE); if (last === "INFINITY") return new Fl(Infinity); if (last === "NEG_INFINITY") return new Fl(-Infinity); if (last === "NAN") return new Fl(NaN); if (last === "EPSILON") return new Fl(Number.EPSILON); return { k: "native", fn: (a) => floatMethod(dr(a[0]), last, a.slice(1).map(dr), e) }; }
      if (tn === "String" || tn === "str") return { k: "native", fn: (a) => callBuiltin(dr(a[0]), last, a.slice(1), e, null) };
      if (tn === "Default" && last === "default") return { k: "native", fn: () => 0 };
      return undefined;
    }
    const parseErrInt = (kind) => ({ k: "st", n: "ParseIntError", f: { kind: { k: "en", n: "IntErrorKind", v: kind, a: [] } } });
    function evUnary(e, env, hint) {
      if (e.op === "*") { const r = ev(e.e, env, 0, true); const v = isRef(r) ? r.get() : r; return copyOut(v); }
      const v = dr(ev(e.e, env, hint, true));
      if (e.op === "-") { if (v instanceof Fl) return new Fl(-v.v); if (typeof v === "number") return -v; throw panic("cannot negate this value", e); }
      if (typeof v === "boolean") return !v; if (typeof v === "number") return -v - 1; throw panic("cannot apply `!` to this value", e);
    }
    function arith(op, a, b, e, ty) {
      if (a instanceof Fl && b instanceof Fl) { switch (op) { case "+": return new Fl(a.v + b.v); case "-": return new Fl(a.v - b.v); case "*": return new Fl(a.v * b.v); case "/": return new Fl(a.v / b.v); case "%": return new Fl(a.v % b.v); default: break; } }
      if (typeof a === "number" && typeof b === "number") {
        let r; switch (op) { case "+": r = a + b; break; case "-": r = a - b; break; case "*": r = a * b; break;
          case "/": if (b === 0) throw panic("attempt to divide by zero", e); r = Math.trunc(a / b); break; case "%": if (b === 0) throw panic("attempt to calculate the remainder with a divisor of zero", e); r = a % b; break;
          case "&": r = Number(BigInt(a) & BigInt(b)); break; case "|": r = Number(BigInt(a) | BigInt(b)); break; case "^": r = Number(BigInt(a) ^ BigInt(b)); break; case "<<": r = Number(BigInt(a) << BigInt(b)); break; case ">>": r = Number(BigInt(a) >> BigInt(b)); break; default: break; }
        if (Math.abs(r) > SAFE) throw panic("this program needs integers bigger than the simulator supports (about 9 quadrillion)", e); return r;
      }
      if (typeof a === "boolean" && typeof b === "boolean") { if (op === "&") return a && b; if (op === "|") return a || b; if (op === "^") return a !== b; }
      if (op === "+" && a instanceof RS) { const sb = strOf(b); if (sb !== null) return new RS(a.s + sb); }
      throw err("E0277", "cannot apply `" + op + "` to these values", e.line, e.col, "the types do not match (Rust never converts numbers silently, use `as`)");
    }
    function evBinary(e, env, hint) {
      const op = e.op;
      if (op === "&&") { const l = dr(ev(e.l, env, 0, true)); return l ? dr(ev(e.r, env, 0, true)) : false; } if (op === "||") { const l = dr(ev(e.l, env, 0, true)); return l ? true : dr(ev(e.r, env, 0, true)); }
      if (op === "==" || op === "!=" || op === "<" || op === ">" || op === "<=" || op === ">=") {
        const a = ev(e.l, env, 0, true), b = ev(e.r, env, 0, true);
        if (op === "==") return eq(a, b); if (op === "!=") return !eq(a, b); const c = cmp(a, b, e); return op === "<" ? c < 0 : op === ">" ? c > 0 : op === "<=" ? c <= 0 : c >= 0;
      }
      const a0 = ev(e.l, env, hint), b0 = ev(e.r, env, hint); const a = dr(a0), b = dr(b0);
      if ((typeof a === "number" && b instanceof Fl) || (a instanceof Fl && typeof b === "number")) throw err("E0277", "cannot " + ({ "+": "add", "-": "subtract", "*": "multiply", "/": "divide", "%": "calculate the remainder of" }[op] || "combine") + " `" + (a instanceof Fl ? "{float}" : "{integer}") + "` " + (op === "+" ? "to" : "by") + " `" + (b instanceof Fl ? "{float}" : "{integer}") + "`", e.line, e.col, "mixing integers and floats is not allowed, convert with `as f64`");
      return arith(op, a, b, e);
    }
    function evAssign(e, env) {
      if (e.lhs.t === "path" && e.lhs.path.length === 1 && e.lhs.path[0] === "_") { ev(e.rhs, env); return null; }
      if (e.lhs.t === "tuple") { const v = dr(ev(e.rhs, env)); e.lhs.items.forEach((it, i) => { place(it, env).set(v.a[i]); }); return null; }
      const p = place(e.lhs, env);
      if (e.op === "=") { const v = ev(e.rhs, env); p.set(v); return null; }
      const op = e.op.slice(0, -1), rhs = dr(ev(e.rhs, env)); let cur = p.get(); const curd = dr(cur);
      if (curd instanceof RS && op === "+") { const sb = strOf(rhs); if (sb === null) throw err("E0308", "mismatched types", e.line, e.col); curd.s += sb; return null; }
      if ((typeof curd === "number" && rhs instanceof Fl) || (curd instanceof Fl && typeof rhs === "number")) throw err("E0277", "cannot " + op + "-assign mixed integer and float", e.line, e.col);
      const nv = arith(op, curd, rhs, e); if (isRef(cur)) cur.set(nv); else p.set(nv); return null;
    }
    function evCast(e, env) {
      const v = dr(ev(e.e, env, 0, true)), ty = e.ty;
      if (ty === "f64" || ty === "f32") { if (typeof v === "number") return new Fl(v); if (v instanceof Fl) return v; }
      if (INTS[ty]) { let n; if (v instanceof Fl) { n = Number.isNaN(v.v) ? 0 : Math.trunc(v.v); const r = INTS[ty]; if (n < r[0]) n = r[0]; if (n > r[1]) n = r[1]; return n; } else if (typeof v === "number") n = v; else if (v instanceof Ch) n = v.c.codePointAt(0); else if (typeof v === "boolean") n = v ? 1 : 0; else if (v && v.k === "en") { const d = enums[v.n]; const i = d ? d.variants.findIndex((x) => x.name === v.v) : 0; n = d && d.variants[i].disc !== undefined ? d.variants[i].disc : i; } else throw err("E0605", "non-primitive cast", e.line, e.col); return wrapInt(n, ty); }
      if (ty === "char") { if (typeof v === "number") return new Ch(String.fromCodePoint(v)); if (v instanceof Ch) return v; }
      if (ty === "bool" && typeof v === "boolean") return v;
      return v;
    }
    function evIf(e, env, hint) {
      const c = e.cond;
      if (c.t === "letcond") { const sc = dr(ev(c.e, env, 0, true)), e2 = new Env(env); if (matchPat(c.pat, sc, e2)) return evBlock(e.then, e2, hint); }
      else if (dr(ev(c, env, 0, true))) return evBlock(e.then, env, hint);
      if (e.els) return e.els.t === "block" ? evBlock(e.els, env, hint) : ev(e.els, env, hint); return null;
    }
    function evMatch(e, env, hint) {
      const sv = ev(e.e, env, 0, true);
      for (const a of e.arms) { const e2 = new Env(env); if (matchPat(a.pat, sv, e2) && (!a.guard || dr(ev(a.guard, e2)))) return ev(a.body, e2, hint); }
      throw panic("no match arm matched (non-exhaustive match)", e);
    }
    function evWhile(e, env) {
      for (;;) {
        let e2 = env; if (e.cond.t === "letcond") { const sc = dr(ev(e.cond.e, env, 0, true)); e2 = new Env(env); if (!matchPat(e.cond.pat, sc, e2)) return null; } else if (!dr(ev(e.cond, env, 0, true))) return null;
        try { evBlock(e.body, e2); } catch (x) { const c = loopCtl(x, e.label); if (c.k === "break") return null; } tick(e);
      }
    }
    function toIter(v, e) {
      v = dr(v);
      if (v && v.k === "it") return v.it;
      if (v && v.k === "rng") { return (function* () { if (v.lo instanceof Ch) { for (let c = v.lo.c.codePointAt(0); c < v.hi.c.codePointAt(0) + (v.incl ? 1 : 0); c++) yield new Ch(String.fromCodePoint(c)); return; } const hi = v.hi === null ? Infinity : v.incl ? v.hi : v.hi - 1; for (let i = v.lo; i <= hi; i++) yield i; })(); }
      if (v && v.k === "vec") return v.a[Symbol.iterator](); if (v && v.k === "map") return mapEntries(v).map((en) => (v.set ? en[0] : mkTup([en[0], en[1]]))) [Symbol.iterator]();
      if (v && v.k === "en" && v.n === "Option") return (v.v === "Some" ? [v.a[0]] : [])[Symbol.iterator]();
      throw err("E0277", "this value is not an iterator (it cannot be used in a `for` loop)", e.line, e.col);
    }
    const mkIt = (g) => ({ k: "it", it: g });
    function evFor(e, env) {
      const src = ev(e.it, env), srcd = dr(src); let it;
      if (isRef(src) && srcd && srcd.k === "vec" && src.mut) { const arr = srcd.a; it = (function* () { for (let i = 0; i < arr.length; i++) yield { k: "ref", mut: true, get: () => arr[i], set: (v) => { arr[i] = v; } }; })(); } else it = toIter(src, e.it);
      for (const x of it) {
        const e2 = new Env(env); if (!matchPat(e.pat, x, e2)) throw panic("for pattern did not match", e);
        try { evBlock(e.body, e2); } catch (c) { const k = loopCtl(c, e.label); if (k.k === "break") return null; } tick(e);
      }
      return null;
    }
    function evStructLit(e, env) {
      const nm = e.path[e.path.length - 1] === "Self" ? e.path[0] : e.path[e.path.length - 1]; let realName = nm;
      if (e.path.length === 1 && nm === "Self") realName = env.get("#Self") ? env.get("#Self").v : nm;
      if (e.path.length >= 2 && enums[e.path[e.path.length - 2]]) { const en = enums[e.path[e.path.length - 2]]; const f = {}; e.fields.forEach((x) => { f[x.name] = ev(x.e, env); }); return { k: "en", n: en.name, v: nm, a: [], f: f }; }
      const d = structs[realName]; if (!d) throw err("E0422", "cannot find struct, variant or union type `" + nm + "` in this scope", e.line, e.col);
      const f = {}; const given = {}; e.fields.forEach((x) => { if (!d.fields.some((fd) => fd.name === x.name)) throw err("E0560", "struct `" + d.name + "` has no field named `" + x.name + "`", x.line || e.line, e.col); given[x.name] = 1; });
      const base = e.base ? dr(ev(e.base, env)) : null;
      d.fields.forEach((fd) => { const x = e.fields.find((q) => q.name === fd.name); if (x) f[fd.name] = ev(x.e, env, fd.ty); else if (base) f[fd.name] = clone(base.f[fd.name]); else throw err("E0063", "missing field `" + fd.name + "` in initializer of `" + d.name + "`", e.line, e.col); });
      return { k: "st", n: d.name, f: f };
    }
    function evCall(e, env, hint) {
      const f = e.f;
      if (f.t === "path") {
        const p = f.path;
        if (p.length === 1 && !env.get(p[0])) { const n = p[0]; if (n === "Some") return some(ev(e.args[0], env)); if (n === "Ok") return ok(ev(e.args[0], env)); if (n === "Err") return errv(ev(e.args[0], env)); if (n === "drop") { const a = e.args[0]; ev(a, env); return null; } if (structs[n] && structs[n].tuple) { const d = structs[n]; const o = {}; e.args.forEach((x, i) => { o[String(i)] = ev(x, env); }); return { k: "st", n: n, f: o }; } }
        if (p.length === 2 && (p[0] === "Self" || methods[p[0]] || structs[p[0]] || enums[p[0]])) {
          let tn = p[0]; if (tn === "Self") { const s = env.get("#Self"); if (s) tn = s.v; }
          if (methods[tn] && methods[tn][p[1]]) { const m = methods[tn][p[1]].fn; const args = e.args.map((x, i) => ev(x, env, m.params[i - (m.selfKind ? 1 : 0)] && m.params[i - (m.selfKind ? 1 : 0)].ty)); if (m.selfKind) return callMethodUser(m, tn, args[0], args.slice(1), e); return callUser(m, args, null, hint, e); }
          if (enums[tn]) { const vr = enums[tn].variants.find((x) => x.name === p[1]); if (vr) return { k: "en", n: tn, v: p[1], a: e.args.map((x) => ev(x, env)) }; }
          if (p[1] === "default" && structs[tn]) { const d = structs[tn]; const o = {}; d.fields.forEach((fd) => { o[fd.name] = defaultFor(fd.ty); }); return { k: "st", n: tn, f: o }; }
        }
        if (p.length >= 2 && p[p.length - 1] === "from" && p[p.length - 2] !== "String") { const tn = p[p.length - 2]; if (methods[tn] && methods[tn].from) return callUser(methods[tn].from.fn, e.args.map((x) => ev(x, env)), null, hint, e); }
        if (p.length === 2 && (p[1] === "default") && /^(i\d+|u\d+|usize|isize)$/.test(p[0])) return 0;
        if (p.length === 2 && p[0] === "String" && p[1] === "from_utf8") { return ok(new RS(Array.from(dr(ev(e.args[0], env)).a).map((n) => String.fromCharCode(n)).join(""))); }
      }
      if (f.t === "path") { const p = f.path; if (p.length === 1 && fns[p[0]] && !env.get(p[0])) { const fn = fns[p[0]]; const args = e.args.map((x, i) => ev(x, env, fn.params[i] && fn.params[i].ty)); return callUser(fn, args, null, hint, e); } }
      const fv = ev(f, env, 0, true); const fd = dr(fv);
      const args = e.args.map((x, i) => ev(x, env, fd && fd.k === "fnitem" && fd.fn.params[i] ? fd.fn.params[i].ty : undefined));
      if (fd && fd.k === "fnitem" && fd.fn.selfKind) return callMethodUser(fd.fn, null, args[0], args.slice(1), e);
      return callFn(fv, args, e);
    }
    function defaultFor(ty) { if (/^(i\d+|u\d+|usize|isize)$/.test(ty)) return 0; if (ty === "f64" || ty === "f32") return new Fl(0); if (ty === "bool") return false; if (ty === "String") return new RS(""); if (/^Vec/.test(ty)) return mkVec([]); if (/^Option/.test(ty)) return none(); if (ty === "char") return new Ch("\0"); if (structs[ty]) { const o = {}; structs[ty].fields.forEach((fd) => { o[fd.name] = defaultFor(fd.ty); }); return { k: "st", n: ty, f: o }; } return 0; }
    function callMethodUser(m, tn, selfv, args, e) { const sv = m.selfKind === "val" || m.selfKind === "valmut" ? dr(selfv) : selfv; return callUserSelf(m, args, sv, e); }
    function callUserSelf(fn, args, selfVal, e) {
      const prevSelf = selfVal; const env = new Env(null); const tn = selfVal && dr(selfVal) && dr(selfVal).n; if (tn) env.def("#Self", tn, 0); env.def("self", selfVal, fn.line);
      if (fn.params.length !== args.length) throw err("E0061", "this method takes " + fn.params.length + " argument" + (fn.params.length === 1 ? "" : "s") + " but " + args.length + " argument" + (args.length === 1 ? " was" : "s were") + " supplied", e ? e.line : fn.line, e ? e.col : 0);
      bindParams(fn.params, args, env, fn.line); if (depth > 400) throw new Panic("thread 'main' has overflowed its stack", e && e.line, e && e.col); depth++;
      try { return fn.body ? evBlock(fn.body, env, fn.ret) : null; } catch (x) { if (x instanceof Ctl && x.k === "return") return x.v; throw x; } finally { depth--; void prevSelf; }
    }
    /* the Self type for associated functions is tracked by wrapping calls: set #Self on the function env */
    const origCallUser = callUser;
    function callUser2(fn, args, selfVal, hintTy, e) { return origCallUser(fn, args, selfVal, hintTy, e); }
    void callUser2;

    function evMacro(e, env, hint) {
      const n = e.name, a = e.args;
      const fmtArgs = (start) => { const f = a[start]; if (!f || f.t !== "str") throw err("E0000", "format argument must be a string literal", e.line, e.col); const vals = []; const named = {}; a.slice(start + 1).forEach((x) => { if (x.t === "assign" && x.op === "=" && x.lhs.t === "path") { /* named arg */ named[x.lhs.path[0]] = ev(x.rhs, env, 0, true); } else vals.push(ev(x, env, 0, true)); }); return formatNamed(f.v, vals, named, env, e); };
      switch (n) {
        case "println": emit((a.length ? fmtArgs(0) : "") + "\n"); return null; case "print": emit(a.length ? fmtArgs(0) : ""); return null;
        case "eprintln": case "eprint": if (a.length) fmtArgs(0); return null;
        case "format": return new RS(fmtArgs(0));
        case "write": case "writeln": { const f = dr(ev(a[0], env, 0, true)); const s = a.length > 1 ? fmtArgs(1) : ""; if (f && f.k === "fmt") f.buf += s + (n === "writeln" ? "\n" : ""); else if (f instanceof RS) f.s += s + (n === "writeln" ? "\n" : ""); return ok(null); }
        case "vec": return mkVec(a.map((x) => ev(x, env, hint && /^Vec<(.+)>$/.exec(hint) ? /^Vec<(.+)>$/.exec(hint)[1] : undefined)));
        case "panic": throw panic(a.length ? fmtArgs(0) : "explicit panic", e);
        case "unreachable": throw panic("internal error: entered unreachable code" + (a.length ? ": " + fmtArgs(0) : ""), e); case "todo": throw panic("not yet implemented", e); case "unimplemented": throw panic("not implemented", e);
        case "assert": { const c = dr(ev(a[0], env, 0, true)); if (!c) throw panic(a.length > 1 ? fmtArgs(1) : "assertion failed", e); return null; }
        case "assert_eq": case "assert_ne": { const x = ev(a[0], env, 0, true), y = ev(a[1], env, 0, true); const same = eq(x, y); if (same !== (n === "assert_eq")) throw panic("assertion `left " + (n === "assert_eq" ? "==" : "!=") + " right` failed\n  left: " + debug(x) + "\n right: " + debug(y), e); return null; }
        case "debug_assert": case "debug_assert_eq": return null;
        case "matches": return false;
        default: throw err("E0433", "cannot find macro `" + n + "` in this scope", e.line, e.col);
      }
    }
    function formatNamed(fmt, vals, named, env, e) { const env2 = new Env(env); Object.keys(named).forEach((k) => env2.def(k, named[k])); return format(fmt, vals, env2, e); }

    /* ---------- methods */
    const parseErrFloat = () => ({ k: "st", n: "ParseFloatError", f: { kind: { k: "en", n: "FloatErrorKind", v: "Invalid", a: [] } } });
    function evMethod(e, env, hint) {
      let recv = ev(e.e, env, undefined, true); let r = dr(recv); const name = e.name;
      const tn = r && (r.k === "st" || r.k === "en") ? r.n : null; let um = tn && methods[tn] && methods[tn][name];
      if (!um && !tn) { const bt = typeof r === "number" ? "i32" : r instanceof Fl ? "f64" : strOf(r) !== null ? "String" : r instanceof Ch ? "char" : r && r.k === "vec" ? "Vec" : null; if (bt) um = (methods[bt] && methods[bt][name]) || (bt === "i32" && ["i64", "u32", "u64", "usize", "u8"].map((q) => methods[q] && methods[q][name]).find(Boolean)) || (bt === "String" && methods.str && methods.str[name]); }
      if (um && um.fn) {
        const m = um.fn; const args = e.args.map((x, i) => ev(x, env, m.params[i] && m.params[i].ty));
        if ((m.selfKind === "val" || m.selfKind === "valmut") && e.e.t === "path" && e.e.path.length === 1 && !isCopy(r)) { const s = env.get(e.e.path[0]); if (s && !isRef(s.v)) s.moved = { line: e.line }; }
        if (name === "fmt" && um.trait && !(r === undefined)) { /* explicit call */ }
        return callUserSelf(m, args, m.selfKind === "mutref" || m.selfKind === "ref" ? (isRef(recv) ? recv : r) : r, e);
      }
      const CONSUME = { into_iter: 1, unwrap: 1, expect: 1, into_bytes: 1, unwrap_or: 1, unwrap_or_else: 1, unwrap_or_default: 1, into_boxed_str: 1, into_keys: 1, into_values: 1, ok: 1, err: 1, map_err: 1, ok_or: 1 };
      if (CONSUME[name] && e.e.t === "path" && e.e.path.length === 1 && !isCopy(r)) { const s = env.get(e.e.path[0]); if (s && !isRef(s.v)) s.moved = { line: e.line }; }
      const needHint = ["collect", "sum", "product", "parse", "into", "unwrap_or_default", "default", "unwrap", "expect", "unwrap_or", "unwrap_or_else", "try_into"].includes(name);
      const args = e.args.map((x) => ev(x, env, undefined, name === "push" || name === "insert" || name === "contains" || name === "contains_key" || name === "get" || name === "starts_with" || name === "push_str" || name === "eq" ? false : false));
      if (needHint && (name === "unwrap" || name === "expect" || name === "unwrap_or" || name === "unwrap_or_else" || name === "unwrap_or_default") && e.e.t === "mcall" && ["parse", "collect", "sum", "product", "into", "try_into"].includes(e.e.name) && hint) { recv = ev(e.e, env, "Result<" + hint + ">", true); r = dr(recv); }
      return callBuiltin(r, name, args, e, hint, recv, env);
    }
    function intMethod(n, name, a, e, ty) {
      switch (name) {
        case "abs": return Math.abs(n); case "pow": { const r = Math.pow(n, a[0]); if (Math.abs(r) > SAFE) throw panic("attempt to multiply with overflow", e); return r; } case "min": return Math.min(n, a[0]); case "max": return Math.max(n, a[0]);
        case "to_string": return new RS(String(n)); case "signum": return Math.sign(n); case "rem_euclid": return ((n % a[0]) + a[0]) % a[0]; case "clamp": return Math.min(Math.max(n, a[0]), a[1]); case "abs_diff": return Math.abs(n - a[0]);
        case "is_positive": return n > 0; case "is_negative": return n < 0; case "count_ones": return n.toString(2).split("1").length - 1; case "is_power_of_two": return n > 0 && (n & (n - 1)) === 0; case "sqrt": return Math.floor(Math.sqrt(n));
        case "checked_add": { const r = n + a[0], rg = INTS[ty || "i32"]; return r > rg[1] || r < rg[0] ? none() : some(r); } case "checked_sub": { const r = n - a[0], rg = INTS[ty || "i32"]; return r > rg[1] || r < rg[0] ? none() : some(r); } case "checked_mul": { const r = n * a[0], rg = INTS[ty || "i32"]; return r > rg[1] || r < rg[0] ? none() : some(r); } case "checked_div": return a[0] === 0 ? none() : some(Math.trunc(n / a[0]));
        case "saturating_sub": { const rg = INTS[ty || "i32"]; return Math.max(rg[0], n - a[0]); } case "saturating_add": { const rg = INTS[ty || "i32"]; return Math.min(rg[1], n + a[0]); }
        case "wrapping_add": return wrapInt(n + a[0], ty || "i32"); case "wrapping_sub": return wrapInt(n - a[0], ty || "i32"); case "wrapping_mul": return wrapInt(n * a[0], ty || "i32");
        case "cmp": return ordering(cmp(n, a[0])); case "partial_cmp": return some(ordering(cmp(n, a[0]))); case "eq": return n === a[0]; case "clone": case "to_owned": case "into": return n;
        case "is_ascii_digit": return n >= 48 && n <= 57; case "isqrt": return Math.floor(Math.sqrt(n));
        default: throw err("E0599", "no method named `" + name + "` found for type `{integer}` in the current scope", e.line, e.col);
      }
    }
    const ordering = (c) => ({ k: "en", n: "Ordering", v: c < 0 ? "Less" : c > 0 ? "Greater" : "Equal", a: [] });
    function floatMethod(f, name, a, e) {
      const x = f.v; const F = (v) => new Fl(v);
      switch (name) {
        case "sqrt": return F(Math.sqrt(x)); case "abs": return F(Math.abs(x)); case "powi": return F(Math.pow(x, a[0])); case "powf": return F(Math.pow(x, a[0].v)); case "floor": return F(Math.floor(x)); case "ceil": return F(Math.ceil(x)); case "round": return F(x < 0 ? -Math.round(-x) : Math.round(x)); case "trunc": return F(Math.trunc(x));
        case "min": return F(Math.min(x, a[0].v)); case "max": return F(Math.max(x, a[0].v)); case "sin": return F(Math.sin(x)); case "cos": return F(Math.cos(x)); case "tan": return F(Math.tan(x)); case "ln": return F(Math.log(x)); case "log10": return F(Math.log10(x)); case "exp": return F(Math.exp(x)); case "to_degrees": return F(x * 180 / Math.PI); case "to_radians": return F(x * Math.PI / 180);
        case "is_nan": return Number.isNaN(x); case "signum": return F(Math.sign(x) || 1); case "to_string": return new RS(flStr(x)); case "clone": case "to_owned": return f; case "fract": return F(x - Math.trunc(x)); case "hypot": return F(Math.hypot(x, a[0].v)); case "clamp": return F(Math.min(Math.max(x, a[0].v), a[1].v)); case "mul_add": return F(x * a[0].v + a[1].v);
        case "partial_cmp": return some(ordering(x < a[0].v ? -1 : x > a[0].v ? 1 : 0)); case "total_cmp": return ordering(x < a[0].v ? -1 : x > a[0].v ? 1 : 0); case "is_finite": return Number.isFinite(x); case "is_sign_negative": return x < 0;
        default: throw err("E0599", "no method named `" + name + "` found for type `f64` in the current scope", e.line, e.col);
      }
    }
    function charMethod(c, name, a, e) {
      const ch = c.c, cp = ch.codePointAt(0);
      switch (name) {
        case "is_alphabetic": return /\p{L}/u.test(ch); case "is_numeric": return /\p{N}/u.test(ch); case "is_alphanumeric": return /[\p{L}\p{N}]/u.test(ch); case "is_ascii_digit": return /[0-9]/.test(ch); case "is_digit": return parseInt(ch, dr(a[0])) >= 0 && !Number.isNaN(parseInt(ch, dr(a[0]))); case "is_whitespace": return /\s/.test(ch);
        case "is_uppercase": return ch !== ch.toLowerCase() && ch === ch.toUpperCase(); case "is_lowercase": return ch !== ch.toUpperCase() && ch === ch.toLowerCase(); case "is_ascii_alphabetic": return /[A-Za-z]/.test(ch); case "is_ascii_uppercase": return /[A-Z]/.test(ch); case "is_ascii_lowercase": return /[a-z]/.test(ch); case "is_ascii_punctuation": return /[!-\/:-@\[-`{-~]/.test(ch); case "is_ascii": return cp < 128;
        case "to_ascii_uppercase": case "to_uppercase": return name === "to_uppercase" ? mkIt(ch.toUpperCase().split("").map((x) => new Ch(x))[Symbol.iterator]()) : new Ch(ch.toUpperCase()); case "to_ascii_lowercase": case "to_lowercase": return name === "to_lowercase" ? mkIt(ch.toLowerCase().split("").map((x) => new Ch(x))[Symbol.iterator]()) : new Ch(ch.toLowerCase());
        case "to_digit": { const n = parseInt(ch, dr(a[0])); return Number.isNaN(n) ? none() : some(n); } case "to_string": return new RS(ch); case "len_utf8": return Buffer_len(ch); case "clone": return c; case "eq_ignore_ascii_case": return ch.toLowerCase() === dr(a[0]).c.toLowerCase();
        default: throw err("E0599", "no method named `" + name + "` found for type `char` in the current scope", e.line, e.col);
      }
    }
    const Buffer_len = (s) => unescape(encodeURIComponent(s)).length;
    function collect(it, hint, e, targs) {
      const t = (targs && targs[0]) || hint || ""; const ty = t.replace(/^Result<|^Option<|>$/g, "").trim();
      const items = Array.from(it);
      if (t.indexOf("Result<") === 0 || t.indexOf("Option<") === 0) { const inner = []; for (const x of items) { const d = dr(x); if (d.v === "Err" || d.v === "None") return d; inner.push(d.a[0]); } const res = collect(inner[Symbol.iterator](), /Result<([^,>]+(?:<[^>]*>)?)/.exec(t) ? /Result<(.*),[^,]*>$/.exec(t) ? /Result<(.*),[^,]*>$/.exec(t)[1] : "Vec" : /Option<(.*)>$/.exec(t) ? /Option<(.*)>$/.exec(t)[1] : "Vec", e); return t.indexOf("Result<") === 0 ? ok(res) : some(res); }
      if (/^String/.test(ty)) return new RS(items.map((x) => display(x)).join(""));
      if (/^(HashMap|BTreeMap)/.test(ty)) { const m = { k: "map", m: new Map(), sorted: /^BTree/.test(ty) }; items.forEach((x) => { const t2 = dr(x); m.m.set(keyOf(t2.a[0]), [t2.a[0], t2.a[1]]); }); return m; }
      if (/^(HashSet|BTreeSet)/.test(ty)) { const m = { k: "map", m: new Map(), sorted: /^BTree/.test(ty), set: true }; items.forEach((x) => { m.m.set(keyOf(x), [x, true]); }); return m; }
      return mkVec(items);
    }
    function sumProd(it, name, hint, e) { let fl = /^f(32|64)/.test((hint || "").replace(/^Result<|^Option[<]/, "")); let acc = null; for (const x of it) { const d = dr(x); if (d instanceof Fl) fl = true; acc = acc === null ? d : arith(name === "sum" ? "+" : "*", acc, d, e); } if (acc === null) return fl ? new Fl(name === "sum" ? 0 : 1) : name === "sum" ? 0 : 1; return acc; }
    function iterMethod(self, name, a, e, hint, targs) {
      const it = self.it, f = (i) => a[i];
      switch (name) {
        case "map": return mkIt((function* () { for (const x of it) yield callFn(f(0), [x], e); })());
        case "filter": return mkIt((function* () { for (const x of it) { if (dr(callFn(f(0), [isRefable(x)], e))) yield x; } })());
        case "filter_map": return mkIt((function* () { for (const x of it) { const r = dr(callFn(f(0), [x], e)); if (r.v === "Some") yield r.a[0]; } })());
        case "flat_map": return mkIt((function* () { for (const x of it) { const r = callFn(f(0), [x], e); for (const y of toIter(r, e)) yield y; } })());
        case "enumerate": return mkIt((function* () { let i = 0; for (const x of it) yield mkTup([i++, x]); })());
        case "zip": { const other = toIter(a[0], e); return mkIt((function* () { for (const x of it) { const o = other.next(); if (o.done) return; yield mkTup([x, o.value]); } })()); }
        case "chain": { const other = toIter(a[0], e); return mkIt((function* () { yield* it; yield* other; })()); }
        case "take": return mkIt((function* () { let n = dr(a[0]); if (n <= 0) return; for (const x of it) { yield x; if (--n <= 0) return; } })());
        case "skip": return mkIt((function* () { let n = dr(a[0]); for (const x of it) { if (n-- > 0) continue; yield x; } })());
        case "step_by": return mkIt((function* () { let i = 0; const s = dr(a[0]); for (const x of it) { if (i++ % s === 0) yield x; } })());
        case "take_while": return mkIt((function* () { for (const x of it) { if (!dr(callFn(f(0), [x], e))) return; yield x; } })());
        case "skip_while": return mkIt((function* () { let on = false; for (const x of it) { if (!on && dr(callFn(f(0), [x], e))) continue; on = true; yield x; } })());
        case "rev": return mkIt(Array.from(it).reverse()[Symbol.iterator]());
        case "cloned": case "copied": return mkIt((function* () { for (const x of it) yield clone(dr(x)); })());
        case "inspect": return mkIt((function* () { for (const x of it) { callFn(f(0), [x], e); yield x; } })());
        case "peekable": case "iter": case "into_iter": case "by_ref": return self;
        case "collect": return collect(it, hint, e, targs);
        case "sum": case "product": return sumProd(it, name, (targs && targs[0]) || hint, e);
        case "count": { let n = 0; for (const x of it) { void x; n++; } return n; }
        case "last": { let l, any = false; for (const x of it) { l = x; any = true; } return any ? some(l) : none(); }
        case "nth": { let n = dr(a[0]); for (const x of it) { if (n-- === 0) return some(x); } return none(); }
        case "next": { const r = it.next(); return r.done ? none() : some(r.value); }
        case "min": case "max": { let best, any = false; for (const x of it) { if (!any || (name === "min" ? cmp(x, best, e) < 0 : cmp(x, best, e) >= 0)) best = x; any = true; } return any ? some(best) : none(); }
        case "min_by_key": case "max_by_key": { let best, bk, any = false; for (const x of it) { const k = callFn(f(0), [x], e); if (!any || (name === "min_by_key" ? cmp(k, bk, e) < 0 : cmp(k, bk, e) >= 0)) { best = x; bk = k; } any = true; } return any ? some(best) : none(); }
        case "min_by": case "max_by": { let best, any = false; for (const x of it) { if (!any) best = x; else { const c = ordVal(callFn(f(0), [x, best], e)); if (name === "min_by" ? c < 0 : c >= 0) best = x; } any = true; } return any ? some(best) : none(); }
        case "any": { for (const x of it) if (dr(callFn(f(0), [x], e))) return true; return false; } case "all": { for (const x of it) if (!dr(callFn(f(0), [x], e))) return false; return true; }
        case "find": { for (const x of it) if (dr(callFn(f(0), [isRefable(x)], e))) return some(x); return none(); } case "position": { let i = 0; for (const x of it) { if (dr(callFn(f(0), [x], e))) return some(i); i++; } return none(); }
        case "find_map": { for (const x of it) { const r = dr(callFn(f(0), [x], e)); if (r.v === "Some") return r; } return none(); }
        case "fold": { let acc = a[0]; for (const x of it) acc = callFn(f(1), [acc, x], e); return acc; } case "for_each": { for (const x of it) callFn(f(0), [x], e); return null; }
        case "unzip": { const l = [], r = []; for (const x of it) { const t = dr(x); l.push(t.a[0]); r.push(t.a[1]); } return mkTup([mkVec(l), mkVec(r)]); }
        case "windows": return null; default: throw err("E0599", "no method named `" + name + "` found for iterator in the current scope", e.line, e.col);
      }
    }
    const isRefable = (x) => x; const ordVal = (o) => { o = dr(o); return o.v === "Less" ? -1 : o.v === "Greater" ? 1 : 0; };
    function sortCmp(a, e) { return (x, y) => cmp(x, y, e); }
    function callBuiltin(r, name, args, e, hint, recv, env) {
      const targs = e.targs;
      if (r === null || r === undefined) { if (name === "clone") return null; if (name === "unwrap") return null; throw err("E0599", "no method named `" + name + "` found for unit type `()`", e.line, e.col); }
      if (typeof r === "number") return intMethod(r, name, args.map(dr), e, hint);
      if (r instanceof Fl) return floatMethod(r, name, args.map(dr), e); if (r instanceof Ch) return charMethod(r, name, args, e);
      if (typeof r === "boolean") { if (name === "clone") return r; if (name === "to_string") return new RS(String(r)); if (name === "then") return r ? some(callFn(args[0], [], e)) : none(); if (name === "then_some") return r ? some(args[0]) : none(); if (name === "not") return !r; }
      const s = strOf(r);
      if (s !== null) return strMethod(r, s, name, args, e, hint, targs);
      switch (r.k) {
        case "vec": return vecMethod(r, name, args, e, hint, targs, recv);
        case "it": return iterMethod(r, name, args, e, hint, targs);
        case "rng": { if (name === "contains") { const v = dr(args[0]); return cmp(v, r.lo) >= 0 && (r.hi === null || (r.incl ? cmp(v, r.hi) <= 0 : cmp(v, r.hi) < 0)); } if (name === "len") return r.hi - r.lo + (r.incl ? 1 : 0); if (name === "is_empty") return r.hi - r.lo + (r.incl ? 1 : 0) <= 0; if (name === "clone") return r; return iterMethod(mkIt(toIter(r, e)), name, args, e, hint, targs); }
        case "en": return enumMethod(r, name, args, e, hint, recv);
        case "map": return mapMethod(r, name, args, e, hint, recv);
        case "st": { if (name === "clone") return clone(r); if (name === "to_string" && methods[r.n] && methods[r.n].fmt) return new RS(display(r, e)); if (name === "eq") return eq(r, args[0]); if (name === "cmp") return ordering(cmp(r, args[0], e)); if (name === "partial_cmp") return some(ordering(cmp(r, args[0], e))); if (name === "into") return r; if (name === "to_owned") return clone(r); if (name === "kind" && r.f.kind) return r.f.kind; if (name === "to_string" && (r.n === "ParseIntError")) return new RS(parseIntMsg(r)); if (name === "to_string" && r.n === "ParseFloatError") return new RS("invalid float literal"); if (name === "default") return r; throw err("E0599", "no method named `" + name + "` found for struct `" + r.n + "` in the current scope", e.line, e.col); }
        case "tup": { if (name === "clone") return clone(r); if (name === "eq") return eq(r, args[0]); if (name === "cmp") return ordering(cmp(r, args[0], e)); if (name === "to_owned") return clone(r); throw err("E0599", "no method named `" + name + "` found for tuple", e.line, e.col); }
        case "entry": return entryMethod(r, name, args, e);
        case "fmt": { if (name === "write_str") { r.buf += strOf(dr(args[0])); return ok(null); } if (name === "write_fmt") { return ok(null); } if (name === "pad") { r.buf += strOf(dr(args[0])); return ok(null); } break; }
        case "stdin": { if (name === "read_line") { const buf = dr(args[0]); const line = (opts.stdin && opts.stdin.length ? opts.stdin.shift() : null); if (line === null) return ok(0); buf.s += line + "\n"; return ok(line.length + 1); } if (name === "lock") return r; if (name === "lines") { const arr = (opts.stdin || []).splice(0).map((l) => ok(new RS(l))); return mkIt(arr[Symbol.iterator]()); } break; }
        case "fn": case "fnitem": case "native": { if (name === "clone") return r; break; }
        default: break;
      }
      throw err("E0599", "no method named `" + name + "` found in the current scope", e.line, e.col);
    }
    const parseIntMsg = (r) => { const k = r.f.kind.v; return k === "Empty" ? "cannot parse integer from empty string" : k === "PosOverflow" ? "number too large to fit in target type" : "invalid digit found in string"; };
    function strMethod(r, s, name, args, e, hint, targs) {
      const A = (i) => strOf(dr(args[i])); const isStr = r instanceof RS; const own = (x) => new RS(x);
      switch (name) {
        case "len": return Buffer_len(s); case "is_empty": return s.length === 0; case "to_string": case "to_owned": case "into": case "clone": case "to_lowercase_": return own(s); case "as_str": case "as_ref": case "borrow": case "trim_": return s; case "into_boxed_str": return own(s);
        case "push_str": if (!isStr) break; r.s += A(0); return null; case "push": if (!isStr) break; r.s += dr(args[0]).c; return null; case "pop": { if (!isStr || !r.s.length) return none(); const arr = Array.from(r.s); const c = arr.pop(); r.s = arr.join(""); return some(new Ch(c)); }
        case "clear": r.s = ""; return null; case "insert": { const arr = Array.from(r.s); arr.splice(dr(args[0]), 0, dr(args[1]).c); r.s = arr.join(""); return null; } case "insert_str": r.s = r.s.slice(0, dr(args[0])) + A(1) + r.s.slice(dr(args[0])); return null; case "truncate": r.s = r.s.slice(0, dr(args[0])); return null;
        case "to_uppercase": case "to_ascii_uppercase": return own(s.toUpperCase()); case "to_lowercase": case "to_ascii_lowercase": return own(s.toLowerCase()); case "trim": return s.trim(); case "trim_start": return s.replace(/^\s+/, ""); case "trim_end": return s.replace(/\s+$/, "");
        case "trim_matches": { const c = dr(args[0]); const ch = c instanceof Ch ? c.c : null; return ch ? s.split("").reverse().join("").replace(new RegExp("^" + escRe(ch) + "+"), "").split("").reverse().join("").replace(new RegExp("^" + escRe(ch) + "+"), "") : s; } case "trim_start_matches": { const p = A(0) !== null ? A(0) : dr(args[0]).c; let t = s; while (p && t.startsWith(p)) t = t.slice(p.length); return t; } case "trim_end_matches": { const p = A(0) !== null ? A(0) : dr(args[0]).c; let t = s; while (p && t.endsWith(p)) t = t.slice(0, -p.length); return t; }
        case "contains": { const p = dr(args[0]); if (p instanceof Ch) return s.includes(p.c); if (p && p.k === "fn") return Array.from(s).some((c) => dr(callFn(p, [new Ch(c)], e))); return s.includes(strOf(p)); } case "starts_with": { const p = dr(args[0]); return p instanceof Ch ? s.startsWith(p.c) : s.startsWith(strOf(p)); } case "ends_with": { const p = dr(args[0]); return p instanceof Ch ? s.endsWith(p.c) : s.endsWith(strOf(p)); }
        case "find": { const p = dr(args[0]); const i = p instanceof Ch ? s.indexOf(p.c) : s.indexOf(strOf(p)); return i < 0 ? none() : some(i); } case "rfind": { const p = dr(args[0]); const i = p instanceof Ch ? s.lastIndexOf(p.c) : s.lastIndexOf(strOf(p)); return i < 0 ? none() : some(i); }
        case "replace": { const p = dr(args[0]); const from = p instanceof Ch ? p.c : strOf(p), to = dr(args[1]); return own(s.split(from).join(to instanceof Ch ? to.c : strOf(to))); } case "repeat": return own(s.repeat(dr(args[0])));
        case "chars": return mkIt(Array.from(s).map((c) => new Ch(c))[Symbol.iterator]()); case "bytes": return mkIt(Array.from(unescape(encodeURIComponent(s))).map((c) => c.charCodeAt(0))[Symbol.iterator]()); case "as_bytes": case "into_bytes": return mkVec(Array.from(unescape(encodeURIComponent(s))).map((c) => c.charCodeAt(0))); case "char_indices": { let i = 0; return mkIt(Array.from(s).map((c) => { const t = mkTup([i, new Ch(c)]); i += Buffer_len(c); return t; })[Symbol.iterator]()); }
        case "split_whitespace": return mkIt(s.split(/\s+/).filter(Boolean)[Symbol.iterator]()); case "lines": return mkIt((s.length ? s.replace(/\n$/, "").split(/\r?\n/) : [])[Symbol.iterator]());
        case "split": { const p = dr(args[0]); let parts; if (p instanceof Ch) parts = s.split(p.c); else if (p && p.k === "fn") { parts = []; let cur = ""; for (const c of Array.from(s)) { if (dr(callFn(p, [new Ch(c)], e))) { parts.push(cur); cur = ""; } else cur += c; } parts.push(cur); } else parts = s.split(strOf(p)); return mkIt(parts[Symbol.iterator]()); }
        case "splitn": { const n = dr(args[0]), p = dr(args[1]); const sep = p instanceof Ch ? p.c : strOf(p); const parts = []; let rest = s; while (parts.length < n - 1) { const i = rest.indexOf(sep); if (i < 0) break; parts.push(rest.slice(0, i)); rest = rest.slice(i + sep.length); } parts.push(rest); return mkIt(parts[Symbol.iterator]()); }
        case "split_once": { const p = dr(args[0]); const sep = p instanceof Ch ? p.c : strOf(p); const i = s.indexOf(sep); return i < 0 ? none() : some(mkTup([s.slice(0, i), s.slice(i + sep.length)])); } case "split_at": { const i = dr(args[0]); return mkTup([s.slice(0, i), s.slice(i)]); }
        case "strip_prefix": { const p = strOf(dr(args[0])); return s.startsWith(p) ? some(s.slice(p.length)) : none(); } case "strip_suffix": { const p = strOf(dr(args[0])); return s.endsWith(p) ? some(s.slice(0, s.length - p.length)) : none(); }
        case "parse": return parseStr(s, (targs && targs[0]) || hint || "i32", e); case "eq": return s === A(0); case "ne": return s !== A(0); case "cmp": return ordering(cmp(s, args[0], e)); case "partial_cmp": return some(ordering(cmp(s, args[0], e)));
        case "eq_ignore_ascii_case": return s.toLowerCase() === A(0).toLowerCase(); case "is_char_boundary": return true; case "get": { const rg = dr(args[0]); if (rg && rg.k === "rng") { const lo = rg.lo === null ? 0 : rg.lo, hi = rg.hi === null ? s.length : rg.incl ? rg.hi + 1 : rg.hi; return hi <= s.length && lo <= hi ? some(s.slice(lo, hi)) : none(); } break; }
        case "extend": { for (const x of toIter(args[0], e)) r.s += display(x); return null; } case "capacity": return s.length; case "reserve": case "shrink_to_fit": return null; case "is_ascii": return /^[\x00-\x7f]*$/.test(s); case "matches": { const p = dr(args[0]); const pat = p instanceof Ch ? p.c : strOf(p); return mkIt((s.split(pat).slice(1).map(() => pat))[Symbol.iterator]()); } case "drain": { const rg = dr(args[0]); const lo = rg.lo === null ? 0 : rg.lo, hi = rg.hi === null ? s.length : rg.incl ? rg.hi + 1 : rg.hi; const part = r.s.slice(lo, hi); r.s = r.s.slice(0, lo) + r.s.slice(hi); return mkIt(Array.from(part).map((c) => new Ch(c))[Symbol.iterator]()); }
        default: break;
      }
      throw err("E0599", "no method named `" + name + "` found for " + (r instanceof RS ? "struct `String`" : "reference `&str`") + " in the current scope", e.line, e.col);
    }
    const escRe = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    function parseStr(s, ty, e) {
      let t = ty.replace(/^Result<|^Option<|>$/g, "").split(",")[0].trim();
      if (INTS[t]) { if (s === "") return errv(parseErrInt("Empty")); if (!/^[+-]?\d+$/.test(s)) return errv(parseErrInt("InvalidDigit")); const n = Number(s), r = INTS[t]; if (n > r[1] || n < r[0]) return errv(parseErrInt(n < 0 ? "NegOverflow" : "PosOverflow")); if (t[0] === "u" && s[0] === "-") return errv(parseErrInt("InvalidDigit")); return ok(n); }
      if (t === "f64" || t === "f32") { if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(s) && !/^(inf|NaN|-inf)$/.test(s)) return errv(parseErrFloat()); return ok(new Fl(s === "inf" ? Infinity : s === "-inf" ? -Infinity : Number(s))); }
      if (t === "bool") return s === "true" ? ok(true) : s === "false" ? ok(false) : errv({ k: "st", n: "ParseBoolError", f: {} });
      if (t === "char") return Array.from(s).length === 1 ? ok(new Ch(s)) : errv({ k: "st", n: "ParseCharError", f: {} }); if (t === "String") return ok(new RS(s));
      return errv(parseErrInt("InvalidDigit"));
    }
    function vecMethod(r, name, args, e, hint, targs, recv) {
      const a = r.a; const N = (i) => dr(args[i]);
      const elemRef = (i) => ({ k: "ref", mut: true, get: () => a[i], set: (v) => { a[i] = v; } });
      switch (name) {
        case "len": return a.length; case "is_empty": return a.length === 0; case "push": a.push(args[0]); return null; case "pop": return a.length ? some(a.pop()) : none();
        case "iter": case "into_iter": case "drain_": return mkIt(a.slice()[Symbol.iterator]()); case "iter_mut": return mkIt((function* () { for (let i = 0; i < a.length; i++) yield elemRef(i); })());
        case "get": { const i = N(0); if (i && i.k === "rng") { const lo = i.lo === null ? 0 : i.lo, hi = i.hi === null ? a.length : i.incl ? i.hi + 1 : i.hi; return hi <= a.length && lo <= hi ? some(mkVec(a.slice(lo, hi))) : none(); } return i >= 0 && i < a.length ? some(a[i]) : none(); } case "get_mut": { const i = N(0); return i >= 0 && i < a.length ? some(elemRef(i)) : none(); }
        case "first": return a.length ? some(a[0]) : none(); case "last": return a.length ? some(a[a.length - 1]) : none(); case "first_mut": return a.length ? some(elemRef(0)) : none(); case "last_mut": return a.length ? some(elemRef(a.length - 1)) : none();
        case "contains": return a.some((x) => eq(x, args[0])); case "insert": { const i = N(0); if (i > a.length) throw panic("insertion index (is " + i + ") should be <= len (is " + a.length + ")", e); a.splice(i, 0, args[1]); return null; }
        case "remove": { const i = N(0); if (i >= a.length) throw panic("removal index (is " + i + ") should be < len (is " + a.length + ")", e); return a.splice(i, 1)[0]; } case "swap_remove": { const i = N(0); const x = a[i]; a[i] = a[a.length - 1]; a.pop(); return x; } case "clear": a.length = 0; return null; case "truncate": a.length = Math.min(a.length, N(0)); return null;
        case "sort": case "sort_unstable": a.sort(sortCmp(a, e)); return null; case "sort_by": case "sort_unstable_by": a.sort((x, y) => ordVal(callFn(args[0], [x, y], e))); return null; case "sort_by_key": case "sort_unstable_by_key": { a.sort((x, y) => cmp(callFn(args[0], [x], e), callFn(args[0], [y], e), e)); return null; }
        case "reverse": a.reverse(); return null; case "dedup": { for (let i = a.length - 1; i > 0; i--) if (eq(a[i], a[i - 1])) a.splice(i, 1); return null; } case "retain": { const keep = a.filter((x) => dr(callFn(args[0], [x], e))); a.length = 0; keep.forEach((x) => a.push(x)); return null; }
        case "extend": case "append": { const items = Array.from(toIter(args[0], e)); items.forEach((x) => a.push(x)); if (name === "append") { const o = dr(args[0]); if (o && o.a) o.a.length = 0; } return null; } case "extend_from_slice": dr(args[0]).a.forEach((x) => a.push(clone(x))); return null;
        case "join": { const sep = strOf(N(0)); return new RS(a.map((x) => display(x)).join(sep === null ? "" : sep)); } case "concat": return a.length && dr(a[0]).k === "vec" ? mkVec([].concat.apply([], a.map((x) => dr(x).a))) : new RS(a.map((x) => display(x)).join(""));
        case "clone": case "to_vec": case "to_owned": return clone(r); case "swap": { const i = N(0), j = N(1); if (i >= a.length || j >= a.length) throw panic("index out of bounds", e); const t = a[i]; a[i] = a[j]; a[j] = t; return null; }
        case "windows": { const n = N(0); const out = []; for (let i = 0; i + n <= a.length; i++) out.push(mkVec(a.slice(i, i + n))); return mkIt(out[Symbol.iterator]()); } case "chunks": { const n = N(0); const out = []; for (let i = 0; i < a.length; i += n) out.push(mkVec(a.slice(i, i + n))); return mkIt(out[Symbol.iterator]()); }
        case "split_at": { const i = N(0); return mkTup([mkVec(a.slice(0, i)), mkVec(a.slice(i))]); } case "resize": { const n = N(0); while (a.length < n) a.push(clone(args[1])); a.length = n; return null; } case "capacity": return a.length; case "with_capacity": return r; case "fill": { for (let i = 0; i < a.length; i++) a[i] = clone(args[0]); return null; }
        case "binary_search": { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1, c = cmp(a[m], args[0], e); if (c === 0) return ok(m); if (c < 0) lo = m + 1; else hi = m; } return errv(lo); } case "starts_with": { const o = dr(args[0]).a; return o.every((x, i) => i < a.length && eq(a[i], x)); } case "eq": return eq(r, args[0]); case "cmp": return ordering(cmp(r, args[0], e)); case "as_slice": case "as_ref": case "borrow": return r; case "into_boxed_slice": return r; case "drain": { const rg = N(0); const lo = rg.lo === null ? 0 : rg.lo, hi = rg.hi === null ? a.length : rg.incl ? rg.hi + 1 : rg.hi; const part = a.splice(lo, hi - lo); return mkIt(part[Symbol.iterator]()); }
        case "iter_": return null;
        default: return iterMethod(mkIt(a.slice()[Symbol.iterator]()), name, args, e, hint, targs);
      }
    }
    function enumMethod(r, name, args, e, hint, recv) {
      const A = r.a; const isSome = r.v === "Some" || r.v === "Ok";
      if (r.n === "Option" || r.n === "Result") {
        switch (name) {
          case "unwrap": if (isSome) return A[0]; throw panic(r.n === "Option" ? "called `Option::unwrap()` on a `None` value" : "called `Result::unwrap()` on an `Err` value: " + debug(A[0]), e);
          case "expect": if (isSome) return A[0]; throw panic(strOf(dr(args[0])) + (r.n === "Result" ? ": " + debug(A[0]) : ""), e);
          case "unwrap_or": return isSome ? A[0] : args[0]; case "unwrap_or_else": return isSome ? A[0] : callFn(args[0], r.n === "Result" ? [A[0]] : [], e); case "unwrap_or_default": return isSome ? A[0] : defaultFor(hint || "i32");
          case "is_some": case "is_ok": return isSome; case "is_none": case "is_err": return !isSome; case "is_some_and": case "is_ok_and": return isSome && !!dr(callFn(args[0], [A[0]], e));
          case "map": return isSome ? { k: "en", n: r.n, v: r.v, a: [callFn(args[0], [A[0]], e)] } : r; case "map_err": return r.v === "Err" ? errv(callFn(args[0], [A[0]], e)) : r; case "map_or": return isSome ? callFn(args[1], [A[0]], e) : args[0];
          case "and_then": return isSome ? callFn(args[0], [A[0]], e) : r; case "or_else": return isSome ? r : callFn(args[0], r.n === "Result" ? [A[0]] : [], e); case "or": return isSome ? r : args[0]; case "and": return isSome ? args[0] : r;
          case "ok": return r.n === "Result" ? (r.v === "Ok" ? some(A[0]) : none()) : r; case "err": return r.v === "Err" ? some(A[0]) : none(); case "ok_or": return r.v === "Some" ? ok(A[0]) : errv(args[0]); case "ok_or_else": return r.v === "Some" ? ok(A[0]) : errv(callFn(args[0], [], e));
          case "filter": return r.v === "Some" && dr(callFn(args[0], [A[0]], e)) ? r : none(); case "take": { const c = clone(r); if (isRef(recv)) recv.set(none()); return c; } case "replace": { const c = clone(r); if (isRef(recv)) recv.set(some(args[0])); return c; }
          case "as_ref": case "as_mut": case "as_deref": case "iter": case "cloned": case "copied": return name === "iter" ? mkIt((isSome ? [A[0]] : [])[Symbol.iterator]()) : name === "cloned" || name === "copied" ? (isSome ? { k: "en", n: r.n, v: r.v, a: [clone(dr(A[0]))] } : r) : r;
          case "clone": return clone(r); case "eq": return eq(r, args[0]); case "cmp": return ordering(cmp(r, args[0], e)); case "unwrap_err": if (r.v === "Err") return A[0]; throw panic("called `Result::unwrap_err()` on an `Ok` value", e);
          case "insert": return null; case "get_or_insert": return A[0]; case "zip": return r.v === "Some" && dr(args[0]).v === "Some" ? some(mkTup([A[0], dr(args[0]).a[0]])) : none(); case "flatten": return isSome ? A[0] : r; case "to_string": break;
          default: break;
        }
      }
      if (r.n === "Ordering") { switch (name) { case "reverse": return ordering(-ordVal(r)); case "then": return ordVal(r) ? r : args[0]; case "then_with": return ordVal(r) ? r : callFn(args[0], [], e); case "is_lt": return ordVal(r) < 0; case "is_gt": return ordVal(r) > 0; case "is_eq": return ordVal(r) === 0; case "clone": return r; case "eq": return eq(r, args[0]); default: break; } }
      if (name === "clone") return clone(r); if (name === "eq") return eq(r, args[0]); if (name === "ne") return !eq(r, args[0]); if (name === "cmp") return ordering(cmp(r, args[0], e)); if (name === "to_string" && methods[r.n] && methods[r.n].fmt) return new RS(display(r, e)); if (name === "partial_cmp") return some(ordering(cmp(r, args[0], e)));
      throw err("E0599", "no method named `" + name + "` found for enum `" + r.n + "` in the current scope", e.line, e.col);
    }
    function mapMethod(r, name, args, e, hint, recv) {
      const m = r.m, k0 = () => keyOf(args[0]);
      if (r.set) {
        switch (name) { case "insert": { const k = k0(); if (m.has(k)) return false; m.set(k, [dr(args[0]), true]); return true; } case "contains": return m.has(k0()); case "remove": return m.delete(k0()); case "len": return m.size; case "is_empty": return m.size === 0; case "iter": case "into_iter": return mkIt(mapEntries(r).map((x) => x[0])[Symbol.iterator]()); case "clear": m.clear(); return null; case "clone": return clone(r); case "extend": for (const x of toIter(args[0], e)) m.set(keyOf(x), [dr(x), true]); return null;
          case "union": case "intersection": case "difference": { const o = dr(args[0]).m, out = []; mapEntries(r).forEach((x) => { const has = o.has(keyOf(x[0])); if (name === "union" || (name === "intersection" ? has : !has)) out.push(x[0]); }); if (name === "union") mapEntries(dr(args[0])).forEach((x) => { if (!m.has(keyOf(x[0]))) out.push(x[0]); }); return mkIt(out[Symbol.iterator]()); } default: break; }
        throw err("E0599", "no method named `" + name + "` found for set", e.line, e.col);
      }
      switch (name) {
        case "insert": { const k = k0(), had = m.get(k); m.set(k, [dr(args[0]), args[1]]); return had ? some(had[1]) : none(); } case "get": { const en = m.get(k0()); return en ? some(en[1]) : none(); } case "get_mut": { const en = m.get(k0()); return en ? some({ k: "ref", mut: true, get: () => en[1], set: (v) => { en[1] = v; } }) : none(); }
        case "contains_key": return m.has(k0()); case "remove": { const en = m.get(k0()); m.delete(k0()); return en ? some(en[1]) : none(); } case "len": return m.size; case "is_empty": return m.size === 0; case "clear": m.clear(); return null; case "clone": return clone(r);
        case "keys": case "into_keys": return mkIt(mapEntries(r).map((x) => x[0])[Symbol.iterator]()); case "values": case "into_values": return mkIt(mapEntries(r).map((x) => x[1])[Symbol.iterator]()); case "values_mut": return mkIt(mapEntries(r).map((en) => ({ k: "ref", mut: true, get: () => en[1], set: (v) => { en[1] = v; } }))[Symbol.iterator]());
        case "iter": case "into_iter": return mkIt(mapEntries(r).map((x) => mkTup([x[0], x[1]]))[Symbol.iterator]()); case "iter_mut": return mkIt(mapEntries(r).map((en) => mkTup([en[0], { k: "ref", mut: true, get: () => en[1], set: (v) => { en[1] = v; } }]))[Symbol.iterator]());
        case "entry": { const key = dr(args[0]), k = keyOf(key); return { k: "entry", map: r, key: key, ks: k }; } case "extend": for (const x of toIter(args[0], e)) { const t = dr(x); m.set(keyOf(t.a[0]), [t.a[0], t.a[1]]); } return null;
        case "first_key_value": { const es = mapEntries(r); return es.length ? some(mkTup([es[0][0], es[0][1]])) : none(); } case "last_key_value": { const es = mapEntries(r); return es.length ? some(mkTup([es[es.length - 1][0], es[es.length - 1][1]])) : none(); }
        default: break;
      }
      throw err("E0599", "no method named `" + name + "` found for map", e.line, e.col);
    }
    /* entry API: map.entry(k).or_insert(v) returns a reference to the value */
    const baseCallBuiltin = callBuiltin;
    callBuiltinWrap();
    function callBuiltinWrap() { /* placeholder to keep hoisted names stable */ }
    const origEvMethod = evMethod;
    void origEvMethod; void baseCallBuiltin;

    /* ---------- program entry */
    function entryMethod(r, name, args, e) {
      const m = r.map.m; const cell = () => { const en = m.get(r.ks); return { k: "ref", mut: true, get: () => en[1], set: (v) => { en[1] = v; } }; };
      switch (name) { case "or_insert": if (!m.has(r.ks)) m.set(r.ks, [r.key, args[0]]); return cell(); case "or_insert_with": if (!m.has(r.ks)) m.set(r.ks, [r.key, callFn(args[0], [], e)]); return cell(); case "or_default": if (!m.has(r.ks)) m.set(r.ks, [r.key, 0]); return cell();
        case "and_modify": if (m.has(r.ks)) { const c = cell(); callFn(args[0], [c], e); } return r; default: throw err("E0599", "no method named `" + name + "` found for Entry", e.line, e.col); }
    }
    const cbSaved = callBuiltin;
    void cbSaved;
    function runMain() {
      const main = fns.main; out = "";
      try {
        for (const n in consts) constVal(n);
        const r = callUser(main, [], null, null, null);
        if (r && r.k === "en" && r.v === "Err") return { out: out, err: "Error: " + debug(r.a[0]), code: 1 };
        return { out: out, err: "", code: 0 };
      } catch (x) {
        if (x instanceof Ctl && x.k === "exit") return { out: out, err: "", code: Number(x.v) };
        if (x instanceof RustErr) return { out: "", err: compileText([{ code: x.code, msg: x.message, line: x.line, col: x.col, note: x.note }]), code: 1, compile: true };
        if (x instanceof Panic) return { out: out, err: "thread 'main' panicked at src/main.rs:" + x.line + ":" + x.col + ":\n" + x.message + "\nnote: run with `RUST_BACKTRACE=1` environment variable to display a backtrace", code: 101, panic: true };
        if (x instanceof RangeError) return { out: out, err: "thread 'main' has overflowed its stack", code: 134, panic: true };
        throw x;
      }
    }
    function evalExprSrc(src) {
      const wrapped = parse("fn __e() { " + src + " }"); const body = wrapped.items[0].body; const env = new Env(null);
      try { const v = body.tail ? ev(body.tail, env) : null; return { v: v, fmt: (x) => debug(x) }; } catch (x) { if (x instanceof Panic) throw x; throw x; }
    }
    return { runMain: runMain, evalExprSrc: evalExprSrc, debug: debug, display: display, _entry: entryMethod };
  }

  /* entry API hook: wrap the builtin dispatch so `map.entry(k).or_insert(0)` works */
  function patchEntry() { /* entries are resolved inside makeRt via callBuiltin; see below */ }
  void patchEntry;

  /* ---------------------------------------------------------------- public API */
  function prep(src) {
    let ast; try { ast = parse(src); } catch (e) { if (e instanceof RustErr) return { fail: { out: "", err: compileText([{ code: e.code, msg: e.message, line: e.line, col: e.col, note: e.note }]), code: 1, compile: true } }; throw e; }
    const errs = check(ast); if (errs.length) return { fail: { out: "", err: compileText(errs), code: 1, compile: true, codes: errs.map((x) => x.code) } };
    return { ast: ast };
  }
  function rustRun(src, opts) {
    const pr = prep(src); if (pr.fail) return pr.fail; const rt = makeRt(pr.ast, opts || {}); return rt.runMain();
  }
  /* Grade tests: {kind:"rust-out", expect} compares stdout; {kind:"rust-call", expr, expect} evaluates an expression (Debug format);
     {kind:"rust-compiles"}; {kind:"rust-fails", contains}. */
  function rustGrade(src, tests) {
    const pr = prep(src); const cerr = pr.fail ? pr.fail.err : null;
    return tests.map((t) => {
      const base = { label: t.label, hidden: !!t.hidden };
      if (t.kind === "rust-fails") { const okk = !!cerr && cerr.includes(t.contains); return Object.assign(base, { ok: okk, got: cerr ? cerr.split("\n")[0] : "it compiled", expect: "an error containing: " + t.contains }); }
      if (cerr) return Object.assign(base, { ok: false, err: cerr, got: cerr.split("\n")[0], expect: t.expect });
      if (t.kind === "rust-compiles") return Object.assign(base, { ok: true });
      try {
        const rt = makeRt(pr.ast, { stdin: (t.stdin || []).slice() });
        if (t.kind === "rust-out") { const r = rt.runMain(); const got = (r.out + (r.err ? "\n" + r.err.split("\n")[0] : "")).replace(/\s+$/, ""); return Object.assign(base, { ok: !r.err && !r.compile && got === String(t.expect).replace(/\s+$/, ""), got: got, expect: t.expect }); }
        if (t.kind === "rust-call") { const r = rt.evalExprSrc(t.expr); const got = rt.debug(r.v); return Object.assign(base, { ok: got === t.expect, got: got, expect: t.expect, expr: t.expr }); }
      } catch (x) {
        if (x instanceof Panic) return Object.assign(base, { ok: false, got: "panic: " + x.message, expect: t.expect, expr: t.expr });
        if (x instanceof RustErr) return Object.assign(base, { ok: false, err: x.message, got: "error[" + x.code + "]: " + x.message, expect: t.expect, expr: t.expr });
        throw x;
      }
      return Object.assign(base, { ok: false });
    });
  }
  /* plain-words explanations for the error library and the "why did it fail?" coach */
  AK.RUST_EXPLAIN = {
    E0384: ["You assigned to a variable that was not declared `mut`.", "Write `let mut name = ...` if the value must change, or make a new variable with `let` instead."],
    E0596: ["You borrowed something mutably (or called a method that changes it) but it was not declared `mut`.", "Add `mut` to the `let`, for example `let mut v = Vec::new();`."],
    E0594: ["You assigned to a field or element of something that is not `mut` (or is behind a `&` reference).", "Declare it `mut`, or take `&mut self` / `&mut T` if you are inside a function."],
    E0382: ["You used a value after it was moved. Giving a String, Vec or struct to another variable or function moves ownership.", "Pass a reference (`&value`), or call `.clone()` if you really need a second copy."],
    E0308: ["The types did not match, or a function that promises a value ended with a statement.", "Check the declared type. In a function, remove the `;` after the last expression so it becomes the return value."],
    E0004: ["A `match` did not cover every possibility.", "Add the missing arms or a final `_ => ...` arm."],
    E0425: ["A name was used that does not exist in this scope.", "Check the spelling, and make sure it was declared with `let` before this line."],
    E0061: ["A function was called with the wrong number of arguments.", "Check the function signature and pass exactly that many values."],
    E0277: ["Two types cannot be used together this way, for example adding an integer to a float.", "Convert one side with `as`, for example `n as f64`."],
    E0599: ["A method was called that does not exist for this type.", "Check the spelling and the type. Press tab in your editor or read the docs for what the type offers."],
    E0433: ["A path or type name could not be found.", "Check the spelling and add the missing `use` line or type."],
    E0381: ["A variable was used before it was given a value.", "Give it a value when you declare it."],
    E0601: ["The program has no `main` function.", "Add `fn main() { ... }`."]
  };
  AK.rustRun = rustRun; AK.rustGrade = rustGrade; AK.rustCheck = (src) => { const p = prep(src); return p.fail ? p.fail.codes || ["parse"] : []; };
  if (typeof module !== "undefined" && module.exports) module.exports = AK;
})(typeof window !== "undefined" ? window : globalThis);
