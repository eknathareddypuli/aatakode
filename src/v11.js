/* AataKode v11: Interview Gym (ladder missions, complexity coach, pattern-spotting game), two-minute lessons,
   the Gym hub, and reading comfort (dyslexia-friendly and high-contrast modes). Plugs into AK_CORE / AK_UI like v10.js.
   Every addition is wrapped so a failure never breaks play. */
(function () {
  "use strict";
  var C = window.AK_CORE, AK = window.AK, FX = window.AK_FX, UI = window.AK_UI;
  if (!C || !UI) return;
  var $ = C.$, $$ = C.$$, esc = C.esc, DATA = C.DATA, VIEWS = C.VIEWS, H = UI.hooks, root = document.documentElement;
  var S = function () { return C.state(); };
  var Q = function (s, r) { return (r || document).querySelector(s); };
  var sfx = function (n, a) { try { if (FX) FX.sound(n, a); } catch (e) { /* ignore */ } };
  var X5 = UI.x5 || {}, btnRow = X5.btnRow;
  function chain(name, fn) { var prev = H[name]; H[name] = function () { var a = arguments; try { fn.apply(null, a); } catch (e) { /* ignore */ } return prev ? prev.apply(null, a) : undefined; }; }
  function calm() { var s = S().settings || {}; return C.reducedMotion() || s.lite || root.classList.contains("zen"); }

  /* ---------------------------------------------------------------- state */
  AK.v11 = function (st) {
    var v = st.v11 || (st.v11 = {});
    if (!v.ladder) v.ladder = {}; if (!v.spot) v.spot = { best: 0, rounds: 0, byPat: {} }; if (!v.quick) v.quick = {};
    return v;
  };
  var baseMerge = AK.mergeState;
  AK.mergeState = function (cur, inc) {
    var out = baseMerge(cur, inc), a = AK.v11({ v11: cur.v11 }), b = AK.v11({ v11: inc.v11 }), o = AK.v11(out);
    Object.keys(b.ladder).forEach(function (id) { var x = a.ladder[id], y = b.ladder[id]; if (!x) { o.ladder[id] = y; return; } o.ladder[id] = { cur: Math.max(x.cur || 0, y.cur || 0), pass: [0, 1, 2].map(function (i) { return (x.pass && x.pass[i]) || (y.pass && y.pass[i]) ? 1 : 0; }), c1: x.c1 || y.c1 || "", c2: x.c2 || y.c2 || "" }; });
    o.spot.best = Math.max(a.spot.best || 0, b.spot.best || 0); o.spot.rounds = Math.max(a.spot.rounds || 0, b.spot.rounds || 0);
    Object.keys(b.spot.byPat || {}).forEach(function (k) { var x = (a.spot.byPat || {})[k] || { r: 0, w: 0 }, y = b.spot.byPat[k]; o.spot.byPat[k] = { r: Math.max(x.r, y.r || 0), w: Math.max(x.w, y.w || 0) }; });
    Object.keys(b.quick).forEach(function (k) { var x = a.quick[k] || {}, y = b.quick[k]; o.quick[k] = { i: Math.max(x.i || 0, y.i || 0), done: !!(x.done || y.done) }; });
    return out;
  };

  /* ---------------------------------------------------------------- patterns */
  var PAT = {
    "hash-map": { n: "Hash map or set", e: "🗂️", clue: "You keep asking “have I seen this?” or “how many of these so far?”", region: "gym-hash" },
    "two-pointers": { n: "Two pointers", e: "👉👈", clue: "Sorted data, two sequences to merge, or a pair that can close in from both ends.", region: "gym-two" },
    "sliding-window": { n: "Sliding window", e: "🪟", clue: "A run of neighbouring items with a fixed size or a limit on its total.", region: "gym-window" },
    "stack": { n: "Stack", e: "🥞", clue: "Nesting, undo, or “next bigger”: the most recent unfinished thing is handled first.", region: "gym-stack" },
    "binary-search": { n: "Binary search", e: "🔎", clue: "Sorted data, or an answer that flips from “no” to “yes” once and stays that way.", region: "gym-bsearch" },
    "graph-search": { n: "Graph search (BFS/DFS)", e: "🕸️", clue: "Things linked together: mazes, roads, friends, groups, fewest hops.", region: "gym-graph" },
    "dynamic-programming": { n: "Dynamic programming", e: "🧩", clue: "The same smaller question keeps coming back, so answer it once and reuse it.", region: "gym-dp" },
    "greedy": { n: "Greedy", e: "🎯", clue: "A simple local choice (earliest, smallest, farthest) is always safe.", region: "gym-greedy" }
  };
  var PATS = Object.keys(PAT);
  var CX = ["O(1)", "O(log n)", "O(n)", "O(n log n)", "O(n²)", "O(n³)", "exponential"];
  function patName(id) { return (PAT[id] || {}).n || id; }
  function ladders() { return DATA.missions.filter(function (m) { return m.type === "ladder"; }); }

  /* ---------------------------------------------------------------- complexity coach */
  function classify(rows) {
    if (!rows || !rows.length) return { txt: "no data", exp: null };
    var capped = rows.some(function (r) { return r.capped; });
    var pts = rows.filter(function (r) { return !r.capped && r.lines > 0; });
    if (pts.length < 2) return capped ? { txt: "explodes: over 600,000 steps almost at once (exponential or worse)", exp: 9, big: true } : { txt: "not enough data", exp: null };
    var a = pts[0], b = pts[pts.length - 1], e = Math.log(b.lines / a.lines) / Math.log(b.n / a.n);
    if (capped && e > 3.5) return { txt: "explodes: over 600,000 steps by size " + rows[rows.length - 1].n + " (exponential or worse)", exp: 9, big: true };
    var t = e < 0.08 ? "stays flat: about O(1)" : e < 0.45 ? "grows very slowly: about O(log n)" : e < 1.4 ? "grows in step with n: about O(n) (or O(n log n))" : e < 1.8 ? "between O(n) and O(n²)" : e < 2.5 ? "grows like n squared: about O(n²)" : e < 3.5 ? "grows like n cubed: about O(n³)" : "worse than cubic";
    return { txt: t + (capped ? " (the biggest size hit the 600,000-step limit and is left out)" : ""), exp: e };
  }
  function coachTable(sets) {
    var sizes = {}; sets.forEach(function (s) { (s.rows || []).forEach(function (r) { sizes[r.n] = 1; }); });
    var ns = Object.keys(sizes).map(Number).sort(function (a, b) { return a - b; });
    var h = '<table class="coachtab"><thead><tr><th scope="col">Input size n</th>' + sets.map(function (s) { return '<th scope="col">' + esc(s.label) + " (steps)</th>"; }).join("") + "</tr></thead><tbody>";
    ns.forEach(function (n) { h += "<tr><th scope=\"row\">" + n + "</th>" + sets.map(function (s) { var r = (s.rows || []).filter(function (x) { return x.n === n; })[0]; return "<td>" + (r ? (r.capped ? "over 600,000" : r.lines.toLocaleString("en-US")) : "·") + "</td>"; }).join("") + "</tr>"; });
    h += "</tbody></table>";
    sets.forEach(function (s) { var c = classify(s.rows); h += '<p class="coachline"><b>' + esc(s.label) + ":</b> " + esc(c.txt) + (c.exp != null && !c.big ? ' <span class="muted">(steps ∝ n^' + c.exp.toFixed(2) + ")</span>" : "") + "</p>"; });
    return h + '<p class="muted" style="font-size:.82rem">The coach counts the lines of <i>your</i> code that run, which grows the same way as the real running time. Work hidden inside built-ins is not counted: <code>x in some_list</code>, <code>sorted()</code> and slicing each hide a loop. If you used one, add its cost in your head.</p>';
  }
  async function measure(api, code, fn, gen, sizes) {
    try { var r = api.coach(code, fn, gen, sizes); return r.err ? { err: r.err } : { rows: r.rows }; } catch (e) { return { err: String(e && e.message || e) }; }
  }
  VIEWS.coach = function (v) {
    var kinds = [["list of n integers", "(list(range(n)),)"], ["sorted list of n integers", "(sorted(list(range(n, 0, -1))),)"], ["string of n letters", "('ab' * (n // 2),)"], ["a list and a target", "(list(range(n)), n)"], ["one number n", "(n,)"]];
    v.innerHTML = '<h2>⏱ Complexity coach</h2><p class="muted">Paste a Python function, say what kind of input it takes, and the coach runs it on growing inputs and tells you how its work grows. Try your own code, or the examples below.</p>' +
      '<div class="card"><label for="cpCode"><b>Your function</b></label><textarea id="cpCode" class="cpcode mono" spellcheck="false" rows="9" aria-label="Python function to measure">def has_duplicate(items):\n    for i in range(len(items)):\n        for j in range(i + 1, len(items)):\n            if items[i] == items[j]:\n                return True\n    return False\n</textarea>' +
      '<div class="row" style="margin-top:.5rem;align-items:center"><label>Function name <input id="cpFn" value="has_duplicate" size="14" autocomplete="off"></label><label>Input <select id="cpKind">' + kinds.map(function (k, i) { return '<option value="' + i + '">' + esc(k[0]) + "</option>"; }).join("") + '</select></label><button class="btn primary" id="cpGo">Measure</button></div><div id="cpOut" aria-live="polite" style="margin-top:.8rem"></div></div>' +
      '<p class="muted"><a href="#/gym">← Interview Gym</a></p>';
    $("#cpGo").onclick = async function () {
      var out = $("#cpOut"); out.textContent = "Measuring…";
      var api; try { api = await C.ensurePy(); } catch (e) { out.textContent = C.PY_OFFLINE; return; }
      var r = await measure(api, $("#cpCode").value, $("#cpFn").value.trim(), kinds[Number($("#cpKind").value)][1], [100, 200, 400, 800]);
      out.innerHTML = r.err ? '<div class="err" role="alert">' + esc(r.err) + "</div>" : coachTable([{ label: "Your function", rows: r.rows }]);
    };
  };

  /* ---------------------------------------------------------------- ladder missions */
  var DONT = '<p class="muted" style="margin:.4rem 0 0;font-size:.85rem">Your code runs in your browser. Only the first line of output is shown here; use Check to run every test.</p>';
  UI.mission.ladder = function (v, m, w) {
    var st = S(), V = AK.v11(st), L = V.ladder[m.id] || (V.ladder[m.id] = { cur: 0, pass: [0, 0, 0], c1: "", c2: "" });
    if (st.solved[m.id]) L.pass = [1, 1, 1];
    L.cur = Math.max(0, Math.min(2, L.cur || 0));
    if (!L.pass[0]) L.cur = 0; else if (!L.pass[1] && L.cur > 1) L.cur = 1;
    var cur = L.cur;
    v.innerHTML = C.missionFrame(m, {
      tabs: C.tabBtn("out", "Output", true) + C.tabBtn("coach", "Complexity coach") + C.tabBtn("compare", "Compare"),
      panels: '<div id="tab-out"><div class="out mono" id="outbox" aria-live="polite">Press Run to try your function on the first example.</div><div id="errbox"></div></div>' +
        '<div id="tab-coach" hidden><p class="muted">The coach runs your code on bigger and bigger inputs and counts how many lines run.</p><div class="row"><button class="btn" id="coGo">⏱ Measure my versions</button></div><div id="coOut" aria-live="polite" style="margin-top:.6rem"></div></div>'
    });
    C.bindHints(m); var show = C.bindTabs(m); C.setHeadStatus(m); C.refreshCompare(m); C.bindExplain(m);
    var mid = $("#midpane"), ta = null, sm = null;
    function engine() { return C.ensurePy().catch(function () { var o = $("#outbox"); if (o) o.textContent = C.PY_OFFLINE; return null; }); }
    function bar() {
      return '<div class="rungs" role="tablist" aria-label="Ladder rungs">' + m.ladder.map(function (s, i) {
        var open = i === 0 || L.pass[i - 1], st2 = L.pass[i] ? "done" : i === cur ? "on" : open ? "open" : "lock";
        return '<button type="button" class="rung ' + st2 + '" data-r="' + i + '" role="tab" aria-selected="' + (i === cur) + '"' + (open ? "" : " disabled") + ">" + (L.pass[i] ? "✔" : i + 1) + " · " + esc(s.name) + "</button>";
      }).join("") + "</div>";
    }
    var QT = [{ label: "Your brute force" }, { label: "Your fast version" }, { label: "The pattern" }];
    function stageMission(i) { var s = m.ladder[i]; return Object.assign({}, m, { id: m.id + "#" + (i + 1), starter: s.starter || "", tests: i === 2 ? QT : s.tests || [] }); }
    function render() {
      var s = m.ladder[cur]; sm = stageMission(cur);
      mid.innerHTML = bar() + '<p class="rungGoal"><b>Rung ' + (cur + 1) + ":</b> " + esc(s.goal) + "</p>" + (cur < 2 ? '<div id="ladEd"></div>' : '<div id="ladQuiz"></div>') + '<div id="ladNext"></div>';
      $$(".rung", mid).forEach(function (b) { b.onclick = function () { L.cur = cur = Number(b.dataset.r); C.save(); render(); }; });
      var tl = $("#testlist"); if (tl) tl.outerHTML = C.renderTests(sm, null);
      if (cur < 2) editor(); else quiz();
      nextBtn();
    }
    function editor() {
      var s = S(); if (cur === 1 && s.drafts[sm.id] == null && L.c1) { s.drafts[sm.id] = L.c1; C.save(); }
      C.buildCodeEditor(sm, $("#ladEd"), function () {}); ta = $("#code");
      $("#ladEd").insertAdjacentHTML("beforeend", btnRow());
      $("#runBtn").onclick = async function () {
        show("out"); var api = await engine(); if (!api) return; var o = $("#outbox"), eb = $("#errbox");
        var first = sm.tests.filter(function (t) { return !t.hidden && !t.limit; })[0], r = api.run(ta.value, [], false);
        if (r.err) { var f = AK.friendlyError(r.err); eb.innerHTML = '<div class="err" role="alert"><b>' + esc(f.title) + (f.line ? " on line " + f.line : "") + "</b><div>" + esc(f.hint) + "</div></div>"; o.textContent = ""; return; }
        eb.innerHTML = ""; var g = first ? api.grade(ta.value, [first])[0] : null;
        o.textContent = g ? first.expr + "\n→ " + (g.err ? g.err.type + ": " + g.err.msg : g.got) + (g.ok ? "   ✔ matches" : "   (expected " + g.expect + ")") : "Your code loaded. Press Check to test it.";
      };
      $("#resetBtn").onclick = function () { var b = $("#resetBtn"); if (b.dataset.sure) { var s2 = S(); delete s2.drafts[sm.id]; C.save(); render(); } else { b.dataset.sure = "1"; b.textContent = "Click again to restore the starter"; } };
      $("#submitBtn").onclick = async function () {
        var api = await engine(); if (!api) return; var code = ta.value, res = api.grade(code, sm.tests);
        C.lightTests(sm, res, function () {
          var allok = res.every(function (r) { return r.ok; }), slowOnly = !allok && res.filter(function (r) { return !r.ok; }).every(function (r) { return r.slow; });
          if (allok) {
            L.pass[cur] = 1; if (cur === 0) L.c1 = code; else L.c2 = code; C.save(); sfx("ok"); nextBtn(true);
            var b = $(".rungs", mid); if (b) b.outerHTML = bar(); rebindRungs();
            C.toast(cur === 0 ? "Rung 1 done. Now make it fast." : "Rung 2 done. One more: explain it.");
          } else {
            C.tries[m.id] = (C.tries[m.id] || 0) + 1; sfx("no");
            if (slowOnly) $("#errbox").innerHTML = '<div class="err" role="alert"><b>Correct, but too slow.</b> Your answers are right, yet the code used more steps than the budget allows on a big input. That is the speed of the brute-force version. Look for work you repeat, and keep what you learn along the way. Open the Complexity coach tab to see how your steps grow.</div>';
            else $("#errbox").innerHTML = "";
            C.toast(slowOnly ? "Right answers, too many steps. Make it faster." : "Not yet. Read the failed checks."); if (H.failed) H.failed(m);
          }
        });
      };
    }
    function rebindRungs() { $$(".rung", mid).forEach(function (b) { b.onclick = function () { L.cur = cur = Number(b.dataset.r); C.save(); render(); }; }); }
    function nextBtn() { var box = $("#ladNext"); if (!box) return; box.innerHTML = cur < 2 && L.pass[cur] ? '<div class="reward" style="margin-top:.7rem"><b>✔ Rung ' + (cur + 1) + ' passed.</b> <button class="btn primary" id="goNext">Next rung →</button></div>' : ""; var b = $("#goNext"); if (b) b.onclick = function () { L.cur = cur = cur + 1; C.save(); render(); }; }
    function quiz() {
      var q = m.ladder[2].quiz, box = $("#ladQuiz");
      function sel(id, label, opts) { return '<label class="qz">' + esc(label) + ' <select id="' + id + '"><option value="">choose…</option>' + opts.map(function (o) { return '<option value="' + esc(o) + '">' + esc(o) + "</option>"; }).join("") + "</select></label>"; }
      box.innerHTML = '<div class="card" style="margin:.4rem 0"><p class="muted" style="margin-top:0">Your coach table is in the <b>Complexity coach</b> tab. Use it, then answer.</p>' +
        sel("qzB", "How does your brute force grow?", CX) + sel("qzF", "How does your fast version grow?", CX) + sel("qzP", "Which pattern is the key idea?", PATS.map(patName)) +
        '<div class="row" style="margin-top:.6rem"><button class="btn good" id="qzGo">✔ Check my answers</button></div><div id="qzMsg" role="status" aria-live="polite"></div></div>';
      $("#qzGo").onclick = function () {
        var b = $("#qzB").value, f = $("#qzF").value, p = $("#qzP").value;
        var res = [{ label: "Your brute force", ok: b === q.brute, got: b || "nothing chosen", expect: q.brute }, { label: "Your fast version", ok: f === q.best, got: f || "nothing chosen", expect: q.best }, { label: "The pattern", ok: p === patName(q.pattern), got: p || "nothing chosen", expect: patName(q.pattern) }];
        C.lightTests(sm, res, function () {
          if (res.every(function (r) { return r.ok; })) { L.pass[2] = 1; C.save(); sfx("solved"); $("#qzMsg").innerHTML = '<div class="reward"><b>Ladder climbed.</b> ' + esc(m.why) + "</div>"; C.finishMission(m, w, { code: L.c2 || m.solution, cleanPass: null }); }
          else { C.tries[m.id] = (C.tries[m.id] || 0) + 1; sfx("no"); $("#qzMsg").innerHTML = '<div class="err" role="alert">Not quite. Check the coach table: how much does the step count grow when n doubles?</div>'; }
        });
      };
    }
    $("#coGo").onclick = async function () {
      var out = $("#coOut"); out.textContent = "Measuring…"; var api = await engine(); if (!api) { out.textContent = C.PY_OFFLINE; return; }
      var co = m.coach, sets = [];
      var c1 = L.c1 || (cur === 0 && ta ? ta.value : ""), c2 = L.c2 || (cur === 1 && ta ? ta.value : "");
      var jobs = [["Your brute force", c1 || m.ladder[0].solution, !c1], ["Your fast version", c2 || m.solution, !c2]];
      for (var i = 0; i < jobs.length; i++) { var r = await measure(api, jobs[i][1], co.fn, co.gen, co.sizes); sets.push({ label: jobs[i][0] + (jobs[i][2] ? " (reference, you have not passed this rung yet)" : ""), rows: r.rows, err: r.err }); }
      out.innerHTML = sets.map(function (s) { return s.err ? '<div class="err">' + esc(s.label) + ": " + esc(s.err) + "</div>" : ""; }).join("") + coachTable(sets.filter(function (s) { return !s.err; }));
    };
    render(); if (S().solved[m.id]) { var rs = $("#rewardSlot"); if (rs) rs.innerHTML = '<div class="reward"><b>✔ You solved this mission.</b> <a href="#/map">Back to the map</a> · <a href="#/gym">Interview Gym</a></div>'; }
  };

  /* ---------------------------------------------------------------- pattern spotting game */
  function spotCards() {
    var out = [], seen = {};
    ladders().forEach(function (m) { if (m.spot && m.pattern) { out.push({ p: m.pattern, t: m.spot, id: m.id }); seen[m.id] = 1; } });
    ((DATA.spot && DATA.spot.spot) || []).forEach(function (c, i) { out.push({ p: c.p, t: c.t, id: "x" + i }); });
    return out;
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  VIEWS.spot = function (v) {
    var V = AK.v11(S()).spot, all = spotCards(), deck = [], i = 0, right = 0, streak = 0, round = { byPat: {} };
    function intro() {
      var weak = PATS.map(function (p) { var s = V.byPat[p] || { r: 0, w: 0 }; return { p: p, n: s.r + s.w, acc: s.r + s.w ? s.r / (s.r + s.w) : null }; });
      v.innerHTML = '<h2>🔦 Spot the pattern</h2><p class="muted">Read the problem. Do not solve it. Just name the pattern that cracks it. Ten cards a round. Real interviews reward people who spot the pattern in the first minute.</p>' +
        '<div class="card"><div class="row"><button class="btn primary" id="spGo">▶ Start a round</button><span class="chip gold">Best: ' + (V.best || 0) + "/10</span><span class=\"chip\">" + (V.rounds || 0) + " rounds played</span></div>" +
        '<h3>Your patterns</h3><ul class="patlist">' + weak.map(function (w2) { return "<li><span>" + PAT[w2.p].e + " " + esc(PAT[w2.p].n) + '</span><span class="muted">' + (w2.acc == null ? "not tried" : Math.round(w2.acc * 100) + "% of " + w2.n) + "</span></li>"; }).join("") + "</ul></div>" +
        '<p class="muted"><a href="#/gym">← Interview Gym</a></p>';
      $("#spGo").onclick = start;
    }
    function start() { deck = shuffle(all).slice(0, 10); i = 0; right = 0; streak = 0; round = { byPat: {} }; card(); }
    function card() {
      var c = deck[i];
      v.innerHTML = '<h2>🔦 Spot the pattern</h2><div class="card spotcard"><div class="row spread"><span class="chip">Card ' + (i + 1) + " of 10</span><span class=\"chip gold\">🔥 " + streak + " in a row</span></div>" +
        '<blockquote class="spotq">' + esc(c.t) + '</blockquote><div class="spotopts" role="group" aria-label="Choose the pattern">' + shuffle(PATS).map(function (p) { return '<button class="btn spotbtn" data-p="' + p + '">' + PAT[p].e + " " + esc(PAT[p].n) + "</button>"; }).join("") + '</div><div id="spFb" role="status" aria-live="polite"></div></div>';
      $$(".spotbtn", v).forEach(function (b) { b.onclick = function () { answer(b.dataset.p, c); }; });
    }
    function answer(p, c) {
      var ok = p === c.p; if (ok) { right++; streak++; sfx("ok"); } else { streak = 0; sfx("no"); }
      var s = V.byPat[c.p] || (V.byPat[c.p] = { r: 0, w: 0 }); if (ok) s.r++; else s.w++; C.save();
      $$(".spotbtn", v).forEach(function (b) { b.disabled = true; if (b.dataset.p === c.p) b.classList.add("good"); else if (b.dataset.p === p) b.classList.add("bad"); });
      $("#spFb").innerHTML = '<div class="' + (ok ? "reward" : "err") + '" style="margin-top:.7rem"><b>' + (ok ? "Yes." : "It was " + esc(PAT[c.p].n) + ".") + "</b> Clue: " + esc(PAT[c.p].clue) + (c.id.charAt(0) === "g" ? ' <a href="#/mission/' + esc(c.id) + '">Try this one →</a>' : "") + '</div><div class="row" style="margin-top:.6rem"><button class="btn primary" id="spNext">' + (i === 9 ? "See my score" : "Next card →") + "</button></div>";
      $("#spNext").onclick = function () { if (i === 9) end(); else { i++; card(); } };
      try { $("#spNext").focus(); } catch (e) { /* ignore */ }
    }
    function end() {
      V.rounds = (V.rounds || 0) + 1; if (right > (V.best || 0)) V.best = right; C.save();
      var weakest = PATS.map(function (p) { var s = V.byPat[p] || { r: 0, w: 0 }; return { p: p, acc: s.r + s.w ? s.r / (s.r + s.w) : 1 }; }).sort(function (a, b) { return a.acc - b.acc; })[0];
      v.innerHTML = '<h2>🔦 Round done</h2><div class="card"><p style="font-size:1.4rem;margin:.2rem 0"><b>' + right + " / 10</b></p><p>" + (right >= 9 ? "Sharp eyes. You see the pattern before the code." : right >= 6 ? "Good. A few patterns still blur together." : "Patterns take practice. The clues below help.") + "</p>" +
        '<p>Practise next: <b>' + PAT[weakest.p].e + " " + esc(PAT[weakest.p].n) + '</b> · <a href="#/region/' + PAT[weakest.p].region + '">open that region</a></p><div class="row"><button class="btn primary" id="spAgain">Another round</button><a class="btn" href="#/gym">Interview Gym</a></div></div>';
      $("#spAgain").onclick = start; if (right === 10 && !calm()) { try { C.confetti(); } catch (e) { /* ignore */ } }
    }
    intro();
  };

  /* ---------------------------------------------------------------- two-minute lessons */
  VIEWS.quick = function (v, arg) {
    var decks = DATA.quick || [], Q2 = AK.v11(S()).quick;
    if (arg) { var d = decks.filter(function (x) { return x.id === arg; })[0]; if (d) return deck(v, d, Q2); }
    v.innerHTML = '<h2>⏱ Two-minute lessons</h2><p class="muted">Short card decks you can finish on a bus. Each ends with one question. Your place is saved.</p><div class="grid g3">' +
      decks.map(function (d) { var s = Q2[d.id] || {}; return '<a class="card tile deck" href="#/quick/' + esc(d.id) + '"><b>' + esc(d.icon) + " " + esc(d.title) + '</b><div class="muted">' + d.cards.length + " cards · about " + (d.mins || 2) + " min</div>" + (s.done ? '<span class="chip">✔ done</span>' : s.i ? '<span class="chip gold">card ' + (s.i + 1) + "</span>" : "") + "</a>"; }).join("") + '</div><p class="muted"><a href="#/gym">← Interview Gym</a></p>';
  };
  function deck(v, d, Q2) {
    var s = Q2[d.id] || (Q2[d.id] = { i: 0, done: false }), i = Math.min(s.i || 0, d.cards.length - 1), answered = false;
    function draw() {
      var c = d.cards[i], dots = d.cards.map(function (x, k) { return '<span class="dot' + (k < i ? " done" : k === i ? " on" : "") + '"></span>'; }).join("");
      v.innerHTML = '<h2>' + esc(d.icon) + " " + esc(d.title) + '</h2><div class="card quickcard" id="qcard"><div class="dots" aria-hidden="true">' + dots + '</div><p class="muted" style="margin:.2rem 0">Card ' + (i + 1) + " of " + d.cards.length + "</p>" +
        "<h3>" + esc(c.h) + "</h3>" + (c.t ? "<p>" + esc(c.t).replace(/`([^`]+)`/g, "<code>$1</code>") + "</p>" : "") + (c.code ? '<pre class="codepeek mono" style="white-space:pre-wrap">' + esc(c.code) + "</pre>" : "") + (c.out ? '<div class="out mono" aria-label="Output">' + esc(c.out) + "</div>" : "") +
        (c.q ? '<fieldset class="predict"><legend><b>' + esc(c.q.ask) + "</b></legend>" + c.q.options.map(function (o, k) { return '<label class="opt" style="display:block;margin:.3rem 0"><input type="radio" name="qq" value="' + k + '"> ' + esc(o) + "</label>"; }).join("") + '</fieldset><div id="qqMsg" role="status" aria-live="polite"></div>' : "") +
        '<div class="row" style="margin-top:.7rem"><button class="btn" id="qBack"' + (i === 0 ? " disabled" : "") + '>← Back</button>' + (c.q ? '<button class="btn good" id="qCheck">Check</button>' : "") + '<button class="btn primary" id="qNext"' + (c.q ? " disabled" : "") + ">" + (i === d.cards.length - 1 ? "Finish" : "Next →") + "</button></div></div>" + '<p class="muted"><a href="#/quick">← All lessons</a></p>';
      $("#qBack").onclick = function () { if (i > 0) { i--; s.i = i; C.save(); draw(); } };
      $("#qNext").onclick = function () { if (i < d.cards.length - 1) { i++; s.i = i; C.save(); draw(); } else { s.done = true; s.i = 0; C.save(); sfx("solved"); C.toast("Lesson finished. Nice."); location.hash = "#/quick"; } };
      if (c.q) $("#qCheck").onclick = function () {
        var sel = Q('input[name="qq"]:checked', v); if (!sel) { $("#qqMsg").textContent = "Pick an answer first."; return; }
        var ok = Number(sel.value) === c.q.answer; $("#qqMsg").innerHTML = '<div class="' + (ok ? "reward" : "err") + '"><b>' + (ok ? "Right." : "Not quite.") + "</b> " + esc(c.q.why) + "</div>"; if (ok) { $("#qNext").disabled = false; sfx("ok"); } else sfx("no");
      };
    }
    draw();
  }

  /* ---------------------------------------------------------------- Interview Gym hub */
  VIEWS.gym = function (v) {
    var Ls = ladders(), st = S();
    function regionStat(id) { var ms = Ls.filter(function (m) { return m.region === id; }); var d = ms.filter(function (m) { return st.solved[m.id]; }).length; var nextM = ms.filter(function (m) { return !st.solved[m.id]; })[0] || ms[0]; return { total: ms.length, done: d, next: nextM }; }
    var total = Ls.length, done = Ls.filter(function (m) { return st.solved[m.id]; }).length;
    v.innerHTML = '<h2>🏋️ Interview Gym</h2><p class="lead">Interview problems repeat a small set of patterns. Learn the pattern, then every new problem looks familiar.</p>' +
      '<div class="card"><h3 style="margin-top:0">How a ladder works</h3><ol class="ladsteps"><li><b>Brute force.</b> Make it work any way you can.</li><li><b>Make it fast.</b> The same function must stay inside a step budget on big inputs.</li><li><b>Explain.</b> Name the pattern and the cost of both versions. The coach shows the numbers.</li></ol>' +
      '<div class="row"><span class="chip gold">' + done + " / " + total + " ladders climbed</span><a class=\"btn\" href=\"#/spot\">🔦 Spot the pattern</a><a class=\"btn\" href=\"#/coach\">⏱ Complexity coach</a><a class=\"btn\" href=\"#/quick\">⏱ Two-minute lessons</a></div></div>" +
      '<div class="grid g2" style="margin-top:1rem">' + PATS.map(function (p) { var r = regionStat(PAT[p].region); return '<a class="card tile" href="#/mission/' + (r.next ? esc(r.next.id) : "") + '"><b>' + PAT[p].e + " " + esc(PAT[p].n) + '</b><div class="muted">' + esc(PAT[p].clue) + '</div><div class="bar" style="margin-top:.5rem"><i style="width:' + (r.total ? Math.round(100 * r.done / r.total) : 0) + '%"></i></div><div class="muted mono">' + r.done + "/" + r.total + " ladders</div></a>"; }).join("") + "</div>" +
      '<p class="muted" style="margin-top:1rem">All problems here are original, written for AataKode. The step budget counts lines of your code, so work hidden in built-ins such as <code>sorted()</code> or <code>x in list</code> is not counted; the coach page explains this.</p>';
  };
  var baseHome = VIEWS.home;
  VIEWS.home = function (v, arg) {
    baseHome(v, arg);
    try {
      if (Q("#v11card", v)) Q("#v11card", v).remove();
      var h = '<section class="card" id="v11card" style="margin-top:.8rem"><b>🏋️ New: Interview Gym and visual lab</b><div class="row" style="margin-top:.5rem;gap:.5rem;flex-wrap:wrap"><a class="btn small" href="#/gym">Interview Gym</a><a class="btn small" href="#/spot">Spot the pattern</a><a class="btn small" href="#/quick">2-minute lessons</a><a class="btn small" href="#/stack">Call stack</a><a class="btn small" href="#/memory">Memory boxes</a><a class="btn small" href="#/ds">Data structures</a></div></section>';
      var anchor = Q("#view .card", v) || v.firstElementChild; if (anchor && anchor.insertAdjacentHTML) anchor.insertAdjacentHTML("afterend", h); else v.insertAdjacentHTML("beforeend", h);
    } catch (e) { /* ignore */ }
  };

  /* ---------------------------------------------------------------- reading comfort */
  var FONTS = [["default", "Default"], ["dyslexia", "Dyslexia-friendly (OpenDyslexic)"], ["legible", "Highly legible (Atkinson Hyperlegible)"]];
  function applyComfort() {
    try {
      var s = S().settings, f = s.font || "default", c = s.contrast || "auto", hi = c === "high" || (c === "auto" && window.matchMedia && matchMedia("(prefers-contrast: more)").matches);
      if (f === "default") root.removeAttribute("data-font"); else root.setAttribute("data-font", f);
      if (hi) root.setAttribute("data-contrast", "high"); else root.removeAttribute("data-contrast");
      if (window.AK_V101 && AK_V101.applyLook) AK_V101.applyLook();
    } catch (e) { /* ignore */ }
  }
  applyComfort(); chain("route", applyComfort);
  var baseProfile = VIEWS.profile;
  VIEWS.profile = function (v, arg) {
    baseProfile(v, arg);
    try {
      var s = S().settings, card = document.createElement("div"); card.className = "card"; card.id = "akComfort"; card.style.marginTop = "1rem";
      card.innerHTML = '<h3>👁 Reading comfort</h3><div class="grid g2"><label class="qz">Reading font <select id="cmFont">' + FONTS.map(function (f) { return '<option value="' + f[0] + '"' + ((s.font || "default") === f[0] ? " selected" : "") + ">" + esc(f[1]) + "</option>"; }).join("") + '</select></label>' +
        '<label class="qz">Contrast <select id="cmCon"><option value="auto"' + ((s.contrast || "auto") === "auto" ? " selected" : "") + '>Follow my device</option><option value="standard"' + (s.contrast === "standard" ? " selected" : "") + '>Standard</option><option value="high"' + (s.contrast === "high" ? " selected" : "") + ">High contrast</option></select></label></div>" +
        '<p class="muted" id="cmSample" style="font-size:1rem">The quick brown parrot reads every line of code twice before it runs it.</p><p class="muted" style="font-size:.85rem">These fonts change Latin letters only; code stays in a monospace font and Indian-language text keeps your system font. Text size is in the App card above.</p>';
      v.appendChild(card);
      $("#cmFont", card).onchange = function (e) { s.font = e.target.value; C.save(); applyComfort(); };
      $("#cmCon", card).onchange = function (e) { s.contrast = e.target.value; C.save(); applyComfort(); };
    } catch (e) { /* ignore */ }
  };

  window.AK_V11 = { PAT: PAT, classify: classify, applyComfort: applyComfort, spotCards: spotCards, ladders: ladders };
})();
