/* ============================================================
   GAMES3D — نسخ ثلاثية الأبعاد لألعاب الرئيسية (تعتمد على three.min.js)
   كل لعبة تُركَّب داخل عنصر مضيف <div id="g3dHost"> وترجع كائن تحكم:
     { dispose(), state() }
   الألعاب: memory3d · react3d · wheel3d · goal3d (اختار/سدد)
   ============================================================ */
(function () {
  "use strict";
  var T = window.THREE;
  if (!T) { window.GAMES3D = null; return; }
  var doc = document;
  var reduce = false;
  try { reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { }

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function glowTex() {
    var c = doc.createElement("canvas"); c.width = c.height = 64;
    var x = c.getContext("2d");
    var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.5)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  }
  function faceTex(ch) {
    var c = doc.createElement("canvas"); c.width = c.height = 128;
    var x = c.getContext("2d");
    x.fillStyle = "#0e1a26"; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = "#00e5a0"; x.lineWidth = 8; x.strokeRect(6, 6, 116, 116);
    x.font = "72px 'Segoe UI Emoji', 'Apple Color Emoji', sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
    x.fillStyle = "#fff"; x.fillText(ch || "?", 64, 70);
    var t = new T.CanvasTexture(c);
    if ("colorSpace" in t) t.colorSpace = T.SRGBColorSpace;
    return t;
  }
  function dispose(scene) {
    scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map && o.material.map.dispose) o.material.map.dispose(); o.material.dispose(); } });
  }
  function boot(host, setup) {
    if (!host) return null;
    host.innerHTML = "";
    var canvas = doc.createElement("canvas");
    canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none;border-radius:16px;";
    host.appendChild(canvas);
    var renderer;
    try { renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); }
    catch (e) { host.removeChild(canvas); return null; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setClearColor(0x000000, 0);
    if ("outputColorSpace" in renderer) renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    var scene = new T.Scene();
    scene.add(new T.HemisphereLight(0x8fd8ff, 0x0a1018, 0.9));
    var dl = new T.DirectionalLight(0xffffff, 1.5); dl.position.set(4, 8, 6); scene.add(dl);
    var pl = new T.PointLight(0x00e5a0, 60, 30, 2); pl.position.set(-5, 3, 4); scene.add(pl);
    var camera = new T.PerspectiveCamera(52, 1, 0.1, 100);
    var W = function () { return host.clientWidth || 300; }, H = function () { return host.clientHeight || 220; };
    function resize() { var w = W(), h = H(); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    resize(); window.addEventListener("resize", resize);
    var api = { renderer: renderer, scene: scene, camera: camera, canvas: canvas, pl: pl, dl: dl, resize: resize, alive: true };
    var raf = 0, last = 0, t = 0;
    var cb = setup(api) || {};
    cb.resize && cb.resize(W(), H());
    var _rs = resize; resize = function () { _rs(); cb.resize && cb.resize(W(), H()); };
    function frame(now) {
      if (!api.alive) return;
      raf = requestAnimationFrame(frame);
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016; last = now; t += dt;
      cb.update && cb.update(dt, t, now);
      renderer.render(scene, camera);
    }
    function onPointer(e) {
      if (!cb.pointer) return;
      var r = canvas.getBoundingClientRect();
      var nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
      cb.pointer(nx, ny, e);
    }
    canvas.addEventListener("pointerdown", onPointer);
    canvas.addEventListener("pointermove", function (e) { if (cb.hover) onPointer(e); });
    raf = requestAnimationFrame(frame);
    return {
      alive: true,
      makeCamera: function () { return camera; },
      resize: function () { resize(); },
      dispose: function () { api.alive = false; cancelAnimationFrame(raf); window.removeEventListener("resize", resize); dispose(scene); renderer.dispose(); if (canvas.parentNode) canvas.parentNode.removeChild(canvas); },
      state: function () { return cb.state ? cb.state() : {}; }
    };
  }

  /* ================= 1) لعبة الذاكرة ثلاثية الأبعاد ================= */
  function memory3d(host, onDone) {
    var icons = ["🍎", "⚽", "🌟", "🎈", "🐱", "🚀", "🎵", "🍀"];
    var deck = icons.concat(icons).sort(function () { return Math.random() - 0.5; });
    var cards = [], open = [], done = 0, moves = 0, locked = false;
    var ray = new T.Raycaster(), ndc = new T.Vector2();
    var g = boot(host, function (api) {
      api.camera.position.set(0, 6.2, 6.4); api.camera.lookAt(0, 0, 0);
      var backMat = new T.MeshStandardMaterial({ color: 0x16283a, roughness: 0.4, metalness: 0.5, emissive: 0x0a3a4a, emissiveIntensity: 0.6 });
      var backGlow = new T.MeshBasicMaterial({ color: 0x00e5a0 });
      var geo = new T.BoxGeometry(1.05, 0.12, 1.35);
      for (var i = 0; i < 16; i++) {
        var col = i % 4, row = Math.floor(i / 4);
        var grp = new T.Group();
        var body = new T.Mesh(geo, backMat.clone()); grp.add(body);
        var shine = new T.Mesh(new T.BoxGeometry(0.78, 0.02, 0.06), backGlow); shine.position.set(0, 0.07, 0.5); grp.add(shine);
        var front = new T.Mesh(new T.PlaneGeometry(1.0, 1.3), new T.MeshBasicMaterial({ map: faceTex(deck[i]), transparent: false }));
        front.rotation.x = -Math.PI / 2; front.position.y = 0.075; front.visible = false; grp.add(front);
        grp.position.set((col - 1.5) * 1.45, 0, (row - 1.5) * 1.7);
        grp.rotation.x = 0.12;
        grp.userData = { i: i, ic: deck[i], front: front, body: body, shine: shine, flip: 0, target: 0, isOpen: false, isDone: false };
        api.scene.add(grp);
        cards.push(grp);
      }
      return {
        update: function (dt) {
          for (var k = 0; k < cards.length; k++) {
            var c = cards[k], u = c.userData;
            if (u.flip !== u.target) {
              u.flip = lerp(u.flip, u.target, Math.min(1, dt * 10));
              c.rotation.y = u.flip * Math.PI;
              u.front.visible = u.flip > 0.5;
              u.shine.visible = u.flip < 0.5;
              if (u.isDone) c.position.y = lerp(c.position.y, 0.25 + u.flip * 0.1, Math.min(1, dt * 8));
            }
            if (u.isDone) c.position.y = 0.22 + Math.sin(performance.now() * 0.003 + u.i) * 0.04;
          }
        },
        pointer: function (nx, ny, e) {
          if (locked) return;
          ndc.set(nx, ny); ray.setFromCamera(ndc, api.camera);
          var hits = ray.intersectObjects(cards, true);
          if (!hits.length) return;
          var grp = hits[0].object; while (grp.parent && cards.indexOf(grp) < 0) grp = grp.parent;
          pick(grp);
        },
        state: function () { return { moves: moves, done: done, open: open.length }; }
      };
    });
    if (!g) return null;
    function pick(c) {
      var u = c.userData;
      if (!u || u.isOpen || u.isDone || open.length >= 2) return;
      u.isOpen = true; u.target = 1; open.push(c);
      if (open.length === 2) {
        moves++;
        var a = open[0], b = open[1];
        if (a.userData.ic === b.userData.ic) {
          setTimeout(function () {
            a.userData.isDone = b.userData.isDone = true; done++; open = [];
            if (onDone) onDone({ moves: moves, pairs: done, total: 8, won: done === 8 });
            if (done === 8 && window.toast) toast("أحسنت! أكملتها في " + moves + " محاولة");
          }, 260);
        } else {
          locked = true;
          setTimeout(function () {
            a.userData.isOpen = b.userData.isOpen = false; a.userData.target = b.userData.target = 0; open = []; locked = false;
          }, 750);
        }
      }
    }
    g.restart = function () { g.dispose(); return memory3d(host, onDone); };
    return g;
  }

  /* ================= 2) سرعة البديهة ثلاثية الأبعاد ================= */
  function react3d(host, onResult) {
    var areaMat, light, state = "idle", t0 = 0, timer = 0, best = null, n = 0;
    var ring, ringMat;
    var g = boot(host, function (api) {
      api.camera.position.set(0, 3.4, 6.6); api.camera.lookAt(0, 0.4, 0);
      areaMat = new T.MeshStandardMaterial({ color: 0x10202c, roughness: 0.4, metalness: 0.5, emissive: 0x0a1a20, emissiveIntensity: 0.4 });
      var disc = new T.Mesh(new T.CylinderGeometry(2.6, 2.8, 0.25, 48), areaMat); disc.position.y = 0; api.scene.add(disc);
      ringMat = new T.MeshBasicMaterial({ color: 0x4c8dff });
      ring = new T.Mesh(new T.TorusGeometry(2.75, 0.07, 10, 72), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.14; api.scene.add(ring);
      light = new T.PointLight(0x4c8dff, 40, 18, 2); light.position.set(0, 1.6, 0); api.scene.add(light);
      var pillar = new T.Mesh(new T.CylinderGeometry(0.24, 0.34, 1.6, 18), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.4, emissive: 0x4c8dff, emissiveIntensity: 1.1 }));
      pillar.position.set(0, 1.05, 0); api.scene.add(pillar);
      var halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0x4c8dff, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false }));
      halo.scale.set(5, 5, 1); halo.position.set(0, 1.1, 0); api.scene.add(halo);
      api.halo = halo;
      return {
        update: function (dt, t) {
          var pulse = 0.5 + 0.5 * Math.sin(t * 4);
          if (state === "wait") { ringMat.color.setHex(0xff5470); areaMat.emissive.setHex(0x3a0a12); light.color.setHex(0xff5470); halo.material.color.setHex(0xff5470); }
          else if (state === "go") { ringMat.color.setHex(0x00e5a0); areaMat.emissive.setHex(0x00a878); areaMat.emissiveIntensity = 0.6 + pulse * 0.8; light.color.setHex(0x00e5a0); halo.material.color.setHex(0x00e5a0); }
          else { ringMat.color.setHex(0x4c8dff); areaMat.emissive.setHex(0x0a1a20); light.color.setHex(0x4c8dff); halo.material.color.setHex(0x4c8dff); }
          ring.rotation.z += dt * (state === "go" ? 2.4 : 0.4);
          halo.material.opacity = 0.35 + (state === "go" ? pulse * 0.4 : 0);
        },
        pointer: function () {
          if (state === "idle") arm();
          else if (state === "wait") { clearTimeout(timer); state = "idle"; if (onResult) onResult({ early: true }); }
          else if (state === "go") {
            var ms = Math.round(performance.now() - t0); n++;
            if (best === null || ms < best) best = ms;
            state = "idle";
            if (onResult) onResult({ ms: ms, best: best, n: n });
          }
        },
        state: function () { return { state: state, best: best, n: n }; }
      };
    });
    if (!g) return null;
    function arm() {
      state = "wait";
      timer = setTimeout(function () { state = "go"; t0 = performance.now(); if (onResult) onResult({ go: true }); }, 900 + Math.random() * 2200);
    }
    g.disp = function () { clearTimeout(timer); };
    return g;
  }

  /* ================= 3) عجلة التحديات ثلاثية الأبعاد ================= */
  function wheel3d(host, items, onPick) {
    var cols = [0x00a86b, 0x2f9e5f, 0x4cc27a, 0x8a6a00, 0xc9a227, 0x2f6fb0, 0xb3261e, 0x7a4fbf, 0x00bcd4, 0xff7043];
    var spinning = false, rot = 0, targetRot = 0, n = items.length;
    var g = boot(host, function (api) {
      api.camera.position.set(0, 5.2, 7.4); api.camera.lookAt(0, 0.4, 0);
      var wheel = new T.Group(); wheel.rotation.x = Math.PI / 2; wheel.position.y = 0.4; api.scene.add(wheel);
      var seg = Math.PI * 2 / n;
      for (var i = 0; i < n; i++) {
        var shape = new T.Shape();
        shape.moveTo(0, 0); shape.absarc(0, 0, 2.6, i * seg, (i + 1) * seg, false); shape.lineTo(0, 0);
        var geo = new T.ExtrudeGeometry(shape, { depth: 0.22, bevelEnabled: false });
        var mat = new T.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.4, metalness: 0.4, emissive: cols[i % cols.length], emissiveIntensity: 0.28 });
        var m = new T.Mesh(geo, mat); wheel.add(m);
      }
      // الحافة والمركز
      var rim = new T.Mesh(new T.TorusGeometry(2.64, 0.1, 12, 72), new T.MeshBasicMaterial({ color: 0xffc94d })); wheel.add(rim);
      var hub = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.5, 24), new T.MeshStandardMaterial({ color: 0xf2fff9, roughness: 0.3, metalness: 0.5, emissive: 0x00e5a0, emissiveIntensity: 0.6 })); hub.position.z = 0.12; wheel.add(hub);
      // المؤشر (مثلث كهرماني فوق العجلة)
      var tri = new T.Mesh(new T.ConeGeometry(0.26, 0.6, 3), new T.MeshBasicMaterial({ color: 0xffc94d }));
      tri.position.set(0, 3.05, 0); tri.rotation.z = Math.PI; api.scene.add(tri);
      // قاعدة
      var base = new T.Mesh(new T.CylinderGeometry(0.5, 0.9, 0.5, 24), new T.MeshStandardMaterial({ color: 0x16283a, roughness: 0.5, metalness: 0.5, emissive: 0x0a3a4a, emissiveIntensity: 0.5 })); base.position.y = -0.3; api.scene.add(base);
      api.wheel = wheel;
      return {
        update: function (dt) {
          if (spinning) {
            rot = lerp(rot, targetRot, Math.min(1, dt * 2.6));
            wheel.rotation.z = rot; // دوران حول محور العجلة (بعد إمالتها x=PI/2)
            if (Math.abs(targetRot - rot) < 0.002) {
              rot = targetRot; spinning = false;
              var a = ((rot % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
              // المؤشر عند الزاوية +Y في مستوى العجلة المحوَّل: نحدد القطاع بعكس اتجاه الدوران
              var idx = Math.floor(((a - Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) / seg);
              var picked = (n - idx) % n;
              if (onPick) onPick(picked, items[picked]);
            }
          }
          wheel.rotation.y = Math.sin(performance.now() * 0.001) * 0.04;
        },
        state: function () { return { spinning: spinning, n: n }; }
      };
    });
    if (!g) return null;
    g.spin = function () {
      if (spinning) return;
      spinning = true;
      targetRot = rot + Math.PI * 2 * 4 + Math.random() * Math.PI * 2;
    };
    return g;
  }

  /* ================= 4) فرصة الهدف ثلاثية الأبعاد (لعبة رمية سريعة) ================= */
  function goal3d(host, onScore) {
    var ball, ballMat, vel = new T.Vector3(), shots = 0, goals = 0, t0 = 0, flying = false, keeper, keeperMat;
    var g = boot(host, function (api) {
      api.camera.position.set(0, 2.6, 8.2); api.camera.lookAt(0, 1.0, 0);
      // الملعب
      var pitch = new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshStandardMaterial({ color: 0x0c2a1a, roughness: 0.9, metalness: 0.1, emissive: 0x05200f, emissiveIntensity: 0.5 }));
      pitch.rotation.x = -Math.PI / 2; api.scene.add(pitch);
      for (var i = -3; i <= 3; i++) { var ln = new T.Mesh(new T.PlaneGeometry(0.08, 10), new T.MeshBasicMaterial({ color: 0x00e5a0, transparent: true, opacity: 0.5 })); ln.rotation.x = -Math.PI / 2; ln.position.set(i * 2.2, 0.01, 0); api.scene.add(ln); }
      // المرمى
      var postMat = new T.MeshBasicMaterial({ color: 0xffffff });
      var pL = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 2.6, 12), postMat); pL.position.set(-2.2, 1.3, -6); api.scene.add(pL);
      var pR = pL.clone(); pR.position.x = 2.2; api.scene.add(pR);
      var bar = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 4.4, 12), postMat); bar.rotation.z = Math.PI / 2; bar.position.set(0, 2.6, -6); api.scene.add(bar);
      // الشباك (شبكة)
      var netMat = new T.MeshBasicMaterial({ color: 0x00e5a0, transparent: true, opacity: 0.25, wireframe: true });
      var net = new T.Mesh(new T.BoxGeometry(4.4, 2.6, 1.4), netMat); net.position.set(0, 1.3, -6.7); api.scene.add(net);
      // الحارس
      keeperMat = new T.MeshStandardMaterial({ color: 0xffc94d, roughness: 0.4, metalness: 0.3, emissive: 0xffc94d, emissiveIntensity: 0.35 });
      keeper = new T.Mesh(new T.BoxGeometry(0.9, 1.7, 0.4), keeperMat); keeper.position.set(0, 0.9, -5.6); api.scene.add(keeper);
      var kh = new T.Mesh(new T.SphereGeometry(0.3, 16, 12), keeperMat); kh.position.set(0, 1.95, -5.6); api.scene.add(kh); keeper.userData.head = kh;
      // الكرة
      ballMat = new T.MeshStandardMaterial({ color: 0xf2fff9, roughness: 0.3, metalness: 0.1, emissive: 0x2a5a4a, emissiveIntensity: 0.6, flatShading: true });
      ball = new T.Mesh(new T.IcosahedronGeometry(0.42, 1), ballMat); ball.position.set(0, 0.42, 5.2); api.scene.add(ball);
      var halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0x00e5a0, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false }));
      halo.scale.set(2.2, 2.2, 1); ball.add(halo);
      var gx = 0, gy = 1.2;
      return {
        update: function (dt, t) {
          // حركة الحارس
          gx = Math.sin(t * 1.7) * 1.5;
          keeper.position.x = gx; keeper.userData.head.position.x = gx;
          if (flying) {
            vel.y -= 9.5 * dt;
            ball.position.addScaledVector(vel, dt);
            ball.rotation.x += dt * 10; ball.rotation.z += dt * 7;
            if (ball.position.z <= -5.4) {
              var dx = Math.abs(ball.position.x - gx), gy2 = ball.position.y;
              var saved = dx < 0.75 && gy2 < 2.1;
              var scored = !saved && ball.position.y < 2.6 && Math.abs(ball.position.x) < 2.2;
              flying = false;
              if (scored) goals++;
              shots++;
              if (onScore) onScore({ scored: scored, saved: saved, goals: goals, shots: shots });
              if (window.toast) toast(scored ? "⚽ هدف! (" + goals + "/" + shots + ")" : (saved ? "🧤 أنقذها الحارس!" : "❌ خارج المرمى"));
              respawn();
            } else if (ball.position.y < 0.42 && ball.position.z < 5.0) {
              // ترتد عن الأرض
              ball.position.y = 0.42; vel.y = Math.abs(vel.y) * 0.45; vel.x *= 0.8; vel.z *= 0.8;
            }
          } else { ball.position.y = 0.42 + Math.sin(t * 2.5) * 0.05; }
        },
        pointer: function (nx) {
          if (flying) return;
          // تسديد نحو النقطة التي ضغط عليها اللاعب
          flying = true;
          var tx = clamp(nx * 3.2, -3, 3);
          vel.set((tx - ball.position.x) * 1.3, 4.6 + Math.random() * 2.6, -11.5);
        },
        state: function () { return { goals: goals, shots: shots, flying: flying }; }
      };
    });
    if (!g) return null;
    function respawn() {
      setTimeout(function () {
        if (!g.alive) return;
        ball.position.set(0, 0.42, 5.2); vel.set(0, 0, 0); flying = false;
      }, 650);
    }
    return g;
  }

  window.GAMES3D = { memory3d: memory3d, react3d: react3d, wheel3d: wheel3d, goal3d: goal3d, boot: boot };
})();
