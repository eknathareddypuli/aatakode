/* AataKode v10.1 "app feel": install flow, theme-coloured status bar, page transitions, gestures, bottom sheets (CSS),
   update toast, offline confidence + offline pack, reminders and badge, text size, privacy card. Everything is wrapped
   so a failure never breaks play. Animations use transform and opacity only and stop under reduced motion / Lite. */
(function () {
  "use strict";
  var C = window.AK_CORE, UI = window.AK_UI;
  if (!C || !UI) return;
  var $ = C.$, $$ = C.$$, esc = C.esc, VIEWS = C.VIEWS, H = UI.hooks, root = document.documentElement;
  var S = function () { return C.state(); };
  function chain(name, fn) { var prev = H[name]; H[name] = function () { var a = arguments; try { fn.apply(null, a); } catch (e) { /* ignore */ } return prev ? prev.apply(null, a) : undefined; }; }
  function set() { var s = S().settings; return s; }
  function standalone() { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { return false; } }
  function isIOS() { return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1); }
  function calm() { var s = set(); return C.reducedMotion() || (s && s.lite) || root.classList.contains("zen") || document.body.classList.contains("zen"); }
  function sheet(html, id) {
    var old = $("#" + id); if (old) old.remove();
    var el = document.createElement("div"); el.id = id; el.className = "ak-sheet"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "AataKode");
    el.innerHTML = html; document.body.appendChild(el);
    el.querySelectorAll("[data-x]").forEach(function (b) { b.onclick = function () { el.remove(); }; });
    var f = el.querySelector("button,a"); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    return el;
  }

  /* 1. status bar colour follows the theme, text size follows the setting */
  function applyLook() {
    try {
      var m = $("#metaTheme"), bg = getComputedStyle(root).getPropertyValue("--bg").trim();
      if (m && bg) m.setAttribute("content", bg);
      var sc = (set() && set().textScale) || 100; root.style.fontSize = sc === 100 ? "" : sc + "%";
    } catch (e) { /* ignore */ }
  }
  try { new MutationObserver(applyLook).observe(root, { attributes: true, attributeFilter: ["data-theme"] }); } catch (e) { /* ignore */ }
  applyLook();

  /* 2. install */
  var deferred = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferred = e; });
  window.addEventListener("appinstalled", function () { deferred = null; set().installed = true; C.save(); var s = $("#akInstall"); if (s) s.remove(); C.toast("Installed. Find AataKode on your home screen."); });
  function canInstallHere() { return !standalone() && !set().installed; }
  function doInstall() {
    if (deferred) { var d = deferred; deferred = null; d.prompt(); return d.userChoice.catch(function () {}); }
    return null;
  }
  function installHelp() {
    if (isIOS()) return "On iPhone or iPad, open this page in Safari, tap the Share button, then “Add to Home Screen”.";
    if (deferred) return "Tap Install to add AataKode to your home screen. It then opens full screen and works offline.";
    return "In your browser menu, choose “Install app” or “Add to Home screen”. If you do not see it, open this page in Chrome, Edge or Safari.";
  }
  function offerInstall() {
    if (!canInstallHere() || set().installSnooze === "never") return;
    var t = Date.now(); if (set().installSnooze && t < +set().installSnooze) return;
    var el = sheet('<div class="ak-sheet-in"><div class="ak-grab" aria-hidden="true"></div><h3>📲 Keep AataKode on your home screen</h3><p class="muted">' + esc(installHelp()) + '</p><div class="row">' + (deferred ? '<button class="btn primary" data-ins>Install</button>' : "") + '<button class="btn" data-later>Not now</button><button class="btn" data-never>Don’t ask again</button></div></div>', "akInstall");
    var b = el.querySelector("[data-ins]"); if (b) b.onclick = function () { el.remove(); doInstall(); };
    el.querySelector("[data-later]").onclick = function () { set().installSnooze = String(t + 7 * 864e5); C.save(); el.remove(); };
    el.querySelector("[data-never]").onclick = function () { set().installSnooze = "never"; C.save(); el.remove(); };
  }
  chain("solved", function () {
    var n = Object.keys(S().solved || {}).length;
    if (n === 1 || (n === 8 && !set().installSnooze)) setTimeout(offerInstall, 2500);
  });

  /* 3. page transitions (transform + opacity), direction from a small hash history */
  var stack = [location.hash || "#/home"], first = true;
  chain("route", function () {
    var h = location.hash || "#/home", dir = "fwd";
    if (stack.length > 1 && stack[stack.length - 2] === h) { stack.pop(); dir = "back"; } else if (stack[stack.length - 1] !== h) { stack.push(h); if (stack.length > 30) stack.shift(); } else dir = "same";
    var v = $("#view"); if (!v || first || dir === "same" || calm()) { first = false; return; }
    v.classList.remove("pg-fwd", "pg-back"); void v.offsetWidth; v.classList.add(dir === "back" ? "pg-back" : "pg-fwd");
  });

  /* 4. gestures: edge swipe back, pull to refresh on Home */
  (function () {
    var x0 = 0, y0 = 0, t0 = 0, edge = false, pulling = false, ind = null;
    function atTop() { return (window.scrollY || 0) <= 0; }
    function name() { return (location.hash.replace(/^#\/?/, "") || "home").split("/")[0]; }
    document.addEventListener("touchstart", function (e) { var t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); edge = x0 < 22; pulling = name() === "home" && atTop() && !/input|textarea|select/i.test(e.target.tagName); }, { passive: true });
    document.addEventListener("touchmove", function (e) {
      if (!pulling) return; var dy = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0);
      if (dy > 12 && dy > dx && atTop()) { if (!ind) { ind = document.createElement("div"); ind.className = "ak-ptr"; ind.textContent = "↓ Pull to refresh"; document.body.appendChild(ind); } var p = Math.min(dy, 120); ind.style.transform = "translate(-50%," + (p - 40) + "px)"; ind.style.opacity = Math.min(1, p / 90); ind.textContent = p > 90 ? "↑ Release to refresh" : "↓ Pull to refresh"; }
    }, { passive: true });
    document.addEventListener("touchend", function (e) {
      var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (ind) { var go = ind.textContent.indexOf("Release") === 0; ind.remove(); ind = null; if (go && pulling) { window.dispatchEvent(new HashChangeEvent("hashchange")); C.toast("Refreshed"); } }
      if (edge && dx > 80 && Math.abs(dy) < 60 && Date.now() - t0 < 600 && stack.length > 1) history.back();
      pulling = false; edge = false;
    }, { passive: true });
  })();

  /* 5. offline confidence, update toast, offline pack */
  var hadCtl = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  try { if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("controllerchange", function () { if (hadCtl) C.toast("Updated to the latest version. It applies the next time you open the app.", 5000); hadCtl = true; }); } catch (e) { /* ignore */ }
  window.addEventListener("offline", function () { C.toast("You are offline. Lessons you have opened still work."); paintChip(); });
  window.addEventListener("online", function () { C.toast("Back online."); paintChip(); });
  function pyCached() {
    if (!window.caches) return Promise.resolve(false);
    return caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k.indexOf("aatakode-") === 0; }).map(function (k) { return caches.open(k).then(function (c) { return c.keys(); }); })); })
      .then(function (all) { return all.some(function (rs) { return rs.some(function (r) { return r.url.indexOf("/pyodide") >= 0; }); }); }).catch(function () { return false; });
  }
  var offlineState = { shell: false, py: false };
  function paintChip() {
    var f = $("#ftr"); if (!f) return;
    var c = $("#akChip"); if (!c) { c = document.createElement("p"); c.id = "akChip"; c.className = "ak-chip"; c.setAttribute("role", "status"); f.appendChild(c); }
    var on = navigator.onLine !== false;
    c.className = "ak-chip " + (offlineState.shell ? "ok" : "wait");
    c.textContent = (!on ? "📴 Offline · " : "") + (offlineState.shell ? (offlineState.py ? "● Available offline (lessons and Python)" : "● Lessons work offline. Python needs a one-time download (Profile → Offline pack).") : "Getting ready for offline use…");
  }
  function probe() {
    var sw = navigator.serviceWorker;
    if (!sw || !/^https?:$/.test(location.protocol)) { offlineState.shell = false; paintChip(); return; }
    sw.ready.then(function () { offlineState.shell = true; return pyCached(); }).then(function (p) { offlineState.py = p; paintChip(); }).catch(function () { paintChip(); });
  }
  probe(); chain("route", function () { setTimeout(paintChip, 0); });
  function downloadPack(btn, out) {
    btn.disabled = true; out.textContent = "Downloading the Python engine (about 10 MB)…";
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignore */ }
    C.ensurePy().then(function () { return pyCached(); }).then(function (p) { offlineState.py = p; paintChip(); out.textContent = p ? "Done. Python now works with no connection." : "Loaded for this session. Open the app once more online so the browser can keep a copy."; btn.disabled = false; })
      .catch(function () { out.textContent = "Could not download. Check your connection and try again. Lessons without Python still work offline."; btn.disabled = false; });
  }

  /* 6. reminders and badge */
  function dueCount() { try { return (window.AK_V10 ? window.AK_V10.dueRewrites().length : 0) + (window.AK_V14 ? window.AK_V14.dueCount() : 0); } catch (e) { return 0; } }
  function badge() { try { var n = dueCount(); if (navigator.setAppBadge) { if (n > 0) navigator.setAppBadge(n); else navigator.clearAppBadge && navigator.clearAppBadge(); } } catch (e) { /* ignore */ } }
  chain("route", badge); chain("solved", badge);
  function pushMeta() {
    try {
      var s = set(), st = S().streak || {}, m = { on: !!s.remindOn, at: s.remindAt || "18:00", streak: st.count || 0, last: st.last || "" };
      if (window.caches) caches.open("aatakode-meta").then(function (c) { return c.put("meta.json", new Response(JSON.stringify(m))); }).catch(function () {});
    } catch (e) { /* ignore */ }
  }
  chain("solved", pushMeta); chain("route", pushMeta);
  function notify(body) { try { return navigator.serviceWorker.ready.then(function (r) { return r.showNotification("AataKode", { body: body, icon: "icons/icon-192.png", badge: "icons/favicon-32.png", tag: "daily", data: { url: "./#/home" } }); }); } catch (e) { return Promise.resolve(); } }
  setInterval(function () {
    try {
      var s = set(); if (!s.remindOn || !window.Notification || Notification.permission !== "granted") return;
      var n = new Date(), k = n.toISOString().slice(0, 10), parts = String(s.remindAt || "18:00").split(":"), st = S().streak || {};
      if (s.remindSent === k || st.last === k || n.getHours() * 60 + n.getMinutes() < +parts[0] * 60 + +parts[1]) return;
      s.remindSent = k; C.save(); notify(st.count > 0 ? "Your " + st.count + "-day streak ends tonight. One small mission keeps it." : "A few minutes of code today? Your next mission is ready.");
    } catch (e) { /* ignore */ }
  }, 60000);
  function remindCard(card) {
    var s = set(), ok = window.Notification, perm = ok ? Notification.permission : "unsupported";
    var note = !ok ? "This browser does not support notifications."
      : isIOS() && !standalone() ? "On iPhone and iPad, notifications only work after you add AataKode to the Home Screen (iOS 16.4 or newer)."
      : "Reminders are sent from your own device. Browsers only wake the app in the background when they choose to, so on some phones a reminder may arrive late or only while the app is open.";
    card.innerHTML = '<h3>🔔 Daily reminder</h3><p class="muted">' + esc(note) + '</p><div class="row"><label class="row"><input type="checkbox" id="rmOn"' + (s.remindOn ? " checked" : "") + (ok ? "" : " disabled") + '> Remind me</label><label>at <input type="time" id="rmAt" value="' + esc(s.remindAt || "18:00") + '"></label><button class="btn" id="rmTest"' + (ok ? "" : " disabled") + '>Send a test</button></div><p class="muted" id="rmMsg" role="status">' + (perm === "denied" ? "Notifications are blocked for this site in your browser settings." : "") + '</p>';
    var msg = $("#rmMsg", card);
    $("#rmOn", card).onchange = function (e) {
      var on = e.target.checked;
      if (!on) { s.remindOn = false; C.save(); pushMeta(); return; }
      Notification.requestPermission().then(function (p) {
        if (p !== "granted") { e.target.checked = false; msg.textContent = "Permission was not given, so no reminders will be sent."; return; }
        s.remindOn = true; C.save(); pushMeta(); msg.textContent = "Reminder on.";
        try { navigator.serviceWorker.ready.then(function (r) { if (r.periodicSync) r.periodicSync.register("ak-daily", { minInterval: 12 * 36e5 }).catch(function () {}); }); } catch (x) { /* ignore */ }
      });
    };
    $("#rmAt", card).onchange = function (e) { s.remindAt = e.target.value || "18:00"; C.save(); pushMeta(); };
    $("#rmTest", card).onclick = function () { if (Notification.permission !== "granted") { Notification.requestPermission().then(function (p) { if (p === "granted") notify("This is how your reminder will look."); else msg.textContent = "Permission was not given."; }); } else notify("This is how your reminder will look."); };
  }

  /* 7. Profile: App card (install, offline pack, text size, reminders) */
  var baseProfile = VIEWS.profile;
  VIEWS.profile = function (v, arg) {
    baseProfile(v, arg);
    try {
      var card = document.createElement("div"); card.className = "card"; card.id = "akApp"; card.style.marginTop = "1rem";
      var s = set(), sc = s.textScale || 100;
      card.innerHTML = '<h3>📲 App</h3>' +
        '<div class="ak-app-row"><div><b>Install</b><p class="muted">' + (standalone() ? "You are using the installed app." : esc(installHelp())) + '</p></div>' + (!standalone() && deferred ? '<button class="btn primary" id="akIns">Install app</button>' : "") + '</div>' +
        '<div class="ak-app-row"><div><b>Offline pack</b><p class="muted" id="akPackMsg">Keep the Python engine on this device so everything works with no connection.</p></div><button class="btn" id="akPack">Download offline pack</button></div>' +
        '<div class="ak-app-row"><div><b>Text size</b><p class="muted" id="akSzMsg">' + sc + '%</p></div><div class="row"><button class="btn" id="akSzM" aria-label="Smaller text">A−</button><button class="btn" id="akSzP" aria-label="Larger text">A+</button><button class="btn" id="akSz0">Reset</button></div></div>' +
        '<div id="akRemind" class="ak-app-row ak-col"></div>' +
        '<p class="muted"><a href="#/privacy">Everything stays on your device</a>: read the plain privacy page.</p>';
      v.appendChild(card);
      var ib = $("#akIns", card); if (ib) ib.onclick = function () { doInstall(); };
      $("#akPack", card).onclick = function () { downloadPack(this, $("#akPackMsg", card)); };
      function size(n) { s.textScale = Math.max(85, Math.min(150, n)); C.save(); applyLook(); $("#akSzMsg", card).textContent = s.textScale + "%"; }
      $("#akSzM", card).onclick = function () { size((s.textScale || 100) - 10); };
      $("#akSzP", card).onclick = function () { size((s.textScale || 100) + 10); };
      $("#akSz0", card).onclick = function () { size(100); };
      remindCard($("#akRemind", card));
    } catch (e) { /* ignore */ }
  };

  /* 8. privacy: a plain summary above the long page */
  var basePrivacy = VIEWS.privacy;
  VIEWS.privacy = function (v, arg) {
    basePrivacy(v, arg);
    try {
      var d = document.createElement("div"); d.className = "card ak-priv"; d.innerHTML = '<h3>🔒 Everything stays on your device</h3><div class="grid g2"><div><b>Stays here</b><ul><li>Your progress, streak and settings</li><li>Your code and drafts</li><li>Your reminder time</li></ul></div><div><b>Leaves your device</b><ul><li>Nothing about you</li><li>Only the Python engine is downloaded once from a public CDN</li></ul></div></div>';
      v.insertBefore(d, v.children[1] || null);
    } catch (e) { /* ignore */ }
  };

  window.AK_V101 = { standalone: standalone, offerInstall: offerInstall, badge: badge, applyLook: applyLook, installHelp: installHelp, probe: probe };
})();
