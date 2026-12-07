/* AataKode v9: choose your coding language (with a parrot flight in the city), Change language, Rust and read-the-code hub,
   explain-the-code mode, code visualiser page, shareable city card, Lite mode (low data, low memory), ambient city sound,
   real-clock sun, set-piece animations and the Parcel Run mini-game. Builds on city2.js and the v5 goal paths. */
(function () {
  "use strict";
  var C = window.AK_CORE, AK = window.AK, FX = window.AK_FX, UI = window.AK_UI;
  if (!C || !UI || !FX || !AK.v8 || !AK.GOALS) return;
  var $ = C.$, $$ = C.$$, esc = C.esc, DATA = C.DATA, VIEWS = C.VIEWS, H = UI.hooks;
  var S = function () { return C.state(); };
  var sfx = function (n, a) { try { FX.sound(n, a); } catch (e) { /* ignore */ } };
  var NS = "http://www.w3.org/2000/svg";
  function chain(name, fn) { var prev = H[name]; H[name] = function () { var a = arguments; try { fn.apply(null, a); } catch (e) { /* polish never breaks play */ } return prev ? prev.apply(null, a) : undefined; }; }
  var lite = function () { return !!(S().settings || {}).lite; };
  var calm = function () { var s = S().settings || {}; return !!s.zen || !!s.lite || C.reducedMotion(); };
  var D = { regions: DATA.regions, missions: DATA.missions, tracks: DATA.tracks };

  /* ---------------------------------------------------------------- state */
  AK.v9 = function (st) {
    var v = st.v9 || (st.v9 = {});
    if (typeof v.lang !== "string") v.lang = "";
    if (!Array.isArray(v.wish)) v.wish = [];
    if (!v.parcel || typeof v.parcel !== "object") v.parcel = { day: "", best: 0 };
    if (v.amb === undefined) v.amb = 0; if (v.fresh === undefined) v.fresh = ""; if (v.liteAsked === undefined) v.liteAsked = 0;
    return v;
  };
  var baseMerge = AK.mergeState;
  AK.mergeState = function (cur, inc) {
    var out = baseMerge(cur, inc), a = AK.v9({ v9: cur.v9 }), b = AK.v9({ v9: inc.v9 }), o = AK.v9(out);
    o.lang = a.lang || b.lang; o.wish = a.wish.concat(b.wish.filter(function (w) { return a.wish.indexOf(w) < 0; })).slice(0, 20);
    o.parcel = { day: a.parcel.day > b.parcel.day ? a.parcel.day : b.parcel.day, best: Math.max(a.parcel.best, b.parcel.best) };
    return out;
  };

  /* ---------------------------------------------------------------- languages */
  var LANGS = [
    { id: "python", ic: "🐍", n: "Python", goal: "new", g: "it", tracks: ["python"], tag: "Full course", why: "The friendliest first language. Automation, data and backends." },
    { id: "go", ic: "🐹", n: "Go", goal: "go", g: "mt", tracks: ["go"], tag: "Full course", why: "Small, fast and strict. It runs Docker and Kubernetes." },
    { id: "rust", ic: "🦀", n: "Rust", goal: "rust", g: "mt", tracks: ["rust"], tag: "Read and debug course", why: "Fast and memory safe. Learn ownership by reading and fixing real code. No compiler in the browser yet, so no typing." },
    { id: "sql", ic: "🗃", n: "SQL", goal: "sql", g: "mk", tracks: ["sql"], tag: "Full course", why: "Ask databases questions. Every job needs it." },
    { id: "shell", ic: "🐚", n: "Shell", goal: "script", g: "ca", tracks: ["shell"], tag: "Full course", why: "Automate the boring work with bash scripts." },
    { id: "web", ic: "🌐", n: "Web: HTML, CSS, JavaScript", goal: "web", g: "lk", tracks: ["web"], tag: "Full course", why: "Build real pages and a small quiz app." },
    { id: "git", ic: "🌿", n: "Git", goal: "git", g: "bc", tracks: ["git"], tag: "Full course", why: "Save, branch, merge and undo like a pro." }
  ];
  function langById(id) { return LANGS.filter(function (l) { return l.id === id; })[0] || null; }
  function langStats(l) {
    var st = S(), regs = DATA.regions.filter(function (r) { return l.tracks.indexOf(r.track) >= 0; }).map(function (r) { return r.id; }), n = 0, d = 0;
    DATA.missions.forEach(function (m) { if (regs.indexOf(m.region) >= 0) { n++; if (st.solved[m.id]) d++; } });
    return { n: n, d: d };
  }
  var CLOSEST = [
    [/java\b|kotlin|c#|csharp|swift|dart|scala/i, "Go (typed and compiled, like those)"], [/c\+\+|\bc\b|zig|assembly|solidity/i, "Rust (low level and fast)"],
    [/typescript|javascript|\bjs\b|node|react|html|css|vue/i, "Web (HTML, CSS and JavaScript)"], [/bash|zsh|powershell|shell|linux/i, "Shell"],
    [/sql|postgres|mysql|mongo|database|oracle/i, "SQL"], [/ruby|php|perl|julia|matlab|\br\b|lua|python/i, "Python"]
  ];
  function closest(text) { for (var i = 0; i < CLOSEST.length; i++) if (CLOSEST[i][0].test(text)) return CLOSEST[i][1]; return "Python (the best first language)"; }

  function langGrid(cur) {
    return '<div class="langgrid" role="group" aria-label="Which language do you want to learn?">' + LANGS.map(function (l, i) {
      var s = langStats(l);
      return '<button class="lpick' + (cur === l.id ? " on" : "") + '" data-lang="' + l.id + '" aria-pressed="' + (cur === l.id) + '" style="--i:' + i + '"><span class="lic" aria-hidden="true">' + l.ic + '</span><b>' + esc(l.n) + '</b><span class="ltag">' + esc(l.tag) + '</span><span class="muted">' + esc(l.why) + '</span><span class="lcount">' + s.d + '/' + s.n + ' missions</span></button>';
    }).join('') + '</div>';
  }
  function wishBox() {
    var w = AK.v9(S()).wish;
    return '<details class="lwish"><summary>➕ Something else? Tell us which language</summary><div class="row" style="margin:.5rem 0"><input class="input" id="wishIn" maxlength="40" placeholder="for example: Java, C++, TypeScript" aria-label="Another language you want to learn"><button class="btn small" id="wishGo">Add</button></div><div id="wishOut" class="muted" aria-live="polite">' +
      (w.length ? 'Your wish list: ' + esc(w.join(', ')) + '. <button class="btn small" id="wishCopy">Copy list</button>' : 'Nothing yet. Your list stays on this device.') + '</div></details>';
  }
  function bindWish(root) {
    var go = $('#wishGo', root); if (!go) return;
    go.onclick = function () {
      var t = ($('#wishIn', root).value || '').trim().slice(0, 40); if (!t) return;
      var v = AK.v9(S()); if (v.wish.indexOf(t) < 0) v.wish.unshift(t); v.wish = v.wish.slice(0, 20); C.save(); sfx('click');
      var near = closest(t); $('#wishOut', root).innerHTML = 'Noted: <b>' + esc(t) + '</b>. There is no ' + esc(t) + ' course yet. The closest path to start with is <b>' + esc(near) + '</b>. Your wish list: ' + esc(v.wish.join(', ')) + '.';
      if (FX.buddy) FX.buddy('happy', 'Noted! Start with ' + near.split(' ')[0] + ' meanwhile.');
    };
    var cp = $('#wishCopy', root); if (cp) cp.onclick = function () { try { navigator.clipboard.writeText(AK.v9(S()).wish.join(', ')); C.toast('Copied'); } catch (e) { C.toast('Copy is not available here.'); } };
  }
  function pickLang(id) {
    var l = langById(id); if (!l) return; var st = S(), v = AK.v9(st), q = AK.v8(st).q;
    AK.chooseGoal(st, l.goal, new Date()); v.lang = id; v.fresh = id;
    q.push({ k: 'solve', g: l.g }); q.push({ k: 'pick', g: l.g, l: l.n, ic: l.ic });
    C.save(); sfx('star'); location.hash = '#/village';
  }
  function bindLang(root) {
    $$('.lpick', root).forEach(function (b) { b.onclick = function () { pickLang(b.dataset.lang); }; });
    bindWish(root);
  }

  /* ---------------------------------------------------------------- language page, Home and Profile */
  VIEWS.lang = function (v) {
    var cur = AK.v9(S()).lang;
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/home">← Home</a><span class="tag">YOUR LANGUAGE</span><h2>Which language do you want to learn?</h2></div>' +
      '<p class="muted">Pick one. Your parrot flies to its district in the city and your next missions line up. You can change any time, and your progress, streak and seeds stay. A second language adds a second road.</p>' +
      langGrid(cur) + wishBox() + '<p style="margin-top:1rem"><a class="btn small" href="#/path">Not sure? Pick by goal instead</a> <a class="btn small" href="#/reading">Try read and debug practice</a></p>';
    bindLang(v);
  };
  var baseHome = VIEWS.home;
  VIEWS.home = function (v, arg) {
    baseHome(v, arg);
    try {
      var st = S(), ch = $('#chooser', v);
      if (ch) {
        ch.style.display = 'none'; ch.insertAdjacentHTML('beforebegin', '<section class="card chooser" id="langChooser"><h2 style="margin-top:0">Which language do you want to learn?</h2><p class="muted">Tap one. You can change it any time and nothing is locked.</p>' + langGrid('') + wishBox() +
          '<p style="margin:.8rem 0 0"><button class="btn small" id="lcGoal">Not sure? Pick by goal</button> <button class="btn small" id="lcSkip">Skip: show me everything</button> <a class="btn small" href="#/placement">Take the placement quiz</a> <a class="btn small" href="#/map">🗺 Open the map</a></p></section>');
        bindLang($('#langChooser', v)); var sk = $('#lcSkip', v); if (sk) sk.onclick = function () { AK.skipGoal(S()); C.save(); VIEWS.home(v); };
        var lg = $('#lcGoal', v); if (lg) lg.onclick = function () { var lc = $('#langChooser', v); if (lc) lc.style.display = 'none'; ch.style.display = ''; ch.scrollIntoView && ch.scrollIntoView({ block: 'start' }); };
      } else {
        var l = langById(AK.v9(st).lang), anchor = $('#pathBar', v) || $('.hero', v);
        if (anchor && !$('#langRow', v)) anchor.insertAdjacentHTML('afterend', '<div class="row" id="langRow" style="margin:.4rem 0;gap:.5rem;align-items:center"><span class="chip">' + (l ? l.ic + ' Learning ' + esc(l.n) : '🌐 No language chosen') + '</span><a class="btn small" href="#/lang">🌐 Change language</a></div>');
      }
      var hero = $('.hero', v), lab = '<section class="card" id="labCard" style="margin:.8rem 0"><h3 style="margin:0 0 .4rem">🔬 Lab</h3><div class="row" style="gap:.5rem;flex-wrap:wrap"><a class="btn small" href="#/reading">🔍 Read and debug</a><a class="btn small" href="#/viz">🎞 Code visualiser</a><a class="btn small" href="#/parcel">📦 Parcel run</a><a class="btn small" href="#/village">🏙 My city</a></div></section>';
      if (hero && !$('#labCard', v)) (($('#langRow', v) || $('#pathBar', v) || hero)).insertAdjacentHTML('afterend', lab);
    } catch (e) { /* ignore */ }
  };
  var baseProfile = VIEWS.profile;
  VIEWS.profile = function (v) {
    baseProfile(v);
    try {
      var st = S(), s = st.settings = st.settings || {}, l = langById(AK.v9(st).lang);
      v.insertAdjacentHTML('beforeend', '<div class="card" id="v9Set" style="margin-top:1rem"><h3>Language and device</h3><div class="row" style="gap:.6rem;align-items:center;flex-wrap:wrap"><span class="chip">' + (l ? l.ic + ' Learning ' + esc(l.n) : 'No language chosen') + '</span><a class="btn small" href="#/lang">🌐 Change coding language</a></div>' +
        '<p><label><input type="checkbox" id="liteT"' + (s.lite ? ' checked' : '') + '> ⚡ Lite mode: less data, less memory, no city animation or heavy effects. Python only loads when you press Run.</label></p>' +
        '<p><label><input type="checkbox" id="ambT"' + (AK.v9(st).amb ? ' checked' : '') + '> 🔊 City ambience in the village (quiet hum and birds, off by default)</label></p></div>');
      $('#liteT', v).onchange = function () { s.lite = this.checked; C.save(); UI.applyLite(); C.toast(s.lite ? 'Lite mode on.' : 'Lite mode off.'); };
      $('#ambT', v).onchange = function () { AK.v9(S()).amb = this.checked ? 1 : 0; C.save(); if (!this.checked) ambStop(); };
    } catch (e) { /* ignore */ }
  };

  /* ---------------------------------------------------------------- Lite mode */
  UI.applyLite = function () { document.body.classList.toggle('lite', lite()); FX.inkOK = !lite() && (navigator.hardwareConcurrency || 8) > 4; };
  chain('route', function () {
    UI.applyLite(); var v = AK.v9(S());
    if (!v.liteAsked) {
      var c = navigator.connection || {}, slow = c.saveData || /(^|-)2g$/.test(c.effectiveType || '') || (navigator.deviceMemory && navigator.deviceMemory <= 2);
      if (slow && !lite()) { v.liteAsked = 1; C.save(); C.toast('Slow connection or low memory? Turn on Lite mode in Profile.'); } else if (slow) { v.liteAsked = 1; }
    }
    if (!/^#\/village/.test(location.hash)) ambStop();
  });

  /* ---------------------------------------------------------------- read and debug hub */
  var MODE = { output: 'Predict', bug: 'Debug', purpose: 'Purpose', explain: 'Explain' };
  var LANG_OF = function (m) { return m.lang || 'python'; };
  var LN = { python: '🐍 Python', go: '🐹 Go', rust: '🦀 Rust', sql: '🗃 SQL', sh: '🐚 Shell' };
  VIEWS.reading = function (v, arg) {
    var st = S(), all = DATA.missions.filter(function (m) { return m.type === 'read'; }), f = (arg && /^(output|bug|purpose|explain)$/.test(arg)) ? arg : '';
    var langs = ['python', 'rust', 'go', 'sql', 'sh'], solved = all.filter(function (m) { return st.solved[m.id]; }).length;
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/home">← Home</a><span class="tag">READ AND DEBUG</span><h2>🔍 Read, debug and explain code</h2></div><p class="muted">No typing. Predict the output, click the buggy line, say what a function does, or explain one line. ' + solved + ' of ' + all.length + ' done.</p>' +
      '<div class="row" style="gap:.4rem;margin:.5rem 0" role="group" aria-label="Filter by kind"><a class="btn small' + (f ? '' : ' primary') + '" href="#/reading">All</a>' + Object.keys(MODE).map(function (k) { return '<a class="btn small' + (f === k ? ' primary' : '') + '" href="#/reading/' + k + '">' + MODE[k] + '</a>'; }).join('') + '</div>' +
      langs.map(function (L) {
        var ms = all.filter(function (m) { return LANG_OF(m) === L && (!f || m.mode === f); }); if (!ms.length) return '';
        return '<section class="card" style="margin:.6rem 0"><h3 style="margin:0 0 .4rem">' + LN[L] + ' <span class="muted" style="font-size:.85rem">' + ms.filter(function (m) { return st.solved[m.id]; }).length + '/' + ms.length + '</span></h3><div class="row" style="gap:.4rem;flex-wrap:wrap">' +
          ms.map(function (m) { return '<a class="btn small' + (st.solved[m.id] ? ' good' : '') + '" href="#/mission/' + m.id + '" title="' + esc(m.title) + '">' + (st.solved[m.id] ? '✔ ' : '') + MODE[m.mode] + ': ' + esc(m.title) + '</a>'; }).join('') + '</div></section>';
      }).join('');
  };

  /* ---------------------------------------------------------------- read missions for every language, and the explain mode */
  var VIZ_FOR = { 'rs-03-shadow': 'rust-shadow', 'ro-02-moved': 'rust-move', 'ro-03-clone': 'rust-clone', 'ro-07-mutref': 'rust-mutref', 'rs-09-ownership': 'rust-move', 'ro-04-borrow': 'rust-borrow', 'gr-01-append': 'go-slice', 'sr-01-group': 'sql-group', 'hr-01-loop': 'sh-loop' };
  var baseRead = UI.mission.read;
  UI.mission.read = function (v, m, w) {
    var py = !m.lang || m.lang === 'python';
    if (m.mode === 'bug' || (py && m.mode !== 'explain')) { baseRead(v, m, w); decorateRead(m, v); return; }
    var mm = Object.assign({}, m, { mode: m.mode === 'purpose' ? 'purpose' : 'output', code: m.mode === 'purpose' ? m.code + '\n' + m.demo : m.code });
    C.missionPredict(v, mm, w); decorateRead(m, v);
  };
  function decorateRead(m, v) {
    try {
      var legend = $('.predict legend', v), pre = $('.predict .codeview', v), lines = (m.code || '').split('\n');
      if (m.mode === 'explain') { if (legend) legend.textContent = m.q; if (pre) pre.textContent = lines.map(function (l, i) { return (i + 1 < 10 ? ' ' : '') + (i + 1) + '  ' + l; }).join('\n'); }
      else if (legend && m.lang === 'sql') legend.textContent = m.mode === 'purpose' ? 'What does this query do?' : 'Which rows does it return?';
      else if (legend && m.lang === 'sh') legend.textContent = m.mode === 'purpose' ? 'What does this command do?' : 'What does it print?';
      if (m.lang && m.lang !== 'python') {
        var pill = $('#pypill', v); if (pill) pill.hidden = true;
        var tab = $('#tab-out', v);
        if (tab && m.mode !== 'bug') {
          var z = VIZ_FOR[m.id];
          var intro = $('p', tab), rowEl = $('.row', tab), ob = $('#outbox', tab);
          if (intro) intro.textContent = 'This is a reading mission. There is nothing to run: work it out, then check.';
          if (rowEl) rowEl.style.display = 'none'; if (ob) ob.style.display = 'none';
          if (z && !$('#vizLink', tab)) tab.insertAdjacentHTML('beforeend', '<p id="vizLink"><a class="btn small" href="#/viz/' + z + '">🎞 Watch it step by step</a></p>');
        }
      }
      var z2 = VIZ_FOR[m.id]; if (z2 && m.mode === 'bug') { var rp = $('#rdFix', v) || $('#midpane', v); if (rp && !$('#vizLink', v)) rp.insertAdjacentHTML('afterend', '<p id="vizLink"><a class="btn small" href="#/viz/' + z2 + '">🎞 Watch it step by step</a></p>'); }
      if (S().solved[m.id]) explainPanel(m, v);
    } catch (e) { /* ignore */ }
  }
  function explainPanel(m, v) {
    if (!m.explain_lines || $('#expLines', v || document)) return;
    var host = $('#midpane', v || document); if (!host) return;
    var lines = m.code.split('\n');
    host.insertAdjacentHTML('beforeend', '<details class="card" id="expLines" open><summary><b>🔍 Line by line</b></summary><div class="explines mono">' + lines.map(function (l, i) { return '<div class="el"><span class="ln">' + (i + 1) + '</span><code>' + esc(l || ' ') + '</code><span class="ex">' + esc(m.explain_lines[i] || '') + '</span></div>'; }).join('') + '</div></details>');
  }
  chain('solved', function (m) { if (m && m.explain_lines) setTimeout(function () { var v = $('#view'); if (v && location.hash.indexOf(m.id) > 0) explainPanel(m, v); }, 50); });

  /* ---------------------------------------------------------------- code visualiser page */
  function T(lines, steps, out) {
    var o = out || '';
    return { out: o, steps: steps.map(function (s) { return { line: s[0], vars: s[1], out: s[2] == null ? 0 : s[2] }; }), code: lines };
  }
  var HAND = {
    'rust-shadow': T('fn main() {\n    let x = 5;\n    let x = x * 2;\n    println!("{}", x);\n}', [[2, {}, 0], [2, { 'x (first)': '5' }, 0], [3, { 'x (first)': '5 (hidden)', 'x': '10' }, 0], [4, { 'x': '10' }, 3]], '10\n'),
    'rust-move': T('fn main() {\n    let a = String::from("hi");\n    let b = a;\n    println!("{}", b);\n}', [[2, {}, 0], [2, { a: '"hi" (owner)' }, 0], [3, { a: 'moved: unusable', b: '"hi" (owner)' }, 0], [4, { a: 'moved: unusable', b: '"hi"' }, 3]], 'hi\n'),
    'rust-clone': T('fn main() {\n    let a = String::from("hi");\n    let b = a.clone();\n    println!("{} {}", a, b);\n}', [[2, { a: '"hi" (owner)' }, 0], [3, { a: '"hi" (owner)', b: '"hi" (a second copy)' }, 0], [4, { a: '"hi"', b: '"hi"' }, 6]], 'hi hi\n'),
    'rust-borrow': T('fn len_of(s: &String) -> usize {\n    s.len()\n}\nfn main() {\n    let s = String::from("rust");\n    println!("{}", len_of(&s));\n    println!("{}", s);\n}', [[5, { s: '"rust" (owner)' }, 0], [6, { s: '"rust" (owner)' }, 0], [1, { s: '"rust" (lent out)', 'param s': '&s (a borrow)' }, 0], [2, { s: '"rust" (lent out)', 'param s': '&s (a borrow)' }, 0], [6, { s: '"rust" (owner again)' }, 2], [7, { s: '"rust"' }, 7]], '4\nrust\n'),
    'rust-mutref': T('fn bump(n: &mut i32) {\n    *n += 5;\n}\nfn main() {\n    let mut x = 1;\n    bump(&mut x);\n    bump(&mut x);\n    println!("{}", x);\n}', [[5, { x: '1' }, 0], [6, { x: '1 (lent mutably)' }, 0], [2, { x: '6' }, 0], [7, { x: '6 (lent mutably)' }, 0], [2, { x: '11' }, 0], [8, { x: '11' }, 3]], '11\n'),
    'go-slice': null,
    'sql-group': T('SELECT item, SUM(qty)\nFROM orders\nGROUP BY item;', [[2, { row1: 'tea 2', row2: 'tea 3', row3: 'chai 1' }, 0], [3, { 'group tea': '2 + 3', 'group chai': '1' }, 0], [1, { tea: '5', chai: '1' }, 12]], 'chai 1\ntea 5\n'),
    'sh-loop': T('for f in a b c; do\n  echo "$f.txt"\ndone', [[1, { f: 'a' }, 0], [2, { f: 'a' }, 6], [1, { f: 'b' }, 6], [2, { f: 'b' }, 12], [1, { f: 'c' }, 12], [2, { f: 'c' }, 18]], 'a.txt\nb.txt\nc.txt\n')
  };
  var EX = [
    { id: 'py-loop', l: 'python', t: 'A loop adds up', code: 'total = 0\nfor n in [1, 2, 3]:\n    total = total + n\n    print(total)\nprint("done")' },
    { id: 'py-list', l: 'python', t: 'Build a list', code: 'nums = []\nfor i in range(4):\n    nums.append(i * i)\nprint(nums)' },
    { id: 'py-func', l: 'python', t: 'A function call', code: 'def double(n):\n    return n * 2\n\nx = double(4)\nprint(x + 1)' },
    { id: 'go-slice', l: 'go', t: 'Grow a slice', code: 'package main\n\nimport "fmt"\n\nfunc main() {\n\ts := []int{}\n\tfor i := 1; i <= 3; i++ {\n\t\ts = append(s, i*i)\n\t}\n\tfmt.Println(s)\n}\n' },
    { id: 'go-loop', l: 'go', t: 'A counter', code: 'package main\n\nimport "fmt"\n\nfunc main() {\n\tn := 0\n\tfor i := 0; i < 3; i++ {\n\t\tn += 2\n\t}\n\tfmt.Println(n)\n}\n' },
    { id: 'rust-shadow', l: 'rust', t: 'Shadowing', hand: 1 }, { id: 'rust-move', l: 'rust', t: 'A move', hand: 1 }, { id: 'rust-clone', l: 'rust', t: 'A clone', hand: 1 },
    { id: 'rust-borrow', l: 'rust', t: 'A borrow', hand: 1 }, { id: 'rust-mutref', l: 'rust', t: 'A mutable borrow', hand: 1 },
    { id: 'sql-group', l: 'sql', t: 'GROUP BY', hand: 1 }, { id: 'sh-loop', l: 'sh', t: 'A for loop', hand: 1 }
  ];
  VIEWS.viz = function (v, arg) {
    var cur = EX.filter(function (e) { return e.id === arg; })[0] || EX[0], hand = cur.hand ? HAND[cur.id] : null;
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/home">← Home</a><span class="tag">VISUALISER</span><h2>🎞 Watch code run</h2></div>' +
      '<p class="muted">Step through a program one line at a time and watch every value change. Python and Go run live. Rust, SQL and Shell show traces made by hand and checked against the real tools.</p>' +
      '<div class="row" style="gap:.4rem;flex-wrap:wrap" role="group" aria-label="Examples">' + EX.map(function (e) { return '<a class="btn small' + (e.id === cur.id ? ' primary' : '') + '" href="#/viz/' + e.id + '">' + (LN[e.l] || e.l).split(' ')[0] + ' ' + esc(e.t) + '</a>'; }).join('') + '</div>' +
      '<div class="card" style="margin-top:.6rem">' + (hand ? '' : '<label class="muted" for="vzCode">Edit the code, then press Watch.</label><textarea class="input mono" id="vzCode" rows="8" spellcheck="false">' + esc(cur.code) + '</textarea><div class="row" style="margin-top:.4rem"><button class="btn primary" id="vzGo">▶ Watch it run</button><span id="vzMsg" class="muted"></span></div>') + '<div id="vzBox" style="margin-top:.5rem"></div></div>';
    var box = $('#vzBox', v);
    if (hand) { UI.watch(box, { steps: hand.steps, out: hand.out, code: hand.code }); return; }
    var run = function () {
      var code = $('#vzCode', v).value, msg = $('#vzMsg', v); box.innerHTML = '';
      if (cur.l === 'go') { var r = AK.goTrace(code, { stdin: [] }); UI.watch(box, { steps: r.steps, out: r.out, err: r.err, errHint: r.err ? String(r.err).split('\n').slice(0, 2).join(' ') : '', code: code }); return; }
      msg.textContent = 'Starting Python… (first time only)';
      C.ensurePy().then(function (api) { msg.textContent = ''; var r = api.run(code, [], true); UI.watch(box, { steps: r.steps || [], out: r.out || '', err: r.err, errHint: r.err ? AK.friendlyError(r.err).hint : '', code: code }); }).catch(function () { msg.textContent = C.PY_OFFLINE; });
    };
    $('#vzGo', v).onclick = run; if (cur.l === 'go') run();
  };

  /* ---------------------------------------------------------------- shareable city card */
  function embedCss() {
    var out = '';
    Array.prototype.forEach.call(document.styleSheets, function (ss) {
      try { Array.prototype.forEach.call(ss.cssRules, function (r) { if (r.selectorText && /\.(ctown|vscene|ct-|cttag|ctchip|ctpet|ctcit|ctink|plot|bcomp|star|glow|cloud|ff|drop|vlabel)/.test(r.selectorText)) out += r.cssText; }); } catch (e) { /* cross-origin sheet */ }
    });
    return out + '*{animation:none!important;transition:none!important}';
  }
  function cityPng() {
    return new Promise(function (resolve, reject) {
      var svg = $('.vscene'); if (!svg) { reject(new Error('no city')); return; }
      var c = svg.cloneNode(true); $$('.ctev', c).forEach(function (n) { n.remove(); });
      c.setAttribute('xmlns', NS); c.setAttribute('width', '960'); c.setAttribute('height', '560'); c.setAttribute('viewBox', '0 0 960 560'); c.removeAttribute('aria-describedby');
      var sty = document.createElementNS(NS, 'style'); sty.textContent = 'text{font-family:system-ui,Segoe UI,Roboto,sans-serif}' + embedCss(); c.insertBefore(sty, c.firstChild);
      var img = new Image(); img.onerror = function () { reject(new Error('render')); };
      img.onload = function () {
        var st = S(), cv = document.createElement('canvas'), W = 1200, Hh = 900; cv.width = W; cv.height = Hh; var x = cv.getContext('2d');
        var g = x.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, '#171d45'); g.addColorStop(1, '#0d1130'); x.fillStyle = g; x.fillRect(0, 0, W, Hh);
        x.drawImage(img, 0, 110, 1200, 700);
        var l = langById(AK.v9(st).lang), name = (st.name || '').trim(), rank = C.rankName(st.xp), ss = AK.streakStatus(st, new Date()), solved = Object.keys(st.solved).length;
        x.fillStyle = '#f5c542'; x.font = 'bold 44px system-ui, sans-serif'; x.fillText((name ? name + "'s city" : 'My city') + ' · Aata-gram', 36, 68);
        x.fillStyle = '#c9d1ff'; x.font = '24px system-ui, sans-serif'; x.fillText(rank + ' · ' + st.xp + ' XP' + (l ? ' · learning ' + l.n : ''), 36, 100);
        x.fillStyle = '#ffffff'; x.font = 'bold 28px system-ui, sans-serif'; x.fillText('✔ ' + solved + ' missions   🔥 ' + ss.count + ' day streak   ⭐ ' + AK.totalStars(st), 36, 850);
        var ps = FX.cityProgress(st).filter(function (p) { return !p.locked; }), px = 36;
        ps.forEach(function (p) { x.fillStyle = 'rgba(255,255,255,.15)'; x.fillRect(px, 862, 124, 8); x.fillStyle = '#4ade80'; x.fillRect(px, 862, 124 * p.pct / 100, 8); x.fillStyle = '#c9d1ff'; x.font = '14px system-ui, sans-serif'; x.fillText(p.n + ' ' + p.pct + '%', px, 886); px += 140; });
        x.textAlign = 'right'; x.fillStyle = '#8fa0ff'; x.font = '18px system-ui, sans-serif'; x.fillText('AataKode · free offline coding academy · aatakode.eknathalabs.com', W - 28, 100); x.textAlign = 'left';
        cv.toBlob(function (b) { if (b) resolve(b); else reject(new Error('blob')); }, 'image/png');
      };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(c));
    });
  }
  function shareCity() {
    C.toast('Making your city card…');
    cityPng().then(function (blob) {
      var url = URL.createObjectURL(blob), m = document.createElement('div'); m.className = 'ctmodal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Your city card');
      m.innerHTML = '<div class="ctcard" style="max-width:640px"><img src="' + url + '" alt="Picture of your city with your stats" style="max-width:100%;border-radius:8px"><div class="row" style="justify-content:center;margin-top:.6rem;gap:.5rem"><a class="btn primary" id="scDl" download="my-aatakode-city.png" href="' + url + '">⬇ Download PNG</a><button class="btn" id="scSh">Share</button><button class="btn" id="scX">Close</button></div><p class="muted" style="font-size:.8rem">The picture is made on your device. Nothing is uploaded.</p></div>';
      document.body.appendChild(m); $('#scX', m).focus();
      var close = function () { m.remove(); URL.revokeObjectURL(url); document.removeEventListener('keydown', key); }, key = function (e) { if (e.key === 'Escape') close(); };
      document.addEventListener('keydown', key); $('#scX', m).onclick = close;
      $('#scSh', m).onclick = function () {
        var f = new File([blob], 'my-aatakode-city.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'My AataKode city' }).catch(function () {});
        else if (navigator.clipboard && window.ClipboardItem) navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(function () { C.toast('Image copied'); }, function () { C.toast('Use Download PNG.'); });
        else C.toast('Use Download PNG.');
      };
    }).catch(function () { C.toast('Could not make the card on this device.'); });
  }

  /* ---------------------------------------------------------------- ambient city sound (off by default) */
  var amb = null;
  function ambStop() { if (!amb) return; try { amb.src.stop(); amb.g.disconnect(); } catch (e) { /* ignore */ } clearInterval(amb.t); amb = null; }
  function ambStart() {
    if (amb || !AK.v9(S()).amb || calm()) return;
    var a = FX.audio && FX.audio(); if (!a) return; try { if (a.resume) a.resume(); } catch (e) { /* ignore */ }
    try {
      var len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0), last = 0, i;
      for (i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      var src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); src.buffer = buf; src.loop = true; f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = 0.05;
      src.connect(f); f.connect(g); g.connect(a.destination); src.start();
      amb = { src: src, g: g, t: setInterval(function () {
        if (!document.body.contains($('.vscene')) || document.hidden || FX.phase() === 'night') return;
        var t0 = a.currentTime, o = a.createOscillator(), gg = a.createGain(), f0 = 2000 + Math.random() * 1200;
        o.type = 'sine'; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f0 * 1.5, t0 + 0.12); gg.gain.setValueAtTime(0.0001, t0); gg.gain.exponentialRampToValueAtTime(0.012, t0 + 0.03); gg.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
        o.connect(gg); gg.connect(a.destination); o.start(t0); o.stop(t0 + 0.2);
      }, 3500) };
    } catch (e) { amb = null; }
  }

  /* ---------------------------------------------------------------- Parcel Run mini-game */
  function perms(a) { if (a.length <= 1) return [a]; var out = []; a.forEach(function (x, i) { perms(a.slice(0, i).concat(a.slice(i + 1))).forEach(function (p) { out.push([x].concat(p)); }); }); return out; }
  VIEWS.parcel = function (v) {
    var G = FX.CITY_GROUPS, st = S(), seed = 0, key = AK.dateKey(new Date()), i;
    for (i = 0; i < key.length; i++) seed += key.charCodeAt(i) * (i + 3);
    var open = G.filter(function (g) { return !g.fog || (st.village && st.village.fog); }), pool = open.slice(), stops = [], rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    while (stops.length < 5 && pool.length) stops.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    var depot = { x: 40, y: 330, n: 'Depot' }, dist = function (a, b) { return Math.hypot(a.x - b.x, a.y - b.y); };
    var len = function (order) { var t = 0, p = depot; order.forEach(function (s) { t += dist(p, s); p = s; }); return t; };
    var best = Math.min.apply(null, perms(stops).map(len)), order = [], v9 = AK.v9(st);
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/home">← Home</a><span class="tag">PARCEL RUN</span><h2>📦 Parcel run</h2></div><p class="muted">The drone leaves the depot and must visit every stop once. Tap the stops in the order you think is shortest, then send it. This is the travelling-salesman puzzle: planning a route is a real coding skill.</p>' +
      '<div class="card" style="padding:.4rem"><svg id="pcMap" viewBox="0 0 720 420" role="group" aria-label="Map of stops" style="width:100%;height:auto;background:#1b2a4a;border-radius:8px"><g id="pcLines"></g>' +
      '<g transform="translate(' + depot.x + ',' + depot.y + ')"><rect x="-16" y="-16" width="32" height="32" rx="6" fill="#475569"/><text y="5" text-anchor="middle" font-size="16">🏭</text><text y="30" text-anchor="middle" font-size="11" fill="#cbd5e1">Depot</text></g>' +
      stops.map(function (s, k) { return '<g class="pcstop" tabindex="0" role="button" data-k="' + k + '" aria-label="Stop ' + esc(s.n) + '" transform="translate(' + s.x + ',' + (s.y) + ')" style="cursor:pointer"><circle r="18" fill="#2b3a67" stroke="#f5c542" stroke-width="2"/><text y="5" text-anchor="middle" font-size="12" fill="#fff" class="pcn"></text><text y="34" text-anchor="middle" font-size="11" fill="#cbd5e1">' + esc(s.n) + '</text></g>'; }).join('') +
      '<text id="pcDrone" x="' + depot.x + '" y="' + (depot.y - 24) + '" font-size="22" text-anchor="middle">🛸</text></svg></div>' +
      '<div class="row" style="margin:.5rem 0;gap:.5rem"><button class="btn primary" id="pcSend" disabled>▶ Send the drone</button><button class="btn" id="pcReset">Start over</button><span id="pcMsg" class="muted" aria-live="polite">Tap the stops in order.</span></div>' + (v9.parcel.best ? '<p class="muted">Your best rating: ' + '⭐'.repeat(v9.parcel.best) + '</p>' : '');
    var map = $('#pcMap', v);
    function redraw() {
      var pts = [depot].concat(order), d = ''; pts.forEach(function (p, k) { d += (k ? 'L' : 'M') + p.x + ' ' + p.y; });
      $('#pcLines', v).innerHTML = '<path d="' + d + '" fill="none" stroke="#4ade80" stroke-width="3" stroke-dasharray="6 5"/>';
      $$('.pcstop', v).forEach(function (g) { var s = stops[g.dataset.k], at = order.indexOf(s); $('.pcn', g).textContent = at >= 0 ? at + 1 : ''; });
      $('#pcSend', v).disabled = order.length !== stops.length;
    }
    $$('.pcstop', v).forEach(function (g) { var go = function () { var s = stops[g.dataset.k]; if (order.indexOf(s) >= 0 || $('#pcSend', v).dataset.busy) return; order.push(s); sfx('click'); redraw(); }; g.onclick = go; g.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }; });
    $('#pcReset', v).onclick = function () { order = []; $('#pcMsg', v).textContent = 'Tap the stops in order.'; $('#pcSend', v).dataset.busy = ''; redraw(); };
    $('#pcSend', v).onclick = function () {
      var b = this; b.dataset.busy = '1'; b.disabled = true;
      var mine = len(order), ratio = mine / best, stars = ratio <= 1.001 ? 3 : ratio <= 1.15 ? 2 : 1, drone = $('#pcDrone', v), pts = [depot].concat(order);
      var finish = function () {
        var msg = stars === 3 ? 'Perfect: that is the shortest route.' : 'Your route is ' + Math.round((ratio - 1) * 100) + '% longer than the best one.', st2 = S(), p = AK.v9(st2);
        if (stars > p.parcel.best) p.parcel.best = stars;
        if (stars >= 2 && p.parcel.day !== key) { p.parcel.day = key; AK.earnSeeds(st2, 2); msg += ' +2 🌱 for today.'; }
        C.save(); sfx(stars === 3 ? 'star' : 'coin'); $('#pcMsg', v).innerHTML = '<b>' + '⭐'.repeat(stars) + '</b> ' + esc(msg);
      };
      if (calm() || !drone.animate) { finish(); return; }
      var k = 0;
      (function hop() {
        if (!document.body.contains(drone)) return;
        if (k >= pts.length - 1) { finish(); return; }
        var a = pts[k], bb = pts[k + 1], d = Math.max(400, dist(a, bb) * 5);
        drone.animate([{ transform: 'translate(' + (a.x - depot.x) + 'px,' + (a.y - depot.y) + 'px)' }, { transform: 'translate(' + (bb.x - depot.x) + 'px,' + (bb.y - depot.y) + 'px)' }], { duration: d, fill: 'forwards', easing: 'ease-in-out' }).onfinish = function () { k++; hop(); };
      })();
    };
    redraw();
  };

  /* ---------------------------------------------------------------- village additions */
  var baseVillage = VIEWS.village;
  VIEWS.village = function (v) {
    baseVillage(v);
    try {
      var st = S(), v9 = AK.v9(st), bar = $('.ctbar', v), svg = $('.vscene', v); if (!svg) return;
      if (bar && !$('#shareB', v)) bar.insertAdjacentHTML('afterbegin', '<button class="btn small" id="shareB">📸 Share my city</button><a class="btn small" href="#/parcel">📦 Parcel run</a><a class="btn small" href="#/lang">🌐 Change language</a><button class="btn small" id="ambB" aria-pressed="' + (v9.amb ? 'true' : 'false') + '">🔊 Ambience</button>');
      var sb = $('#shareB', v); if (sb) sb.onclick = shareCity;
      var ab = $('#ambB', v); if (ab) ab.onclick = function () { var p = AK.v9(S()); p.amb = p.amb ? 0 : 1; C.save(); this.setAttribute('aria-pressed', p.amb ? 'true' : 'false'); if (p.amb) ambStart(); else ambStop(); };
      if (v9.fresh) {
        var l = langById(v9.fresh); v9.fresh = ''; C.save();
        var nx = AK.pathNext(st, D);
        if (l) { var card = document.createElement('div'); card.className = 'card ctday'; card.innerHTML = '<div class="row spread" style="align-items:center;gap:.6rem"><div><b>' + l.ic + ' You picked ' + esc(l.n) + '</b><div class="muted">Your parrot is at the ' + esc((FX.CITY_GROUPS.filter(function (g) { return g.id === l.g; })[0] || {}).n || 'city') + '. ' + (nx ? 'First mission: ' + esc(nx.title) : '') + '</div></div>' + (nx ? '<a class="btn primary" href="#/mission/' + nx.id + '">▶ Start now</a>' : '') + '</div>'; var t = $('#scene', v); if (t) t.parentNode.insertAdjacentElement('beforebegin', card); setTimeout(function () { if (svg.scrollIntoView) svg.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); }, 400); }
      }
      ambStart();
      var t0 = setInterval(function () { var s = $('.vscene'); if (!s || document.hidden) { if (!s) clearInterval(t0); return; } var sun = $('.ctsun', s), p = FX.sunPos && FX.sunPos(FX.phase(), null); if (sun && p && /phase-/.test(s.getAttribute('class')) && s.getAttribute('class').indexOf('phase-' + FX.phase()) >= 0) { sun.setAttribute('cx', p[0] + 140); sun.setAttribute('cy', p[1]); } }, 60000);
      window.addEventListener('hashchange', function () { clearInterval(t0); }, { once: true });
    } catch (e) { if (window.console) console.warn('v9:', e); }
  };

  /* real-clock sun and moon: a smooth arc instead of four fixed spots */
  FX.sunPos = function (phase, def) {
    var d = new Date(), h = d.getHours() + d.getMinutes() / 60, t;
    if (phase !== FX.phase()) return def;
    if (h >= 5 && h < 19) { t = (h - 5) / 14; return [Math.round(100 + t * 500), Math.round(238 - 190 * Math.sin(Math.PI * t)), def ? def[2] : 24, def ? def[3] : '#ffe27a']; }
    t = ((h + 5) % 24) / 10; return [Math.round(96 + t * 460), Math.round(150 - 100 * Math.sin(Math.PI * Math.min(1, t))), def ? def[2] : 15, def ? def[3] : '#f3f0d8'];
  };
  UI.applyLite();
})();
