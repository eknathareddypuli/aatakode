const CACHE = "aatakode-/*@HASH@*/";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png", "icons/favicon-32.png", "fonts/atkinson-400.woff2", "fonts/atkinson-700.woff2", "fonts/opendyslexic-400.woff2", "fonts/opendyslexic-700.woff2"];
const META = "aatakode-meta";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const cdn = u.hostname === "cdn.jsdelivr.net" && u.pathname.includes("/pyodide");
  if (cdn || u.origin === location.origin) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(e.request, { ignoreSearch: true });
      if (hit && (cdn || u.pathname.indexOf("index.html") < 0 && !u.pathname.endsWith("/"))) return hit;
      try { const r = await fetch(e.request); if (r.ok || r.type === "opaque") c.put(e.request, r.clone()); return r; } catch (err) { if (hit) return hit; const f = await c.match("index.html"); if (f) return f; throw err; }
    }));
  }
});

self.addEventListener("message", (e) => { if (e.data === "skip") self.skipWaiting(); });
/* daily reminder: the page stores {at:"HH:MM",on:bool,streak:n,last:"YYYY-MM-DD"} in the meta cache; periodic sync reads it. */
async function reminder() {
  try {
    const c = await caches.open(META), r = await c.match("meta.json"); if (!r) return;
    const m = await r.json(); if (!m.on) return;
    const now = new Date(), today = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
    if (m.last === today || m.sent === today) return;
    const hh = now.getHours() * 60 + now.getMinutes(), [h, mi] = String(m.at || "18:00").split(":").map(Number);
    if (hh < h * 60 + mi) return;
    m.sent = today; await c.put("meta.json", new Response(JSON.stringify(m)));
    const risk = m.streak > 0;
    await self.registration.showNotification("AataKode", { body: risk ? "Your " + m.streak + "-day streak ends tonight. One small mission keeps it." : "A few minutes of code today? Your next mission is ready.", icon: "icons/icon-192.png", badge: "icons/favicon-32.png", tag: "daily", data: { url: "./#/home" } });
  } catch (err) { /* ignore */ }
}
self.addEventListener("periodicsync", (e) => { if (e.tag === "ak-daily") e.waitUntil(reminder()); });
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => { for (const c of cs) { if ("focus" in c) return c.focus(); } return self.clients.openWindow((e.notification.data && e.notification.data.url) || "./"); }));
});
