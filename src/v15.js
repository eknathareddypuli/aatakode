/* AataKode v15: first five minutes, config-file (JSON/YAML) missions, capstones, timed interview rounds,
   the health page with an error and performance budget, and the separate Practice Playground (#/play). */
(function () {
  "use strict";
  var C = window.AK_CORE, AK = window.AK, FX = window.AK_FX, UI = window.AK_UI; if (!C || !UI) return;
  var $ = C.$, $$ = C.$$, esc = C.esc, DATA = C.DATA, VIEWS = C.VIEWS, H = UI.hooks, X5 = UI.x5 || {};
  var S = function () { return C.state(); }; var Q = function (s, r) { return (r || document).querySelector(s); };
  function chain(name, fn) { var prev = H[name]; H[name] = function () { var a = arguments; try { fn.apply(null, a); } catch (e) { /* ignore */ } return prev ? prev.apply(null, a) : undefined; }; }
  function cfgv(k, d) { var s = S().settings || {}; return s[k] == null ? d : s[k]; }

  /* ---------------------------------------------------------------- state */
  AK.v15 = function (st) {
    var v = st.v15 || (st.v15 = {});
    if (!v.snippets) v.snippets = {}; if (!v.lastCode) v.lastCode = {}; if (!Array.isArray(v.rounds)) v.rounds = [];
    if (v.firstWin == null) v.firstWin = 0; if (v.round === undefined) v.round = null; if (!v.lang) v.lang = "python";
    return v;
  };
  var baseMerge = AK.mergeState;
  AK.mergeState = function (cur, inc) {
    var out = baseMerge(cur, inc), a = AK.v15({ v15: cur.v15 }), b = AK.v15({ v15: inc.v15 }), o = AK.v15(out);
    o.snippets = Object.assign({}, b.snippets, a.snippets); o.lastCode = Object.assign({}, b.lastCode, a.lastCode);
    var seen = {}; o.rounds = (a.rounds || []).concat(b.rounds || []).filter(function (r) { var k = r && r.at; if (seen[k]) return false; seen[k] = 1; return true; }).sort(function (x, y) { return x.at - y.at; }).slice(-30);
    o.firstWin = Math.max(a.firstWin || 0, b.firstWin || 0); o.round = a.round || b.round || null;
    return out;
  };
  var readKey = function (k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };

  /* ---------------------------------------------------------------- config (JSON / YAML) missions */
  UI.mission.cfg = function (v, m, w) {
    var lang = m.lang, done = !!S().solved[m.id];
    v.innerHTML = C.missionFrame(m, { tabs: C.tabBtn("out", "Parsed", true) + C.tabBtn("compare", "Compare"), panels: '<div id="tab-out"><p class="muted">🧾 This is what the parser sees. If your file does not parse, the error and its line show here.</p><div id="cfOut" aria-live="polite"></div></div>' });
    C.bindHints(m); C.bindTabs(m); C.setHeadStatus(m); C.bindExplain(m);
    var mid = $("#midpane");
    mid.innerHTML = '<div class="card"><label for="code"><b>' + (lang === "json" ? "JSON" : "YAML") + ' file</b></label><textarea id="code" class="mono" rows="16" style="width:100%;box-sizing:border-box;tab-size:2" spellcheck="false" autocomplete="off" autocapitalize="off" aria-describedby="cfStatus"></textarea>' +
      '<div class="row" style="margin-top:.5rem"><button class="btn good" id="submitBtn">✔ ' + esc(C.t("submit")) + '</button><button class="btn small" id="resetBtn">↺ Reset</button></div><div id="cfStatus" class="muted" role="status" aria-live="polite"></div></div><div id="rewardSlot"></div>';
    var ta = $("#code"); ta.value = done ? m.solution : m.starter;
    function parsed() {
      var r = AK.cfgParse(lang, ta.value), box = $("#cfOut"), st = $("#cfStatus");
      if (r.ok) { box.innerHTML = '<pre class="codepeek mono" style="white-space:pre-wrap;margin:.3rem 0">' + esc(JSON.stringify(r.value, null, 2)) + "</pre>"; st.textContent = "Parses as valid " + lang.toUpperCase() + "."; }
      else { box.innerHTML = '<div class="err" role="alert"><b>Line ' + r.line + ":</b> " + esc(r.msg) + "</div>"; st.textContent = "Line " + r.line + ": " + r.msg; }
    }
    var timer = null; ta.oninput = function () { clearTimeout(timer); timer = setTimeout(parsed, 250); };
    ta.onkeydown = function (e) { if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); var s = ta.selectionStart; ta.value = ta.value.slice(0, s) + "  " + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + 2; } };
    $("#resetBtn").onclick = function () { ta.value = m.starter; parsed(); };
    parsed();
    $("#submitBtn").onclick = function () {
      var res = AK.cfgGrade(ta.value, lang, m.tests);
      if (!res.every(function (r) { return r.ok; })) { try { AK.noteFail(S(), m); } catch (e) { /* ignore */ } }
      X5.judge(m, w, res, ta.value);
    };
  };

  /* ---------------------------------------------------------------- hub pages: configs, capstones */
  function regionRows(filter) {
    var st = S(), feat = C.featIds ? C.featIds() : null;
    return DATA.regions.filter(filter).map(function (r) {
      var ms = DATA.missions.filter(function (m) { return m.region === r.id; }).sort(function (a, b) { return a.order - b.order; });
      var rows = ms.map(function (m) {
        var solved = !!st.solved[m.id], open = AK.isUnlocked(st, DATA, m, feat);
        var need = (m.requires || []).map(function (id) { return C.byId[id]; }).filter(function (q) { return q && !st.solved[q.id]; })[0];
        return '<li style="margin:.35rem 0;display:flex;flex-wrap:wrap;gap:.3rem;align-items:center;min-width:0"><a href="#/mission/' + esc(m.id) + '"' + (open || solved ? "" : ' aria-disabled="true"') + ">" + esc(m.title) + "</a>" +
          (solved ? ' <span class="chip gold">✔</span>' : open ? ' <span class="chip">open</span>' : ' <span class="muted">🔒 ' + esc(need ? "after " + need.title : "locked") + "</span>") + "</li>";
      }).join("");
      return { r: r, ms: ms, done: ms.filter(function (m) { return st.solved[m.id]; }).length, html: '<section class="card" style="min-width:0" data-region="' + esc(r.id) + '"><b>' + esc(r.icon || "") + " " + esc(r.title) + '</b><div class="muted" style="font-size:.9rem">' + esc(r.blurb || "") + '</div><div class="muted">' + ms.filter(function (m) { return st.solved[m.id]; }).length + " of " + ms.length + '</div><ul style="list-style:none;padding:0;margin:.4rem 0 0">' + rows + "</ul></section>" };
    });
  }
  var GRID = '<div class="grid g2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))">';
  VIEWS.configs = function (v) {
    var rows = regionRows(function (r) { return r.id.indexOf("cfg-") === 0; });
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/map">← Map</a><span class="tag">CONFIG FILES</span><h2>JSON and YAML, for real</h2></div>' +
      '<p class="muted">Config files run the cloud. Fix broken ones, write new ones, and see exactly how the parser reads them. The editor shows the parsed result as you type. YAML here follows the common subset (no anchors or tags), and the rules are YAML 1.2, so only true and false are booleans.</p>' + GRID + rows.map(function (x) { return x.html; }).join("") + "</div>";
  };
  function capstoneFor(track) { return DATA.missions.filter(function (m) { return m.region === "capstone-" + track.id; })[0] || null; }
  VIEWS.capstones = function (v) {
    var st = S(), feat = C.featIds ? C.featIds() : null, done = 0, total = 0;
    var cards = DATA.tracks.map(function (t) {
      var m = capstoneFor(t), link, state;
      if (t.id === "gym") { link = '<a href="#/rounds">Timed interview rounds</a> and <a href="#/mock">the 45-minute mock</a>'; state = '<span class="chip">open</span>'; }
      else if (m) {
        total++; var solved = !!st.solved[m.id], open = AK.isUnlocked(st, DATA, m, feat); if (solved) done++;
        var need = (m.requires || []).map(function (id) { return C.byId[id]; }).filter(function (q) { return q && !st.solved[q.id]; })[0];
        link = '<a href="#/mission/' + esc(m.id) + '"' + (open || solved ? "" : ' aria-disabled="true"') + ">" + esc(m.title) + "</a>";
        state = solved ? '<span class="chip gold">✔ done</span>' : open ? '<span class="chip">open</span>' : '<span class="muted">🔒 after ' + esc(need ? need.title : "earlier work") + "</span>";
      } else { link = '<span class="muted">coming soon</span>'; state = ""; }
      return '<li class="card" data-track="' + esc(t.id) + '" style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;justify-content:space-between;margin:.5rem 0;min-width:0"><span style="min-width:0"><b>' + esc(t.icon || "") + " " + esc(t.title) + '</b><div style="font-size:.95rem">' + link + "</div></span>" + state + "</li>";
    }).join("");
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/map">← Map</a><span class="tag">CAPSTONES</span><h2>One big finish for every track</h2><span class="chip gold" id="capCount">' + done + " of " + total + ' done</span></div>' +
      '<p class="muted">A capstone mixes everything a track taught into one larger task with hidden edge cases. Each opens after the track\'s main work. They sit outside the course paths, so they never block a badge.</p><ul style="list-style:none;padding:0;margin:0">' + cards + "</ul>";
  };

  /* ---------------------------------------------------------------- first five minutes */
  var calledIdle = false;
  function nextFirst() { return C.byId[(DATA.missions[0] || {}).id]; }
  var baseHome = VIEWS.home;
  VIEWS.home = function (v, arg) {
    baseHome(v, arg);
    try {
      var st = S(), n = Object.keys(st.solved || {}).length, v15 = AK.v15(st);
      if (Q("#v15card", v)) Q("#v15card", v).remove();
      if (Q("#v15first", v)) Q("#v15first", v).remove();
      var anchor = Q("#v14card", v) || Q("#v13card", v) || Q("#v12card", v) || Q("#view .card", v) || v.firstElementChild;
      if (n < 3) {
        // keep the page calm: hide marketing and extra cards until the learner has three wins
        $$("#v10boost, #v11card, #v12card, #v13card, #v14card", v).forEach(function (el) { el.style.display = "none"; el.setAttribute("data-v15hid", "1"); });
        $$("h2", v).forEach(function (h) { if (/How a mission works/.test(h.textContent) && h.parentElement) { h.parentElement.style.display = "none"; h.parentElement.setAttribute("data-v15hid", "1"); } });
        var hero = Q(".hero", v), step = Math.min(3, n) + 1;
        var strip = '<section class="card" id="v15first" style="margin-top:.8rem"><b>Your first five minutes</b><ol style="list-style:none;padding:0;margin:.5rem 0 0;display:grid;gap:.4rem">' +
          [["Solve your first mission", "About 30 seconds. No sign-up, nothing to install."], ["Earn your first badge", "It happens on your own, after the second win."], ["Come back tomorrow", "Your plan will be ready and your streak keeps going."]].map(function (r, i) {
            var ok = i === 0 ? n >= 1 : i === 1 ? n >= 2 : n >= 3; return '<li style="display:flex;gap:.5rem;align-items:flex-start"><span class="chip' + (ok ? " gold" : "") + '" aria-hidden="true">' + (ok ? "✔" : i + 1) + '</span><span><b>' + esc(r[0]) + '</b><span class="muted" style="display:block;font-size:.9rem">' + esc(r[1]) + "</span></span></li>";
          }).join("") + "</ol></section>";
        if (hero) hero.insertAdjacentHTML("afterend", strip);
        var pb = Q("#playBtn", v); if (pb) { pb.style.fontSize = "1.15rem"; pb.style.padding = ".8rem 1.4rem"; pb.textContent = n ? "▶ Continue (step " + step + " of 3)" : "▶ Start now: your first mission"; pb.setAttribute("aria-describedby", "v15first"); }
      } else {
        var h = '<section class="card" id="v15card" style="margin-top:.8rem"><b>🧭 Explore more</b><div class="row" style="margin-top:.4rem;flex-wrap:wrap;gap:.4rem"><a class="btn" href="#/play">🧪 Playground</a><a class="btn" href="#/rounds">⏱ Timed rounds</a><a class="btn" href="#/capstones">🏁 Capstones</a><a class="btn" href="#/configs">🧾 JSON and YAML</a><a class="btn" href="#/lab">🔬 Practice Lab</a><a class="btn" href="#/status">🩺 Speed and errors</a></div></section>';
        if (anchor && anchor.insertAdjacentHTML) anchor.insertAdjacentHTML("afterend", h); else v.insertAdjacentHTML("beforeend", h);
      }
      // warm the Python engine while the learner reads, once per page load
      if (!calledIdle && n >= 1 && n < 400) {
        calledIdle = true;
        var nav = navigator.connection || {}, go = function () { if (!nav.saveData && !(S().settings && S().settings.lite) && navigator.onLine !== false) C.ensurePy().catch(function () { /* offline */ }); };
        setTimeout(function () { (window.requestIdleCallback || function (f) { f(); })(go, { timeout: 4000 }); }, 8000);
      }
    } catch (e) { /* ignore */ }
  };
  chain("solved", function (m) {
    var st = S(), v = AK.v15(st), n = Object.keys(st.solved).length;
    if (n === 1 && !v.firstWin) {
      v.firstWin = 1; C.save();
      var slot = $("#rewardSlot"); if (!slot) return;
      slot.insertAdjacentHTML("beforeend", '<section class="card reward" id="v15firstwin" role="status" style="margin-top:.6rem"><b>🎉 That was your first win!</b><p style="margin:.3rem 0">You just did the hard part: starting. Your streak has begun, and every mission gets a little easier.</p><div class="row" style="gap:.4rem;flex-wrap:wrap"><a class="btn primary" href="#/home">Next step</a><a class="btn" href="#/plan">See tomorrow\'s plan</a></div></section>');
    }
  });

  /* ---------------------------------------------------------------- error and performance budget */
  var ERRKEY = "ak.errlog", errs = readKey(ERRKEY) || [], perf = { longtasks: 0, longMax: 0, pyReady: null };
  function logErr(msg, src) {
    try { errs.push({ t: Date.now(), m: String(msg || "").slice(0, 200), s: String(src || "").slice(0, 80) }); errs = errs.slice(-20); localStorage.setItem(ERRKEY, JSON.stringify(errs)); } catch (e) { /* ignore */ }
  }
  window.addEventListener("error", function (e) { if (e && e.message && !/ResizeObserver/.test(e.message)) logErr(e.message, (e.filename ? e.filename.split("/").pop() : "") + ":" + (e.lineno || "")); });
  window.addEventListener("unhandledrejection", function (e) { logErr("Unhandled promise rejection: " + ((e && e.reason && (e.reason.message || e.reason)) || ""), "promise"); });
  try { if (window.PerformanceObserver) { new PerformanceObserver(function (l) { l.getEntries().forEach(function (en) { perf.longtasks++; perf.longMax = Math.max(perf.longMax, en.duration); }); }).observe({ type: "longtask", buffered: true }); } } catch (e) { /* not supported */ }
  (function () {
    var base = C.ensurePy, t0 = null; if (!base) return;
    C.ensurePy = function () { if (t0 == null) t0 = performance.now(); var p = base.apply(C, arguments); if (perf.pyReady == null) p.then(function () { if (perf.pyReady == null) perf.pyReady = Math.round(performance.now() - t0); }, function () { /* ignore */ }); return p; };
  })();
  var BUDGET = { fcp: 2000, dcl: 2500, size: 3.8 * 1024 * 1024, py: 20000, long: 10, storage: 60 * 1024 * 1024 };
  function perfRows() {
    var nav = (performance.getEntriesByType && performance.getEntriesByType("navigation")[0]) || {}, fcp = null;
    try { (performance.getEntriesByType("paint") || []).forEach(function (p) { if (p.name === "first-contentful-paint") fcp = Math.round(p.startTime); }); } catch (e) { /* ignore */ }
    var rows = [], row = function (name, val, limit, fmt, hint) { var ok = val == null ? null : val <= limit; rows.push({ name: name, val: val, ok: ok, text: val == null ? "not measured" : fmt(val), limit: fmt(limit), hint: hint }); };
    var ms = function (x) { return x + " ms"; }, mb = function (x) { return (x / 1048576).toFixed(2) + " MB"; };
    row("First content on screen", fcp, BUDGET.fcp, ms, "Slow on first visit is normal on a weak connection; it should be fast after the first load.");
    row("Page ready (DOMContentLoaded)", nav.domContentLoadedEventEnd ? Math.round(nav.domContentLoadedEventEnd) : null, BUDGET.dcl, ms, "");
    row("App size sent over the network", nav.encodedBodySize ? nav.encodedBodySize : null, BUDGET.size, mb, "Everything is one file so it works offline.");
    row("Python engine ready", perf.pyReady, BUDGET.py, ms, "Measured from the first time Python was needed in this visit.");
    row("Long tasks (over 50 ms)", perf.longtasks, BUDGET.long, function (x) { return x + (perf.longMax ? " (longest " + Math.round(perf.longMax) + " ms)" : ""); }, "Long tasks make typing feel laggy.");
    return rows;
  }
  VIEWS.status = function (v) {
    var rows = perfRows(), weekAgo = Date.now() - 7 * 86400000, recent = errs.filter(function (e) { return e.t > weekAgo; });
    var sw = ("serviceWorker" in navigator) ? (navigator.serviceWorker.controller ? "active" : "not controlling this page yet") : "not available";
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/">← Home</a><span class="tag">SPEED</span><h2>Speed and errors</h2></div>' +
      '<p class="muted">Everything here stays on this device. It helps you (or a teacher) see whether the app is running well, and it can be copied into a bug report.</p>' +
      '<section class="card"><b>Performance budget</b><div style="overflow-x:auto"><table class="coachtab" style="width:100%;margin-top:.4rem"><thead><tr><th scope="col">Measure</th><th scope="col">This visit</th><th scope="col">Budget</th><th scope="col">Status</th></tr></thead><tbody>' +
      rows.map(function (r) { return "<tr><td>" + esc(r.name) + "</td><td>" + esc(r.text) + "</td><td>" + esc(r.limit) + '</td><td data-ok="' + r.ok + '">' + (r.ok === null ? "–" : r.ok ? "✔ within" : "⚠ over") + "</td></tr>"; }).join("") + '</tbody></table></div><div id="hStorage" class="muted" style="margin-top:.4rem"></div><div class="muted">Offline support: ' + esc(sw) + '.</div><div class="row" style="margin-top:.5rem"><button class="btn" id="hWarm">Warm up Python now</button></div></section>' +
      '<section class="card" style="margin-top:.8rem"><b>Error log</b> <span class="chip" id="hErrCount">' + recent.length + ' in the last 7 days</span>' +
      (errs.length ? '<ul style="margin:.4rem 0;padding-left:1.1rem">' + errs.slice().reverse().map(function (e) { return "<li><span class=\"muted\">" + esc(new Date(e.t).toLocaleString()) + "</span> " + esc(e.m) + (e.s ? ' <span class="muted">(' + esc(e.s) + ")</span>" : "") + "</li>"; }).join("") + "</ul>" : '<p class="muted">No errors recorded. 🎉</p>') +
      '<div class="row"><button class="btn" id="hCopy">Copy report</button><button class="btn small" id="hClear">Clear log</button></div></section>';
    try { if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(function (e) { var el = $("#hStorage"); if (el) el.textContent = "Storage used: " + (e.usage / 1048576).toFixed(1) + " MB of " + (e.quota / 1048576 / 1024).toFixed(1) + " GB available (budget " + (BUDGET.storage / 1048576) + " MB)."; }); } catch (e) { /* ignore */ }
    $("#hWarm").onclick = function () { C.toast("Warming up the Python engine…"); C.ensurePy().then(function () { C.toast("Python is ready."); VIEWS.status(v); }).catch(function () { C.toast("Python could not load. Check your connection once, then it works offline."); }); };
    $("#hClear").onclick = function () { errs = []; try { localStorage.removeItem(ERRKEY); } catch (e) { /* ignore */ } VIEWS.status(v); };
    $("#hCopy").onclick = function () {
      var txt = "AataKode health report\n" + new Date().toISOString() + "\n" + navigator.userAgent + "\n\n" + rows.map(function (r) { return r.name + ": " + r.text + " (budget " + r.limit + ")"; }).join("\n") + "\n\nErrors (" + errs.length + "):\n" + errs.map(function (e) { return new Date(e.t).toISOString() + " " + e.m + " " + e.s; }).join("\n");
      try { navigator.clipboard.writeText(txt).then(function () { C.toast("Report copied."); }, function () { C.toast("Could not copy. Select the text instead."); }); } catch (e) { C.toast("Could not copy on this browser."); }
    };
  };

  /* ---------------------------------------------------------------- timed interview rounds */
  var FORMATS = [
    { id: "rapid", icon: "⚡", title: "Rapid fire", min: 10, n: 6, types: ["predict", "read", "fill", "typeout", "order"], blurb: "Six quick reading and prediction questions in 10 minutes." },
    { id: "debug", icon: "🔧", title: "Debug round", min: 25, n: 3, types: ["fix-the-bug"], blurb: "Three broken programs. Find and fix the bugs." },
    { id: "code", icon: "⌨️", title: "Coding round", min: 40, n: 2, types: ["write-code"], blurb: "Two problems from scratch, like a phone screen." },
    { id: "sql", icon: "🗄️", title: "SQL round", min: 30, n: 3, types: ["sql"], blurb: "Three queries against real tables." },
    { id: "ops", icon: "🚨", title: "Ops round", min: 20, n: 3, types: ["terminal", "shell"], blurb: "Three terminal or shell tasks, like an on-call page." },
    { id: "config", icon: "🧾", title: "Config round", min: 15, n: 3, types: ["cfg"], blurb: "Three JSON or YAML files to fix or write." }
  ];
  function pool(f) {
    var st = S(), feat = C.featIds ? C.featIds() : null;
    return DATA.missions.filter(function (m) { return f.types.indexOf(m.type) >= 0 && !m.boss && !m.project && !st.solved[m.id] && (m.xp || 0) <= 70 && m.region.indexOf("capstone-") !== 0 && AK.isUnlocked(st, DATA, m, feat); });
  }
  function pickN(arr, n) { var a = arr.slice(), out = []; while (a.length && out.length < n) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]); return out; }
  function fmtT(ms) { ms = Math.max(0, ms); var s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); }
  function activeRound() { var r = AK.v15(S()).round; return r && !r.over ? r : null; }
  function startRound(fid) {
    var f = FORMATS.filter(function (x) { return x.id === fid; })[0]; if (!f) return;
    var ids = pickN(pool(f), f.n).map(function (m) { return m.id; });
    if (!ids.length) { C.toast("Not enough open missions for this round yet."); return; }
    AK.v15(S()).round = { fmt: f.id, start: Date.now(), limit: f.min * 60000, ids: ids, done: {}, over: false }; C.save(); bar(); location.hash = "#/mission/" + ids[0];
  }
  function finishRound(reason) {
    var v = AK.v15(S()), r = v.round; if (!r || r.over) return;
    var solved = r.ids.filter(function (id) { return r.done[id]; }).length, left = Math.max(0, r.limit - (Date.now() - r.start)), all = solved === r.ids.length;
    var score = Math.round((solved / r.ids.length) * 70 + (all ? 30 * (left / r.limit) : 0));
    r.over = true; r.score = score; r.solved = solved; r.secs = Math.round(Math.min(r.limit, Date.now() - r.start) / 1000); r.reason = reason;
    v.rounds.push({ at: r.start, fmt: r.fmt, solved: solved, n: r.ids.length, score: score, secs: r.secs }); v.rounds = v.rounds.slice(-30);
    try { S().dailyXp = (S().dailyXp || 0) + Math.round(score / 10); AK.touchStreak(S(), new Date()); AK.recomputeXp(S()); } catch (e) { /* ignore */ }
    C.save(); bar(); location.hash = "#/rounds/result";
  }
  var barTimer = null;
  function bar() {
    var r = activeRound(), el = document.getElementById("roundBar");
    if (!r) { if (el) el.remove(); if (barTimer) { clearInterval(barTimer); barTimer = null; } return; }
    var f = FORMATS.filter(function (x) { return x.id === r.fmt; })[0] || { title: "Round", icon: "⏱" };
    if (!el) { el = document.createElement("div"); el.id = "roundBar"; el.setAttribute("role", "status"); el.style.cssText = "position:sticky;top:0;z-index:50;display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;justify-content:space-between;padding:.4rem .8rem;background:var(--panel,#fff);border-bottom:2px solid var(--gold,#d4a017);font-size:.95rem"; var host = document.getElementById("view"); if (host && host.parentNode) host.parentNode.insertBefore(el, host); else document.body.prepend(el); }
    var left = r.limit - (Date.now() - r.start), solved = r.ids.filter(function (id) { return r.done[id]; }).length, nextId = r.ids.filter(function (id) { return !r.done[id]; })[0];
    el.innerHTML = "<span><b>" + esc(f.icon + " " + f.title) + '</b> · <span id="rbTime" ' + (left < 60000 ? 'style="color:var(--bad,#c62828)"' : "") + ">⏱ " + fmtT(left) + "</span> · " + solved + "/" + r.ids.length + ' solved</span><span class="row" style="gap:.4rem">' + (nextId ? '<a class="btn small" href="#/mission/' + esc(nextId) + '">Next problem</a>' : "") + '<button class="btn small" id="rbEnd">End round</button></span>';
    var b = document.getElementById("rbEnd"); if (b) b.onclick = function () { finishRound("ended"); };
    if (!barTimer) barTimer = setInterval(function () { var rr = activeRound(); if (!rr) { bar(); return; } if (Date.now() - rr.start >= rr.limit) { finishRound("time"); return; } var t = document.getElementById("rbTime"); if (t) t.textContent = "⏱ " + fmtT(rr.limit - (Date.now() - rr.start)); }, 1000);
  }
  chain("solved", function (m) { var r = activeRound(); if (r && r.ids.indexOf(m.id) >= 0 && !r.done[m.id]) { r.done[m.id] = Date.now(); C.save(); if (r.ids.every(function (id) { return r.done[id]; })) setTimeout(function () { finishRound("done"); }, 1800); else bar(); } });
  chain("route", function () { bar(); });
  VIEWS.rounds = function (v, arg) {
    var ar = activeRound(), v15 = AK.v15(S());
    if (arg === "rounds/result" || /result$/.test(arg || "")) {
      var r = v15.rounds[v15.rounds.length - 1];
      var f = r && FORMATS.filter(function (x) { return x.id === r.fmt; })[0];
      var hist = v15.rounds.slice(-8).reverse();
      v.innerHTML = '<div class="mhead"><a class="btn small" href="#/rounds">← Rounds</a><span class="tag">RESULT</span><h2>Round complete</h2></div>' +
        (r ? '<section class="card reward" role="status"><b style="font-size:1.4rem">' + r.score + " / 100</b> · " + esc((f && f.title) || r.fmt) + "<p>" + r.solved + " of " + r.n + " solved in " + fmtT(r.secs * 1000) + ". " + (r.score >= 85 ? "Interview-ready on this one." : r.score >= 60 ? "Solid. Another round will push it higher." : "Good practice. Review the ones you missed and try again.") + "</p></section>" : '<p class="muted">No rounds yet.</p>') +
        '<h3>Recent rounds</h3><div class="card" style="overflow-x:auto"><table class="coachtab" style="width:100%"><thead><tr><th scope="col">When</th><th scope="col">Round</th><th scope="col">Solved</th><th scope="col">Score</th></tr></thead><tbody>' +
        hist.map(function (h) { var ff = FORMATS.filter(function (x) { return x.id === h.fmt; })[0]; return "<tr><td>" + esc(new Date(h.at).toLocaleDateString()) + "</td><td>" + esc((ff && ff.title) || h.fmt) + "</td><td>" + h.solved + "/" + h.n + "</td><td>" + h.score + "</td></tr>"; }).join("") + "</tbody></table></div>" +
        '<div class="row" style="margin-top:.6rem"><a class="btn primary" href="#/rounds">Another round</a></div>';
      return;
    }
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/">← Home</a><span class="tag">ROUNDS</span><h2>Interview-style timed rounds</h2></div>' +
      '<p class="muted">Pick a format. You get real missions you have not solved yet, a clock, and a score out of 100: 70 points for solving, and up to 30 more for finishing fast. The 45-minute <a href="#/mock">full mock interview</a> is separate.</p>' +
      (ar ? '<section class="card"><b>A round is running.</b> <a class="btn small" href="#/mission/' + esc(ar.ids.filter(function (id) { return !ar.done[id]; })[0] || ar.ids[0]) + '">Back to it</a></section>' : "") +
      '<div class="grid g2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))">' + FORMATS.map(function (f) {
        var n = pool(f).length;
        return '<section class="card" data-fmt="' + f.id + '" style="min-width:0"><b>' + esc(f.icon + " " + f.title) + '</b> <span class="chip">' + f.min + ' min</span><div class="muted" style="font-size:.9rem">' + esc(f.blurb) + '</div><div class="muted">' + n + ' open missions</div><button class="btn primary" style="margin-top:.4rem" data-start="' + f.id + '"' + (n ? "" : " disabled") + ">Start</button></section>";
      }).join("") + "</div>" +
      (v15.rounds.length ? '<p class="muted" style="margin-top:.8rem">Last score: ' + v15.rounds[v15.rounds.length - 1].score + ' · <a href="#/rounds/result">history</a></p>' : "");
    $$("[data-start]", v).forEach(function (b) { b.onclick = function () { if (activeRound() && !confirm("End the running round and start a new one?")) return; if (activeRound()) finishRound("replaced"); startRound(b.dataset.start); }; });
  };
  setTimeout(bar, 400);

  /* ---------------------------------------------------------------- Practice Playground */
  var LANGS = [["python", "Python"], ["javascript", "JavaScript"], ["go", "Go"], ["rust", "Rust"], ["shell", "Shell"], ["sql", "SQL"], ["json", "JSON"], ["yaml", "YAML"]];
  var NEEDS_STDIN = { python: 1, javascript: 1, go: 1, rust: 1, shell: 1 };
  function b64e(s) { try { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); } catch (e) { return ""; } }
  function b64d(s) { try { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return decodeURIComponent(escape(atob(s))); } catch (e) { return null; } }
  function errText(e) { return !e ? "" : typeof e === "string" ? e : (e.type || "Error") + ": " + (e.msg || "") + (e.line ? " (line " + e.line + ")" : ""); }
  var JS_WORKER = "self.onmessage=function(ev){var d=ev.data,out=[],pos=0,L=d.stdin;" +
    "self.fetch=undefined;self.XMLHttpRequest=undefined;self.WebSocket=undefined;self.importScripts=undefined;self.indexedDB=undefined;" +
    "function fmt(a){return a.map(function(x){if(typeof x==='string')return x;try{return (typeof x==='object'&&x!==null)?JSON.stringify(x):String(x)}catch(e){return String(x)}}).join(' ')}" +
    "var con={log:function(){out.push(fmt([].slice.call(arguments)))},info:function(){out.push(fmt([].slice.call(arguments)))},warn:function(){out.push(fmt([].slice.call(arguments)))},error:function(){out.push(fmt([].slice.call(arguments)))}};" +
    "function input(){return pos<L.length?L[pos++]:null}" +
    "var AF=Object.getPrototypeOf(async function(){}).constructor;" +
    "function done(ok,err){var t=out.join('\\n');if(t.length>20000)t=t.slice(0,20000)+'\\n...output cut';self.postMessage({ok:ok,out:t+(t?'\\n':''),err:err||''});}" +
    "try{var f=new AF('console','input',d.code);f(con,input).then(function(){done(true)},function(e){done(false,String(e&&e.stack?e.name+': '+e.message:e))});}catch(e){done(false,String(e&&e.name?e.name+': '+e.message:e))}};";
  function runJs(code, stdin, cb) {
    var w, done = false, url;
    try { url = URL.createObjectURL(new Blob([JS_WORKER], { type: "text/javascript" })); w = new Worker(url); } catch (e) { cb({ ok: false, out: "", err: "This browser cannot run JavaScript in a worker here." }); return; }
    var t = setTimeout(function () { if (done) return; done = true; w.terminate(); URL.revokeObjectURL(url); cb({ ok: false, out: "", err: "Stopped: your code ran for more than 3 seconds (an endless loop?)." }); }, 3000);
    w.onmessage = function (e) { if (done) return; done = true; clearTimeout(t); w.terminate(); URL.revokeObjectURL(url); cb(e.data); };
    w.onerror = function (e) { if (done) return; done = true; clearTimeout(t); w.terminate(); URL.revokeObjectURL(url); cb({ ok: false, out: "", err: "SyntaxError: " + (e.message || "cannot run this code") }); };
    w.postMessage({ code: code, stdin: stdin });
  }
  function runLang(lang, code, stdinText, cb) {
    var lines = stdinText ? stdinText.replace(/\n$/, "").split("\n") : [];
    try {
      if (lang === "python") { C.ensurePy().then(function () { var r = AK.py.run(code, lines, false); cb({ ok: !r.err, out: r.out || "", err: errText(r.err) }); }, function () { cb({ ok: false, out: "", err: "The Python engine could not load. Connect once so it can cache for offline use." }); }); return; }
      if (lang === "javascript") return runJs(code, lines, cb);
      if (lang === "go") { var g = AK.goRun(code, { stdin: lines }); return cb({ ok: !g.err, out: g.out || "", err: g.err || "" }); }
      if (lang === "rust") { var r2 = AK.rustRun(code, { stdin: lines }); return cb({ ok: !r2.err, out: r2.out || "", err: r2.err || "" }); }
      if (lang === "shell") { var s = AK.shRun(code, { files: {}, args: [], stdin: stdinText || "" }); return cb({ ok: !s.err && !s.code, out: s.out || "", err: s.err || "" }); }
      if (lang === "sql") { C.ensurePy().then(function () { var q = AK.py.sqlRun(code, DATA.play.sqlsetup); if (q.err) return cb({ ok: false, out: "", err: String(q.err) }); cb({ ok: true, out: "", table: q }); }, function () { cb({ ok: false, out: "", err: "The Python engine (used for SQL) could not load." }); }); return; }
      if (lang === "json" || lang === "yaml") { var p = AK.cfgParse(lang, code); return cb(p.ok ? { ok: true, out: JSON.stringify(p.value, null, 2) + "\n", err: "" } : { ok: false, out: "", err: "Line " + p.line + ": " + p.msg }); }
    } catch (e) { cb({ ok: false, out: "", err: "Something went wrong: " + (e && e.message) }); return; }
    cb({ ok: false, out: "", err: "Unknown language" });
  }
  function starterFor(lang) {
    var t = (DATA.play.tasks || [])[0]; if (t && t.code[lang]) return t.code[lang];
    var ex = (DATA.play.extra || {})[lang]; return ex && ex[0] ? ex[0].code : "";
  }
  VIEWS.play = function (v, arg) {
    var v15 = AK.v15(S()), parts = String(arg || "").replace(/^play\/?/, "").split("/"), lang = v15.lang, shared = null;
    if (parts[0] && LANGS.some(function (l) { return l[0] === parts[0]; })) { lang = parts[0]; if (parts[1]) { var d = b64d(parts[1]); if (d != null) shared = d; } }
    function codeFor(l) { return v15.lastCode[l] != null ? v15.lastCode[l] : starterFor(l); }
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/">← Home</a><span class="tag">PLAYGROUND</span><h2>Practice Playground</h2></div>' +
      '<p class="muted">A free workspace outside the course. Write, run and share small programs in 8 languages. Everything runs in your browser.</p>' +
      '<div class="row" role="tablist" aria-label="Language" id="pgLangs" style="gap:.3rem;flex-wrap:wrap">' + LANGS.map(function (l) { return '<button class="btn small' + (l[0] === lang ? " primary" : "") + '" role="tab" aria-selected="' + (l[0] === lang) + '" data-lang="' + l[0] + '">' + l[1] + "</button>"; }).join("") + "</div>" +
      '<div class="grid g2" style="margin-top:.6rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr))"><section class="card" style="min-width:0"><label for="pgCode"><b>Code</b></label><textarea id="pgCode" class="mono" rows="16" style="width:100%;box-sizing:border-box;tab-size:4" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>' +
      '<details id="pgInWrap" style="margin-top:.4rem"><summary>Input for the program (stdin)</summary><textarea id="pgIn" class="mono" rows="3" style="width:100%;box-sizing:border-box" spellcheck="false" aria-label="Program input"></textarea></details>' +
      '<div class="row" style="margin-top:.5rem;flex-wrap:wrap;gap:.4rem"><button class="btn primary" id="pgRun">▶ Run (Ctrl+Enter)</button><select id="pgEx" aria-label="Load an example"></select><button class="btn small" id="pgShare">🔗 Share link</button><button class="btn small" id="pgSave">💾 Save</button><button class="btn small" id="pgReset">↺ Reset</button></div></section>' +
      '<section class="card" style="min-width:0"><b>Output</b><div id="pgOut" aria-live="polite" class="mono" style="white-space:pre-wrap;min-height:6rem;margin-top:.3rem"></div></section></div>' +
      '<section class="card" style="margin-top:.8rem"><b>Same task in other languages</b><div class="row" style="margin:.4rem 0;gap:.4rem;flex-wrap:wrap"><select id="pgTask" aria-label="Task">' + (DATA.play.tasks || []).map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.title) + "</option>"; }).join("") + '</select></div><div id="pgRosetta"></div></section>' +
      '<section class="card" style="margin-top:.8rem"><b>Saved snippets</b><div id="pgSaved" class="muted"></div></section>';
    var ta = $("#pgCode"), out = $("#pgOut");
    function exOptions() {
      var opts = '<option value="">Examples…</option>';
      (DATA.play.tasks || []).forEach(function (t) { if (t.code[lang]) opts += '<option value="t:' + esc(t.id) + '">' + esc(t.title) + "</option>"; });
      ((DATA.play.extra || {})[lang] || []).forEach(function (x) { opts += '<option value="x:' + esc(x.id) + '">' + esc(x.title) + "</option>"; });
      $("#pgEx").innerHTML = opts;
    }
    function setLang(l) { v15.lastCode[lang] = ta.value; lang = l; v15.lang = l; C.save(); location.hash = "#/play/" + l; }
    $$("[data-lang]", v).forEach(function (b) { b.onclick = function () { setLang(b.dataset.lang); }; });
    ta.value = shared != null ? shared : codeFor(lang);
    $("#pgInWrap").hidden = !NEEDS_STDIN[lang]; exOptions();
    var saveT = null; ta.oninput = function () { clearTimeout(saveT); saveT = setTimeout(function () { v15.lastCode[lang] = ta.value; C.save(); }, 600); };
    ta.onkeydown = function (e) {
      if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); var s = ta.selectionStart, ind = lang === "go" ? "\t" : lang === "yaml" || lang === "json" || lang === "javascript" ? "  " : "    "; ta.value = ta.value.slice(0, s) + ind + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + ind.length; }
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
    };
    function table(q) {
      if (!q.hasRows) return '<span class="muted">Statement ran. ' + (q.count != null ? q.count + " row(s)." : "") + "</span>";
      return '<div style="overflow-x:auto"><table class="coachtab"><thead><tr>' + q.cols.map(function (c) { return '<th scope="col">' + esc(c) + "</th>"; }).join("") + "</tr></thead><tbody>" + q.rows.map(function (r) { return "<tr>" + r.map(function (x) { return "<td>" + esc(x === null ? "NULL" : x) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div><div class=\"muted\">" + q.count + " row(s)</div>";
    }
    function run() {
      v15.lastCode[lang] = ta.value; C.save();
      var btn = $("#pgRun"); btn.disabled = true; out.textContent = "Running…";
      runLang(lang, ta.value, $("#pgIn") ? $("#pgIn").value : "", function (r) {
        btn.disabled = false;
        if (r.table) { out.innerHTML = table(r.table); return; }
        out.innerHTML = (r.out ? esc(r.out) : "") + (r.err ? '<div class="err" role="alert" style="white-space:pre-wrap"><b>' + (r.ok ? "" : "Problem: ") + "</b>" + esc(r.err) + "</div>" : "") + (!r.out && !r.err ? '<span class="muted">(no output)</span>' : "");
      });
    }
    $("#pgRun").onclick = run;
    $("#pgReset").onclick = function () { ta.value = starterFor(lang); out.textContent = ""; v15.lastCode[lang] = ta.value; C.save(); };
    $("#pgEx").onchange = function () {
      var val = this.value; if (!val) return; var k = val.slice(2), item;
      if (val[0] === "t") item = (DATA.play.tasks || []).filter(function (t) { return t.id === k; })[0], ta.value = item.code[lang];
      else item = ((DATA.play.extra || {})[lang] || []).filter(function (x) { return x.id === k; })[0], ta.value = item.code;
      v15.lastCode[lang] = ta.value; C.save(); this.value = "";
    };
    $("#pgShare").onclick = function () {
      var enc = b64e(ta.value); if (!enc) { C.toast("Could not make a link."); return; }
      if (enc.length > 6000) { C.toast("This program is too long for a link. Save it instead."); return; }
      var url = location.origin + location.pathname + "#/play/" + lang + "/" + enc;
      try { navigator.clipboard.writeText(url).then(function () { C.toast("Link copied. Anyone with it sees your code (and can run it)."); }, function () { prompt("Copy this link:", url); }); } catch (e) { prompt("Copy this link:", url); }
    };
    function saved() {
      var snips = AK.v15(S()).snippets, ids = Object.keys(snips).sort(function (a, b) { return snips[b].at - snips[a].at; }), box = $("#pgSaved");
      box.innerHTML = ids.length ? '<ul style="list-style:none;padding:0;margin:.3rem 0">' + ids.map(function (id) { var s = snips[id]; return '<li style="display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin:.25rem 0"><span class="chip">' + esc(s.lang) + "</span><b>" + esc(s.name) + '</b><button class="btn small" data-load="' + esc(id) + '">Open</button><button class="btn small" data-del="' + esc(id) + '" aria-label="Delete ' + esc(s.name) + '">Delete</button></li>'; }).join("") + "</ul>" : "Nothing saved yet. Use Save to keep a program on this device.";
      $$("[data-load]", box).forEach(function (b) { b.onclick = function () { var s = snips[b.dataset.load]; if (s.lang !== lang) { v15.lastCode[s.lang] = s.code; v15.lang = s.lang; C.save(); location.hash = "#/play/" + s.lang; } else { ta.value = s.code; } }; });
      $$("[data-del]", box).forEach(function (b) { b.onclick = function () { delete snips[b.dataset.del]; C.save(); saved(); }; });
    }
    $("#pgSave").onclick = function () {
      var name = prompt("Name this snippet:", (lang + " snippet").slice(0, 40)); if (!name) return;
      var snips = AK.v15(S()).snippets, ids = Object.keys(snips);
      if (ids.length >= 30) { var oldest = ids.sort(function (a, b) { return snips[a].at - snips[b].at; })[0]; delete snips[oldest]; }
      snips["s" + Date.now()] = { name: name.slice(0, 40), lang: lang, code: ta.value.slice(0, 20000), at: Date.now() }; C.save(); saved(); C.toast("Saved.");
    };
    saved();
    function rosetta() {
      var id = $("#pgTask").value, t = (DATA.play.tasks || []).filter(function (x) { return x.id === id; })[0], box = $("#pgRosetta"); if (!t) return;
      box.innerHTML = '<p class="muted" style="margin:.2rem 0">Expected output: <code class="mono">' + esc(t.expect.split("\n").length > 3 ? t.expect.split("\n").slice(0, 3).join(" / ") + " …" : t.expect.replace(/\n/g, " / ")) + "</code></p>" +
        LANGS.filter(function (l) { return t.code[l[0]]; }).map(function (l) { return '<details style="margin:.3rem 0"><summary>' + esc(l[1]) + '</summary><pre class="codepeek mono" style="white-space:pre-wrap;margin:.3rem 0">' + esc(t.code[l[0]]) + '</pre><button class="btn small" data-use="' + l[0] + '">Open in the editor</button></details>'; }).join("");
      $$("[data-use]", box).forEach(function (b) { b.onclick = function () { var l = b.dataset.use; v15.lastCode[l] = t.code[l]; v15.lang = l; C.save(); if (l === lang) { ta.value = t.code[l]; window.scrollTo(0, 0); } else location.hash = "#/play/" + l; }; });
    }
    $("#pgTask").onchange = rosetta; rosetta();
    if (shared != null) out.innerHTML = '<span class="muted">This program came from a shared link. Read it before you run it.</span>';
  };

  window.AK_V15 = { formats: FORMATS, perfRows: perfRows, logErr: logErr, errs: function () { return errs; }, runLang: runLang, activeRound: activeRound, finishRound: finishRound, b64e: b64e, b64d: b64d };
})();
