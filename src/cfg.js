/* AataKode config-file engine (v15): a strict JSON parser with friendly line errors, a YAML subset parser, and the grader for `cfg`
   missions. No DOM. Loaded by the browser and by the Node verifier.
   YAML subset: block mappings and sequences, nested by indentation, plain/quoted scalars, flow [a, b] and {a: 1}, | and > blocks,
   comments. Not supported (reported clearly): anchors and aliases, tags, multiple documents, complex keys. YAML 1.2 rules: only
   true/false are booleans. */
(function (root) {
  "use strict";
  const AK = typeof module !== "undefined" && module.exports ? require("./engine.js") : root.AK;
  const fail = (line, msg) => ({ ok: false, line: line, msg: msg });

  /* ---------------------------------------------------------------- strict JSON */
  function parseJson(text) {
    let i = 0; const n = text.length;
    const lineAt = (pos) => { let l = 1; for (let k = 0; k < pos && k < n; k++) if (text[k] === "\n") l++; return l; };
    const E = (pos, msg) => { const e = new Error(msg); e.pos = pos; throw e; };
    const ws = () => { while (i < n && /[ \t\r\n]/.test(text[i])) i++; };
    function str() {
      const q = i; i++; let s = "";
      while (i < n && text[i] !== '"') {
        const c = text[i];
        if (c === "\n") E(i, "a string cannot contain a raw line break");
        if (c === "\\") {
          i++; const e = text[i];
          const map = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", '"': '"', "\\": "\\", "/": "/" };
          if (e === "u") { const h = text.substr(i + 1, 4); if (!/^[0-9a-fA-F]{4}$/.test(h)) E(i, "bad \\u escape"); s += String.fromCharCode(parseInt(h, 16)); i += 4; }
          else if (map[e] !== undefined) s += map[e]; else E(i, "bad escape \\" + (e || ""));
          i++;
        } else { s += c; i++; }
      }
      if (i >= n) E(q, "this string is never closed");
      i++; return s;
    }
    function val() {
      ws(); const c = text[i];
      if (c === undefined) E(i, "the document ends too early");
      if (c === "{") {
        i++; const o = {}; ws();
        if (text[i] === "}") { i++; return o; }
        for (;;) {
          ws();
          if (text[i] === "}") E(i, "trailing comma: JSON does not allow a comma before }");
          if (text[i] === "'") E(i, "keys need double quotes, not single quotes");
          if (text[i] !== '"') E(i, /[A-Za-z_]/.test(text[i] || "") ? "keys must be in double quotes" : "expected a key in double quotes");
          const k = str(); ws();
          if (text[i] !== ":") E(i, "expected : after the key");
          i++; o[k] = val(); ws();
          if (text[i] === ",") { i++; continue; }
          if (text[i] === "}") { i++; return o; }
          E(i, "expected , or } here (is a comma missing?)");
        }
      }
      if (c === "[") {
        i++; const a = []; ws();
        if (text[i] === "]") { i++; return a; }
        for (;;) {
          ws();
          if (text[i] === "]") E(i, "trailing comma: JSON does not allow a comma before ]");
          a.push(val()); ws();
          if (text[i] === ",") { i++; continue; }
          if (text[i] === "]") { i++; return a; }
          E(i, "expected , or ] here (is a comma missing?)");
        }
      }
      if (c === '"') return str();
      if (c === "'") E(i, "strings need double quotes, not single quotes");
      if (c === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) E(i, "JSON does not allow comments");
      let m = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?/.exec(text.slice(i));
      if (m) { i += m[0].length; return Number(m[0]); }
      m = /^(true|false|null)\b/.exec(text.slice(i));
      if (m) { i += m[0].length; return m[1] === "true" ? true : m[1] === "false" ? false : null; }
      m = /^[A-Za-z_]+/.exec(text.slice(i));
      if (m) E(i, "unknown word " + m[0] + " (only true, false and null are allowed; text needs quotes)");
      E(i, "unexpected character " + JSON.stringify(c));
    }
    try {
      ws(); if (i >= n) return fail(1, "the document is empty");
      const v = val(); ws();
      if (i < n) E(i, "extra text after the end of the document");
      return { ok: true, value: v };
    } catch (e) { if (e.pos == null) throw e; return fail(lineAt(e.pos), e.message); }
  }

  /* ---------------------------------------------------------------- YAML subset */
  function parseYaml(text) {
    const raw = String(text).replace(/\r\n?/g, "\n").split("\n");
    const L = []; // {no, ind, s}
    function stripComment(s) {
      let q = null;
      for (let k = 0; k < s.length; k++) {
        const c = s[k];
        if (q) { if (c === "\\" && q === '"') k++; else if (c === q) { if (q === "'" && s[k + 1] === "'") k++; else q = null; } }
        else if (c === '"' || c === "'") { if (k === 0 || /[\s\[{,:-]/.test(s[k - 1])) q = c; }
        else if (c === "#" && (k === 0 || /\s/.test(s[k - 1]))) return s.slice(0, k);
      }
      return s;
    }
    let sawDoc = false;
    for (let k = 0; k < raw.length; k++) {
      let s = raw[k];
      if (/^---\s*$/.test(s)) { if (sawDoc || L.length) return fail(k + 1, "multiple documents are not supported here"); sawDoc = true; continue; }
      if (/^\.\.\.\s*$/.test(s)) break;
      const lead = /^[ \t]*/.exec(s)[0];
      if (/^[ \t]*$/.test(s)) { L.push({ no: k + 1, blank: true, ind: 0, s: "", orig: s }); continue; }
      if (lead.indexOf("\t") >= 0) return fail(k + 1, "tabs cannot be used for indentation in YAML, use spaces");
      L.push({ no: k + 1, ind: lead.length, s: s.slice(lead.length), orig: s });
    }
    let pos = 0;
    const skipBlank = () => { while (pos < L.length && (L[pos].blank || stripComment(L[pos].s).trim() === "")) pos++; };
    function scalar(s, no, inFlow) {
      s = s.trim();
      if (s === "" || s === "~" || s === "null" || s === "Null" || s === "NULL") return null;
      if (/^(true|True|TRUE)$/.test(s)) return true;
      if (/^(false|False|FALSE)$/.test(s)) return false;
      if (/^[-+]?[0-9]+$/.test(s)) return Number(s);
      if (/^0x[0-9a-fA-F]+$/.test(s)) return parseInt(s, 16);
      if (/^0o[0-7]+$/.test(s)) return parseInt(s.slice(2), 8);
      if (/^[-+]?(\.[0-9]+|[0-9]+(\.[0-9]*)?)([eE][-+]?[0-9]+)?$/.test(s)) return Number(s);
      if (s[0] === '"') {
        const m = /^"((?:[^"\\]|\\.)*)"$/.exec(s); if (!m) throw fail(no, "this double-quoted string is not closed or has text after the closing quote");
        return m[1].replace(/\\(n|t|r|"|\\|\/|u[0-9a-fA-F]{4})/g, (_, e) => (e[0] === "u" ? String.fromCharCode(parseInt(e.slice(1), 16)) : { n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\", "/": "/" }[e]));
      }
      if (s[0] === "'") { const m = /^'((?:[^']|'')*)'$/.exec(s); if (!m) throw fail(no, "this single-quoted string is not closed or has text after the closing quote"); return m[1].replace(/''/g, "'"); }
      if (s[0] === "&" || s[0] === "*") throw fail(no, "anchors and aliases are not supported in this editor");
      if (s[0] === "!") throw fail(no, "tags are not supported in this editor");
      if (s[0] === "@" || s[0] === "`") throw fail(no, "a plain value cannot start with " + s[0] + " (put it in quotes)");
      if (s[0] === "%") throw fail(no, "a plain value cannot start with % (put it in quotes)");
      if (/: |:$/.test(s) && !inFlow) throw fail(no, "a plain value cannot contain ': ' (put the whole value in quotes)");
      return s;
    }
    function flow(s, no) {
      let i = 0;
      const sp = () => { while (i < s.length && /\s/.test(s[i])) i++; };
      function item(stop) {
        sp();
        if (s[i] === "[") { i++; const a = []; sp(); if (s[i] === "]") { i++; return a; } for (;;) { a.push(item(",]")); sp(); if (s[i] === ",") { i++; sp(); if (s[i] === "]") { i++; return a; } continue; } if (s[i] === "]") { i++; return a; } throw fail(no, "expected , or ] in this flow list"); } }
        if (s[i] === "{") {
          i++; const o = {}; sp(); if (s[i] === "}") { i++; return o; }
          for (;;) {
            sp(); let k;
            if (s[i] === '"' || s[i] === "'") { const q = s[i]; let j = i + 1; while (j < s.length && s[j] !== q) { if (s[j] === "\\" && q === '"') j++; j++; } k = scalar(s.slice(i, j + 1), no); i = j + 1; }
            else { let j = i; while (j < s.length && s[j] !== ":" && s[j] !== "," && s[j] !== "}") j++; k = s.slice(i, j).trim(); i = j; }
            sp(); let v = null;
            if (s[i] === ":") { i++; v = item(",}"); }
            if (Object.prototype.hasOwnProperty.call(o, k)) throw fail(no, "duplicate key " + k);
            o[k] = v; sp();
            if (s[i] === ",") { i++; sp(); if (s[i] === "}") { i++; return o; } continue; }
            if (s[i] === "}") { i++; return o; }
            throw fail(no, "expected , or } in this flow mapping");
          }
        }
        if (s[i] === '"' || s[i] === "'") { const q = s[i]; let j = i + 1; while (j < s.length && s[j] !== q) { if (s[j] === "\\" && q === '"') j++; j++; } if (j >= s.length) throw fail(no, "this quoted string is not closed"); const v = scalar(s.slice(i, j + 1), no); i = j + 1; return v; }
        let j = i; while (j < s.length && stop.indexOf(s[j]) < 0) j++;
        const v = scalar(s.slice(i, j), no, true); i = j; return v;
      }
      const v = item("");
      sp(); if (i < s.length) throw fail(no, "unexpected text after this flow value"); return v;
    }
    function splitKey(s, no) {
      // returns {key, rest} or null when this is not a "key: value" line
      let i = 0, key;
      if (s[0] === '"' || s[0] === "'") {
        const q = s[0]; let j = 1; while (j < s.length && s[j] !== q) { if (s[j] === "\\" && q === '"') j++; j++; }
        if (j >= s.length) return null;
        let k = j + 1; while (s[k] === " ") k++;
        if (s[k] !== ":" || (k + 1 < s.length && s[k + 1] !== " ")) return null;
        return { key: scalar(s.slice(0, j + 1), no), rest: s.slice(k + 1).trim(), quoted: true };
      }
      if (s[0] === "[" || s[0] === "{") return null;
      for (i = 0; i < s.length; i++) { if (s[i] === ":" && (i + 1 === s.length || s[i + 1] === " ")) { key = s.slice(0, i).trim(); return { key: key, rest: s.slice(i + 1).trim() }; } if (s[i] === "#" && i > 0 && s[i - 1] === " ") return null; }
      return null;
    }
    function blockScalar(head, parentInd, no) {
      const style = head[0], chomp = /[-+]/.exec(head) ? /[-+]/.exec(head)[0] : "";
      const lines = []; let ind = -1;
      while (pos < L.length) {
        const l = L[pos];
        if (l.blank) { lines.push(""); pos++; continue; }
        if (l.ind <= parentInd) break;
        if (ind < 0) ind = l.ind;
        if (l.ind < ind) return fail(l.no, "this line is indented less than the rest of the text block");
        lines.push(l.orig.slice(ind)); pos++;
      }
      while (lines.length && lines[lines.length - 1] === "") lines.pop();
      let out;
      if (style === "|") out = lines.join("\n"); else out = lines.join("\n").replace(/([^\n])\n(?=[^\n])/g, "$1 ");
      if (chomp !== "-") out += "\n"; if (!lines.length) out = "";
      return out;
    }
    function valueAfterKey(rest, ind, no) {
      // inline value or a nested block
      const r = stripComment(rest).trim();
      if (r === "") {
        skipBlank();
        if (pos < L.length && (L[pos].ind > ind || (L[pos].ind === ind && L[pos].s.startsWith("- ") || (L[pos].ind === ind && L[pos].s === "-")))) {
          if (L[pos].ind > ind || /^-( |$)/.test(L[pos].s)) return block(L[pos].ind, ind);
        }
        return null;
      }
      if (/^[|>][-+]?\s*$/.test(r)) { return blockScalar(r, ind, no); }
      if (r[0] === "[" || r[0] === "{") {
        let s = r;
        const bal = (t) => { let d = 0, q = null; for (let k = 0; k < t.length; k++) { const c = t[k]; if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === "[" || c === "{") d++; else if (c === "]" || c === "}") d--; } return d; };
        while (bal(s) > 0 && pos < L.length) { s += " " + stripComment(L[pos].s).trim(); pos++; }
        return flow(s, no);
      }
      return scalar(r, no);
    }
    function block(ind, parentInd) {
      skipBlank(); if (pos >= L.length) return null;
      const first = L[pos];
      if (first.ind < ind) return null;
      ind = first.ind;
      if (/^-( |$)/.test(first.s)) {
        const arr = [];
        while (pos < L.length) {
          skipBlank(); if (pos >= L.length) break;
          const l = L[pos];
          if (l.ind < ind) break;
          if (l.ind > ind) return fail(l.no, "this line is indented more than the list items above it");
          if (!/^-( |$)/.test(l.s)) { if (parentInd === ind) break; return fail(l.no, "expected a list item starting with - here, but found a mapping or text (mixed at one indent)"); }
          const after = l.s.slice(1);
          const content = after.replace(/^ +/, ""), off = 1 + (after.length - content.length);
          if (stripComment(content).trim() === "") { pos++; skipBlank(); if (pos < L.length && L[pos].ind > ind) { const v = block(L[pos].ind, ind); if (v && v.ok === false) return v; arr.push(v); } else arr.push(null); continue; }
          if (/^[|>][-+]?\s*$/.test(stripComment(content).trim())) { pos++; const v = blockScalar(stripComment(content).trim(), ind, l.no); if (v && v.ok === false) return v; arr.push(v); continue; }
          // rewrite "- key: v" as a nested block at indent+off
          L[pos] = { no: l.no, ind: ind + off, s: content, orig: " ".repeat(ind + off) + content };
          const v = block(ind + off, ind); if (v && v.ok === false) return v; arr.push(v);
        }
        return arr;
      }
      const sk = splitKey(stripComment(first.s).trimEnd(), first.no);
      if (!sk) {
        // a lone scalar
        pos++; const r = stripComment(first.s).trim();
        skipBlank(); if (pos < L.length && L[pos].ind >= first.ind && r[0] !== "[" && r[0] !== "{") return fail(L[pos].no, "could not find a ':' (every key needs 'key: value')");
        if (r[0] === "[" || r[0] === "{") return flow(r, first.no);
        return scalar(r, first.no);
      }
      const obj = {};
      while (pos < L.length) {
        skipBlank(); if (pos >= L.length) break;
        const l = L[pos];
        if (l.ind < ind) break;
        if (l.ind > ind) return fail(l.no, "this line is indented more than the key above it (is a colon missing, or the indent wrong?)");
        if (/^-( |$)/.test(l.s)) return fail(l.no, "a list item cannot sit at the same indent as the keys of a mapping");
        const kv = splitKey(stripComment(l.s).trimEnd(), l.no);
        if (!kv) return fail(l.no, "could not find a ':' after this key (every key needs 'key: value')");
        if (Object.prototype.hasOwnProperty.call(obj, kv.key)) return fail(l.no, "duplicate key " + JSON.stringify(kv.key));
        pos++;
        let v;
        try { v = valueAfterKey(kv.rest, ind, l.no); } catch (e) { if (e && e.ok === false) return e; throw e; }
        if (v && v.ok === false) return v;
        obj[kv.key] = v;
      }
      return obj;
    }
    try {
      skipBlank(); if (pos >= L.length) return { ok: true, value: null };
      const v = block(L[pos].ind, -1);
      if (v && v.ok === false) return v;
      skipBlank();
      if (pos < L.length) return fail(L[pos].no, "this line is indented differently from the rest of the document");
      return { ok: true, value: v };
    } catch (e) { if (e && e.ok === false) return e; return fail(1, "could not read this YAML: " + (e && e.message)); }
  }

  /* ---------------------------------------------------------------- grading */
  function parsePath(p) {
    const out = []; const re = /([^.\[\]]+)|\[(\d+)\]/g; let m;
    while ((m = re.exec(p))) out.push(m[2] !== undefined ? Number(m[2]) : m[1]);
    return out;
  }
  function getPath(v, path) {
    let cur = v;
    for (const k of parsePath(path)) {
      if (cur === null || typeof cur !== "object" || !(k in cur)) return { found: false };
      cur = cur[k];
    }
    return { found: true, value: cur };
  }
  function deepEq(a, b) {
    if (a === b) return true;
    if (typeof a !== typeof b || a === null || b === null || typeof a !== "object") return false;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => deepEq(x, b[i]));
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && deepEq(a[k], b[k]));
  }
  const kindOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "object" ? "object" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v);
  const show = (v) => { let s; try { s = JSON.stringify(v); } catch (e) { s = String(v); } if (s === undefined) s = "undefined"; return s.length > 90 ? s.slice(0, 87) + "..." : s; };
  function parseDoc(lang, text) { return lang === "json" ? parseJson(text) : parseYaml(text); }

  function cfgGrade(text, lang, tests) {
    const doc = parseDoc(lang, text), results = [];
    for (const t of tests) {
      const res = (ok, got, expect) => results.push({ label: t.label, kind: t.kind, ok: !!ok, hidden: !!t.hidden, got: ok ? undefined : got, expect: expect, star: t.star });
      if (t.kind === "source") { const f = new RegExp(t.pattern, t.flags || "").test(text); res(t.absent ? !f : f, t.absent ? "found it" : "not found", t.absent ? "absent" : "present"); continue; }
      if (t.kind === "lines") { const n = text.split("\n").filter((l) => l.trim() && !/^\s*#/.test(l)).length; res(n <= t.max, n + " lines", "at most " + t.max); continue; }
      if (t.kind === "parses") { res(doc.ok, doc.ok ? "" : "line " + doc.line + ": " + doc.msg, "a valid " + lang.toUpperCase() + " document"); continue; }
      if (!doc.ok) { res(false, "does not parse (line " + doc.line + ")", t.expect != null ? show(t.expect) : ""); continue; }
      const r = t.path ? getPath(doc.value, t.path) : { found: true, value: doc.value };
      switch (t.kind) {
        case "path": res(r.found && deepEq(r.value, t.equals), r.found ? show(r.value) : "missing", show(t.equals)); break;
        case "type": res(r.found && (kindOf(r.value) === t.is || (t.is === "number" && kindOf(r.value) === "integer")), r.found ? kindOf(r.value) + " " + show(r.value) : "missing", t.is); break;
        case "has": res(r.found && r.value && typeof r.value === "object" && t.keys.every((k) => k in r.value), r.found ? "keys: " + Object.keys(r.value || {}).join(", ") : "missing", "keys " + t.keys.join(", ")); break;
        case "only": res(r.found && r.value && typeof r.value === "object" && Object.keys(r.value).sort().join() === t.keys.slice().sort().join(), r.found ? "keys: " + Object.keys(r.value || {}).join(", ") : "missing", "exactly " + t.keys.join(", ")); break;
        case "absent": res(!r.found, "present: " + show(r.value), "not there"); break;
        case "len": { const n = r.found && r.value != null && (Array.isArray(r.value) || typeof r.value === "object" || typeof r.value === "string") ? (typeof r.value === "object" && !Array.isArray(r.value) ? Object.keys(r.value).length : r.value.length) : -1; res(n >= (t.min != null ? t.min : 0) && (t.max == null || n <= t.max) && (t.eq == null || n === t.eq), n < 0 ? "missing" : "length " + n, t.eq != null ? "length " + t.eq : "length " + (t.min != null ? t.min : 0) + (t.max != null ? " to " + t.max : "+")); break; }
        case "match": res(r.found && typeof r.value === "string" && new RegExp(t.regex).test(r.value), r.found ? show(r.value) : "missing", "text like /" + t.regex + "/"); break;
        case "each": { // every element of an array satisfies has/path
          const arr = r.found && Array.isArray(r.value) ? r.value : null;
          let ok = !!arr && arr.length > 0 && arr.every((el) => (t.has || []).every((k) => k in (el || {})) && (!t.equals || Object.keys(t.equals).every((k) => deepEq(el[k], t.equals[k]))) && (!t.types || Object.keys(t.types).every((k) => kindOf(el[k]) === t.types[k] || (t.types[k] === "number" && kindOf(el[k]) === "integer"))));
          res(ok, arr ? "an item does not match" : "not a list", t.label); break;
        }
        case "unique": { const arr = r.found && Array.isArray(r.value) ? r.value.map((e) => (t.by ? (e || {})[t.by] : e)) : null; res(!!arr && new Set(arr.map(show)).size === arr.length, arr ? "duplicates found" : "not a list", "all different"); break; }
        default: res(false, "unknown check " + t.kind, "");
      }
    }
    return results;
  }

  AK.cfgParse = parseDoc; AK.cfgGrade = cfgGrade; AK.cfgParseYaml = parseYaml; AK.cfgParseJson = parseJson;
})(typeof window !== "undefined" ? window : globalThis);
