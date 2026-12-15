/* AataKode v14: the learning engine.
   Echo review (spaced repetition for things you missed), the two-minute daily plan, the Practice Lab (#/lab) and three new mission types:
   typeout (type the exact output), diffreview (flag the bad lines of a pull request), mutants (write tests that catch buggy copies). */
(function () {
  "use strict";
  var C = window.AK_CORE, AK = window.AK, FX = window.AK_FX, UI = window.AK_UI; if (!C || !UI) return;
  var $ = C.$, $$ = C.$$, esc = C.esc, DATA = C.DATA, VIEWS = C.VIEWS, H = UI.hooks, X5 = UI.x5 || {};
  var S = function () { return C.state(); }; var Q = function (s, r) { return (r || document).querySelector(s); };
  function chain(name, fn) { var prev = H[name]; H[name] = function () { var a = arguments; try { fn.apply(null, a); } catch (e) { /* ignore */ } return prev ? prev.apply(null, a) : undefined; }; }
  var DAY = 86400000, STEPS = [1, 3, 7, 21];

  /* ---------------------------------------------------------------- state */
  AK.v14 = function (st) {
    var v = st.v14 || (st.v14 = {});
    if (!v.items) v.items = {}; if (!v.day) v.day = {}; if (v.done == null) v.done = 0;
    return v;
  };
  var baseMerge = AK.mergeState;
  AK.mergeState = function (cur, inc) {
    var out = baseMerge(cur, inc), a = AK.v14({ v14: cur.v14 }), b = AK.v14({ v14: inc.v14 }), o = AK.v14(out);
    [b, a].forEach(function (x) {
      Object.keys(x.items).forEach(function (k) { var y = x.items[k], z = o.items[k]; if (!z || (y.step || 0) > (z.step || 0)) o.items[k] = y; });
      Object.keys(x.day).forEach(function (k) { var y = x.day[k], z = o.day[k] || (o.day[k] = {}); Object.keys(y).forEach(function (f) { z[f] = Math.max(Number(z[f]) || 0, Number(y[f]) || 0); }); });
    });
    o.done = Math.max(a.done || 0, b.done || 0);
    return out;
  };
  function today() { return AK.dateKey(new Date()); }
  function dayRec() { var v = AK.v14(S()); return v.day[today()] || (v.day[today()] = {}); }
  function addDays(n) { return AK.dateKey(new Date(Date.now() + n * DAY)); }

  /* ---------------------------------------------------------------- answer comparison */
  function normOut(s) { return String(s == null ? "" : s).replace(/\r/g, "").split("\n").map(function (l) { return l.replace(/\s+$/, ""); }).join("\n").replace(/^\n+|\n+$/g, "").replace(/"/g, "'"); }
  function normLoose(s) { return String(s == null ? "" : s).replace(/\s+/g, "").replace(/"/g, "'"); }

  /* ---------------------------------------------------------------- echo cards */
  function visEval(m) {
    return (m.tests || []).filter(function (t) { return t.kind === "eval" && !t.hidden && t.expr && t.expr.length <= 80 && String(t.expect).length <= 60; })[0];
  }
  function cardFor(key) {
    var p = key.split(":"), m = C.byId[p[1]]; if (!m) return null;
    if (p[0] === "m") {
      var t = visEval(m); if (!t || m.type !== "write-code" || !m.solution || m.solution.split("\n").length > 14) return null;
      return { key: key, mid: m.id, title: m.title, html: "<p>Here is a correct solution:</p>" + X5.codeBox(m.solution) + "<p>What does <code class=\"mono\">" + esc(t.expr) + "</code> give? Type it as Python would show it.</p>", expect: t.expect, loose: true, kind: "eval" };
    }
    if (p[0] === "t" && m.type === "typeout") {
      var it = (m.items || [])[Number(p[2])]; if (!it) return null;
      return { key: key, mid: m.id, title: m.title, html: "<p>What does this print?</p>" + X5.codeBox(it.code), expect: it.expect, loose: false, kind: "out", lines: it.expect.split("\n").length };
    }
    if (p[0] === "d" && m.type === "diffreview") {
      return { key: key, mid: m.id, title: m.title, html: "<p>One or more lines of this pull request are wrong. Type the number of one of them.</p>" + diffHtml(m.diff, null), bad: m.bad, kind: "line" };
    }
    return null;
  }
  function diffHtml(diff, picked) {
    return '<div class="rvcode mono" style="margin:.4rem 0;overflow-x:auto">' + diff.map(function (d, i) {
      var col = d.t === "+" ? "var(--good,#2e7d32)" : d.t === "-" ? "var(--bad,#c62828)" : "inherit";
      var cls = picked ? (picked[i + 1] ? " on" : "") : "";
      return '<div class="v14line' + cls + '" style="display:flex;gap:.5rem;white-space:pre;color:' + col + '"><span class="ln muted" style="min-width:2.2ch;text-align:right">' + (i + 1) + "</span><span>" + esc(d.t === " " ? "  " : d.t + " ") + esc(d.s) + "</span></div>";
    }).join("") + "</div>";
  }
  function enqueue(key) {
    if (!cardFor(key)) return false;
    var v = AK.v14(S()), it = v.items[key];
    if (it) { it.step = Math.max(0, (it.step || 0) - 1); it.due = addDays(1); }
    else v.items[key] = { step: 0, due: addDays(1) };
    C.save(); return true;
  }
  function dueKeys() {
    var v = AK.v14(S()), t = today();
    return Object.keys(v.items).filter(function (k) { return v.items[k].due <= t && cardFor(k); }).sort(function (a, b) { return v.items[a].due < v.items[b].due ? -1 : 1; });
  }
  function resolve(key, ok) {
    var v = AK.v14(S()), it = v.items[key]; if (!it) return;
    if (ok) { it.step = (it.step || 0) + 1; if (it.step >= STEPS.length) delete v.items[key]; else it.due = addDays(STEPS[it.step]); }
    else { it.step = Math.max(0, (it.step || 0) - 1); it.due = addDays(1); }
    var d = dayRec(); d.rev = (d.rev || 0) + 1;
    if (ok && (d.echoXp || 0) < 10) { d.echoXp = (d.echoXp || 0) + 2; S().dailyXp = (S().dailyXp || 0) + 2; }
    try { AK.touchStreak(S(), new Date()); AK.recomputeXp(S()); } catch (e) { /* ignore */ }
    v.done = (v.done || 0) + (ok ? 1 : 0);
    C.save();
  }
  function checkCard(c, text) {
    if (c.kind === "line") { var n = Number(String(text).trim()); return c.bad.indexOf(n) >= 0; }
    if (c.kind === "eval") return normLoose(text) === normLoose(c.expect);
    return normOut(text) === normOut(c.expect);
  }

  /* enqueue on solve with trouble */
  chain("solved", function (m) {
    var st = S(), d = dayRec();
    d.solved = (d.solved || 0) + 1;
    var trouble = (st.hintLvl && st.hintLvl[m.id] > 0) || (C.tries[m.id] || 0) >= 3;
    if (trouble && m.type === "write-code") enqueue("m:" + m.id);
    C.save();
  });

  /* ---------------------------------------------------------------- Echo page */
  var session = null;
  VIEWS.echo = function (v) {
    if (!session) session = { keys: dueKeys().slice(0, 5), i: 0, right: 0 };
    var keys = session.keys, total = AK.v14(S()).items;
    function done() {
      var left = dueKeys().length; session = null;
      v.innerHTML = '<div class="mhead"><a class="btn small" href="#/">← Home</a><span class="tag">ECHO</span><h2>Echo review</h2></div><section class="card"><b>' + (keys.length ? "✔ Session done" : "Nothing is due") + '</b><p class="muted">' +
        (keys.length ? "Cards you get right come back later (1, 3, 7 and 21 days). Cards you miss come back tomorrow." : "Echo cards appear when you solve a mission with hints or many tries, or miss a snippet in the Practice Lab. They come back at 1, 3, 7 and 21 days.") + (left ? " " + left + " more are due." : "") + '</p><a class="btn" href="#/lab">🧪 Practice Lab</a> <a class="btn" href="#/plan">📅 Today\'s plan</a></section>';
    }
    if (session.i >= keys.length) { return done(); }
    var key = keys[session.i], c = cardFor(key);
    if (!c) { session.i++; return VIEWS.echo(v); }
    var multi = c.kind === "out" && c.lines > 1;
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/">← Home</a><span class="tag">ECHO</span><h2>Echo review</h2><span class="chip" id="echoCount">' + (session.i + 1) + " of " + keys.length + '</span></div>' +
      '<section class="card"><div class="muted">From “' + esc(c.title) + '”</div>' + c.html +
      (c.kind === "line" ? '<input id="echoIn" class="mono" inputmode="numeric" style="width:6rem" aria-label="Line number">' : '<textarea id="echoIn" class="mono" rows="' + Math.min(6, Math.max(2, c.lines || 2)) + '" style="width:100%;box-sizing:border-box" aria-label="Your answer" spellcheck="false"></textarea>') +
      '<div class="row" style="margin-top:.5rem"><button class="btn primary" id="echoGo">Check</button></div><div id="echoOut" aria-live="polite"></div></section>';
    var box = $("#echoIn"); box.focus();
    function go() {
      var ok = checkCard(c, box.value);
      resolve(key, ok); if (ok) session.right++;
      var shown = c.kind === "line" ? "line " + c.bad.join(" or ") : '<pre class="codepeek mono" style="white-space:pre-wrap;margin:.3rem 0">' + esc(c.expect) + "</pre>";
      $("#echoOut").innerHTML = '<div class="' + (ok ? "reward" : "err") + '" role="status"><b>' + (ok ? "Right." : "Not quite.") + "</b> " + (c.kind === "line" ? shown : "The answer is:" + shown) + '<button class="btn small" id="echoNext">' + (session.i + 1 >= keys.length ? "Finish" : "Next card") + "</button></div>";
      $("#echoGo").disabled = true; box.readOnly = true;
      $("#echoNext").focus(); $("#echoNext").onclick = function () { session.i++; VIEWS.echo(v); };
    }
    $("#echoGo").onclick = go;
    if (!multi) box.onkeydown = function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!$("#echoGo").disabled) go(); } };
  };

  /* ---------------------------------------------------------------- typeout mission */
  UI.mission.typeout = function (v, m, w) {
    var done = !!S().solved[m.id], items = m.items;
    v.innerHTML = C.missionFrame(m, { tabs: C.tabBtn("out", "Predict", true) + C.tabBtn("compare", "Compare"), panels: '<div id="tab-out"><p class="muted">⌨️ Work it out in your head or on paper first. Type exactly what each snippet prints, line by line.</p><div id="toOut" aria-live="polite"></div></div>' });
    C.bindHints(m); C.bindTabs(m); C.setHeadStatus(m); C.bindExplain(m);
    var mid = $("#midpane");
    mid.innerHTML = '<div id="toList">' + items.map(function (it, i) {
      return '<section class="card" data-i="' + i + '"><b>Snippet ' + (i + 1) + "</b>" + X5.codeBox(it.code) + '<label class="muted" for="to' + i + '">It prints:</label><textarea id="to' + i + '" class="mono" rows="' + Math.min(6, Math.max(2, it.expect.split("\n").length + 1)) + '" style="width:100%;box-sizing:border-box" spellcheck="false" autocomplete="off"></textarea>' +
        '<div class="row" style="margin-top:.3rem"><button class="btn small" data-peek="' + i + '">👁 Show the real output (costs a hint)</button></div><div class="v14peek" id="peek' + i + '" aria-live="polite"></div></section>';
    }).join("") + '</div><div class="row" style="margin-top:.6rem"><button class="btn good" id="submitBtn">✔ ' + esc(C.t("submit")) + '</button></div><div id="rewardSlot"></div>';
    $$("[data-peek]", mid).forEach(function (b) {
      b.onclick = function () {
        var i = Number(b.dataset.peek), st = S();
        try { AK.takeHint(st, m.id, new Date()); st.hintLvl[m.id] = Math.min(3, (st.hintLvl[m.id] || 0) + 1); C.save(); } catch (e) { /* ignore */ }
        enqueue("t:" + m.id + ":" + i);
        C.ensurePy().then(function () { var r = AK.py.run(items[i].code, []); $("#peek" + i).innerHTML = '<pre class="codepeek mono" style="white-space:pre-wrap;margin:.3rem 0">' + esc(r.out || "") + "</pre>"; })
          .catch(function () { $("#peek" + i).textContent = "The code runner is not ready yet."; });
      };
    });
    if (done) items.forEach(function (it, i) { var t = $("#to" + i); if (t) t.value = it.expect; });
    $("#submitBtn").onclick = function () {
      var res = items.map(function (it, i) { var got = $("#to" + i).value, ok = normOut(got) === normOut(it.expect); return { label: m.tests[i].label, ok: ok }; });
      res.forEach(function (r, i) { if (!r.ok) enqueue("t:" + m.id + ":" + i); });
      if (!res.every(function (r) { return r.ok; })) { try { AK.noteFail(S(), m); } catch (e) { /* ignore */ } }
      X5.judge(m, w, res, items.map(function (it, i) { return $("#to" + i).value; }).join("\n---\n"));
    };
  };

  /* ---------------------------------------------------------------- diffreview mission */
  UI.mission.diffreview = function (v, m, w) {
    var picked = {}, done = !!S().solved[m.id];
    v.innerHTML = C.missionFrame(m, { tabs: C.tabBtn("out", "Review", true) + C.tabBtn("compare", "Compare"), panels: '<div id="tab-out"><p class="muted">🧐 Lines starting with + were added, and lines starting with - were removed. Tap every line that carries a mistake. Harmless lines are traps: flagging them fails the second check.</p><div id="drOut" aria-live="polite"></div></div>' });
    C.bindHints(m); C.bindTabs(m); C.setHeadStatus(m); C.bindExplain(m);
    var mid = $("#midpane");
    mid.innerHTML = '<div class="card"><b>Pull request</b><div id="drCode"></div><div class="row" style="margin-top:.6rem"><button class="btn good" id="submitBtn">✔ ' + esc(C.t("submit")) + '</button></div></div><div id="rewardSlot"></div>';
    function paint() {
      $("#drCode").innerHTML = '<div class="rvcode mono" style="margin:.4rem 0;overflow-x:auto">' + m.diff.map(function (d, i) {
        var col = d.t === "+" ? "var(--good,#2e7d32)" : d.t === "-" ? "var(--bad,#c62828)" : "inherit";
        return '<button type="button" class="rvline' + (picked[i + 1] ? " on" : "") + '" data-ln="' + (i + 1) + '" aria-pressed="' + (picked[i + 1] ? "true" : "false") + '" style="display:flex;gap:.5rem;white-space:pre;width:100%;text-align:left;color:' + col + '"><span class="ln muted" style="min-width:2.2ch;text-align:right">' + (i + 1) + "</span><code>" + esc(d.t === " " ? "  " : d.t + " ") + esc(d.s || " ") + "</code></button>";
      }).join("") + "</div>";
      $$(".rvline", mid).forEach(function (b) { b.onclick = function () { var n = Number(b.dataset.ln); if (picked[n]) delete picked[n]; else picked[n] = 1; paint(); }; });
    }
    if (done) m.bad.forEach(function (n) { picked[n] = 1; });
    paint();
    $("#submitBtn").onclick = function () {
      var ks = Object.keys(picked).map(Number), missed = m.bad.filter(function (n) { return !picked[n]; }), extra = ks.filter(function (n) { return m.bad.indexOf(n) < 0; });
      var res = [{ label: m.tests[0].label, ok: missed.length === 0 && ks.length > 0 }, { label: m.tests[1].label, ok: extra.length === 0 && ks.length > 0 }];
      var all = res[0].ok && res[1].ok;
      $("#drOut").innerHTML = all ? '<div class="reward"><b>Good catch.</b> ' + Object.keys(m.notes).map(function (k) { return esc(m.notes[k]); }).join(" ") + "</div>" :
        '<div class="err" role="alert"><b>Not yet.</b> ' + (missed.length ? "A problem line is still unflagged. " : "") + (extra.length ? "A line you flagged is harmless. " : "") + (ks.length ? "" : "Flag at least one line. ") + "</div>";
      if (!all) { try { AK.noteFail(S(), m); } catch (e) { /* ignore */ } enqueue("d:" + m.id); }
      X5.judge(m, w, res, m.bad.join(","));
    };
  };

  /* ---------------------------------------------------------------- mutants mission */
  UI.mission.mutants = function (v, m, w) {
    v.innerHTML = C.missionFrame(m, { tabs: C.tabBtn("out", "Tests", true) + C.tabBtn("compare", "Compare"), panels: '<div id="tab-out"><p class="muted">🧪 The correct function is shown below. Three or four copies have a hidden bug. Your TESTS must pass the correct one and fail every copy.</p><div id="muOut" aria-live="polite"></div></div>' });
    C.bindHints(m); C.bindTabs(m); C.setHeadStatus(m); C.bindExplain(m);
    var mid = $("#midpane");
    mid.innerHTML = '<details open class="card"><summary><b>The correct function</b></summary>' + X5.codeBox(m.impl) + '</details>' +
      '<div class="card"><label for="code"><b>Your TESTS</b></label><textarea id="code" class="mono" rows="12" style="width:100%;box-sizing:border-box" spellcheck="false" autocomplete="off"></textarea>' +
      '<div class="row" style="margin-top:.5rem"><button class="btn good" id="submitBtn">✔ ' + esc(C.t("submit")) + '</button><button class="btn small" id="resetBtn">↺ Reset</button></div></div><div id="rewardSlot"></div>';
    var ta = $("#code"); ta.value = S().solved[m.id] && m.solution ? m.solution : m.starter;
    ta.onkeydown = function (e) { if (e.key === "Tab") { e.preventDefault(); var s = ta.selectionStart; ta.value = ta.value.slice(0, s) + "    " + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + 4; } };
    $("#resetBtn").onclick = function () { ta.value = m.starter; };
    $("#submitBtn").onclick = function () {
      var btn = $("#submitBtn"); btn.disabled = true;
      C.ensurePy().then(function () {
        var r = AK.py.mutants(ta.value, { impl: m.impl, fn: m.fn, mutants: m.mutants.map(function (x) { return x.code; }) });
        btn.disabled = false;
        if (r.err) { $("#muOut").innerHTML = '<div class="err" role="alert"><b>' + esc(r.err.type || "Error") + ".</b> " + esc(r.err.msg || "") + (r.err.line ? " (line " + r.err.line + ")" : "") + "</div>"; return; }
        var valid = (r.invalid || []).length === 0 && r.n > 0;
        var res = [{ label: m.tests[0].label, ok: valid }].concat(m.mutants.map(function (x, i) { return { label: m.tests[i + 1].label, ok: !!(r.killed && r.killed[i]) }; }));
        var all = res.every(function (x) { return x.ok; });
        var msg = "";
        if (!valid) msg = '<div class="err" role="alert"><b>A case disagrees with the correct function.</b> ' + (r.invalid || []).slice(0, 3).map(function (b) { return "Case " + b.i + ": " + esc(b.args) + " should give " + esc(b.expect) + " but the correct function gives " + esc(b.got) + "."; }).join(" ") + "</div>";
        else if (!all) msg = '<div class="err" role="alert"><b>' + res.slice(1).filter(function (x) { return !x.ok; }).length + " buggy cop" + (res.slice(1).filter(function (x) { return !x.ok; }).length === 1 ? "y" : "ies") + " still pass your tests.</b> Add a case that only the correct function gets right.</div>";
        else msg = '<div class="reward"><b>Every bug caught.</b><ul>' + m.mutants.map(function (x) { return "<li>" + esc(x.note) + "</li>"; }).join("") + "</ul></div>";
        $("#muOut").innerHTML = msg;
        if (!all) { try { AK.noteFail(S(), m); } catch (e) { /* ignore */ } }
        X5.judge(m, w, res, ta.value);
      }).catch(function () { btn.disabled = false; C.toast("The code runner is not ready yet. Try again in a moment."); });
    };
  };

  /* ---------------------------------------------------------------- Practice Lab page */
  function labRegions() { return DATA.regions.filter(function (r) { return r.extra && r.id.indexOf("lab-") === 0; }).map(function (r) { var ms = DATA.missions.filter(function (m) { return m.region === r.id; }).sort(function (a, b) { return a.order - b.order; }); return { r: r, ms: ms, done: ms.filter(function (m) { return S().solved[m.id]; }).length }; }); }
  VIEWS.lab = function (v) {
    var st = S(), feat = C.featIds ? C.featIds() : null, list = labRegions(), due = dueKeys().length;
    var cards = list.map(function (x) {
      var rows = x.ms.map(function (m) {
        var solved = !!st.solved[m.id], open = AK.isUnlocked(st, DATA, m, feat);
        var need = (m.requires || []).map(function (id) { return C.byId[id]; }).filter(function (q) { return q && !st.solved[q.id]; })[0];
        return '<li style="margin:.35rem 0;display:flex;flex-wrap:wrap;gap:.3rem;align-items:center;min-width:0"><a href="#/mission/' + esc(m.id) + '"' + (open || solved ? "" : ' aria-disabled="true"') + ">" + esc(m.title) + "</a>" +
          (solved ? ' <span class="chip gold">✔</span>' : open ? ' <span class="chip">open</span>' : ' <span class="muted">🔒 ' + esc(need ? "after " + need.title : "locked") + "</span>") + "</li>";
      }).join("");
      return '<section class="card" style="min-width:0" data-lab="' + esc(x.r.id) + '"><b>' + esc(x.r.icon || "") + " " + esc(x.r.title) + '</b><div class="muted" style="font-size:.9rem">' + esc(x.r.blurb) + '</div><div class="muted">' + x.done + " of " + x.ms.length + '</div><ul style="list-style:none;padding:0;margin:.4rem 0 0">' + rows + "</ul></section>";
    }).join("");
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/map">← Map</a><span class="tag">PRACTICE LAB</span><h2>Four ways to practise thinking</h2></div>' +
      '<p class="muted">Type the output, write tests that catch bugs, review a pull request, and tidy working code. Missions here sit outside the course paths, so they never block a badge. Missed cards go to Echo review.</p>' +
      '<section class="card"><b>🔁 Echo review</b> <span class="chip">' + due + ' due</span><div class="row" style="margin-top:.4rem"><a class="btn" href="#/echo">Start review</a></div></section>' +
      '<div class="grid g2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))">' + cards + "</div>";
  };

  /* ---------------------------------------------------------------- Daily plan */
  function nextMission() {
    var st = S(), feat = C.featIds ? C.featIds() : null, rx = {}; DATA.regions.forEach(function (r) { if (r.extra || r.id.indexOf("mini-") === 0) rx[r.id] = 1; });
    return DATA.missions.filter(function (m) { return !rx[m.region] && !st.solved[m.id] && AK.isUnlocked(st, DATA, m, feat); })[0] || null;
  }
  function planState() {
    var st = S(), d = dayRec(), key = today(), warm = !!(st.daily && st.daily.date === key && Object.keys(st.daily.done || {}).length > 0);
    var due = dueKeys().length, rev = d.rev || 0, nm = nextMission();
    return { warm: warm, learn: (d.solved || 0) > 0 || !nm, review: due === 0 || rev >= 3, due: due, rev: rev, nm: nm, d: d };
  }
  function planBonus(p) {
    if (p.warm && p.learn && p.review && !p.d.bonus) {
      p.d.bonus = 1; var s = S(); s.dailyXp = (s.dailyXp || 0) + 5;
      try { AK.touchStreak(s, new Date()); AK.recomputeXp(s); } catch (e) { /* ignore */ }
      C.save(); try { if (FX && FX.confetti && !C.reducedMotion()) FX.confetti(); } catch (e) { /* ignore */ }
      return true;
    }
    return false;
  }
  VIEWS.plan = function (v) {
    var p = planState(), fresh = planBonus(p), all = p.warm && p.learn && p.review;
    function row(ok, n, title, sub, link, label) {
      return '<li class="card" style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;justify-content:space-between;margin:.5rem 0"><span><b>' + (ok ? "✔ " : n + ". ") + esc(title) + '</b><div class="muted" style="font-size:.9rem">' + esc(sub) + "</div></span>" + (ok ? '<span class="chip gold">done</span>' : '<a class="btn primary" href="' + link + '">' + esc(label) + "</a>") + "</li>";
    }
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/">← Home</a><span class="tag">TODAY</span><h2>Your two-minute plan</h2></div>' +
      '<ol style="list-style:none;padding:0;margin:0">' +
      row(p.warm, 1, "Warm up", "One quick prediction from the Daily Quest.", "#/daily", "Open Daily Quest") +
      row(p.learn, 2, "Learn something new", p.nm ? "Next up: " + p.nm.title : "You have finished every open mission.", p.nm ? "#/mission/" + p.nm.id : "#/map", "Start") +
      row(p.review, 3, "Review what you missed", p.due ? p.due + " card" + (p.due === 1 ? "" : "s") + " due (" + Math.min(3, p.rev) + " of 3 done today)" : "Nothing is due. Nice.", "#/echo", "Open Echo review") +
      "</ol>" + (all ? '<section class="card reward" role="status"><b>' + (fresh ? "🎉 Plan done! +5 XP and your streak is safe." : "✔ Done for today. Come back tomorrow.") + "</b></section>" : "");
  };

  /* ---------------------------------------------------------------- Home card */
  var baseHome = VIEWS.home;
  VIEWS.home = function (v, arg) {
    baseHome(v, arg);
    try {
      if (Q("#v14card", v)) Q("#v14card", v).remove();
      var p = planState(), n = (p.warm ? 1 : 0) + (p.learn ? 1 : 0) + (p.review ? 1 : 0);
      var h = '<section class="card" id="v14card" style="margin-top:.8rem"><b>📅 Today\'s plan</b> <span class="chip">' + n + ' of 3</span><div class="muted" style="font-size:.9rem;margin-top:.2rem">Warm up, learn one thing, review what you missed. About two minutes.' + (p.due ? " " + p.due + " echo card" + (p.due === 1 ? "" : "s") + " due." : "") + '</div><div class="row" style="margin-top:.4rem;flex-wrap:wrap"><a class="btn primary" href="#/plan">Open plan</a><a class="btn" href="#/lab">🧪 Practice Lab</a></div></section>';
      var anchor = Q("#v13card", v) || Q("#v12card", v) || Q("#view .card", v) || v.firstElementChild;
      if (anchor && anchor.insertAdjacentHTML) anchor.insertAdjacentHTML("afterend", h); else v.insertAdjacentHTML("beforeend", h);
    } catch (e) { /* ignore */ }
  };

  window.AK_V14 = { dueKeys: dueKeys, dueCount: function () { try { return dueKeys().length; } catch (e) { return 0; } }, enqueue: enqueue, cardFor: cardFor, checkCard: checkCard, planState: planState, labRegions: labRegions, normOut: normOut };
})();
