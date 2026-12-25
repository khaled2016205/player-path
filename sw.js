var C = "pp-v22";
var ASSETS = ["./","index.html","data.js","arena.js","arena-games.js","arena-games2.js","arena-games3.js","arena-games4.js","home-merge.js","home-merge.css","arena.css","ultimate11.html","draft11.html","draft-v2.js","gamedata.js","heatzone.html","heatzone-data.js","heatzone-i18n.js","heatzone-game.js","heatzone-games.html","heatzone-games.js","shooter3d.html","shooter3d.js","brick3d.html","brick3d.js","racer3d.html","racer3d.js","games3d.html","games3d.js","bg3d.js","three.min.js","_tm/tm_data.js","_tm/squads_data.js","_tm/squads_classic.js","icon.svg","icon-192.png","icon-512.png","icon-maskable-512.png","apple-touch-icon.png","manifest.webmanifest"];
self.addEventListener("install", function (e) {
    e.waitUntil(caches.open(C).then(function (c) {
        // cache what exists; a single missing file must not break the whole install
        return Promise.all(ASSETS.map(function (u) { return c.add(u).catch(function () { }) }));
    }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== C }).map(function (x) { return caches.delete(x) })) })).then(function () { return self.clients.claim(); }) });
/* network-first for code so a deploy is picked up on the next load; cache is the offline fallback */
self.addEventListener("fetch", function (e) {
    if (e.request.method !== "GET") return;
    if (e.request.mode === "navigate") return;
    var u = new URL(e.request.url); if (u.origin !== location.origin) return;
    e.respondWith(fetch(e.request).then(function (r) {
        if (r && r.status === 200 && /\/(index\.html|.*\.(js|css|webmanifest|svg|png))$/.test(u.pathname)) {
            var copy = r.clone();
            caches.open(C).then(function (x) { x.put(e.request, copy) });
        }
        return r;
    }).catch(function () { return caches.match(e.request).then(function (hit) { return hit || caches.match("index.html") }) }));
});
