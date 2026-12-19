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
      scene: scene,
      camera: camera,
      renderer: renderer,
      canvas: canvas,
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

  /* ================= 5) ركلات الجزاء 3D ================= */
  function penalty3d(host, onResult) {
    var shots = 0, goals = 0, best = 0, flying = false, done = false;
    var ball, vel = new T.Vector3(), keeper, kMat, tGoal;
    var g = boot(host, function (api) {
      api.camera.position.set(0, 3.4, 9.2); api.camera.lookAt(0, 1.2, -4);
      var grass = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: 0x0c2a1a, roughness: 0.9, metalness: 0.1, emissive: 0x05200f, emissiveIntensity: 0.5 }));
      grass.rotation.x = -Math.PI / 2; api.scene.add(grass);
      var spot = new T.Mesh(new T.CircleGeometry(0.32, 24), new T.MeshBasicMaterial({ color: 0xe8f5f1 })); spot.rotation.x = -Math.PI / 2; spot.position.set(0, 0.02, 4.4); api.scene.add(spot);
      var line = new T.Mesh(new T.PlaneGeometry(9, 0.08), new T.MeshBasicMaterial({ color: 0x00e5a0 })); line.rotation.x = -Math.PI / 2; line.position.set(0, 0.015, -4.2); api.scene.add(line);
      // المرمى
      var white = new T.MeshBasicMaterial({ color: 0xffffff });
      var pL = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 2.8, 12), white); pL.position.set(-2.6, 1.4, -6); api.scene.add(pL);
      var pR = pL.clone(); pR.position.x = 2.6; api.scene.add(pR);
      var bar = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 5.2, 12), white); bar.rotation.z = Math.PI / 2; bar.position.set(0, 2.8, -6); api.scene.add(bar);
      var net = new T.Mesh(new T.BoxGeometry(5.2, 2.8, 1.6), new T.MeshBasicMaterial({ color: 0x00e5a0, transparent: true, opacity: 0.22, wireframe: true })); net.position.set(0, 1.4, -6.8); api.scene.add(net);
      // الحارس
      kMat = new T.MeshStandardMaterial({ color: 0xffc94d, roughness: 0.4, metalness: 0.3, emissive: 0xffc94d, emissiveIntensity: 0.4 });
      keeper = new T.Group();
      var kb = new T.Mesh(new T.BoxGeometry(1.0, 1.8, 0.45), kMat); kb.position.y = 0.9; keeper.add(kb);
      var kh = new T.Mesh(new T.SphereGeometry(0.3, 16, 12), kMat); kh.position.y = 2.0; keeper.add(kh);
      keeper.position.set(0, 0, -5.6); api.scene.add(keeper);
      // الكرة
      ball = new T.Mesh(new T.IcosahedronGeometry(0.42, 1), new T.MeshStandardMaterial({ color: 0xf2fff9, roughness: 0.3, metalness: 0.1, emissive: 0x2a5a4a, emissiveIntensity: 0.6, flatShading: true }));
      ball.position.set(0, 0.42, 4.4); api.scene.add(ball);
      var halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0x00e5a0, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false })); halo.scale.set(2.2, 2.2, 1); ball.add(halo);
      var gx = 0;
      return {
        update: function (dt, t) {
          gx = Math.sin(t * 2.1) * 1.8; keeper.position.x = gx; kMat.emissiveIntensity = 0.4 + 0.2 * Math.sin(t * 6);
          if (flying) {
            vel.y -= 9.8 * dt; ball.position.addScaledVector(vel, dt); ball.rotation.x += dt * 11; ball.rotation.z += dt * 7;
            if (ball.position.z <= -5.3) {
              var saved = Math.abs(ball.position.x - gx) < 0.8 && ball.position.y < 2.2;
              var scored = !saved && ball.position.y < 2.8 && Math.abs(ball.position.x) < 2.6;
              flying = false; shots++; if (scored) goals++;
              if (goals > best) best = goals;
              if (onResult) onResult({ scored: scored, saved: saved, goals: goals, shots: shots, best: best });
              if (done) return;
              setTimeout(function () { if (!g.alive) return; ball.position.set(0, 0.42, 4.4); vel.set(0, 0, 0); flying = false; }, 700);
            } else if (ball.position.y < 0.42 && ball.position.z < 4.2) { ball.position.y = 0.42; vel.y = Math.abs(vel.y) * 0.4; vel.x *= 0.8; vel.z *= 0.8; }
          } else if (!flying && ball.position.z > 3) ball.position.y = 0.42 + Math.sin(t * 2.5) * 0.05;
        },
        pointer: function (nx, ny) {
          if (flying || done) return;
          flying = true;
          var tx = clamp(nx * 3.4, -3.2, 3.2), ty = clamp(ny * 2.2 + 1.4, 0.5, 3.2);
          var z = 4.4 - (-5.3); // 9.7
          var tt = z / 13;
          vel.set((tx - ball.position.x) / tt, (ty - 0.42) / tt + 0.5 * 9.8 * tt, -13);
        },
        state: function () { return { goals: goals, shots: shots, flying: flying, best: best }; }
      };
    });
    if (!g) return null;
    g.end = function () { done = true; };
    return g;
  }

  /* ================= 6) ضرب الخلد 3D ================= */
  function whack3d(host, onResult) {
    var moles = [], score = 0, timeLeft = 45, running = false, t0 = 0, raf = null;
    var ray = new T.Raycaster(), ndc = new T.Vector2();
    var holeMat = new T.MeshStandardMaterial({ color: 0x1b2a22, roughness: 0.8, metalness: 0.1 });
    var g = boot(host, function (api) {
      api.camera.position.set(0, 6.8, 8.4); api.camera.lookAt(0, 0.4, 0);
      var grass = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: 0x0c2a1a, roughness: 0.95, metalness: 0.1, emissive: 0x05200f, emissiveIntensity: 0.45 }));
      grass.rotation.x = -Math.PI / 2; api.scene.add(grass);
      var holeGeo = new T.CylinderGeometry(0.62, 0.66, 0.2, 28);
      var headMat = new T.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.5, metalness: 0.2, emissive: 0x3a2408, emissiveIntensity: 0.5 });
      var hatMat = new T.MeshStandardMaterial({ color: 0xffc94d, roughness: 0.35, metalness: 0.4, emissive: 0xffc94d, emissiveIntensity: 0.5 });
      for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
        var x = (c - 1) * 2.2, z = (r - 1) * 2.2;
        var hole = new T.Mesh(holeGeo, holeMat); hole.position.set(x, 0.1, z); api.scene.add(hole);
        var grp = new T.Group();
        var head = new T.Mesh(new T.SphereGeometry(0.52, 20, 16), headMat); head.position.y = 0.5; grp.add(head);
        var hat = new T.Mesh(new T.ConeGeometry(0.42, 0.45, 18), hatMat); hat.position.y = 1.02; grp.add(hat);
        grp.position.set(x, -1.2, z); grp.visible = true; // مخفي تحت العشب، يظهر عند رفع target
        grp.userData = { r: r, c: c, y: -1.2, target: -1.2, up: 0, alive: false, hit: 0, timer: 0 };
        api.scene.add(grp);
        moles.push(grp);
      }
      return {
        update: function (dt) {
          if (!running) return;
          var el = (performance.now() - t0) / 1000;
          timeLeft = Math.max(0, 45 - el);
          if (timeLeft <= 0) { running = false; if (onResult) onResult({ end: true, score: score }); return; }
          for (var k = 0; k < moles.length; k++) {
            var m = moles[k], u = m.userData;
            u.y += (u.target - u.y) * Math.min(1, dt * 12);
            m.position.y = u.y;
            if (u.alive) {
              u.timer -= dt;
              if (u.timer <= 0) { u.alive = false; u.target = -1.2; u.up = 0; }
            } else if (u.up < 2.2) {
              u.up += dt;
              if (u.up > 0.25 && Math.random() < 0.03) { u.alive = true; u.target = 0.05; u.timer = 1.2 + Math.random() * 0.9; }
            }
            if (u.hit > 0) { var ph = u.hit; u.hit -= dt; m.rotation.z = Math.max(0, ph) * 3; if (u.hit <= 0) { u.hit = 0; m.rotation.z = 0; } }
          }
        },
        pointer: function (nx, ny) {
          if (!running) return;
          ndc.set(nx, ny); ray.setFromCamera(ndc, api.camera);
          var hits = ray.intersectObjects(moles, true);
          if (!hits.length) return;
          var grp = hits[0].object; while (grp.parent && moles.indexOf(grp) < 0) grp = grp.parent;
          var u = grp.userData;
          if (u.alive) { u.alive = false; u.target = -1.2; u.up = 0; u.hit = 0.25; score++; addPop(hits[0].point); if (onResult) onResult({ score: score, left: timeLeft }); }
        },
        state: function () { return { score: score, left: Math.ceil(timeLeft), running: running }; }
      };
    });
    if (!g) return null;
    var pops = [];
    function addPop(p) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0xffc94d, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
      s.position.copy(p); s.scale.setScalar(0.6);
      g.scene.add(s); pops.push({ s: s, t: 0 });
      setTimeout(function () { if (s.parent) s.parent.remove(s); }, 350);
    }
    g.start = function () { score = 0; timeLeft = 45; running = true; t0 = performance.now(); };
    g.start();
    g.moles = function () { return moles.map(function (m) { return { x: +m.position.x.toFixed(2), y: +m.position.y.toFixed(2), z: +m.position.z.toFixed(2), alive: m.userData.alive }; }); };
    return g;
  }

  /* ================= 7) صائد النجم 3D (انقر النجوم الذهبية وتجنب القنابل) ================= */
  function star3d(host, onResult) {
    var stars = [], score = 0, lives = 3, time = 30, running = false, t0 = 0, best = 0;
    var ray = new T.Raycaster(), ndc = new T.Vector2();
    var g = boot(host, function (api) {
      api.camera.position.set(0, 0.5, 10); api.camera.lookAt(0, 0, 0);
      var starMat = new T.MeshStandardMaterial({ color: 0xffc94d, roughness: 0.3, metalness: 0.5, emissive: 0xffc94d, emissiveIntensity: 0.9 });
      var bombMat = new T.MeshStandardMaterial({ color: 0xff5470, roughness: 0.4, metalness: 0.4, emissive: 0xff5470, emissiveIntensity: 0.8 });
      var spawnT = 0;
      return {
        update: function (dt, t) {
          if (!running) return;
          time -= dt; if (time <= 0) { running = false; if (onResult) onResult({ end: true, score: score, best: best }); return; }
          spawnT -= dt;
          if (spawnT <= 0) {
            spawnT = Math.max(0.35, 0.85 - (30 - time) * 0.012);
            var bomb = Math.random() < 0.3;
            var mesh = new T.Mesh(bomb ? new T.IcosahedronGeometry(0.5, 1) : new T.OctahedronGeometry(0.5, 0), bomb ? bombMat.clone() : starMat.clone());
            mesh.position.set((Math.random() - 0.5) * 7.5, 3.6, 0);
            mesh.userData = { bomb: bomb, life: 6, sp: 1.4 + Math.random() * 1.4, ph: Math.random() * 6 };
            api.scene.add(mesh); stars.push(mesh);
          }
          for (var i = stars.length - 1; i >= 0; i--) {
            var s = stars[i], u = s.userData;
            s.position.y -= u.sp * dt; s.rotation.y += dt * 2; s.rotation.x += dt * 1.3; u.life -= dt;
            var scale = 1 + 0.08 * Math.sin(t * 6 + u.ph); s.scale.setScalar(scale);
            if (u.life <= 0 || s.position.y < -3.2) { api.scene.remove(s); stars.splice(i, 1); }
          }
        },
        pointer: function (nx, ny) {
          if (!running) return;
          ndc.set(nx, ny); ray.setFromCamera(ndc, api.camera);
          var hits = ray.intersectObjects(stars, false);
          if (!hits.length) return;
          var m = hits[0].object, u = m.userData;
          api.scene.remove(m); stars.splice(stars.indexOf(m), 1);
          if (u.bomb) { lives--; if (lives <= 0) { running = false; if (onResult) onResult({ end: true, score: score, best: best, lost: true }); } }
          else score++;
          if (onResult) onResult({ hit: true, score: score, lives: lives, time: time });
        },
        state: function () { return { score: score, lives: lives, time: Math.ceil(time), running: running, best: best }; }
      };
    });
    if (!g) return null;
    g.start = function () { score = 0; lives = 3; time = 30; running = true; for (var i = stars.length - 1; i >= 0; i--) g.scene.remove(stars[i]); stars.length = 0; };
    g.start();
    g.stars = function () { return stars.map(function (s) { return { x: +s.position.x.toFixed(2), y: +s.position.y.toFixed(2), bomb: s.userData.bomb }; }); };
    return g;
  }

  /* ================= 8) حارس الملعب 3D (أوقف الكرات بـ«المنصة») ================= */
  function bounce3d(host, onResult) {
    var paddle, ball, vel = new T.Vector3(), score = 0, lives = 3, best = 0, dead = false;
    var targetX = 0, px = 0, running = false, t0 = 0;
    var g = boot(host, function (api) {
      api.camera.position.set(0, 1.6, 8.6); api.camera.lookAt(0, 1.4, 0);
      var grass = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshStandardMaterial({ color: 0x0c2a1a, roughness: 0.95, metalness: 0.1, emissive: 0x05200f, emissiveIntensity: 0.45 })); grass.rotation.x = -Math.PI / 2; grass.position.y = -1.6; api.scene.add(grass);
      // الجدار الخلفي
      var wall = new T.Mesh(new T.BoxGeometry(10.6, 6, 0.5), new T.MeshStandardMaterial({ color: 0x16283a, roughness: 0.6, metalness: 0.3, emissive: 0x0a3a4a, emissiveIntensity: 0.5 })); wall.position.set(0, 1.4, -3.6); api.scene.add(wall);
      // الطوب الملون
      var cols = [0x00e5a0, 0x4c8dff, 0xffc94d, 0xff5470];
      for (var i = 0; i < 12; i++) {
        var b = new T.Mesh(new T.BoxGeometry(1.4, 0.5, 0.5), new T.MeshStandardMaterial({ color: cols[i % 4], roughness: 0.35, metalness: 0.5, emissive: cols[i % 4], emissiveIntensity: 0.65 }));
        b.position.set((i % 4 - 1.5) * 1.6, 3.9 - Math.floor(i / 4) * 0.7, -3.0); api.scene.add(b);
      }
      // المنصة (اللوح) — في مستوى اللعب نفسه z=3.4
      var pm = new T.MeshStandardMaterial({ color: 0x0f3a33, roughness: 0.4, metalness: 0.6, emissive: 0x00e5a0, emissiveIntensity: 0.6 });
      paddle = new T.Mesh(new T.BoxGeometry(2.6, 0.35, 0.7), pm); paddle.position.set(0, -0.4, 3.4); api.scene.add(paddle);
      var glow = new T.Mesh(new T.BoxGeometry(2.2, 0.08, 0.74), new T.MeshBasicMaterial({ color: 0x00e5a0 })); glow.position.set(0, 0.2, 0); paddle.add(glow);
      // الكرة — تتحرك في المستوى x/y عند z=3.4 (واجهة اللاعب) مثل بونغ
      var BZ = 3.4;
      ball = new T.Mesh(new T.SphereGeometry(0.32, 20, 14), new T.MeshStandardMaterial({ color: 0xf2fff9, roughness: 0.25, metalness: 0.2, emissive: 0x33cfa8, emissiveIntensity: 0.8 })); api.scene.add(ball);
      var halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0x00e5a0, transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false })); halo.scale.set(1.8, 1.8, 1); ball.add(halo);
      function resetBall() { ball.position.set(px, -0.25, BZ); vel.set((Math.random() - 0.5) * 6, 5.2, 0); }
      resetBall();
      return {
        update: function (dt, t) {
          if (!running) return;
          px += (targetX - px) * Math.min(1, dt * 14); paddle.position.x = px;
          ball.position.x += vel.x * dt; ball.position.y += vel.y * dt; ball.position.z = BZ;
          ball.rotation.x += dt * 6;
          if (ball.position.x < -4.6) { ball.position.x = -4.6; vel.x = Math.abs(vel.x); }
          if (ball.position.x > 4.6) { ball.position.x = 4.6; vel.x = -Math.abs(vel.x); }
          // السقف: الكرة ترتد عنه
          if (ball.position.y > 4.4) { ball.position.y = 4.4; vel.y = -Math.abs(vel.y); }
          // الصدّ عن المنصة
          if (vel.y < 0 && ball.position.y - 0.32 <= paddle.position.y + 0.2 && ball.position.y > paddle.position.y - 0.3 && Math.abs(ball.position.x - px) < 1.55) {
            ball.position.y = paddle.position.y + 0.55;
            var rel = clamp((ball.position.x - px) / 1.3, -1, 1);
            var sp = Math.sqrt(vel.x * vel.x + vel.y * vel.y) * 1.03;
            var ang = rel * 1.0;
            vel.x = Math.sin(ang) * sp; vel.y = Math.cos(ang) * sp;
            score++;
            if (onResult) onResult({ hit: true, score: score });
          }
          if (ball.position.y < -1.8) { lives--; if (lives <= 0) { running = false; if (onResult) onResult({ end: true, score: score, best: best, lost: true }); } else resetBall(); }
        },
        hover: function (nx) { targetX = clamp(nx * 4.2, -3.4, 3.4); },
        pointer: function (nx) { targetX = clamp(nx * 4.2, -3.4, 3.4); },
        state: function () { return { score: score, lives: lives, running: running, best: best }; }
      };
    });
    if (!g) return null;
    g.start = function () { score = 0; lives = 3; running = true; px = 0; targetX = 0; ball.position.set(0, -0.25, 3.4); vel.set((Math.random() - 0.5) * 6, 5.2, 0); };
    g.start();
    return g;
  }

  /* ================= 9) تيك تاك تو 3D (4×4×4 ضد الكمبيوتر) ================= */
  function tictac3d(host, onResult) {
    // اللوحة 4×4×4 = 64 موضعًا، الفوز بخط 4 متتالية في أي اتجاه (x/y/z وأقطارها)
    var N = 4, board = [], cells = [], turn = 1, wins = 0, losses = 0, draws = 0, over = false, locked = false;
    var winsLines = [];
    (function () {
      for (var x = 0; x < N; x++) for (var y = 0; y < N; y++) for (var z = 0; z < N; z++) board.push(0);
      function idx(x, y, z) { return x + y * N + z * N * N; }
      function addLine(p) {
        // p: مصفوفة 4 إحداثيات [x,y,z]
        var ok = true, line = [];
        for (var k = 0; k < 4; k++) { var c = p[k]; if (c[0] < 0 || c[0] >= N || c[1] < 0 || c[1] >= N || c[2] < 0 || c[2] >= N) { ok = false; break; } line.push(idx(c[0], c[1], c[2])); }
        if (ok) winsLines.push(line);
      }
      var dirs = [];
      for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) for (var dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dy === 0 && dz === 0) continue;
        if (dx < 0 || (dx === 0 && dy < 0) || (dx === 0 && dy === 0 && dz < 0)) continue;
        dirs.push([dx, dy, dz]);
      }
      for (var x = 0; x < N; x++) for (var y = 0; y < N; y++) for (var z = 0; z < N; z++) for (var d = 0; d < dirs.length; d++) {
        var dx = dirs[d][0], dy = dirs[d][1], dz = dirs[d][2], line = [], ok = true;
        for (var k = 0; k < 4; k++) { var nx = x + dx * k, ny = y + dy * k, nz = z + dz * k; if (nx < 0 || nx >= N || ny < 0 || ny >= N || nz < 0 || nz >= N) { ok = false; break; } line.push(idx(nx, ny, nz)); }
        if (ok) winsLines.push(line);
      }
    })();
    function winLineFor(player) {
      for (var i = 0; i < winsLines.length; i++) { var l = winsLines[i]; if (board[l[0]] === player && board[l[1]] === player && board[l[2]] === player && board[l[3]] === player) return l; }
      return null;
    }
    var ray = new T.Raycaster(), ndc = new T.Vector2();
    var _reset = null, _pick = null;
    var g = boot(host, function (api) {
      api.camera.position.set(5.6, 5.0, 6.4); api.camera.lookAt(0, 0, 0);
      // إطار اللوحة: نقاط صفراء باهتة للخلايا الفارغة
      var emptyMat = new T.MeshBasicMaterial({ color: 0x2c4a5e });
      var xMat = new T.MeshBasicMaterial({ color: 0x4c8dff });
      var oMat = new T.MeshBasicMaterial({ color: 0xff5470 });
      var winMat = new T.MeshBasicMaterial({ color: 0xffc94d });
      var sphereGeo = new T.SphereGeometry(0.34, 18, 14);
      var cubeGeo = new T.BoxGeometry(0.52, 0.52, 0.52);
      var spread = 1.25;
      for (var x = 0; x < N; x++) for (var y = 0; y < N; y++) for (var z = 0; z < N; z++) {
        var px = (x - 1.5) * spread, py = (y - 1.5) * spread, pz = (z - 1.5) * spread;
        var dot = new T.Mesh(sphereGeo, emptyMat.clone()); dot.position.set(px, py, pz); dot.scale.setScalar(0.7); dot.visible = false;
        var pxMesh = new T.Mesh(sphereGeo, xMat.clone()); pxMesh.position.set(px, py, pz); pxMesh.visible = false;
        var poMesh = new T.Mesh(cubeGeo, oMat.clone()); poMesh.position.set(px, py, pz); poMesh.visible = false;
        api.scene.add(dot); api.scene.add(pxMesh); api.scene.add(poMesh);
        cells.push({ i: x + y * N + z * N * N, x: px, y: py, z: pz, dot: dot, px: pxMesh, po: poMesh, mark: 0 });
      }
      // شبكة إرشادية شفافة للطبقات
      var box = new T.Mesh(new T.BoxGeometry(4.1, 4.1, 4.1), new T.MeshBasicMaterial({ color: 0x00e5a0, transparent: true, opacity: 0.16, wireframe: true })); api.scene.add(box);
      // هالة إرشادية
      api.camera.lookAt(0, 0, 0);
      var hoverCell = null;
      var HOVER_HEX = 0x00e5a0, EMPTY_HEX = 0x2c4a5e;
      function setHover(c) {
        if (hoverCell === c) return;
        if (hoverCell) hoverCell.dot.material.color.setHex(EMPTY_HEX);
        hoverCell = c;
        if (hoverCell) hoverCell.dot.material.color.setHex(HOVER_HEX);
      }
      function updateVisuals() {
        for (var k = 0; k < cells.length; k++) {
          var c = cells[k], b = board[c.i];
          c.dot.visible = b === 0; c.px.visible = b === 1; c.po.visible = b === 2;
        }
      }
      updateVisuals();
      function reset() { for (var k = 0; k < board.length; k++) board[k] = 0; over = false; locked = false; turn = 1; if (hoverCell) hoverCell.dot.material.color.setHex(EMPTY_HEX); hoverCell = null; for (var j = 0; j < cells.length; j++) { var c = cells[j]; c.dot.visible = true; c.px.visible = false; c.po.visible = false; c.px.material.color.setHex(0x4c8dff); c.po.material.color.setHex(0xff5470); c.mark = -1; } }
      function pick(ci) {
        if (over || locked || board[ci] !== 0) return;
        board[ci] = 1; updateVisuals();
        var w = winLineFor(1);
        if (w) { over = true; wins++; if (onResult) onResult({ result: 'win', wins: wins, losses: losses, draws: draws }); highlight(w); return; }
        if (board.indexOf(0) < 0) { over = true; draws++; if (onResult) onResult({ result: 'draw', wins: wins, losses: losses, draws: draws }); return; }
        locked = true; turn = 2;
        setTimeout(function () {
          if (!g.alive || over) { locked = false; return; }
          var mv = aiMove();
          if (mv >= 0) {
            board[mv] = 2; updateVisuals();
            var w2 = winLineFor(2);
            if (w2) { over = true; losses++; highlight(w2); if (onResult) onResult({ result: 'loss', wins: wins, losses: losses, draws: draws }); locked = false; return; }
            if (board.indexOf(0) < 0) { over = true; draws++; if (onResult) onResult({ result: 'draw', wins: wins, losses: losses, draws: draws }); locked = false; return; }
          }
          turn = 1; locked = false;
        }, 320);
      }
      function highlight(line) {
        for (var k = 0; k < line.length; k++) {
          var c = cells[line[k]];
          c.mark = c.i;
          (c.px.visible ? c.px : c.po).material.color.setHex(0xffc94d);
        }
      }
      function aiMove() {
        if (onResult) onResult({ thinking: true });
        // 1) افوز إن أمكن  2) اصدّ فوزًا للاعب  3) الوسط  4) عشوائي
        var k, l, empty;
        for (k = 0; k < winsLines.length; k++) { l = winsLines[k]; var cnt = 0, e = -1; for (var j = 0; j < 4; j++) { var b = board[l[j]]; if (b === 2) cnt++; else if (b === 0) e = l[j]; } if (cnt === 3 && e >= 0) return e; }
        for (k = 0; k < winsLines.length; k++) { l = winsLines[k]; var cnt2 = 0, e2 = -1; for (var j2 = 0; j2 < 4; j2++) { var b2 = board[l[j2]]; if (b2 === 1) cnt2++; else if (b2 === 0) e2 = l[j2]; } if (cnt2 === 3 && e2 >= 0) return e2; }
        var mid = Math.floor(cells.length / 2);
        if (board[mid] === 0) return mid;
        var opts = [];
        for (k = 0; k < board.length; k++) if (board[k] === 0) opts.push(k);
        if (!opts.length) return -1;
        return opts[Math.floor(Math.random() * opts.length)];
      }
      _reset = reset; _pick = pick;
      return {
        update: function (dt, t) {
          api.scene.rotation.y = Math.sin(t * 0.25) * 0.02;
        },
        pointer: function (nx, ny) {
          if (over || locked) return;
          ndc.set(nx, ny); ray.setFromCamera(ndc, api.camera);
          var meshes = cells.map(function (c) { return c.dot; });
          var hits = ray.intersectObjects(meshes, false);
          if (hits.length) {
            var obj = hits[0].object;
            for (var k = 0; k < cells.length; k++) if (cells[k].dot === obj) { setHover(null); pick(cells[k].i); break; }
          }
        },
        hover: function (nx, ny) {
          if (over || locked) return;
          ndc.set(nx, ny); ray.setFromCamera(ndc, api.camera);
          var meshes = [];
          for (var k = 0; k < cells.length; k++) if (board[cells[k].i] === 0) meshes.push(cells[k].dot);
          var hits = meshes.length ? ray.intersectObjects(meshes, false) : [];
          if (!hits.length) { setHover(null); return; }
          var obj = hits[0].object;
          for (var k2 = 0; k2 < cells.length; k2++) if (cells[k2].dot === obj) { setHover(cells[k2]); break; }
        },
        state: function () { return { wins: wins, losses: losses, draws: draws, over: over, turn: turn, filled: board.filter(function (b) { return b !== 0; }).length }; }
      };
    });
    if (!g) return null;
    g.reset = function () { if (_reset) _reset(); };
    g.pick = function (i) { if (_pick) _pick(i); };
    return g;
  }

  window.GAMES3D = { memory3d: memory3d, react3d: react3d, wheel3d: wheel3d, goal3d: goal3d, penalty3d: penalty3d, whack3d: whack3d, star3d: star3d, bounce3d: bounce3d, tictac3d: tictac3d, boot: boot };
})();
