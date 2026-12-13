var C = "pp-v12";
var ASSETS = ["./", "index.html", "data.js", "arena.js", "arena-games.js", "arena-games2.js", "arena-games3.js", "arena-ui.js", "arena.css", "styles.css", "ultimate11.html", "draft11.html", "heatzone.html", "heatzone-data.js", "heatzone-i18n.js", "heatzone-game.js", "heatzone-games.html", "heatzone-games.js", "_tm/tm_data.js", "_tm/squads_data.js", "icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "manifest.webmanifest"];
self.addEventListener("install", function (e) { e.waitUntil(caches.open(C).then(function (c) { return c.addAll(ASSETS) }).catch(function () { return caches.open(C).then(function (c) { return c.addAll(["./", "index.html", "data.js"]) }) })); self.skipWaiting() });
self.addEventListener("activate", function (e) { e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== C }).map(function (x) { return caches.delete(x) })) })); self.clients.claim() });
self.addEventListener("fetch", function (e) {
    if (e.request.method !== "GET") return;
    if (e.request.mode === "navigate") return;
    var u = new URL(e.request.url); if (u.origin !== location.origin) return;
    e.respondWith(caches.match(e.request).then(function (hit) {
        var net = fetch(e.request).then(function (r) { if (r && r.status === 200) { var c = r.clone(); caches.open(C).then(function (x) { x.put(e.request, c) }) } return r }).catch(function () { return hit || caches.match("index.html") });
        return hit || net
    }))
});
