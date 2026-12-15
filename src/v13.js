/* AataKode v13: the Mini Projects page (#/minis) and a Home card. The projects themselves are ordinary missions in the mini-* regions,
   so progress, XP, stars, hints and badges all work as everywhere else. Everything here is wrapped so a failure never blocks play. */
(function () {
  "use strict";
  var C = window.AK_CORE, AK = window.AK, UI = window.AK_UI;
  if (!C || !UI) return;
  var $$ = C.$$, esc = C.esc, DATA = C.DATA, VIEWS = C.VIEWS;
  var S = function () { return C.state(); };
  var Q = function (s, r) { return (r || document).querySelector(s); };

  function minis() {
    var regs = DATA.regions.filter(function (r) { return r.id.indexOf("mini-") === 0; }), st = S();
    return regs.map(function (r) {
      var ms = AK.regionMissions(DATA, r.id), done = ms.filter(function (m) { return st.solved[m.id]; }).length;
      return { r: r, ms: ms, done: done };
    });
  }
  function totals(list) {
    var t = { done: 0, all: 0 };
    list.forEach(function (x) { t.done += x.done; t.all += x.ms.length; });
    return t;
  }
  function needName(m) {
    var st = S(), need = (m.requires || []).map(function (id) { return C.byId[id]; }).filter(function (x) { return x && !st.solved[x.id]; })[0];
    return need ? need.title : "";
  }

  VIEWS.minis = function (v) {
    var st = S(), list = minis(), t = totals(list), feat = C.featIds ? C.featIds() : null;
    var cards = list.map(function (x) {
      var rows = x.ms.map(function (m) {
        var solved = !!st.solved[m.id], open = AK.isUnlocked(st, DATA, m, feat), stars = AK.starsOf ? AK.starsOf(st, m.id) : 0;
        var state = solved ? '<span class="chip gold" aria-label="built">✔ built' + (stars ? " · " + "★".repeat(Math.min(3, stars)) : "") + "</span>" : open ? '<span class="chip">open</span>' : '<span class="chip" title="Finish ' + esc(needName(m)) + ' first">🔒 ' + esc(needName(m)) + "</span>";
        return '<li style="margin:.35rem 0;display:flex;flex-wrap:wrap;gap:.3rem;align-items:center;min-width:0"><a href="#/mission/' + esc(m.id) + '"' + (open || solved ? "" : ' aria-disabled="true"') + ">" + esc(m.title) + "</a> " + state + "</li>";
      }).join("");
      var pct = Math.round(100 * x.done / Math.max(1, x.ms.length));
      return '<section class="card" style="min-width:0" data-mini="' + esc(x.r.id) + '"><b>' + esc(x.r.icon || "") + " " + esc(x.r.title.replace(/^Mini Projects:\s*/, "")) + '</b><div class="muted" style="font-size:.85rem">' + esc(x.r.blurb || "") + '</div><div class="bar" style="margin:.5rem 0"><i style="width:' + pct + '%"></i></div><div class="muted" style="font-size:.85rem">' + x.done + " of " + x.ms.length + ' built</div><ul style="list-style:none;padding:0;margin:.4rem 0 0">' + rows + "</ul></section>";
    }).join("");
    v.innerHTML = '<div class="mhead"><a class="btn small" href="#/map">← Map</a><span class="tag">MINI PROJECTS</span><h2>Small tools you could really use</h2><span class="chip gold" id="minisCount">' + t.done + " of " + t.all + " built</span></div>" +
      '<p class="muted">Each project is one short mission with hidden edge-case checks. Pick any open one, in any order. Finish 5 for the Built It badge and all of them for Master Builder. Class-based projects open after the Objects boss; the rest after the Functions bug-fix.</p>' +
      '<div class="grid g2" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))">' + cards + "</div>";
  };

  var baseHome = VIEWS.home;
  VIEWS.home = function (v, arg) {
    baseHome(v, arg);
    try {
      if (Q("#v13card", v)) Q("#v13card", v).remove();
      var t = totals(minis());
      var h = '<section class="card" id="v13card" style="margin-top:.8rem"><b>🧰 Mini Projects</b> <span class="chip">' + t.done + " of " + t.all + ' built</span><div class="muted" style="font-size:.9rem;margin:.3rem 0">Bill splitter, error budget, rate limiter, Wordle scorer, LRU cache, SQL funnel, a real merge conflict and more.</div><a class="btn small primary" href="#/minis">Open the workshop →</a></section>';
      var anchor = Q("#v12card", v) || Q("#v11card", v) || Q("#view .card", v) || v.firstElementChild;
      if (anchor && anchor.insertAdjacentHTML) anchor.insertAdjacentHTML("afterend", h); else v.insertAdjacentHTML("beforeend", h);
    } catch (e) { /* ignore */ }
  };

  window.AK_V13 = { minis: minis, totals: totals };
})();
