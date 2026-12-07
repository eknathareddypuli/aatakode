/* AataKode v8.1: the living city. Learning events that play in the city (seed crates, taxi banners, fireworks, lights), city life (maglev
   whoosh, rain, parallax, pinch zoom), daily city events with missions, citizens, districts that grow with progress, vehicle skins,
   pet care, place panels with next mission and code snippets, mastery glow, next-step arrow, story chapters and accessibility.
   Builds on city.js through FX.villageSvg and VIEWS.village. */
(function () {
  "use strict";
  var C = window.AK_CORE, AK = window.AK, FX = window.AK_FX, UI = window.AK_UI;
  if (!C || !UI || !FX || !FX.cityProgress) return;
  var $ = C.$, $$ = C.$$, esc = C.esc, DATA = C.DATA, VIEWS = C.VIEWS, H = UI.hooks;
  var S = function () { return C.state(); };
  var sfx = function (n, a) { try { FX.sound(n, a); } catch (e) { /* ignore */ } };
  var today = function () { return AK.dateKey(new Date()); };
  var calm = function () { var s = S().settings || {}; return !!s.zen || !!s.lite || C.reducedMotion(); };
  var isLite = function () { return !!(S().settings || {}).lite; };
  function chain(name, fn) { var prev = H[name]; H[name] = function () { var a = arguments; try { fn.apply(null, a); } catch (e) { /* polish never breaks play */ } return prev ? prev.apply(null, a) : undefined; }; }
  var NS = "http://www.w3.org/2000/svg";

  /* ---------------------------------------------------------------- state */
  AK.v8 = function (st) {
    var v = st.v8 || (st.v8 = {});
    if (!Array.isArray(v.q)) v.q = [];
    if (!v.ch) v.ch = {}; if (!v.last) v.last = {};
    if (!v.care || typeof v.care !== "object") v.care = { day: "", done: {} };
    if (!v.ev || typeof v.ev !== "object") v.ev = {};
    if (v.fz === undefined) v.fz = -1; if (!v.ice) v.ice = ""; if (!v.hc) v.hc = 0;
    return v;
  };
  var baseMerge = AK.mergeState;
  AK.mergeState = function (cur, inc) {
    var out = baseMerge(cur, inc), a = AK.v8({ v8: cur.v8 }), b = AK.v8({ v8: inc.v8 }), o = AK.v8(out);
    o.ch = Object.assign({}, b.ch, a.ch);
    for (var g in b.last) o.last[g] = (o.last[g] || "") > b.last[g] ? o.last[g] : b.last[g];
    return out;
  };

  /* ---------------------------------------------------------------- groups and helpers */
  var GROUPS = FX.CITY_GROUPS, R2G = {};
  GROUPS.forEach(function (g) { DATA.regions.forEach(function (r) { if (g.t.indexOf(r.track) >= 0) R2G[r.id] = g.id; }); });
  function grp(id) { return GROUPS.filter(function (g) { return g.id === id; })[0]; }
  function prog(id) { return FX.cityProgress(S()).filter(function (p) { return p.id === id; })[0]; }
  function lastDay(p) {
    var st = S(), best = AK.v8(st).last[p.id] || "";
    DATA.missions.forEach(function (m) { if (p.regs.indexOf(m.region) >= 0 && st.solved[m.id] && st.solved[m.id].at && /^\d{4}-/.test(st.solved[m.id].at) && st.solved[m.id].at > best) best = st.solved[m.id].at; });
    return best;
  }
  function staleDays(p) { var d = lastDay(p); if (!d || p.pct <= 0 || p.pct >= 100) return 0; var n = AK.daysBetween ? AK.daysBetween(today(), d) : 0; return n >= 7 ? n : 0; }
  function nextIn(p) {
    var st = S(), om = C.orderedMissions || [];
    return om.filter(function (m) { return p.regs.indexOf(m.region) >= 0 && !st.solved[m.id] && AK.isUnlocked(st, DATA, m, null); })[0] || null;
  }

  /* ---------------------------------------------------------------- events from learning */
  var fails = {};
  chain("failed", function (m) { if (m) fails[m.id] = (fails[m.id] || 0) + 1; });
  chain("passed", function (m) { if (!m) return; var g = R2G[m.region]; if (g) { AK.v8(S()).last[g] = today(); } });
  chain("solved", function (m, res) {
    if (!m || !res || res.repeat) return;
    var st = S(), v = AK.v8(st), g = R2G[m.region]; if (!g) return;
    v.q.push({ k: "solve", g: g });
    v.q.push({ k: (fails[m.id] || 0) === 0 ? "first" : "fix", g: g });
    if (m.boss) v.q.push({ k: "boss", g: g });
    if (AK.regionComplete(st, DATA, m.region)) v.q.push({ k: "region", g: g });
    if (v.q.length > 12) v.q = v.q.slice(-12);
    C.save();
  });

  /* ---------------------------------------------------------------- daily city event with a mission */
  var EVENTS = [
    { id: "power", icon: "⚡", title: "Power cut at the Tech park", story: "The towers went dark. Solve a mission to bring the power back.", g: "it", cls: "ct-blackout-it" },
    { id: "jam", icon: "🚦", title: "Traffic jam on the main road", story: "The pods are stuck. Solve a mission to get them moving.", g: "mt", cls: "ct-jam" },
    { id: "storm", icon: "⛈️", title: "A storm over the waterfront", story: "Dark clouds roll in. Solve a mission to clear the sky.", g: "bc", cls: "ct-storm" }
  ];
  function ensureEvent() {
    var st = S(), v = AK.v8(st), ev = v.ev, t = today();
    if (ev.day !== t) {
      var n = 0; for (var i = 0; i < t.length; i++) n += t.charCodeAt(i);
      var def = EVENTS[n % EVENTS.length], p = prog(def.g), m = (p && nextIn(p)) || C.nextMissionFor(null);
      v.ev = ev = m ? { day: t, id: def.id, mid: m.id, done: 0 } : { day: t, id: "", mid: "", done: 1 };
    }
    if (ev.id && ev.mid && !ev.done && st.solved[ev.mid]) { ev.done = 1; AK.earnSeeds(st, 6); v.q.push({ k: "cleared", g: (EVENTS.filter(function (e) { return e.id === ev.id; })[0] || {}).g || "it" }); C.save(); }
    return ev;
  }
  function eventDef(ev) { return EVENTS.filter(function (e) { return e.id === ev.id; })[0] || null; }

  FX.cityClasses = function (st, phase) {
    var v = AK.v8(st), ev = ensureEvent(), def = eventDef(ev), c = [], ss = AK.streakStatus(st, new Date());
    if (v.hc) c.push("ct-hc");
    if (def && !ev.done) c.push(def.cls);
    if (ss.atRisk) c.push("ct-dim");
    var fz = (st.streak || {}).freezes || 0;
    if (v.fz >= 0 && fz < v.fz) v.ice = today(); v.fz = fz;
    if (v.ice === today()) c.push("ct-ice");
    return c.join(" ");
  };
  FX.cityStyle = function (st, phase, style) { var ss = AK.streakStatus(st, new Date()); return ss.atRisk ? style.replace(/--go:[^;]*;/, "--go:0;") : style; };

  /* ---------------------------------------------------------------- pet care */
  var WANT = { udata: "wants a nut", billi: "wants a sunny spot", pavuram: "wants some grain", chilaka: "wants to chat", kukka: "wants a walk", kothi: "wants a banana", pelika: "wants a fish", gurram: "wants a gallop", endra: "wants a beach walk", alalu: "wants to play", kaki: "wants something shiny", gopal: "wants a carrot", nakka: "wants a puzzle", nemali: "wants applause", tabelu: "wants a quiet moment", enugu: "wants a bath" };
  FX.petBubbles = function (st) {
    var v = AK.v8(st), out = {}, n = 0;
    if (v.care.day !== today()) v.care = { day: today(), done: {} };
    Object.keys(FX.CITY_LINES || {}).forEach(function (id) { if (n < 3 && AK.ownedCount(st, id) > 0 && !v.care.done[id]) { out[id] = 1; n++; } });
    return out;
  };

  /* ---------------------------------------------------------------- districts that grow with progress */
  FX.districtSvg = function (prog) {
    if (isLite()) return "";
    var P = {}, o = ""; prog.forEach(function (p) { P[p.id] = p; });
    var t1 = function (id) { return P[id] && P[id].pct >= 25; }, t2 = function (id) { return P[id] && P[id].pct >= 60; }, t3 = function (id) { return P[id] && P[id].pct >= 100; };
    if (t1("it")) o += '<rect x="154" y="214" width="24" height="54" style="fill:var(--glass)"/><rect x="159" y="220" width="5" height="6" style="fill:var(--win);opacity:var(--wo)"/><rect x="168" y="232" width="5" height="6" style="fill:var(--win);opacity:var(--wo)"/>';
    if (t2("it")) o += '<rect x="72" y="136" width="46" height="5" fill="#4a9d4d"/><circle cx="80" cy="134" r="3" fill="#6cc070"/><circle cx="100" cy="134" r="3" fill="#6cc070"/>';
    if (t3("it")) o += '<ellipse class="ct-blink" cx="95" cy="116" rx="22" ry="4.5" fill="none" stroke="#22d3ee" stroke-width="1.4"/>';
    if (t1("mk")) o += '<path d="M14 330 Q95 344 176 330" stroke="#f472b6" stroke-width="3" fill="none" stroke-dasharray="3 5"/>';
    if (t2("mk")) o += '<circle cx="40" cy="326" r="6" fill="#f472b6"/><circle cx="96" cy="322" r="6" fill="#fbbf24"/><circle cx="150" cy="326" r="6" fill="#10b981"/>';
    if (t3("mk")) o += '<path d="M14 336 Q95 350 176 336" stroke="#fbbf24" stroke-width="2" fill="none" stroke-dasharray="1 4" stroke-linecap="round"/>';
    if (t1("ca")) o += '<path d="M202 396 Q216 384 230 396z" fill="#e04b4b"/><rect x="215" y="396" width="2" height="12" fill="#6b3b22"/>';
    if (t2("ca")) o += '<rect x="262" y="394" width="6" height="8" rx="1" fill="#8a5a33"/><circle cx="265" cy="391" r="5" fill="#4a9d4d"/>';
    if (t3("ca")) o += '<path d="M192 322 Q232 334 272 322" stroke="#fde68a" stroke-width="2" fill="none" stroke-dasharray="1 5" stroke-linecap="round"/>';
    if (t1("st")) o += '<path d="M268 262 v-14 l10 4 l-10 4" fill="#ef4444"/><path d="M382 262 v-14 l10 4 l-10 4" fill="#3b82f6"/>';
    if (t2("st")) o += '<rect x="306" y="258" width="38" height="12" rx="2" fill="#1f2937"/><rect x="310" y="262" width="8" height="4" fill="#4ade80"/><rect x="322" y="262" width="8" height="4" fill="#fbbf24"/>';
    if (t3("st")) o += '<path d="M325 244 l3 6 l7 1 l-5 5 l1 7 l-6 -3 l-6 3 l1 -7 l-5 -5 l7 -1z" fill="#fbbf24"/>';
    if (t1("lk")) o += '<path class="ct-steam" d="M372 392 v-18" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path class="ct-steam" style="animation-delay:-1s" d="M368 392 q-6 -10 -12 -4 M376 392 q6 -10 12 -4" stroke="#fff" stroke-width="1.6" fill="none"/>';
    if (t2("lk")) o += '<path d="M330 392 Q372 362 414 392" stroke="#9ca3af" stroke-width="3" fill="none"/>';
    if (t3("lk")) o += '<circle cx="396" cy="404" r="3.2" fill="#f9a8d4"/><circle cx="350" cy="372" r="3.2" fill="#f9a8d4"/>';
    if (t1("bc")) o += '<circle cx="520" cy="436" r="6" fill="#ef4444"/><path d="M514 436 h12" stroke="#fff" stroke-width="2"/>';
    if (t2("bc")) o += '<path d="M570 396 Q586 376 602 396z" fill="#3b82f6"/><rect x="585" y="396" width="2" height="22" fill="#6b3b22"/>';
    if (t3("bc")) o += '<path d="M640 440 h26 v-10 h-5 v-6 h-5 v6 h-6 v-6 h-5 v6 h-5z" fill="#d6b97a"/>';
    if (t1("mt")) o += '<rect x="420" y="222" width="70" height="4" fill="#cbd5e1"/><rect x="424" y="226" width="3" height="6" fill="#cbd5e1"/><rect x="484" y="226" width="3" height="6" fill="#cbd5e1"/>';
    if (t2("mt")) o += '<circle cx="428" cy="222" r="2.4" fill="#22d3ee"/><circle cx="455" cy="222" r="2.4" fill="#22d3ee"/><circle cx="482" cy="222" r="2.4" fill="#22d3ee"/>';
    if (t3("mt")) o += '<path d="M150 225 H820" stroke="#94a3b8" stroke-width="1"/>';
    if (P.hb && !P.hb.locked && P.hb.pct >= 25) o += '<ellipse class="ct-blink" cx="564" cy="213" rx="30" ry="6.5" fill="none" stroke="#fff" stroke-width="1" opacity=".7"/>';
    return o;
  };

  /* ---------------------------------------------------------------- citizens with a skill story */
  var CIT = [
    { id: "meera", n: "Meera the baker", g: "mk", col: "#e57373", x: 90, y: 428, r: 50, d: 20, story: "She needs a SQL query to count today's orders." },
    { id: "arjun", n: "Arjun the courier", g: "mt", col: "#4fc3f7", x: 372, y: 432, r: 70, d: 16, story: "He is racing a Go program against the maglev." },
    { id: "lata", n: "Lata the gardener", g: "it", col: "#81c784", x: 150, y: 296, r: 50, d: 22, story: "She waters the tech park roof with a Python loop." },
    { id: "kabir", n: "Kabir the surfer", g: "bc", col: "#ffb74d", x: 480, y: 440, r: 60, d: 18, story: "He tracks the tides with git commits." },
    { id: "nila", n: "Nila the barista", g: "ca", col: "#ba68c8", x: 280, y: 408, r: 18, d: 12, story: "She automates the cafe orders with a shell script." },
    { id: "zoya", n: "Zoya the jogger", g: "lk", col: "#f06292", x: 332, y: 430, r: 0, d: 14, cross: 1, story: "She jogs across the zebra crossing while the pods wait. She is building a web page for the lake." }
  ];
  FX.citizensSvg = function (st, prog) {
    if (isLite()) return "";
    var P = {}, o = ""; prog.forEach(function (p) { P[p.id] = p; });
    CIT.forEach(function (c) {
      if (!P[c.g] || P[c.g].pct < 5) return;
      var fig = '<g class="ct-lg1"><rect x="-3" y="-8" width="2.6" height="8" rx="1" fill="#37474f"/></g><g class="ct-lg2"><rect x="1" y="-8" width="2.6" height="8" rx="1" fill="#37474f"/></g><rect x="-4" y="-17" width="8" height="10" rx="3" fill="' + c.col + '"/><circle cx="0" cy="-21" r="4" fill="#f1c9a5"/><path d="M-4 -23 Q0 -28 4 -23z" fill="#3b2a1a"/>';
      o += '<g class="ctcit" data-cit="' + c.id + '" transform="translate(' + c.x + "," + c.y + ')" role="button" tabindex="0" aria-label="' + esc(c.n) + '"><g class="' + (c.cross ? "ct-cross" : "ct-cwalk") + '" style="--r:' + c.r + "px;animation-duration:" + c.d + 's">' + fig + "</g></g>";
    });
    return o;
  };

  /* ---------------------------------------------------------------- skins, lake glints, steam, storm and ice extras */
  var SKIN = {
    podneon: [["#f59e0b", "#22d3ee"], ["#34d399", "#f472b6"], ["#a78bfa", "#a3e635"]],
    podgold: [["#f59e0b", "#f5c542"], ["#34d399", "#e8b730"], ["#a78bfa", "#ffd966"]]
  };
  function skinned(svg, st) {
    var sk = (st.village || {}).skin || {}, pair;
    if (SKIN[sk.pod]) SKIN[sk.pod].forEach(function (p) { svg = svg.split(p[0]).join(p[1]); });
    var taxi = { taxisun: ["#fb923c", "#fb7185"], taxiviolet: ["#a78bfa", "#c4b5fd"] }[sk.taxi];
    if (taxi) { svg = svg.split('width="26" height="1.6" fill="#22d3ee"').join('width="26" height="1.6" fill="' + taxi[0] + '"').split('width="26" height="1.6" fill="#f472b6"').join('width="26" height="1.6" fill="' + taxi[1] + '"').split('cx="12" cy="0" r="1.6" fill="#22d3ee"').join('cx="12" cy="0" r="1.6" fill="' + taxi[0] + '"').split('cx="12" cy="0" r="1.6" fill="#f472b6"').join('cx="12" cy="0" r="1.6" fill="' + taxi[1] + '"'); }
    if (sk.train === "trainpink") svg = svg.split('width="142" height="3" fill="#22d3ee"').join('width="142" height="3" fill="#ec4899"');
    return svg;
  }
  var baseSvg = FX.villageSvg;
  FX.villageSvg = function (st, phase, opts) {
    if (isLite()) return skinned(baseSvg(st, phase, opts), st);
    var svg = skinned(baseSvg(st, phase, opts), st).replace('<g id="far">', '<g id="far" class="ct-par">'), x = "", v = AK.v8(st), ev = v.ev, i;
    var hour = new Date().getHours();
    if (phase === "dusk" || phase === "dawn" || phase === "night") for (i = 0; i < 6; i++) x += '<ellipse class="ct-glint" style="animation-delay:-' + (i * .6).toFixed(1) + 's" cx="' + (340 + i * 12) + '" cy="' + (376 + (i % 3) * 8) + '" rx="' + (3 + i % 3) + '" ry=".9" fill="#fff"/>';
    if (hour < 11 && phase !== "night") for (i = 0; i < 3; i++) x += '<path class="ct-steam" style="animation-delay:-' + i * .8 + 's" d="M' + (206 + i * 10) + " 346 q-4 -6 0 -12" + '" stroke="#fff" stroke-width="2" fill="none"/>';
    if (ev && ev.id === "storm" && !ev.done) { x += '<rect width="960" height="450" x="-140" fill="#1b2a4a" opacity=".35"/>'; for (i = 0; i < 30; i++) x += '<line class="drop" x1="' + (-120 + i * 31) + '" y1="80" x2="' + (-126 + i * 31) + '" y2="98" style="animation-delay:' + (i % 9) * .11 + 's"/>'; }
    if (ev && ev.id === "jam" && !ev.done) for (i = 0; i < 3; i++) x += '<circle class="ct-blink" cx="' + (180 + i * 60) + '" cy="438" r="2.4" fill="#ef4444"/>';
    if (v.ice === today()) x += '<rect x="-140" y="434" width="596" height="16" fill="#dff6ff" opacity=".6"/><path d="M-100 440 l6 -3 l6 3 M60 444 l6 -3 l6 3 M240 440 l6 -3 l6 3" stroke="#fff" stroke-width="1.4" fill="none"/>';
    var ss = AK.streakStatus(st, new Date());
    if (ss.atRisk) x += '<rect x="-140" width="960" height="450" fill="#0b1030" opacity=".25"/>';
    return svg.replace(/<\/svg>\s*$/, (x ? '<g class="ct-extras" transform="translate(140,0)" pointer-events="none">' + x + "</g>" : "") + "</svg>");
  };

  /* ---------------------------------------------------------------- the city after the view renders */
  var timers = [];
  function clearTimers() { timers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); timers = []; }
  function layer(svg) {
    var l = svg.querySelector(".ctev");
    if (!l) { l = document.createElementNS(NS, "g"); l.setAttribute("class", "ctev"); l.setAttribute("transform", "translate(140,0)"); l.setAttribute("pointer-events", "none"); svg.appendChild(l); }
    return l;
  }
  function node(tag, attrs, parent) { var n = document.createElementNS(NS, tag); for (var k in attrs) n.setAttribute(k, attrs[k]); if (parent) parent.appendChild(n); return n; }
  function fly(n, frames, opts, done) { var a = n.animate(frames, Object.assign({ fill: "forwards" }, opts)); a.onfinish = function () { if (done) done(); }; return a; }
  function pt(id) { var g = grp(id) || GROUPS[0]; return [g.x, g.y]; }
  function banner(L, text, color, y, dur) {
    var g = node("g", {}, L), w = text.length * 8 + 26;
    node("rect", { x: -w, y: y - 11, width: w, height: 22, rx: 4, fill: color }, g); node("text", { x: -w / 2, y: y + 4, "text-anchor": "middle", fill: "#1b1b1b", "font-size": 12, "font-weight": 700 }, g).textContent = text;
    node("path", { d: "M0 " + (y - 10) + " l16 10 l-16 10z", fill: "#e5e7eb" }, g);
    fly(g, [{ transform: "translateX(-60px)" }, { transform: "translateX(1000px)" }], { duration: dur, easing: "linear" }, function () { g.remove(); });
  }
  function burst(L, x, y, col) {
    for (var i = 0; i < 14; i++) { var an = i / 14 * 6.283, c = node("circle", { cx: x, cy: y, r: 2.4, fill: col }, L); fly(c, [{ transform: "translate(0,0)", opacity: 1 }, { transform: "translate(" + Math.cos(an) * 46 + "px," + (Math.sin(an) * 46 + 14) + "px)", opacity: 0 }], { duration: 1300, easing: "ease-out" }, (function (n) { return function () { n.remove(); }; })(c)); }
  }
  function lights(L, id) {
    var p = pt(id), i;
    for (i = 0; i < 6; i++) { var r = node("rect", { x: p[0] - 14 + (i % 2) * 14, y: p[1] + 60 - Math.floor(i / 2) * 10, width: 8, height: 6, fill: "#ffe27a", opacity: 0 }, L); fly(r, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0.85 }, { opacity: 0 }], { duration: 2400, delay: i * 220 }, (function (n) { return function () { n.remove(); }; })(r)); }
  }
  function play(svg, e) {
    if (!document.body.contains(svg)) return;
    var L = layer(svg), p = pt(e.g), tr = svg.querySelector(".ct-train");
    if (e.k === "solve") {
      var out = node("g", { transform: "translate(0,440)" }, L), pod = node("g", {}, out);
      node("rect", { x: -14, y: -10, width: 28, height: 9, rx: 4.5, fill: "#fbbf24" }, pod); node("rect", { x: -6, y: -15, width: 14, height: 7, rx: 3, fill: "#bfe9f7" }, pod); node("circle", { cx: -8, cy: -1, r: 2.6, fill: "#1f2937" }, pod); node("circle", { cx: 8, cy: -1, r: 2.6, fill: "#1f2937" }, pod);
      fly(pod, [{ transform: "translateX(-130px)" }, { transform: "translateX(" + p[0] + "px)" }], { duration: 1500, easing: "ease-in-out" }, function () {
        setPiece(L, e.g, p);
        var cr = node("text", { x: p[0], y: 424, "font-size": 18, "text-anchor": "middle" }, L); cr.textContent = "🌱";
        fly(cr, [{ transform: "translateY(0)", opacity: 1 }, { transform: "translateY(" + (p[1] + 14 - 424) + "px)", opacity: 0 }], { duration: 1300, easing: "ease-out" }, function () { cr.remove(); if (FX.citySpark) FX.citySpark(svg, p[0], p[1] + 16); });
        fly(pod, [{ transform: "translateX(" + p[0] + "px)" }, { transform: "translateX(640px)" }], { duration: 1600, easing: "ease-in" }, function () { out.remove(); });
      });
      sfx("coin");
    } else if (e.k === "first") {
      banner(L, "FIRST TRY!", "#fde047", 120, 3600); sfx("star");
      var pk = svg.querySelector('.ctpet[data-pet="nemali"]'); if (pk && FX.citySpark) { var m = /translate\(([\d.]+),([\d.]+)\)/.exec(pk.getAttribute("transform") || ""); if (m) FX.citySpark(svg, Number(m[1]) + 140, Number(m[2]) - 40); }
    } else if (e.k === "fix") {
      banner(L, "BUG FIXED", "#86efac", 90, 3600);
      var d = node("g", { transform: "translate(" + (p[0] - 120) + ",50)" }, L);
      node("rect", { x: -7, y: -3, width: 14, height: 6, rx: 2, fill: "#4b5563" }, d); node("rect", { x: -5, y: 4, width: 10, height: 8, fill: "#d6a85a" }, d);
      fly(d, [{ transform: "translate(" + (p[0] - 120) + "px,50px)" }, { transform: "translate(" + p[0] + "px," + (p[1] - 20) + "px)" }], { duration: 1500, easing: "ease-in-out" }, function () { if (FX.citySpark) FX.citySpark(svg, p[0], p[1]); fly(d, [{ opacity: 1 }, { opacity: 0 }], { duration: 700 }, function () { d.remove(); }); });
      var km = svg.querySelector('.ctpet[data-pet="kothi"]'); if (km) { km.classList.add("ct-fast"); setTimeout(function () { km.classList.remove("ct-fast"); }, 3200); }
      sfx("click");
    } else if (e.k === "region" || e.k === "cleared") {
      lights(L, e.g); if (FX.citySpark) FX.citySpark(svg, p[0], p[1] + 16, "#4ade80");
      if (tr && tr.animate) tr.animate([{ transform: "translateX(-160px)" }, { transform: "translateX(330px)", offset: .45 }, { transform: "translateX(330px)", offset: .72 }, { transform: "translateX(700px)" }], { duration: 7500, easing: "linear" });
      sfx("star"); C.toast(e.k === "cleared" ? "City event cleared. +6 🌱" : "🏙 " + (grp(e.g) || {}).n + " is brighter now");
    } else if (e.k === "pick") {
      var par = node("g", {}, L);
      node("path", { d: "M-8 0 l-16 7 l14 -9z", fill: "#2563eb" }, par); node("ellipse", { cx: 0, cy: 0, rx: 11, ry: 7, fill: "#3fbf5f" }, par); node("circle", { cx: 9, cy: -5, r: 5, fill: "#3fbf5f" }, par);
      node("path", { d: "M13 -6 l7 2 l-7 3z", fill: "#ef4444" }, par); node("circle", { cx: 10, cy: -6, r: 1.2, fill: "#111" }, par); var wg = node("path", { d: "M-2 -2 q-8 -14 -16 -6 q8 2 16 6z", fill: "#22c55e" }, par);
      fly(wg, [{ transform: "rotate(0deg)" }, { transform: "rotate(-24deg)" }, { transform: "rotate(0deg)" }], { duration: 260, iterations: 9, fill: "none" });
      fly(par, [{ transform: "translate(-40px,40px)" }, { transform: "translate(" + (p[0] - 60) + "px," + (p[1] - 80) + "px)", offset: .6 }, { transform: "translate(" + p[0] + "px," + (p[1] - 28) + "px)" }], { duration: 2300, easing: "ease-in-out" }, function () {
        burst(L, p[0], p[1] - 28, "#fde047"); banner(L, "LEARNING " + String(e.l || "").toUpperCase(), "#a7f3d0", 70, 3800); lights(L, e.g);
        setTimeout(function () { fly(par, [{ opacity: 1 }, { opacity: 0 }], { duration: 800 }, function () { par.remove(); }); }, 2600);
      });
      sfx("star");
    } else if (e.k === "boss") {
      ["#fde047", "#f472b6", "#22d3ee", "#a3e635", "#fb923c"].forEach(function (c, i) { setTimeout(function () { if (document.body.contains(svg)) burst(L, 90 + ((i * 197) % 700), 40 + ((i * 53) % 90), c); }, i * 420); });
      sfx("levelup");
    }
  }
  var PIECE = { mk: ["🍎", "🍊", "🍋"], ca: ["☕", "🧾"], lk: ["⛵"], bc: ["🪵", "⚓"], it: ["💡", "⚡"], mt: ["🚄"], st: ["⚽", "🎯"], hb: ["✈️"] };
  function setPiece(L, g, p) {
    var list = PIECE[g] || []; if (calm()) return;
    list.forEach(function (ch, i) {
      var t = node("text", { x: p[0], y: p[1] + 40, "font-size": 18, "text-anchor": "middle" }, L); t.textContent = ch;
      var side = g === "lk" || g === "mt" || g === "hb", dx = side ? 130 : (i - 1) * 26;
      fly(t, side ? [{ transform: "translate(-70px,0)", opacity: 0 }, { opacity: 1, offset: .2 }, { transform: "translate(" + dx + "px,0)", opacity: 0 }] : [{ transform: "translate(0,0)", opacity: 0 }, { transform: "translate(" + dx / 2 + "px,-26px)", opacity: 1, offset: .4 }, { transform: "translate(" + dx + "px,0)", opacity: 0 }], { duration: 2000, delay: i * 250, easing: "ease-out" }, (function (n) { return function () { n.remove(); }; })(t));
    });
  }
  function playQueue(v, svg) {
    var st = S(), q = AK.v8(st).q; if (!q.length || !svg) return;
    var items = q.splice(0, q.length); C.save();
    if (calm()) { C.toast("Your city has " + items.length + " new celebration" + (items.length > 1 ? "s" : "") + "."); return; }
    items.slice(0, 5).forEach(function (e, i) { timers.push(setTimeout(function () { play(svg, e); }, 700 + i * 2400)); });
  }
  FX.cityPlay = function (k, g) { var svg = $(".vscene"); if (svg) play(svg, { k: k, g: g || "it" }); };

  /* ---------------------------------------------------------------- audio whoosh, rain, train loop */
  function whoosh() {
    if (calm() || (FX.cfg && FX.cfg("sound") !== "on")) return;
    var a = FX.audio && FX.audio(); if (!a) return;
    try {
      var len = a.sampleRate * 1.1, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0), i;
      for (i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
      var src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      src.buffer = buf; f.type = "bandpass"; f.frequency.setValueAtTime(260, a.currentTime); f.frequency.exponentialRampToValueAtTime(1400, a.currentTime + 1); g.gain.value = 0.035;
      src.connect(f); f.connect(g); g.connect(a.destination); src.start();
    } catch (e) { /* ignore */ }
  }
  function startLife(svg) {
    clearTimers(); if (calm()) return;
    var tr = $(".ct-train", svg), L = layer(svg);
    var run = function () { if (!document.body.contains(svg)) return; if (tr && tr.animate && !document.hidden) { tr.animate([{ transform: "translateX(-160px)" }, { transform: "translateX(700px)" }], { duration: 14000, easing: "linear" }); whoosh(); } };
    timers.push(setTimeout(run, 1500)); timers.push(setInterval(run, 40000));
    timers.push(setInterval(function () {
      if (!document.body.contains(svg) || document.hidden || Math.random() > 0.35 || $(".ctrain", svg)) return;
      var g = node("g", { class: "ctrain" }, L), i;
      for (i = 0; i < 28; i++) { var l = node("line", { x1: -120 + i * 31, y1: 80, x2: -126 + i * 31, y2: 98, class: "drop", style: "animation-delay:" + (i % 9) * .11 + "s" }, g); l.setAttribute("stroke", "#9ec8ff"); }
      for (i = 0; i < 4; i++) { var r = node("ellipse", { cx: 40 + i * 110, cy: 442, rx: 8, ry: 2, fill: "none", stroke: "#fff", class: "ct-rip" }, g); r.setAttribute("stroke-width", "1"); }
      timers.push(setTimeout(function () { g.remove(); }, 12000));
    }, 45000));
  }

  /* ---------------------------------------------------------------- pause off-screen, parallax, zoom */
  var vis = function () { var s = $(".ctown"); if (s) s.classList.toggle("ct-paused", document.hidden); };
  document.addEventListener("visibilitychange", vis);
  function attachScene(v, svg) {
    if (window.IntersectionObserver) { var io = new IntersectionObserver(function (en) { svg.classList.toggle("ct-paused", !en[0].isIntersecting || document.hidden); }); io.observe(svg); }
    svg.addEventListener("pointermove", function (e) { if (e.pointerType === "touch") return; var r = svg.getBoundingClientRect(); svg.style.setProperty("--px", ((e.clientX - r.left) / r.width - .5).toFixed(3)); });
    if (window.DeviceOrientationEvent && !window.__ctTilt) { window.__ctTilt = 1; window.addEventListener("deviceorientation", function (e) { var s = $(".ctown"); if (s && e.gamma != null) s.style.setProperty("--px", Math.max(-.5, Math.min(.5, e.gamma / 60)).toFixed(3)); }); }
    var z = { k: 1, x: 0, y: 0 }, pts = {}, d0 = 0, k0 = 1, moved = 0;
    function apply() {
      var w = 960 / z.k, h = 560 / z.k; z.x = Math.max(0, Math.min(960 - w, z.x)); z.y = Math.max(0, Math.min(560 - h, z.y));
      svg.setAttribute("viewBox", [z.x, z.y, w, h].join(" ")); svg.style.touchAction = z.k > 1 ? "none" : "pan-y";
    }
    function zoomBy(f, cx, cy) { var nk = Math.max(1, Math.min(2.6, z.k * f)); z.x += (cx != null ? cx : 480) / z.k - (cx != null ? cx : 480) / nk; z.y += (cy != null ? cy : 280) / z.k - (cy != null ? cy : 280) / nk; z.k = nk; apply(); }
    svg.style.touchAction = "pan-y";
    svg.addEventListener("wheel", function (e) { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); var r = svg.getBoundingClientRect(); zoomBy(e.deltaY < 0 ? 1.12 : .9, (e.clientX - r.left) / r.width * (960 / z.k) + z.x, (e.clientY - r.top) / r.height * (560 / z.k) + z.y); }, { passive: false });
    svg.addEventListener("pointerdown", function (e) { pts[e.pointerId] = [e.clientX, e.clientY]; moved = 0; var ks = Object.keys(pts); if (ks.length === 2) { d0 = Math.hypot(pts[ks[0]][0] - pts[ks[1]][0], pts[ks[0]][1] - pts[ks[1]][1]); k0 = z.k; } });
    svg.addEventListener("pointermove", function (e) {
      if (!pts[e.pointerId]) return; var ks = Object.keys(pts), r = svg.getBoundingClientRect();
      if (ks.length === 2) { var a = pts[ks[0]], b = pts[ks[1]]; pts[e.pointerId] = [e.clientX, e.clientY]; var d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d0) { var nk = Math.max(1, Math.min(2.6, k0 * d / d0)); zoomBy(nk / z.k); moved = 9; } return; }
      if (z.k > 1) { var dx = e.clientX - pts[e.pointerId][0], dy = e.clientY - pts[e.pointerId][1]; moved += Math.abs(dx) + Math.abs(dy); z.x -= dx / r.width * (960 / z.k); z.y -= dy / r.height * (560 / z.k); pts[e.pointerId] = [e.clientX, e.clientY]; apply(); }
    });
    var up = function (e) { delete pts[e.pointerId]; d0 = 0; };
    svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
    svg.addEventListener("click", function (e) { if (moved > 8) { e.stopPropagation(); e.preventDefault(); moved = 0; } }, true);
    svg.addEventListener("dblclick", function () { z = { k: 1, x: 0, y: 0 }; apply(); });
    var bar = document.createElement("div"); bar.className = "ctbar row";
    bar.innerHTML = '<button class="btn small" id="zIn" aria-label="Zoom in">＋</button><button class="btn small" id="zOut" aria-label="Zoom out">－</button><button class="btn small" id="zReset" aria-label="Reset zoom">⟲</button><button class="btn small" id="hcB" aria-pressed="' + (AK.v8(S()).hc ? "true" : "false") + '">◐ High contrast</button><span class="muted" style="font-size:.8rem">Ctrl+scroll or pinch to zoom, double-tap to reset.</span>';
    svg.parentNode.parentNode.insertAdjacentElement("afterend", bar);
    $("#zIn", bar).onclick = function () { zoomBy(1.3); }; $("#zOut", bar).onclick = function () { zoomBy(1 / 1.3); }; $("#zReset", bar).onclick = function () { z = { k: 1, x: 0, y: 0 }; apply(); };
    $("#hcB", bar).onclick = function () { var h = AK.v8(S()); h.hc = h.hc ? 0 : 1; C.save(); svg.classList.toggle("ct-hc", !!h.hc); this.setAttribute("aria-pressed", h.hc ? "true" : "false"); };
  }

  /* ---------------------------------------------------------------- panels, snippets, chapters */
  var SNIP = {
    it: 'for floor in range(3):\n    lights_on(floor)\nprint("tower lit")', mt: 'for stop := range line {\n    fmt.Println("arriving:", stop)\n}', st: 'if score > best:\n    best = score  # new record',
    mk: "SELECT name, price\nFROM stalls\nWHERE price < 50;", ca: 'for f in *.log; do\n  echo "$f"\ndone', lk: '<button onclick="boat.go()">\n  Row!\n</button>', bc: 'git switch -c new-pier\ngit commit -m "build pier"', hb: "if not token.is_valid():\n    deny_access()"
  };
  var BSNIP = {
    tower: "for floor in range(10):\n    lift.stop_at(floor)", pad: "def land(taxi):\n    taxi.lower()\n    taxi.open_doors()", charger: "while battery < 100:\n    charge(1)", cafe: 'menu = {"chai": 20, "tea": 15}\nprint(menu["chai"])',
    lamp: "if is_night():\n    lamp.on()", fountain: "for jet in jets:\n    jet.spray()", temple: "stars = sorted(sky)[:3]\nprint(stars)", field: "power = sum(panel.watts for panel in field)", garden: "for pot in pots:\n    water(pot)", market: 'price = stalls["apple"]\nprint(price)'
  };
  var CH = {
    welcome: ["Welcome to your city", "The parrot lands on your shoulder. \"This city runs on code. Every mission you solve lights a window, calls a pod or fills a ring. Tap a place to see what it teaches.\""],
    it: ["The tech park wakes", "Glass towers hum as your first Python lines run. \"Every loop you learn keeps the lights on,\" says Chilaka."],
    mt: ["The maglev glides in", "Go makes the line fast. \"Short programs, fast trains,\" Chilaka chirps from the pillar."],
    st: ["Floodlights at the arena", "Boss battles and puzzles live here. \"Play fair, think clearly,\" says Chilaka."],
    mk: ["The market opens", "SQL counts the stalls and the oranges. \"Ask the data a clear question,\" Chilaka says."],
    ca: ["Steam over the cafe", "A shell script takes the orders. \"Small commands, big mornings.\""],
    lk: ["Boats on the park lake", "Web pages float onto the water. \"Build something people can click,\" Chilaka says."],
    bc: ["The waterfront stirs", "Git keeps every pier you build. \"Commit often,\" says Chilaka."],
    hb: ["The sky port is open", "Career and security missions wait up here. \"Last stretch. You've got this.\""]
  };
  function modal(title, body, done) {
    var m = document.createElement("div"); m.className = "ctmodal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); m.setAttribute("aria-labelledby", "ctmT");
    m.innerHTML = '<div class="ctcard"><div style="font-size:2rem" aria-hidden="true">🦜</div><h3 id="ctmT">' + esc(title) + "</h3><p>" + esc(body) + '</p><button class="btn primary" id="ctmB">Continue</button></div>';
    document.body.appendChild(m); var b = $("#ctmB", m); b.focus(); sfx("chapter");
    var close = function () { m.remove(); document.removeEventListener("keydown", key); if (done) done(); }, key = function (e) { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", key); b.onclick = close;
  }
  function chapters() {
    if (navigator.webdriver && !window.AK_CHAPTERS) return;
    var st = S(), v = AK.v8(st);
    if (!v.ch.welcome) { v.ch.welcome = 1; C.save(); modal(CH.welcome[0], CH.welcome[1]); return; }
    var ps = FX.cityProgress(st), p;
    for (var i = 0; i < ps.length; i++) { p = ps[i]; if (!p.locked && p.pct >= 25 && !v.ch[p.id] && CH[p.id]) { v.ch[p.id] = 1; C.save(); modal(CH[p.id][0], CH[p.id][1]); return; } }
  }
  function openPlace(v, id) {
    var st = S(), p = prog(id), g = grp(id); if (!p) return;
    if (p.locked) { C.toast("Fog covers the sky port. Clear it with " + AK.FOG_COST + " seeds."); return; }
    var old = $("#placePanel", v); if (old) old.remove();
    var nx = nextIn(p), sd = staleDays(p), regs = p.regs.map(function (rid) { var r = C.regionById[rid], ms = AK.regionMissions(DATA, rid), d = ms.filter(function (m) { return st.solved[m.id]; }).length; return "<li>" + (AK.regionComplete(st, DATA, rid) ? "✔ " : "• ") + esc(r.title || rid) + ' <span class="muted">' + d + "/" + ms.length + "</span></li>"; }).join("");
    var el = document.createElement("div"); el.id = "placePanel"; el.className = "card";
    el.innerHTML = '<div class="row spread"><h3 style="margin:0">' + esc(p.n) + ' <span class="chip">' + p.pct + "%</span></h3><button class=\"btn small\" id=\"ppX\" aria-label=\"Close\">✕</button></div><p class=\"muted\" style=\"margin:.3rem 0\">" + esc(g.tip) + ": " + p.done + " of " + p.total + " missions.</p>" + (sd ? '<p class="muted">💤 Not practised for ' + sd + " days. Solve or review one mission to relight this place.</p>" : "") + '<ul class="ppregs">' + regs + "</ul>" + '<p class="muted" style="margin:.5rem 0 .2rem">What this place runs:</p><pre class="codepeek mono" style="white-space:pre-wrap;margin:0 0 .6rem">' + esc(SNIP[id] || "") + "</pre>" + (nx ? '<a class="btn primary" href="#/mission/' + nx.id + '">▶ Next: ' + esc(nx.title) + "</a>" : '<span class="chip gold">All unlocked missions here are done</span>') + ' <a class="btn small" href="#/map">Open the map</a>';
    var anchor = $(".ctlegend", v); if (anchor) anchor.insertAdjacentElement("afterend", el); $("#ppX", el).onclick = function () { el.remove(); };
    sfx("click"); if (el.scrollIntoView) el.scrollIntoView({ block: "nearest", behavior: calm() ? "auto" : "smooth" });
  }
  function describe(v, svg) {
    var st = S(), ps = FX.cityProgress(st), pets = Object.keys(FX.CITY_LINES || {}).filter(function (id) { return AK.ownedCount(st, id) > 0; }).map(function (id) { return AK.shopItem(id).en; });
    var d = document.createElement("p"); d.className = "sr-only"; d.id = "ctDesc";
    d.textContent = "Your city has " + ps.length + " places: " + ps.map(function (p) { return p.n + " " + (p.locked ? "covered by fog" : p.pct + " percent"); }).join(", ") + ". " + (pets.length ? "Animals living here: " + pets.join(", ") + "." : "No animals adopted yet.") + " Air taxis, drones and self-driving pods move through the city.";
    svg.parentNode.parentNode.insertAdjacentElement("beforebegin", d); svg.setAttribute("aria-describedby", "ctDesc");
  }
  function todayCard(v) {
    var st = S(), ev = ensureEvent(), def = eventDef(ev), care = FX.petBubbles(st), nc = Object.keys(care).length, ss = AK.streakStatus(st, new Date()), m = ev.mid ? C.byId[ev.mid] : null, el = document.createElement("div");
    el.className = "card ctday";
    var line = def ? '<div><b>' + def.icon + " " + esc(def.title) + "</b><div class=\"muted\">" + (ev.done ? "Cleared today. +6 🌱 earned." : esc(def.story)) + "</div></div>" + (!ev.done && m ? '<a class="btn small primary" href="#/mission/' + m.id + '">Fix it: ' + esc(m.title) + "</a>" : "") : "<div><b>🌆 A calm day in the city</b><div class=\"muted\">No event today.</div></div>";
    el.innerHTML = '<div class="row spread" style="align-items:center;gap:.6rem">' + line + "</div>" + '<div class="muted" style="font-size:.85rem;margin-top:.4rem">' + (nc ? "💬 " + nc + " animal" + (nc > 1 ? "s" : "") + " would like attention (tap the speech bubble). " : "") + (ss.atRisk ? "🌧 Your streak is at risk. Solve a mission to bring back the lights." : ss.count ? "🔥 Streak " + ss.count + " days." : "") + "</div>";
    var tgt = $("#scene", v); if (tgt) tgt.parentNode.insertAdjacentElement("beforebegin", el);
  }
  function snippetsInPlotPanel(v) {
    var p = $("#plotPanel", v); if (!p || !window.MutationObserver) return;
    var add = function () {
      if (p.hidden || $(".snip", p)) return; var m = /Plot (\d+)/.exec(p.textContent); if (!m) return;
      var id = (S().village.plots || [])[Number(m[1]) - 1]; if (id && BSNIP[id]) p.insertAdjacentHTML("beforeend", '<div class="snip"><p class="muted" style="margin:.5rem 0 .2rem">What this building runs:</p><pre class="codepeek mono" style="white-space:pre-wrap;margin:0">' + esc(BSNIP[id]) + "</pre></div>");
    };
    var ob = new MutationObserver(function () { ob.disconnect(); add(); ob.observe(p, { childList: true }); }); ob.observe(p, { childList: true }); add();
  }
  function bindThings(v, svg) {
    var st = S();
    $$(".cttag, .ctchip", v).forEach(function (g) { var go = function () { sfx("click"); openPlace(v, g.dataset.grp); }; g.onclick = go; g.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }; });
    $$(".ctpet", v).forEach(function (g) {
      var go = function () {
        var id = g.dataset.pet, it = AK.shopItem(id), cv = AK.v8(st), line = (FX.CITY_LINES || {})[id] || "Hello!", bub = FX.petBubbles(st)[id];
        if (bub) { cv.care.done[id] = 1; AK.earnSeeds(st, 1); C.save(); sfx("coin"); C.toast((it ? it.en : id) + " " + (WANT[id] || "says hello") + ". You gave it care. +1 🌱"); VIEWS.village(v); return; }
        sfx("click"); C.toast((it ? it.en : id) + ": " + line);
        var m = /translate\(([\d.]+),([\d.]+)\)/.exec(g.getAttribute("transform") || ""); if (m && FX.citySpark) FX.citySpark(svg, Number(m[1]) + 140, Number(m[2]) - 22);
      };
      g.onclick = go; g.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } };
    });
    $$(".ctcit", v).forEach(function (g) { var go = function () { var c = CIT.filter(function (x) { return x.id === g.dataset.cit; })[0], p = prog(c.g); sfx("click"); C.toast(c.n + ": " + c.story + " (" + p.n + " " + p.pct + "%)"); }; g.onclick = go; g.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }; });
    $$("[data-skin]", v).forEach(function (b) { b.onclick = function () { AK.setSkin(st, b.dataset.slot, b.dataset.skin); C.save(); sfx("click"); VIEWS.village(v); }; });
    /* mastery glow and next-step arrow */
    FX.cityProgress(st).forEach(function (p) {
      var d = staleDays(p); if (!d) return;
      var t = $('.cttag[data-grp="' + p.id + '"]', v); if (t) t.classList.add("ct-stale");
      var c = $('.ctchip[data-grp="' + p.id + '"]', v); if (c) { c.classList.add("ct-stale"); c.insertAdjacentHTML("beforeend", " 💤"); }
    });
    var nm = C.nextMissionFor(null), gid = nm ? R2G[nm.region] : null, np = gid ? prog(gid) : null;
    if (np && !np.locked) { var L = layer(svg), a = node("g", { transform: "translate(" + np.x + "," + (np.y - 24) + ")", class: "ct-arrowg" }, L); node("path", { class: "ct-arrow", d: "M-8 -9 L8 -9 L0 3z", fill: "#ffd84a", stroke: "#7a5a10", "stroke-width": 1.2 }, a); var tt = node("title", {}, a); tt.textContent = "Next step: " + (nm ? nm.title : ""); }
  }
  var baseVillage = VIEWS.village;
  VIEWS.village = function (v) {
    baseVillage(v);
    try {
      var svg = $(".vscene", v); if (!svg) return;
      $$(".ctbar, .ctday, #ctDesc", v).forEach(function (n) { n.remove(); });
      describe(v, svg); todayCard(v); attachScene(v, svg); bindThings(v, svg); snippetsInPlotPanel(v); startLife(svg);
      playQueue(v, svg); setTimeout(function () { if (document.body.contains(svg)) chapters(); }, 900);
    } catch (e) { if (window.console) console.warn("city:", e); }
  };
  FX.inkOK = (navigator.hardwareConcurrency || 8) > 4;
  window.addEventListener("hashchange", function () { if (!/^#\/village/.test(location.hash)) clearTimers(); });
})();
