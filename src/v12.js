/* AataKode v12: "Why did that fail?" replay, adaptive help, juice at the right moments, parrot poses, region reveals,
   sound ladder, haptics, region test-out, mock interview, and mobile platform polish. Every piece is wrapped so a failure never blocks play. */
(function () {
  "use strict";
  var C = window.AK_CORE, AK = window.AK, FX = window.AK_FX, UI = window.AK_UI;
  if (!C || !UI) return;
  var $ = C.$, $$ = C.$$, esc = C.esc, DATA = C.DATA, VIEWS = C.VIEWS, H = UI.hooks, root = document.documentElement, X5 = UI.x5 || {};
  var S = function () { return C.state(); };
  var Q = function (s, r) { return (r || document).querySelector(s); };
  function chain(name, fn) { var prev = H[name]; H[name] = function () { var a = arguments; try { fn.apply(null, a); } catch (e) { /* ignore */ } return prev ? prev.apply(null, a) : undefined; }; }
  function cfg(k, d) { var s = S().settings || {}; return s[k] == null ? d : s[k]; }
  function calm() { return C.reducedMotion() || cfg("lite") || root.classList.contains("zen") || document.body.classList.contains("zen"); }
  function juiceOn() { return cfg("juice", "full") !== "quiet" && !calm(); }
  function engine() { return C.ensurePy().catch(function () { return null; }); }

  /* ---------------------------------------------------------------- state */
  AK.v12 = function (st) {
    var v = st.v12 || (st.v12 = {});
    if (!v.regionTry) v.regionTry = {}; if (!v.regionPass) v.regionPass = {}; if (!v.reveal) v.reveal = {}; if (!v.mile) v.mile = {}; if (!v.mock) v.mock = [];
    if (v.clean == null) v.clean = 0; if (v.fast == null) v.fast = "";
    return v;
  };
  var baseMerge = AK.mergeState;
  AK.mergeState = function (cur, inc) {
    var out = baseMerge(cur, inc), a = AK.v12({ v12: cur.v12 }), b = AK.v12({ v12: inc.v12 }), o = AK.v12(out);
    ["regionTry", "regionPass", "reveal", "mile"].forEach(function (k) { Object.keys(b[k]).forEach(function (id) { o[k][id] = o[k][id] || b[k][id]; }); Object.keys(a[k]).forEach(function (id) { o[k][id] = o[k][id] || a[k][id]; }); });
    var seen = {}, all = (a.mock || []).concat(b.mock || []).filter(function (r) { var k = r && r.at; if (seen[k]) return false; seen[k] = 1; return true; });
    o.mock = all.sort(function (x, y) { return String(x.at).localeCompare(String(y.at)); }).slice(-30);
    return out;
  };

  /* ---------------------------------------------------------------- sound design: six calm sounds, a pentatonic ladder, master volume */
  var PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
  function hz(n) { return 392 * Math.pow(2, n / 12); }
  function vol() { var v = Number(cfg("volume", 100)); return (isNaN(v) ? 100 : Math.max(0, Math.min(100, v))) / 100; }
  if (FX && FX.tone && FX.SND) {
    var T = function (f, d, ty, v, at) { var vf = vol(); if (vf > 0) FX.tone(f, d, ty, (v || 0.05) * vf, at); };
    FX.SND.click = function () { T(700, 0.04, "sine", 0.04); };
    FX.SND.tick = function () { if (cfg("sound", "on") === "on") T(1300 + Math.random() * 400, 0.025, "square", 0.012); };
    FX.SND.ok = function (i) { T(hz(PENTA[Math.min(PENTA.length - 1, i || 0)]), 0.16, "triangle", 0.06); };
    FX.SND.no = function () { T(190, 0.16, "sawtooth", 0.04); T(150, 0.2, "sawtooth", 0.035, 0.09); };
    FX.SND.solved = function () { [0, 7, 12, 16, 19].forEach(function (n, i) { T(hz(n), 0.24, "triangle", 0.065, i * 0.09); }); };
    FX.SND.levelup = function () { [0, 4, 7, 12, 16, 19, 24].forEach(function (n, i) { T(hz(n), 0.2, "triangle", 0.05, i * 0.07); }); };
    FX.SND.coin = function () { T(988, 0.08, "square", 0.035); T(1319, 0.18, "square", 0.035, 0.08); };
    FX.SND.star = function () { T(880, 0.09, "triangle", 0.045); T(1175, 0.16, "triangle", 0.045, 0.07); };
    FX.SND.build = function () { T(220, 0.1, "square", 0.045); T(330, 0.1, "square", 0.045, 0.1); T(523, 0.25, "triangle", 0.055, 0.2); };
    FX.SND.region = function () { [0, 4, 7, 12].forEach(function (n, i) { T(hz(n - 12), 0.5, "sine", 0.05, i * 0.16); }); T(hz(19), 0.9, "triangle", 0.045, 0.7); };
  }
  function buzz(p) { try { if (FX && FX.buzz) FX.buzz(p); } catch (e) { /* ignore */ } }
  function sfx(n, a) { try { if (FX) FX.sound(n, a); } catch (e) { /* ignore */ } }

  /* ---------------------------------------------------------------- parrot as a character */
  if (FX && FX.buddy) {
    var baseBuddy = FX.buddy;
    FX.buddy = function (mood, text, ms) {
      baseBuddy(mood, text, ms);
      try {
        var el = $("#buddy"); if (!el) return;
        var h = new Date().getHours(), late = h >= 0 && h < 5;
        if (late && (mood === "calm" || mood === "think")) { el.classList.add("mood-sleep"); el.setAttribute("data-zzz", "1"); if (!text) { /* sleepy */ } }
        el.setAttribute("data-pose", late ? "sleepy" : mood);
      } catch (e) { /* ignore */ }
    };
  }
  document.addEventListener("input", function (e) {
    var t = e.target; if (!t || t.id !== "code") return; var b = $("#buddy"); if (!b) return;
    b.classList.add("listening"); clearTimeout(b._lt); b._lt = setTimeout(function () { b.classList.remove("listening"); }, 900);
  }, true);

  /* ---------------------------------------------------------------- juice at the right moments only: a passed check list, a streak milestone, a cleared region */
  var MILES = [3, 7, 14, 30, 50, 100, 200, 365];
  function floatNote(text) {
    var d = document.createElement("div"); d.className = "v12-note"; d.setAttribute("role", "status"); d.textContent = text; document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 2800);
  }
  chain("solved", function (m, res) {
    var st = S(), v = AK.v12(st);
    if (juiceOn()) {
      $$("#testlist li, .tests li").forEach(function (li, i) { li.classList.add("v12-pass"); li.style.animationDelay = (i * 70) + "ms"; });
      if (res && res.gained) floatNote("+" + res.gained + " XP");
    }
    var c = st.streak && st.streak.count;
    if (c && MILES.indexOf(c) >= 0 && !v.mile[c]) { v.mile[c] = 1; C.save(); setTimeout(function () { floatNote("🔥 " + c + "-day streak"); sfx("levelup"); buzz([20, 50, 20, 50, 90]); }, 900); }
    /* clean-run counter for the fast lane */
    if (res && res.stars === 3) v.clean = (v.clean || 0) + 1; else v.clean = 0;
    if (v.clean >= 3) { var nx = fastLaneFor(m); if (nx) { v.fast = nx.id; var rs = $("#rewardSlot"); if (rs) rs.insertAdjacentHTML("beforeend", '<p class="muted v12-fastnote" style="margin:.4rem 0 0">⏩ Three clean solves in a row. A fast-lane suggestion is waiting on <a href="#/home">Home</a>.</p>'); } v.clean = 0; }
    C.save();
    setTimeout(function () { try { regionReveal(m); } catch (e) { /* ignore */ } }, 1100);
  });
  chain("failed", function () { if (juiceOn()) { var l = $("#midpane") || $("#leftpane"); if (l) { l.classList.remove("v12-shake"); void l.offsetWidth; l.classList.add("v12-shake"); } } });

  /* ---------------------------------------------------------------- region unlock reveal */
  function regionReveal(m) {
    var st = S(), v = AK.v12(st), rid = m.region, r = C.regionById[rid];
    if (!r || v.reveal[rid] || !AK.regionComplete(st, DATA, rid)) return;
    v.reveal[rid] = 1; C.save();
    var track = DATA.regions.filter(function (x) { return x.track === r.track; }), idx = track.indexOf(r);
    var next = track.slice(idx + 1).filter(function (x) { return AK.regionMissions(DATA, x.id).some(function (mm) { return !st.solved[mm.id]; }); })[0];
    var ov = document.createElement("div"); ov.className = "v12-reveal" + (calm() ? " calm" : ""); ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "false"); ov.setAttribute("aria-label", "Region cleared");
    ov.innerHTML = '<div class="fog fl" aria-hidden="true"></div><div class="fog fr" aria-hidden="true"></div><div class="v12-card"><div class="rv-ico" aria-hidden="true">' + esc(r.icon || "🗺️") + '</div><h2>' + esc(C.lt(r, "title")) + ' cleared</h2><p class="muted">' + esc(r.place || "") + "</p>" +
      (next ? '<p>The fog lifts over <b>' + esc(C.lt(next, "title")) + '</b>.</p><div class="row" style="justify-content:center"><a class="btn primary" id="rvGo" href="#/map">See the map</a><button class="btn" id="rvOk">Keep going</button></div>' : '<div class="row" style="justify-content:center"><button class="btn primary" id="rvOk">Nice</button></div>') + "</div>";
    document.body.appendChild(ov); sfx("region"); buzz([30, 60, 30, 60, 120]);
    var close = function () { ov.remove(); document.removeEventListener("keydown", esck); }, esck = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", esck);
    $("#rvOk", ov).onclick = close; var go = $("#rvGo", ov); if (go) go.onclick = close;
    setTimeout(function () { if (ov.parentNode && !ov.contains(document.activeElement)) close(); }, 9000);
  }
  window.AK_V12 = window.AK_V12 || {}; window.AK_V12.reveal = regionReveal;

  /* ---------------------------------------------------------------- adaptive difficulty */
  var dismissed = {};
  function bridgeFor(m) {
    var st = S(), skills = m.skills || [];
    var pool = DATA.missions.filter(function (x) { return x.id !== m.id && !st.solved[x.id] && !x.boss && !x.project && x.type !== "ladder" && AK.isUnlocked(st, DATA, x); });
    var same = pool.filter(function (x) { return x.region === m.region && x.order < m.order; }).sort(function (a, b) { return b.order - a.order; });
    if (same.length) return same[0];
    var near = pool.filter(function (x) { return (x.xp || 20) < (m.xp || 20) && (x.skills || []).some(function (s) { return skills.indexOf(s) >= 0; }); }).sort(function (a, b) { return (a.xp || 20) - (b.xp || 20); });
    return near[0] || null;
  }
  function fastLaneFor(m) {
    var st = S(), tr = (C.regionById[m.region] || {}).track;
    var pool = DATA.missions.filter(function (x) { return !st.solved[x.id] && (C.regionById[x.region] || {}).track === tr && AK.isUnlocked(st, DATA, x) && (x.xp || 20) >= (m.xp || 20); });
    pool.sort(function (a, b) { return (b.boss ? 1 : 0) - (a.boss ? 1 : 0) || (b.xp || 20) - (a.xp || 20); });
    return pool[0] || null;
  }
  chain("failed", function (m) {
    setTimeout(function () {
      var st = S(); if (!m || st.solved[m.id] || !/^#\/mission\//.test(location.hash)) return;
      var tries = (C.tries && C.tries[m.id]) || 0; if (tries < 2 || dismissed[m.id] || Q("#v12bridge")) return;
      var b = bridgeFor(m), slot = $("#hintSlot"); if (!b || !slot) return;
      slot.insertAdjacentHTML("afterend", '<div class="card v12-bridge" id="v12bridge" role="note"><b>Stuck twice? A warm-up can help.</b><p class="muted" style="margin:.3rem 0">' + esc(b.title) + ' covers the same ground and is a little easier.</p><div class="row"><a class="btn small primary" href="#/mission/' + esc(b.id) + '">Try the warm-up</a><button class="btn small" id="v12bridgeNo">Not now</button></div></div>');
      $("#v12bridgeNo").onclick = function () { dismissed[m.id] = 1; var e = $("#v12bridge"); if (e) e.remove(); };
    }, 250);
  });

  /* ---------------------------------------------------------------- "Why did that fail?" replay */
  function failureFor(m, res) {
    var tests = (C.allTests ? C.allTests(m) : m.tests) || [];
    for (var i = 0; i < res.length; i++) { if (!res[i].ok && tests[i] && tests[i].kind === "eval" && !tests[i].hidden) return { i: i, t: tests[i], r: res[i] }; }
    return null;
  }
  chain("failed", function (m) {
    setTimeout(async function () {
      if (!m || !/^#\/mission\//.test(location.hash) || !$("#code") || m.type === "sql" || Q("#v12why")) return;
      if (["write-code", "fix-the-bug", "pair", "ladder"].indexOf(m.type) < 0) return;
      var api = await engine(); if (!api) return;
      var cur = m.type === "ladder" ? null : m, res;
      if (!cur) return;
      try { res = api.grade($("#code").value, C.allTests(m)); } catch (e) { return; }
      var f = failureFor(m, res), tl = $("#testlist");
      if (!tl || Q("#v12why")) return;
      var allHidden = res.some(function (r) { return !r.ok; }) && !f;
      tl.insertAdjacentHTML("afterend", '<div id="v12why" class="row" style="margin:.4rem 0">' + (f ? '<button class="btn small" id="v12whyBtn">🔁 Why did that fail?</button>' : allHidden ? '<span class="muted" style="font-size:.85rem">A hidden check failed. Try your own function on an edge case: empty input, one item, a negative number.</span>' : "") + "</div>");
      var b = $("#v12whyBtn"); if (b) b.onclick = function () { replay(m, f); };
    }, 400);
  });
  function replay(m, f) {
    engine().then(function (api) {
      if (!api) return;
      var code = $("#code").value, prog = code.replace(/\s+$/, "") + "\n__why = " + f.t.expr + "\n";
      var r = api.run(prog, [], 2), steps = r.steps || [], total = code.replace(/\s+$/, "").split("\n").length;
      var ov = document.createElement("div"); ov.className = "v12-modal"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-modal", "true"); ov.setAttribute("aria-label", "Replay of the failing check");
      var ret = null; steps.forEach(function (s) { if (s.ret != null) ret = s.ret; });
      var lines = code.replace(/\s+$/, "").split("\n").concat(["__why = " + f.t.expr]);
      ov.innerHTML = '<div class="v12-card wide"><div class="row spread"><b>🔁 Replay of the failing check</b><button class="btn small" id="v12x" aria-label="Close replay">✕</button></div>' +
        '<p class="mono" style="margin:.4rem 0">' + esc(f.t.expr) + '</p><div class="row"><span class="chip">expected ' + esc(f.r.expect != null ? f.r.expect : f.t.expect) + '</span><span class="chip ' + (f.r.err ? "" : "gold") + '">' + (f.r.err ? "error: " + esc(f.r.err.type || "") : "you got " + esc(String(f.r.got))) + "</span></div>" +
        '<div class="vizgrid" style="margin-top:.6rem"><div class="vizcode mono" id="v12src"></div><div id="v12vars" aria-live="polite"></div></div>' +
        '<div class="row vizctl"><button class="btn small" id="v12p" aria-label="Previous step">◀</button><button class="btn small" id="v12n" aria-label="Next step">▶|</button><input type="range" id="v12r" min="0" max="' + Math.max(0, steps.length - 1) + '" value="0" aria-label="Step"><span class="mono" id="v12l"></span></div>' +
        '<p class="muted" style="font-size:.85rem">Watch the variables line by line. The first place a value stops matching what you meant is usually the bug. Nothing here changes your code.</p></div>';
      document.body.appendChild(ov);
      $("#v12src", ov).innerHTML = lines.map(function (l, k) { return '<div class="vl" data-l="' + (k + 1) + '"><span class="ln">' + (k + 1) + "</span>" + esc(l || " ") + "</div>"; }).join("");
      var i = 0;
      function draw() {
        var s = steps[i]; if (!s) { $("#v12vars", ov).innerHTML = '<p class="muted">Nothing ran: ' + esc(r.err ? (r.err.type || "") + " " + (r.err.msg || "") : "") + "</p>"; return; }
        $("#v12l", ov).textContent = "step " + (i + 1) + "/" + steps.length; $("#v12r", ov).value = i;
        $$(".vl", ov).forEach(function (d) { d.classList.toggle("cur", Number(d.dataset.l) === s.line); });
        var fr = (s.frames || []).slice(-1)[0] || { name: "main", vars: s.vars || {} }, ks = Object.keys(fr.vars || {});
        $("#v12vars", ov).innerHTML = '<b>' + esc(fr.name === "main" ? "Top level" : fr.name + "()") + '</b><ul class="vlist">' + (ks.length ? ks.map(function (k) { return '<li class="vbox"><span class="vname mono">' + esc(k) + '</span><span class="vval mono">' + esc(fr.vars[k]) + "</span></li>"; }).join("") : '<li class="muted">no variables yet</li>') + "</ul>" + (s.ret != null ? '<p class="fret">returns ' + esc(s.ret) + "</p>" : "");
        if (s.line > total) { /* the harness line */ }
      }
      function go(n) { i = Math.max(0, Math.min(steps.length - 1, n)); draw(); }
      $("#v12p", ov).onclick = function () { go(i - 1); }; $("#v12n", ov).onclick = function () { go(i + 1); }; $("#v12r", ov).oninput = function (e) { go(Number(e.target.value)); };
      var close = function () { ov.remove(); document.removeEventListener("keydown", esck); }, esck = function (e) { if (e.key === "Escape") close(); };
      document.addEventListener("keydown", esck); $("#v12x", ov).onclick = close; draw(); try { $("#v12n", ov).focus(); } catch (e) { /* ignore */ }
      void ret;
    });
  }
  window.AK_V12.replay = replay;

  /* ---------------------------------------------------------------- region test-out ("skip what you know") */
  function regionGauntlet(rid) {
    var ms = AK.regionMissions(DATA, rid).filter(function (m) { return !m.project && !m.project_step; });
    if (ms.length < 3) return [];
    var pick = [ms[Math.floor(ms.length / 2)], ms[ms.length - 1]], ids = []; pick.forEach(function (m) { if (ids.indexOf(m.id) < 0) ids.push(m.id); });
    return ids;
  }
  var baseUnlocked = AK.isUnlocked;
  AK.isUnlocked = function (st, data, m, feat) {
    if (baseUnlocked(st, data, m, feat)) return true;
    var v = st.v12; if (!v) return false;
    if (v.regionPass && v.regionPass[m.region]) return true;
    return !!(v.regionTry && v.regionTry[m.region] && regionGauntlet(m.region).indexOf(m.id) >= 0);
  };
  function checkRegionPass() {
    var st = S(), v = AK.v12(st), got = [];
    Object.keys(v.regionTry).forEach(function (rid) { if (v.regionPass[rid]) return; var g = regionGauntlet(rid); if (g.length && g.every(function (id) { return st.solved[id]; })) { v.regionPass[rid] = 1; got.push(rid); } });
    if (got.length) { C.save(); sfx("region"); buzz([30, 60, 30]); got.forEach(function (rid) { C.toast("⚡ Tested out of " + C.lt(C.regionById[rid], "title") + ". Its missions are open."); }); }
  }
  chain("passed", checkRegionPass); chain("solved", checkRegionPass);
  VIEWS.skip = function (v) {
    var st = S(), v12 = AK.v12(st), tracks = DATA.tracks;
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/map">← Map</a><span class="tag">TEST OUT</span><h2>Skip what you already know</h2></div><p class="muted">Pick a region. Beat two of its harder missions and the rest of it opens for good. You earn the XP of those two only. Nothing is locked if you would rather just play through.</p>' +
      tracks.map(function (t) {
        var regs = DATA.regions.filter(function (r) { return r.track === t.id && regionGauntlet(r.id).length && !AK.regionComplete(st, DATA, r.id); }); if (!regs.length) return "";
        return '<h3>' + esc(C.lt(t, "title")) + '</h3><div class="grid g3">' + regs.map(function (r) {
          var pass = v12.regionPass[r.id], g = regionGauntlet(r.id), done = g.filter(function (id) { return st.solved[id]; }).length, tr = v12.regionTry[r.id];
          return '<div class="card"><b>' + esc(r.icon || "") + " " + esc(C.lt(r, "title")) + '</b><div class="muted" style="font-size:.85rem">' + esc(r.blurb || "") + '</div><p style="margin:.5rem 0 0">' + (pass ? '<span class="chip gold">✔ Tested out</span>' : '<button class="btn small primary" data-sk="' + esc(r.id) + '">' + (tr ? "▶ Continue (" + done + "/" + g.length + ")" : "⚡ Try the gauntlet") + "</button>") + "</p></div>";
        }).join("") + "</div>";
      }).join("") + '<p class="muted" style="margin-top:1rem">Not sure? <a href="#/placement">Take the placement quiz</a> instead.</p>';
    $$("[data-sk]", v).forEach(function (b) { b.onclick = function () { var rid = b.dataset.sk, g = regionGauntlet(rid); v12.regionTry[rid] = 1; C.save(); var first = g.filter(function (id) { return !st.solved[id]; })[0] || g[0]; location.hash = "#/mission/" + first; }; });
  };

  /* ---------------------------------------------------------------- mock interview */
  var MOCK_MIN = 45, mockTimer = null;
  function gymLadders() { return DATA.missions.filter(function (m) { return m.type === "ladder"; }); }
  function pickProblems() {
    var L = gymLadders(), easy = L.filter(function (m) { return m.order <= 2; }), med = L.filter(function (m) { return m.order >= 3; });
    var a = easy[Math.floor(Math.random() * easy.length)], pool = med.filter(function (m) { return m.pattern !== a.pattern; }), b = pool[Math.floor(Math.random() * pool.length)];
    return [a, b];
  }
  window.addEventListener("hashchange", function () { if (!/^#\/mock/.test(location.hash) && mockTimer) { clearInterval(mockTimer); mockTimer = null; } });
  function mockTests(m) { var a = m.ladder[0].tests || [], b = m.ladder[1].tests || [], seen = {}; return a.concat(b).filter(function (t) { var k = t.expr + "|" + (t.limit || 0); if (seen[k]) return false; seen[k] = 1; return true; }); }
  function mockMission(m) { return Object.assign({}, m, { id: "mock#" + m.id, starter: m.ladder[0].starter || m.starter, tests: mockTests(m), hints: [], socratic: [] }); }
  VIEWS.mock = function (v) {
    var v12 = AK.v12(S());
    var hist = v12.mock.slice(-5).reverse();
    v.innerHTML = '<h2>🎤 Mock interview</h2><p class="lead">Two problems, ' + MOCK_MIN + ' minutes, no hints, no solutions, one timer. It feels like the real thing, and the debrief afterwards is where you learn.</p>' +
      '<div class="card"><ul class="ladsteps"><li>One easier and one medium problem from the Interview Gym, different patterns.</li><li>Run the examples as often as you like. Submit when you are done; hidden checks and the speed budget count.</li><li>It earns a small mock record, not XP. Use it to measure yourself.</li></ul><div class="row"><button class="btn primary" id="mkGo">▶ Start the interview</button><a class="btn" href="#/gym">Interview Gym</a></div></div>' +
      (hist.length ? '<h3>Recent mocks</h3><div class="card"><table class="coachtab"><thead><tr><th scope="col">When</th><th scope="col">Score</th><th scope="col">Time used</th></tr></thead><tbody>' + hist.map(function (h) { return "<tr><td>" + esc(h.at) + "</td><td>" + h.score + "%</td><td>" + h.mins + " min</td></tr>"; }).join("") + "</tbody></table></div>" : "");
    $("#mkGo").onclick = function () { run(v); };
  };
  function run(v) {
    var probs = pickProblems(), idx = 0, end = Date.now() + MOCK_MIN * 60000, started = Date.now(), results = [{ best: null, subs: 0, t0: Date.now(), t: 0 }, { best: null, subs: 0, t0: 0, t: 0 }], announced = {}, finished = false;
    function mmss(ms) { var s = Math.max(0, Math.round(ms / 1000)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
    function head() {
      v.innerHTML = '<div class="row spread" style="align-items:center"><h2 style="margin:.2rem 0">🎤 Mock interview</h2><span class="chip gold" id="mkClock" aria-hidden="true">' + mmss(end - Date.now()) + '</span></div><div class="rungs" role="tablist">' + probs.map(function (p, i) { return '<button class="rung ' + (i === idx ? "on" : "") + '" role="tab" aria-selected="' + (i === idx) + '" data-i="' + i + '">Problem ' + (i + 1) + (results[i].best && results[i].best.ok ? " ✔" : "") + "</button>"; }).join("") + '<button class="btn small" id="mkEnd">Finish interview</button></div><div id="mkBody"></div><p class="sr" id="mkLive" role="status" aria-live="polite"></p>';
      $$(".rung", v).forEach(function (b) { b.onclick = function () { saveCode(); idx = Number(b.dataset.i); if (!results[idx].t0) results[idx].t0 = Date.now(); head(); body(); }; });
      $("#mkEnd").onclick = function () { if (confirm("Finish the interview now?")) debrief(); };
    }
    function saveCode() { var ta = $("#code"); if (ta) results[idx].code = ta.value; }
    function body() {
      var m = probs[idx], pm = mockMission(m), box = $("#mkBody");
      box.innerHTML = '<div class="card"><b>' + esc(m.title) + '</b><p>' + esc(m.ladder[0].goal) + '</p><p class="muted" style="font-size:.85rem">Then make it fast: it must stay inside a step budget on large inputs. ' + esc(m.ladder[1].goal) + '</p></div><div id="mkEd" style="margin-top:.6rem"></div><div id="mkOut" class="out mono" role="status" aria-live="polite" style="margin-top:.5rem">Press Run examples to try your function.</div>';
      C.buildCodeEditor(pm, $("#mkEd"), function () {}); $("#mkEd").insertAdjacentHTML("beforeend", X5.btnRow());
      var rb = $("#runBtn"), sb = $("#submitBtn"), rs = $("#resetBtn"); if (rs) rs.remove(); if (sb) sb.textContent = "Submit answer"; if (rb) rb.textContent = "▶ Run examples";
      rb.onclick = async function () {
        var api = await engine(); if (!api) { $("#mkOut").textContent = C.PY_OFFLINE; return; }
        var ex = pm.tests.filter(function (t) { return !t.hidden && !t.limit; }), g = api.grade($("#code").value, ex);
        $("#mkOut").textContent = g.map(function (x, i) { return (x.ok ? "✔ " : "✗ ") + ex[i].expr + (x.ok ? "" : "\n   got " + (x.err ? x.err.type + ": " + x.err.msg : x.got) + ", expected " + x.expect); }).join("\n");
      };
      sb.onclick = async function () {
        var api = await engine(); if (!api) { $("#mkOut").textContent = C.PY_OFFLINE; return; }
        var all = api.grade($("#code").value, pm.tests), correct = all.filter(function (x, i) { return !pm.tests[i].limit; }), budget = all.filter(function (x, i) { return !!pm.tests[i].limit; });
        var ok = correct.every(function (x) { return x.ok; }), fast = budget.every(function (x) { return x.ok; }), r = results[idx];
        r.subs++; var score = (ok ? 60 : Math.round(60 * correct.filter(function (x) { return x.ok; }).length / Math.max(1, correct.length))) + (ok && fast ? 40 : 0);
        if (!r.best || score >= r.best.score) r.best = { ok: ok && fast, correct: ok, fast: fast, score: score, code: $("#code").value };
        r.t = Math.round((Date.now() - r.t0) / 1000);
        $("#mkOut").textContent = ok && fast ? "Submitted: all checks pass, inside the speed budget." : ok ? "Submitted: correct, but too slow on big inputs. You can keep improving it." : "Submitted: " + correct.filter(function (x) { return x.ok; }).length + " of " + correct.length + " correctness checks pass. You can keep working.";
        head(); body(); $("#mkOut").textContent = "Submitted. " + (ok && fast ? "All checks pass." : ok ? "Correct but too slow." : "Some checks fail.") + " You can keep working or switch problem.";
      };
    }
    async function debrief() {
      if (finished) return; finished = true; saveCode(); clearInterval(mockTimer); mockTimer = null;
      var api = await engine(), used = Math.round((Date.now() - started) / 60000), total = 0;
      var rows = [];
      for (var i = 0; i < probs.length; i++) {
        var m = probs[i], r = results[i], code = (r.best && r.best.code) || r.code || "", rep = "";
        total += r.best ? r.best.score : 0;
        if (api && code) { try { var co = api.coach(code, m.coach.fn, m.coach.gen, m.coach.sizes); rep = co.rows ? window.AK_V11.classify(co.rows).txt : "could not measure"; } catch (e) { rep = ""; } }
        rows.push('<div class="card" style="margin:.6rem 0"><b>Problem ' + (i + 1) + ": " + esc(m.title) + '</b> <span class="chip ' + (r.best && r.best.ok ? "gold" : "") + '">' + (r.best ? r.best.score : 0) + "/100</span><p>" + (r.best ? (r.best.ok ? "All checks pass inside the budget." : r.best.correct ? "Correct, but too slow on big inputs." : "Not all correctness checks passed.") : "No answer submitted.") + (r.subs ? " " + r.subs + " submission(s)." : "") + "</p>" +
          "<p><b>Pattern:</b> " + esc(window.AK_V11.PAT[m.pattern].n) + ". <b>Fast version:</b> " + esc(m.ladder[2].quiz.best) + ". <b>Brute force:</b> " + esc(m.ladder[2].quiz.brute) + ".</p>" + (rep ? "<p><b>Your code:</b> " + esc(rep) + ".</p>" : "") +
          '<details><summary>Reference solution</summary><pre class="codepeek mono">' + esc(m.solution) + "</pre><p class=\"muted\">" + esc(m.why) + "</p></details>" + (code ? '<details><summary>Your last code</summary><pre class="codepeek mono">' + esc(code) + "</pre></details>" : "") + "</div>");
      }
      var score = Math.round(total / probs.length), v12 = AK.v12(S());
      v12.mock.push({ at: AK.dateKey(new Date()) + " " + ("0" + new Date().getHours()).slice(-2) + ":" + ("0" + new Date().getMinutes()).slice(-2), score: score, mins: Math.max(1, used), ids: probs.map(function (p) { return p.id; }) }); v12.mock = v12.mock.slice(-30); C.save();
      v.innerHTML = '<h2>🎤 Debrief</h2><div class="card"><p style="font-size:1.4rem;margin:.2rem 0"><b>' + score + "%</b> in " + Math.max(1, used) + " minutes</p><p>" + (score >= 85 ? "Strong. You spotted the pattern and kept it fast." : score >= 60 ? "Solid. Work on speed and edge cases next." : "A good baseline. Review each pattern below, then try its ladder in the Gym.") + "</p></div>" + rows.join("") + '<div class="row" style="margin-top:.8rem"><button class="btn primary" id="mkAgain">Another interview</button><a class="btn" href="#/gym">Interview Gym</a></div>';
      $("#mkAgain").onclick = function () { run(v); };
    }
    head(); body();
    mockTimer = setInterval(function () {
      var left = end - Date.now(), c = $("#mkClock"); if (c) c.textContent = mmss(left);
      [[10, "10 minutes left"], [5, "5 minutes left"], [1, "1 minute left"]].forEach(function (a) { if (left <= a[0] * 60000 && !announced[a[0]]) { announced[a[0]] = 1; var l = $("#mkLive"); if (l) l.textContent = a[1]; C.toast("⏱ " + a[1]); } });
      if (left <= 0) { debrief(); }
    }, 1000);
  }

  /* ---------------------------------------------------------------- home card */
  var baseHome = VIEWS.home;
  VIEWS.home = function (v, arg) {
    baseHome(v, arg);
    try {
      var st = S(), v12 = AK.v12(st); if (Q("#v12card", v)) Q("#v12card", v).remove();
      var fast = v12.fast && !st.solved[v12.fast] ? C.byId[v12.fast] : null;
      var h = '<section class="card" id="v12card" style="margin-top:.8rem"><b>🚀 Practise like it counts</b><div class="row" style="margin-top:.5rem;gap:.5rem;flex-wrap:wrap"><a class="btn small" href="#/mock">🎤 Mock interview</a><a class="btn small" href="#/skip">⚡ Skip what you know</a>' + (fast ? '<a class="btn small primary" href="#/mission/' + esc(fast.id) + '">⏩ Fast lane: ' + esc(fast.title) + "</a>" : "") + "</div></section>";
      var anchor = Q("#v11card", v) || Q("#view .card", v) || v.firstElementChild; if (anchor && anchor.insertAdjacentHTML) anchor.insertAdjacentHTML("afterend", h); else v.insertAdjacentHTML("beforeend", h);
    } catch (e) { /* ignore */ }
  };

  /* ---------------------------------------------------------------- feel settings: juice and volume */
  var baseProfile = VIEWS.profile;
  VIEWS.profile = function (v, arg) {
    baseProfile(v, arg);
    try {
      var s = S().settings, card = document.createElement("div"); card.className = "card"; card.id = "akFeel2"; card.style.marginTop = "1rem";
      card.innerHTML = '<h3>✨ Celebrations and volume</h3><div class="grid g2"><label class="qz">Celebrations <select id="fxJuice"><option value="full"' + (cfg("juice", "full") === "full" ? " selected" : "") + '>Full (a few, at the right moments)</option><option value="quiet"' + (cfg("juice", "full") === "quiet" ? " selected" : "") + ">Quiet (none)</option></select></label>" +
        '<label class="qz">Sound volume <input type="range" id="fxVol" min="0" max="100" step="10" value="' + Math.round(vol() * 100) + '" aria-valuetext="' + Math.round(vol() * 100) + ' percent"> <span id="fxVolL" class="mono">' + Math.round(vol() * 100) + '%</span></label></div><p class="muted" style="font-size:.85rem">Celebrations never play when your device asks for reduced motion. The sound on/off and vibration switches are in the Feel card above.</p>';
      v.appendChild(card);
      $("#fxJuice", card).onchange = function (e) { s.juice = e.target.value; C.save(); };
      $("#fxVol", card).oninput = function (e) { s.volume = Number(e.target.value); $("#fxVolL", card).textContent = s.volume + "%"; e.target.setAttribute("aria-valuetext", s.volume + " percent"); };
      $("#fxVol", card).onchange = function () { C.save(); sfx("ok", 2); };
    } catch (e) { /* ignore */ }
  };

  /* ---------------------------------------------------------------- platform polish for phones */
  function mobileFixes() {
    try {
      $$("#code, #sqlcode, #tin, #vzCode, #cpCode").forEach(function (el) { el.setAttribute("autocapitalize", "off"); el.setAttribute("autocorrect", "off"); el.setAttribute("spellcheck", "false"); el.setAttribute("autocomplete", "off"); el.setAttribute("inputmode", "text"); el.setAttribute("enterkeyhint", "enter"); el.setAttribute("data-gramm", "false"); });
      var th = cfg("theme", "dark"), cs = $("meta[name=color-scheme]"); if (cs) cs.setAttribute("content", th === "light" ? "light" : "dark"); root.style.colorScheme = th === "light" ? "light" : "dark";
    } catch (e) { /* ignore */ }
  }
  chain("route", function () { setTimeout(mobileFixes, 30); });
  if (window.visualViewport) {
    var vvTick = null, vv = function () { clearTimeout(vvTick); vvTick = setTimeout(function () { var kb = Math.max(0, window.innerHeight - window.visualViewport.height - window.visualViewport.offsetTop); root.style.setProperty("--kb", Math.round(kb) + "px"); root.classList.toggle("kb-open", kb > 120); if (kb > 120) { var a = document.activeElement; if (a && /^(TEXTAREA|INPUT)$/.test(a.tagName) && a.scrollIntoView) { try { a.scrollIntoView({ block: "center" }); } catch (e) { /* ignore */ } } } }, 60); };
    window.visualViewport.addEventListener("resize", vv); window.visualViewport.addEventListener("scroll", vv);
  }
  if ("launchQueue" in window) { try { window.launchQueue.setConsumer(function (p) { if (p && p.targetURL) { var u = new URL(p.targetURL), h = u.hash; if (h && h.indexOf("#/") === 0) location.hash = h; } }); } catch (e) { /* ignore */ } }
  window.AK_V12.platform = { mobileFixes: mobileFixes };
  setTimeout(mobileFixes, 200);
})();
