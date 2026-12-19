/* ============================================================
   BG3D — خلفية ثلاثية الأبعاد حيّة لكل صفحات الموقع (تعتمد على three.min.js)
   أحداث: عناصر .blob القديمة تُخفى تلقائيًا لأن الخلفية الجديدة تأخذ مكانها.
   واجهة: window.BG3D = { ready, pause(), resume(), state(), theme(name) }
   ============================================================ */
(function () {
  "use strict";
  var T = window.THREE;
  if (!T) return;
  var doc = document;
  var reduce = false;
  try { reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { }

  var canvas = doc.createElement("canvas");
  canvas.id = "bg3d";
  canvas.setAttribute("aria-hidden", "true");
  doc.body.insertBefore(canvas, doc.body.firstChild);
  // تنسيق الخلفية: مثبتة خلف كل شيء ولا تلتقط أي تفاعل
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:-2;pointer-events:none;display:block;";
  doc.querySelectorAll(".blob").forEach(function (b) { b.style.display = "none"; });

  var renderer;
  try { renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); }
  catch (e) { canvas.style.display = "none"; return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  if ("outputColorSpace" in renderer) renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  var scene = new T.Scene();
  scene.fog = new T.FogExp2(0x070b12, 0.022);
  var camera = new T.PerspectiveCamera(55, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 400);
  camera.position.set(0, 4.5, 13);
  camera.lookAt(0, 1.2, 0);

  /* ---------------- lights ---------------- */
  scene.add(new T.HemisphereLight(0x7fd8ff, 0x05080f, 0.55));
  var key = new T.DirectionalLight(0xbfe9ff, 1.25);
  key.position.set(6, 12, 8);
  scene.add(key);
  var rimA = new T.PointLight(0x00e5a0, 90, 60, 2);
  rimA.position.set(-9, 4, -4);
  scene.add(rimA);
  var rimB = new T.PointLight(0x4c8dff, 90, 60, 2);
  rimB.position.set(9, 4, -4);
  scene.add(rimB);

  /* ---------------- textures ---------------- */
  function glowTex() {
    var c = doc.createElement("canvas"); c.width = c.height = 64;
    var x = c.getContext("2d");
    var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.35, "rgba(255,255,255,.5)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  }
  function gridTex() {
    var c = doc.createElement("canvas"); c.width = c.height = 512;
    var x = c.getContext("2d");
    x.fillStyle = "#081018"; x.fillRect(0, 0, 512, 512);
    x.strokeStyle = "rgba(0,229,160,.50)"; x.lineWidth = 6; x.strokeRect(3, 3, 506, 506);
    x.strokeStyle = "rgba(0,229,160,.14)"; x.lineWidth = 2;
    for (var k = 1; k < 4; k++) { x.beginPath(); x.moveTo(k * 128, 0); x.lineTo(k * 128, 512); x.moveTo(0, k * 128); x.lineTo(512, k * 128); x.stroke(); }
    // دوائر الملعب: دائرة الوسط + قوسا الجزاء
    x.strokeStyle = "rgba(76,141,255,.35)"; x.lineWidth = 4;
    x.beginPath(); x.arc(256, 256, 70, 0, Math.PI * 2); x.stroke();
    x.strokeRect(16, 120, 90, 272); x.strokeRect(406, 120, 90, 272);
    var tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping; tex.repeat.set(3, 3);
    if ("colorSpace" in tex) tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }
  var gTex = gridTex();

  /* ---------------- pitch (ملعب ليلي) ---------------- */
  var floor = new T.Mesh(new T.PlaneGeometry(160, 160), new T.MeshStandardMaterial({ map: gTex, roughness: 0.82, metalness: 0.25, emissive: 0x052018, emissiveIntensity: 0.55 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.6;
  scene.add(floor);

  // خطوط نيون على الملعب (تبدو كأضواء الملعب الليلية)
  var trim = new T.MeshBasicMaterial({ color: 0x00e5a0 });
  var trimB = new T.MeshBasicMaterial({ color: 0x4c8dff });
  function box(w, h, d, mat, x, y, z) { var m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); scene.add(m); return m; }
  box(36, 0.08, 0.22, trim, 0, -1.55, -16);
  box(0.22, 0.08, 36, trimB, -17, -1.55, -6);
  box(0.22, 0.08, 36, trimB, 17, -1.55, -6);
  for (var i = -2; i <= 2; i++) box(0.14, 6, 0.14, i % 2 ? trimB : trim, i * 8.5, 1.4, -17);

  /* ---------------- hero ball (كرة قدم ضخمة) ---------------- */
  var ballGroup = new T.Group();
  var ballMat = new T.MeshStandardMaterial({ color: 0xf2fff9, roughness: 0.35, metalness: 0.2, emissive: 0x0c3a2e, emissiveIntensity: 0.9, flatShading: true });
  var ball = new T.Mesh(new T.IcosahedronGeometry(2.2, 1), ballMat);
  ballGroup.add(ball);
  // رقعة سداسية داكنة على سطح الكرة (إيحاء كرة قدم)
  var patchMat = new T.MeshStandardMaterial({ color: 0x0b1520, roughness: 0.5, metalness: 0.3, emissive: 0x00e5a0, emissiveIntensity: 0.35, flatShading: true });
  var faceGeo = new T.IcosahedronGeometry(2.24, 0);
  var posAttr = faceGeo.attributes.position;
  // 5 أوجه مختارة بلون داكن
  for (var fi = 0; fi < 20; fi += 4) {
    var v0 = fi * 3;
    var pf = new T.Mesh(new T.BufferGeometry(), patchMat);
    var arr = new Float32Array(9);
    for (var vi = 0; vi < 3; vi++) { arr[vi * 3] = posAttr.getX(v0 + vi); arr[vi * 3 + 1] = posAttr.getY(v0 + vi); arr[vi * 3 + 2] = posAttr.getZ(v0 + vi); }
    pf.geometry.setAttribute("position", new T.BufferAttribute(arr, 3));
    pf.geometry.computeVertexNormals();
    ballGroup.add(pf);
  }
  var halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex(), color: 0x00e5a0, transparent: true, opacity: 0.28, blending: T.AdditiveBlending, depthWrite: false }));
  halo.scale.set(11, 11, 1); halo.position.z = -0.6;
  ballGroup.add(halo);
  ballGroup.position.set(4.6, 3.4, -2.2);
  scene.add(ballGroup);

  // حلقة مدارية حول الكرة
  var ring = new T.Mesh(new T.TorusGeometry(3.6, 0.035, 8, 96), new T.MeshBasicMaterial({ color: 0x4c8dff }));
  ring.position.copy(ballGroup.position); ring.rotation.x = Math.PI / 2 - 0.35;
  scene.add(ring);
  var ring2 = new T.Mesh(new T.TorusGeometry(4.3, 0.02, 8, 96), new T.MeshBasicMaterial({ color: 0xffc94d }));
  ring2.position.copy(ballGroup.position); ring2.rotation.x = Math.PI / 2 - 0.35; ring2.rotation.y = 0.5;
  scene.add(ring2);
  var moon = new T.Mesh(new T.IcosahedronGeometry(0.22, 1), new T.MeshBasicMaterial({ color: 0xffc94d }));
  scene.add(moon);

  /* ---------------- floating bricks / target blocks (joystick-free décor) ---------------- */
  var blocks = [];
  var blockCols = [0x00e5a0, 0x4c8dff, 0xffc94d, 0xff5470];
  for (var bi = 0; bi < 14; bi++) {
    var m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: blockCols[bi % 4], roughness: 0.4, metalness: 0.5, emissive: blockCols[bi % 4], emissiveIntensity: 0.45 }));
    var sx = 0.7 + Math.random() * 1.1;
    m.scale.set(sx, sx, sx);
    m.position.set((Math.random() - 0.5) * 34, 1 + Math.random() * 9, -8 - Math.random() * 16);
    m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    scene.add(m);
    blocks.push({ m: m, sp: 0.15 + Math.random() * 0.4, ph: Math.random() * 6.28, base: m.position.y, rot: 0.1 + Math.random() * 0.3 });
  }

  /* ---------------- particles (نجوم النيون في الجو) ---------------- */
  var N = 260;
  var pPos = new Float32Array(N * 3), pCol = new Float32Array(N * 3);
  for (var pi = 0; pi < N; pi++) {
    pPos[pi * 3] = (Math.random() - 0.5) * 46;
    pPos[pi * 3 + 1] = Math.random() * 16 - 1;
    pPos[pi * 3 + 2] = -2 - Math.random() * 26;
    var c = new T.Color(blockCols[pi % 4]);
    pCol[pi * 3] = c.r * 0.7; pCol[pi * 3 + 1] = c.g * 0.7; pCol[pi * 3 + 2] = c.b * 0.7;
  }
  var pGeo = new T.BufferGeometry();
  pGeo.setAttribute("position", new T.BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new T.BufferAttribute(pCol, 3));
  var dust = new T.Points(pGeo, new T.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false }));
  dust.frustumCulled = false;
  scene.add(dust);

  /* ---------------- state & interaction ---------------- */
  var theme = { a: 0x00e5a0, b: 0x4c8dff, c: 0xffc94d };
  var running = true, last = 0, t = 0;
  var ptrX = 0, ptrY = 0, curX = 0, curY = 0;
  window.addEventListener("pointermove", function (e) {
    if (e.pointerType === "touch") return;
    ptrX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
    ptrY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
  }, { passive: true });
  doc.addEventListener("visibilitychange", function () { last = 0; });

  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);

  function frame(now) {
    requestAnimationFrame(frame);
    if (!running) { last = 0; return; }
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now; t += dt;
    // حركة الكرة الرئيسية
    ballGroup.position.y = 3.4 + Math.sin(t * 0.55) * 0.55;
    ballGroup.rotation.y += dt * 0.22;
    ballGroup.rotation.x = Math.sin(t * 0.3) * 0.12;
    halo.position.x = (curX * 0.15);
    ring.position.copy(ballGroup.position); ring2.position.copy(ballGroup.position);
    ring.rotation.z += dt * 0.25; ring2.rotation.z -= dt * 0.18;
    // قمر صغير يدور في الحلقة
    var ra = t * 0.5;
    moon.position.set(ballGroup.position.x + Math.cos(ra) * 3.6, ballGroup.position.y + Math.sin(ra) * 3.6 * 0.45, ballGroup.position.z + Math.sin(ra) * 1.6);
    // مكعبات طافية
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i];
      b.m.position.y = b.base + Math.sin(t * b.sp + b.ph) * 0.5;
      b.m.rotation.x += dt * b.rot * 0.5; b.m.rotation.y += dt * b.rot;
    }
    // الغبار
    dust.rotation.y = t * 0.012;
    dust.position.y = Math.sin(t * 0.2) * 0.5;
    // نظرة الكاميرا تتبع المؤشر بلطف
    curX += (ptrX - curX) * Math.min(1, dt * 2.2);
    curY += (ptrY - curY) * Math.min(1, dt * 2.2);
    camera.position.x = curX * 1.6;
    camera.position.y = 4.5 - curY * 0.9;
    camera.lookAt(0, 1.2, 0);
    // نبض الأضواء
    rimA.intensity = 75 + Math.sin(t * 1.4) * 25;
    rimB.intensity = 75 + Math.sin(t * 1.1 + 2) * 25;
    if (reduce) { renderer.render(scene, camera); return; }
    renderer.render(scene, camera);
  }

  window.BG3D = {
    ready: true,
    canvas: canvas,
    renderer: renderer,
    scene: scene,
    camera: camera,
    pause: function () { running = false; },
    resume: function () { running = true; last = 0; },
    theme: function (name) {
      // تغيير لون المحيط حسب اللعبة: arena | football | squad | party
      var pal = { football: [0x00e5a0, 0x4c8dff], squad: [0xffc94d, 0x00e5a0], party: [0xff5470, 0xffc94d], action: [0xff5470, 0x4c8dff] }[name];
      if (!pal) return;
      rimA.color.setHex(pal[0]); rimB.color.setHex(pal[1]);
      trim.color.setHex(pal[0]); trimB.color.setHex(pal[1]);
      ballMat.emissive.setHex(pal[0]);
    },
    state: function () { return { t: +t.toFixed(1), blocks: blocks.length, particles: N, running: running }; }
  };
  requestAnimationFrame(frame);
})();
