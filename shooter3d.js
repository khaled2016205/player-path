/* ============================================================
   NEON STRIKE — 3D shooter (ملف مستقل)
   أسلوب: ساحة نيون، بدائيات flat-shaded، سماوي #12d6a0 + كهرماني #ffb020،
   أعداء أحمر #ff5d73. يعتمد على window.THREE من three.min.js.
   ============================================================ */
(function () {
  "use strict";
  var T = window.THREE;
  var $ = function (id) { return document.getElementById(id); };
  if (!T) {
    var sb = $("shStartBtn");
    if (sb) { sb.textContent = "تعذر تحميل المحرك (three.min.js)"; sb.disabled = true; }
    return;
  }
  var canvas = $("c");
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  /* ---------------- constants ---------------- */
  var ARENA = 36;           // نصف حجم الساحة القابلة للعب
  var WALL = 40;            // نصف حجم الجدار
  var EYE = 1.7;            // ارتفاع العين
  var SENS = 0.0022;
  var FIRE_MS = 105;
  var AMMO_MAX = 30;
  var RELOAD_TIME = 1.45;
  var MAXHP = 100;
  var COL_CY = 0x12d6a0, COL_AM = 0xffb020, COL_RO = 0xff5d73;

  /* ---------------- renderer / scene ---------------- */
  var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  if ("outputColorSpace" in renderer) renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  var scene = new T.Scene();
  scene.background = new T.Color(0x070b14);
  scene.fog = new T.FogExp2(0x070b14, 0.0115);

  var camera = new T.PerspectiveCamera(76, window.innerWidth / window.innerHeight, 0.05, 300);
  camera.rotation.order = "YXZ";
  scene.add(camera);

  /* ---------------- lights ---------------- */
  scene.add(new T.HemisphereLight(0x7fd8ff, 0x0a1018, 0.85));
  var sun = new T.DirectionalLight(0xbfe9ff, 1.35);
  sun.position.set(18, 30, 10);
  scene.add(sun);
  var centerLight = new T.PointLight(COL_AM, 260, 60, 2);
  centerLight.position.set(0, 7, 0);
  scene.add(centerLight);
  // إضاءة تعبئة تتبع اللاعب حتى لا تظهر الجدران والأعمدة كسيلويت أسود
  var fillLight = new T.PointLight(0x9fe8ff, 8, 16, 2);
  camera.add(fillLight);
  fillLight.position.set(0.4, 0.6, 0.6);

  /* ---------------- procedural textures ---------------- */
  function makeGridTexture() {
    var c = document.createElement("canvas"); c.width = c.height = 512;
    var x = c.getContext("2d");
    x.fillStyle = "#0b141f"; x.fillRect(0, 0, 512, 512);
    for (var i = 0; i < 500; i++) {
      x.fillStyle = "rgba(255,255,255," + (Math.random() * 0.025) + ")";
      x.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    x.strokeStyle = "rgba(18,214,160,.55)"; x.lineWidth = 5; x.strokeRect(0, 0, 512, 512);
    x.strokeStyle = "rgba(18,214,160,.13)"; x.lineWidth = 2;
    for (var k = 1; k < 4; k++) {
      x.beginPath(); x.moveTo(k * 128, 0); x.lineTo(k * 128, 512);
      x.moveTo(0, k * 128); x.lineTo(512, k * 128); x.stroke();
    }
    var tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(20, 20);
    if ("colorSpace" in tex) tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }
  function makeGlowTexture() {
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var x = c.getContext("2d");
    var g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,.55)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    var t = new T.CanvasTexture(c);
    return t;
  }
  var glowTex = makeGlowTexture();

  function makePanelTexture(base) {
    var c = document.createElement("canvas"); c.width = c.height = 256;
    var x = c.getContext("2d");
    x.fillStyle = base; x.fillRect(0, 0, 256, 256);
    // خط أفقي/عمودي خافت يفصل الألواح
    x.strokeStyle = "rgba(120,200,230,.16)"; x.lineWidth = 3;
    x.strokeRect(1.5, 1.5, 253, 253);
    x.beginPath(); x.moveTo(0, 128); x.lineTo(256, 128); x.moveTo(128, 0); x.lineTo(128, 256); x.stroke();
    // نقاط ربط مضيئة في الزوايا
    x.fillStyle = "rgba(18,214,160,.7)";
    [[16, 16], [240, 16], [16, 240], [240, 240]].forEach(function (p) { x.fillRect(p[0] - 3, p[1] - 3, 6, 6); });
    var tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    if ("colorSpace" in tex) tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }
  var panelTex = makePanelTexture("#1c2c3e");

  /* ---------------- world ---------------- */
  var worldMeshes = [];
  var colliders = []; // AABBs {x0,x1,z0,z1}
  var pillarGlows = [];

  var floorMat = new T.MeshStandardMaterial({ map: makeGridTexture(), roughness: 0.86, metalness: 0.25 });
  var floor = new T.Mesh(new T.PlaneGeometry(WALL * 2, WALL * 2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  worldMeshes.push(floor);

  // center pad rings
  var padRing = new T.Mesh(new T.TorusGeometry(6, 0.07, 8, 64), new T.MeshBasicMaterial({ color: COL_CY }));
  padRing.rotation.x = Math.PI / 2; padRing.position.y = 0.03;
  scene.add(padRing);
  var padRing2 = new T.Mesh(new T.TorusGeometry(9.5, 0.045, 8, 64), new T.MeshBasicMaterial({ color: COL_AM }));
  padRing2.rotation.x = Math.PI / 2; padRing2.position.y = 0.03;
  scene.add(padRing2);

  // walls
  var wallTex = panelTex.clone(); wallTex.needsUpdate = true; wallTex.repeat.set(28, 1.5);
  var wallMat = new T.MeshStandardMaterial({ color: 0x9fb8cc, map: wallTex, roughness: 0.72, metalness: 0.3, emissive: 0x081a26, emissiveIntensity: 0.35 });
  var stripCy = new T.MeshBasicMaterial({ color: COL_CY });
  var stripAm = new T.MeshBasicMaterial({ color: COL_AM });
  function addWall(x, z, w, d) {
    var m = new T.Mesh(new T.BoxGeometry(w, 6, d), wallMat);
    m.position.set(x, 3, z);
    scene.add(m); worldMeshes.push(m);
  }
  addWall(0, -WALL, WALL * 2 + 1.2, 0.6);
  addWall(0, WALL, WALL * 2 + 1.2, 0.6);
  addWall(-WALL, 0, 0.6, WALL * 2 + 1.2);
  addWall(WALL, 0, 0.6, WALL * 2 + 1.2);
  // glowing trim strips on walls
  function addTrim(x, z, w, d, y, mat) {
    var m = new T.Mesh(new T.BoxGeometry(w, 0.12, d), mat);
    m.position.set(x, y, z); scene.add(m);
  }
  addTrim(0, -WALL + 0.34, WALL * 2, 0.06, 2.4, stripCy);
  addTrim(0, WALL - 0.34, WALL * 2, 0.06, 2.4, stripCy);
  addTrim(-WALL + 0.34, 0, 0.06, WALL * 2, 2.4, stripCy);
  addTrim(WALL - 0.34, 0, 0.06, WALL * 2, 2.4, stripCy);
  addTrim(0, -WALL + 0.34, WALL * 2, 0.06, 5.2, stripAm);
  addTrim(0, WALL - 0.34, WALL * 2, 0.06, 5.2, stripAm);
  addTrim(-WALL + 0.34, 0, 0.06, WALL * 2, 5.2, stripAm);
  addTrim(WALL - 0.34, 0, 0.06, WALL * 2, 5.2, stripAm);

  // pillars (cover)
  var PILLARS = [
    { x: -13, z: -11, w: 3, d: 3, h: 5, am: false },
    { x: 13, z: -11, w: 3, d: 3, h: 5, am: false },
    { x: -13, z: 11, w: 3, d: 3, h: 5, am: true },
    { x: 13, z: 11, w: 3, d: 3, h: 5, am: true },
    { x: 0, z: -22, w: 7, d: 2, h: 4, am: false },
    { x: 0, z: 22, w: 7, d: 2, h: 4, am: false },
    { x: -25, z: 0, w: 2, d: 7, h: 4, am: true },
    { x: 25, z: 0, w: 2, d: 7, h: 4, am: true }
  ];
  var pillarMat = new T.MeshStandardMaterial({ color: 0xffffff, map: panelTex, roughness: 0.5, metalness: 0.5, emissive: 0x0c2836, emissiveIntensity: 0.6 });
  PILLARS.forEach(function (p) {
    var m = new T.Mesh(new T.BoxGeometry(p.w, p.h, p.d), pillarMat);
    m.position.set(p.x, p.h / 2, p.z);
    scene.add(m); worldMeshes.push(m);
    colliders.push({ x0: p.x - p.w / 2, x1: p.x + p.w / 2, z0: p.z - p.d / 2, z1: p.z + p.d / 2 });
    var gm = new T.MeshBasicMaterial({ color: p.am ? COL_AM : COL_CY });
    var glow = new T.Mesh(new T.BoxGeometry(p.w + 0.08, 0.1, p.d + 0.08), gm);
    glow.position.set(p.x, p.h - 0.3, p.z);
    scene.add(glow);
    pillarGlows.push({ mat: gm, base: p.am ? COL_AM : COL_CY });
    // base trim
    var base = new T.Mesh(new T.BoxGeometry(p.w + 0.06, 0.08, p.d + 0.06), gm);
    base.position.set(p.x, 0.06, p.z); scene.add(base);
  });

  function collideCircle(pos, r) {
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      var cx = clamp(pos.x, c.x0, c.x1), cz = clamp(pos.z, c.z0, c.z1);
      var dx = pos.x - cx, dz = pos.z - cz;
      var d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-6) {
          var d = Math.sqrt(d2);
          pos.x = cx + (dx / d) * r; pos.z = cz + (dz / d) * r;
        } else {
          // center inside box: push to nearest edge
          var l = pos.x - c.x0, rr = c.x1 - pos.x, t = pos.z - c.z0, b = c.z1 - pos.z;
          var mn = Math.min(l, rr, t, b);
          if (mn === l) pos.x = c.x0 - r; else if (mn === rr) pos.x = c.x1 + r;
          else if (mn === t) pos.z = c.z0 - r; else pos.z = c.z1 + r;
        }
      }
    }
  }
  function pointHitsWorld(p, pad) {
    if (p.y < 0.04 || Math.abs(p.x) > ARENA + 1.2 || Math.abs(p.z) > ARENA + 1.2) return true;
    for (var i = 0; i < colliders.length; i++) {
      var c = colliders[i];
      if (p.x > c.x0 - pad && p.x < c.x1 + pad && p.z > c.z0 - pad && p.z < c.z1 + pad && p.y < 5.2) return true;
    }
    return false;
  }

  /* ---------------- gun view model ---------------- */
  var gun = new T.Group();
  var mBody = new T.MeshStandardMaterial({ color: 0x1b2533, roughness: 0.42, metalness: 0.85 });
  var mDark = new T.MeshStandardMaterial({ color: 0x10161f, roughness: 0.6, metalness: 0.6 });
  var mAccent = new T.MeshStandardMaterial({ color: 0x0e2a25, roughness: 0.4, metalness: 0.5, emissive: COL_CY, emissiveIntensity: 1.7 });
  var mAmber = new T.MeshStandardMaterial({ color: 0x33240a, roughness: 0.4, metalness: 0.5, emissive: COL_AM, emissiveIntensity: 1.5 });
  function gpart(geo, mat, x, y, z, rx, ry) {
    var m = new T.Mesh(geo, mat); m.position.set(x, y, z);
    if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry;
    gun.add(m); return m;
  }
  gpart(new T.BoxGeometry(0.14, 0.16, 0.52), mBody, 0, 0, 0);
  gpart(new T.BoxGeometry(0.06, 0.06, 0.46), mDark, 0, 0.035, -0.46);
  gpart(new T.BoxGeometry(0.075, 0.075, 0.07), mAccent, 0, 0.035, -0.69);
  gpart(new T.BoxGeometry(0.085, 0.22, 0.1), mBody, 0, -0.17, 0.04, 0.16);
  gpart(new T.BoxGeometry(0.07, 0.17, 0.09), mDark, 0, -0.14, 0.19, -0.28);
  gpart(new T.BoxGeometry(0.02, 0.05, 0.07), mAmber, 0, 0.125, -0.06);
  gpart(new T.BoxGeometry(0.032, 0.014, 0.32), mAccent, 0, 0.087, -0.08);
  gpart(new T.BoxGeometry(0.15, 0.022, 0.24), mAccent, 0, 0.0, 0.05);
  gpart(new T.BoxGeometry(0.02, 0.03, 0.26), mAmber, 0.078, 0.02, -0.1);
  // سلوك الشكل: الأزرق الفاتح داخل الجسم لإبراز الحدود
  gpart(new T.BoxGeometry(0.06, 0.02, 0.2), mDark, 0, -0.085, -0.25);
  gun.scale.setScalar(0.72);
  gun.position.set(0.34, -0.26, -0.46);
  gun.rotation.y = 0.05;
  camera.add(gun);

  var muzzle = new T.Object3D();
  muzzle.position.set(0, 0.035, -0.72);
  gun.add(muzzle);

  var muzzleFlash = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffd27a, blending: T.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true }));
  muzzleFlash.position.copy(muzzle.position);
  muzzleFlash.scale.set(0.5, 0.5, 1);
  muzzleFlash.visible = false;
  gun.add(muzzleFlash);
  var muzzleLight = new T.PointLight(0xffc266, 0, 16, 2);
  muzzleLight.position.set(0.25, -0.08, -0.9);
  camera.add(muzzleLight);

  /* ---------------- particles ---------------- */
  var P_MAX = 900;
  var pPos = new Float32Array(P_MAX * 3), pCol = new Float32Array(P_MAX * 3), pBase = new Float32Array(P_MAX * 3), pVel = new Float32Array(P_MAX * 3), pLife = new Float32Array(P_MAX), pMax = new Float32Array(P_MAX);
  var pGeo = new T.BufferGeometry();
  pGeo.setAttribute("position", new T.BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new T.BufferAttribute(pCol, 3));
  var pPoints = new T.Points(pGeo, new T.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
  pPoints.frustumCulled = false;
  scene.add(pPoints);
  var pNext = 0;
  var cTmp = new T.Color();
  function spawnParticles(x, y, z, n, color, speed, up, flat) {
    cTmp.set(color);
    for (var i = 0; i < n; i++) {
      var idx = pNext; pNext = (pNext + 1) % P_MAX;
      pPos[idx * 3] = x; pPos[idx * 3 + 1] = y; pPos[idx * 3 + 2] = z;
      var a = Math.random() * Math.PI * 2, el = (Math.random() - 0.5) * 2;
      var v = speed * (0.35 + Math.random() * 0.75);
      pVel[idx * 3] = Math.cos(a) * v * (flat ? 1 : 0.8);
      pVel[idx * 3 + 1] = el * v * 0.65 + (up || 0);
      pVel[idx * 3 + 2] = Math.sin(a) * v * (flat ? 1 : 0.8);
      var l = 0.3 + Math.random() * 0.35;
      pLife[idx] = l; pMax[idx] = l;
      pBase[idx * 3] = cTmp.r; pBase[idx * 3 + 1] = cTmp.g; pBase[idx * 3 + 2] = cTmp.b;
    }
  }
  function updateParticles(dt) {
    var pos = pGeo.attributes.position, col = pGeo.attributes.color;
    var dirty = false;
    for (var i = 0; i < P_MAX; i++) {
      if (pLife[i] <= 0) continue;
      dirty = true;
      pLife[i] -= dt;
      if (pLife[i] <= 0) {
        pCol[i * 3] = 0; pCol[i * 3 + 1] = 0; pCol[i * 3 + 2] = 0;
        pPos[i * 3 + 1] = -50;
        continue;
      }
      pVel[i * 3 + 1] -= 9 * dt;
      pPos[i * 3] += pVel[i * 3] * dt;
      pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
      pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      if (pPos[i * 3 + 1] < 0.03) { pPos[i * 3 + 1] = 0.03; pVel[i * 3 + 1] *= -0.35; pVel[i * 3] *= 0.7; pVel[i * 3 + 2] *= 0.7; }
      var f = pLife[i] / pMax[i];
      pCol[i * 3] = pBase[i * 3] * f; pCol[i * 3 + 1] = pBase[i * 3 + 1] * f; pCol[i * 3 + 2] = pBase[i * 3 + 2] * f;
    }
    if (dirty) { pos.needsUpdate = true; col.needsUpdate = true; }
  }

  /* ---------------- tracers ---------------- */
  var tracers = [];
  function spawnTracer(a, b) {
    var g = new T.BufferGeometry().setFromPoints([a.clone(), b.clone()]);
    var m = new T.LineBasicMaterial({ color: 0x9ff5e0, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false });
    var l = new T.Line(g, m);
    l.frustumCulled = false;
    scene.add(l);
    tracers.push({ l: l, life: 0.07, max: 0.07 });
  }
  function updateTracers(dt) {
    for (var i = tracers.length - 1; i >= 0; i--) {
      var t = tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        scene.remove(t.l); t.l.geometry.dispose(); t.l.material.dispose();
        tracers.splice(i, 1);
      } else {
        t.l.material.opacity = 0.9 * (t.life / t.max);
      }
    }
  }

  /* ---------------- audio (synthesized) ---------------- */
  var AC = null, master = null, noiseBuf = null;
  function ensureAudio() {
    if (AC) { if (AC.state === "suspended") { try { AC.resume(); } catch (e) { } } return; }
    try {
      var Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return;
      AC = new Ctor();
      master = AC.createGain(); master.gain.value = 0.32; master.connect(AC.destination);
    } catch (e) { AC = null; }
  }
  function getNoise() {
    if (noiseBuf) return noiseBuf;
    var len = Math.floor(AC.sampleRate * 0.5);
    noiseBuf = AC.createBuffer(1, len, AC.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!AC) return;
    var t0 = AC.currentTime + (delay || 0);
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type || "square";
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function noiseHit(dur, vol, freq, delay, type) {
    if (!AC) return;
    var t0 = AC.currentTime + (delay || 0);
    var src = AC.createBufferSource(); src.buffer = getNoise();
    var f = AC.createBiquadFilter(); f.type = type || "lowpass";
    f.frequency.setValueAtTime(freq, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.3), t0 + dur);
    var g = AC.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t0); src.stop(t0 + dur + 0.03);
  }
  function sfxShoot() { noiseHit(0.09, 0.5, 1900); tone(210 + Math.random() * 40, 0.08, "square", 0.16, 60); }
  function sfxHit() { tone(1400 + Math.random() * 220, 0.05, "square", 0.15, 900); }
  function sfxKill() { noiseHit(0.36, 0.6, 900); tone(120, 0.36, "sawtooth", 0.24, 40); }
  function sfxHurt() { tone(160, 0.2, "sawtooth", 0.3, 70); noiseHit(0.12, 0.3, 500); }
  function sfxEmpty() { tone(900, 0.04, "square", 0.12, 500); }
  function sfxReload() { tone(300, 0.06, "square", 0.12, 200); tone(430, 0.07, "square", 0.12, 260, 0.4); }
  function sfxReloadDone() { tone(600, 0.05, "square", 0.14, 900); }
  function sfxWave() { tone(330, 0.16, "triangle", 0.25, 330); tone(495, 0.22, "triangle", 0.25, 495, 0.14); }
  function sfxEnemyShot() { tone(520, 0.09, "sawtooth", 0.09, 200); }

  /* ---------------- game state ---------------- */
  var phase = "menu"; // menu | playing | over
  var paused = false;
  var nowMs = 0;
  var player = { pos: new T.Vector3(0, 0, 6), yaw: 0, pitch: 0, bob: 0, moveAmt: 0 };
  var hp = MAXHP, score = 0, kills = 0, wave = 0, ammo = AMMO_MAX;
  var reloading = false, reloadT = 0;
  var nextShot = 0, recoil = 0;
  var firing = false, mouseDown = false;
  var keys = {};
  var trauma = 0, hurtFlash = 0;
  var muzzleT = 0, hitmT = 0, critT = 0;
  var toSpawn = 0, maxAlive = 5, spawnT = 0, intermission = 0;
  var hadLock = false;
  var isTouch = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
  var joy = { x: 0, y: 0, active: false, id: -1, ox: 0, oy: 0 };
  var lookTouch = { id: -1, lx: 0, ly: 0 };

  var enemies = [];
  var enemyGroups = [];
  var projectiles = [];

  var tmpV1 = new T.Vector3(), tmpV2 = new T.Vector3(), tmpV3 = new T.Vector3();
  var ray = new T.Raycaster();
  ray.near = 0.1;
  ray.camera = camera;

  /* ---------------- enemies ---------------- */
  var orbGeo = new T.SphereGeometry(0.15, 12, 10);
  var orbHaloGeo = new T.SphereGeometry(0.36, 12, 10);
  var orbMat = new T.MeshBasicMaterial({ color: COL_RO });
  var orbHaloMat = new T.MeshBasicMaterial({ color: COL_RO, transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false });
  var enemyAuraMat = new T.SpriteMaterial({ map: glowTex, color: COL_RO, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false });

  function makeEnemyMesh(type) {
    var g = new T.Group();
    g.scale.setScalar(1.3);
    var dark = new T.MeshStandardMaterial({ color: type === 1 ? 0x2a1f2a : 0x1c2230, roughness: 0.5, metalness: 0.7 });
    var glow = new T.MeshStandardMaterial({ color: 0x330a12, emissive: COL_RO, emissiveIntensity: 2.2, roughness: 0.3 });
    var eyeMat = new T.MeshBasicMaterial({ color: 0xffd0d6 });
    if (type === 0) {
      var body = new T.Mesh(new T.OctahedronGeometry(0.5, 0), dark); body.position.y = 1.55;
      var ring = new T.Mesh(new T.TorusGeometry(0.72, 0.045, 8, 28), glow); ring.rotation.x = Math.PI / 2; ring.position.y = 1.55;
      var eye = new T.Mesh(new T.SphereGeometry(0.15, 12, 10), eyeMat); eye.position.set(0, 1.55, -0.42);
      var finL = new T.Mesh(new T.BoxGeometry(0.08, 0.42, 0.3), dark); finL.position.set(-0.56, 1.55, 0.1);
      var finR = new T.Mesh(new T.BoxGeometry(0.08, 0.42, 0.3), dark); finR.position.set(0.56, 1.55, 0.1);
      var core = new T.Mesh(new T.SphereGeometry(0.19, 10, 8), glow); core.position.y = 1.55;
      g.add(body, ring, eye, finL, finR, core);
    } else {
      var torso = new T.Mesh(new T.BoxGeometry(1.05, 1.15, 0.8), dark); torso.position.y = 1.25;
      var head = new T.Mesh(new T.BoxGeometry(0.55, 0.4, 0.5), dark); head.position.y = 2.05;
      var visor = new T.Mesh(new T.BoxGeometry(0.46, 0.1, 0.06), glow); visor.position.set(0, 2.07, -0.26);
      var eye2 = new T.Mesh(new T.SphereGeometry(0.11, 10, 8), eyeMat); eye2.position.set(0, 2.07, -0.3);
      var shL = new T.Mesh(new T.BoxGeometry(0.42, 0.42, 0.55), dark); shL.position.set(-0.76, 1.72, 0);
      var shR = new T.Mesh(new T.BoxGeometry(0.42, 0.42, 0.55), dark); shR.position.set(0.76, 1.72, 0);
      var chest = new T.Mesh(new T.BoxGeometry(0.38, 0.38, 0.06), glow); chest.position.set(0, 1.3, -0.42);
      var base = new T.Mesh(new T.CylinderGeometry(0.5, 0.72, 0.5, 6), dark); base.position.y = 0.45;
      var glowBase = new T.Mesh(new T.TorusGeometry(0.64, 0.05, 6, 20), glow); glowBase.rotation.x = Math.PI / 2; glowBase.position.y = 0.3;
      g.add(torso, head, visor, eye2, shL, shR, chest, base, glowBase);
    }
    // هالة توهج شفافة تجعل العدو واضحًا من مسافة بعيدة
    var aura = new T.Sprite(enemyAuraMat.clone());
    aura.position.y = type === 1 ? 1.3 : 1.55;
    aura.scale.setScalar(type === 1 ? 3.6 : 2.8);
    aura.raycast = function () { }; // لا تدخل في فحص الإصابة (تحتاج raycaster.camera)
    g.add(aura);
    g.userData.aura = aura;
    g.userData.glowMat = glow;
    return g;
  }

  function rootEnemy(obj) {
    while (obj) {
      if (obj.userData && obj.userData.enemy) return obj.userData.enemy;
      obj = obj.parent;
    }
    return null;
  }

  function spawnEnemy() {
    var type = (wave >= 2 && Math.random() < Math.min(0.35, 0.06 + wave * 0.045)) ? 1 : 0;
    var ang = Math.random() * Math.PI * 2;
    var dist = 20 + Math.random() * 11;
    var x = clamp(player.pos.x + Math.cos(ang) * dist, -ARENA + 2, ARENA - 2);
    var z = clamp(player.pos.z + Math.sin(ang) * dist, -ARENA + 2, ARENA - 2);
    // keep off pillars
    var pt = { x: x, z: z };
    collideCircle(pt, type === 1 ? 1.0 : 0.8);
    x = pt.x; z = pt.z;
    var mesh = makeEnemyMesh(type);
    mesh.position.set(x, 0, z);
    var e = {
      type: type,
      group: mesh,
      hp: type === 1 ? 130 + wave * 16 : 42 + wave * 8,
      maxHp: type === 1 ? 130 + wave * 16 : 42 + wave * 8,
      speed: type === 1 ? 1.7 + Math.min(1.2, wave * 0.08) : 3.0 + Math.min(1.6, wave * 0.12),
      radius: type === 1 ? 1.05 : 0.7,
      fireCd: 1.2 + Math.random() * 1.4,
      fireEvery: type === 1 ? 2.4 : 1.9,
      flash: 0,
      strafeDir: Math.random() < 0.5 ? -1 : 1,
      strafeT: 0.8 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      dead: false
    };
    mesh.userData.enemy = e;
    mesh.rotation.y = Math.atan2(-(player.pos.x - x), -(player.pos.z - z));
    scene.add(mesh);
    enemies.push(e);
    enemyGroups.push(mesh);
    spawnParticles(x, 1.4, z, 18, COL_RO, 4, 1.5, true);
  }

  function killEnemy(e) {
    if (e.dead) return;
    e.dead = true;
    var p = e.group.position;
    spawnParticles(p.x, e.type === 1 ? 1.4 : 1.55, p.z, e.type === 1 ? 64 : 40, COL_RO, 9, 2.2, true);
    spawnParticles(p.x, e.type === 1 ? 1.4 : 1.55, p.z, e.type === 1 ? 24 : 14, COL_AM, 6, 1.4, true);
    scene.remove(e.group);
    var i = enemies.indexOf(e); if (i >= 0) enemies.splice(i, 1);
    var j = enemyGroups.indexOf(e.group); if (j >= 0) enemyGroups.splice(j, 1);
    kills++;
    var base = e.type === 1 ? 250 : 100;
    score += Math.round(base * (1 + (wave - 1) * 0.1));
    addShake(e.type === 1 ? 0.35 : 0.22);
    sfxKill();
    syncHud();
  }

  function damageEnemy(e, dmg, point, crit) {
    e.hp -= dmg;
    e.flash = 1;
    spawnParticles(point.x, point.y, point.z, crit ? 14 : 8, crit ? COL_AM : 0xffd0d6, crit ? 7 : 5, 0.6, true);
    hitmT = 0.14; if (crit) critT = 0.18;
    sfxHit();
    if (crit) { score += 25; syncHud(); }
    if (e.hp <= 0) killEnemy(e);
  }

  function updateEnemy(e, dt, t) {
    var p = e.group.position;
    var dx = player.pos.x - p.x, dz = player.pos.z - p.z;
    var dist = Math.sqrt(dx * dx + dz * dz) || 0.001;
    var nx = dx / dist, nz = dz / dist;
    var want = e.type === 0 ? 10.5 : 7.5;
    var move = 0;
    if (dist > want + 2.5) move = 1; else if (dist < want - 3) move = -1;
    e.strafeT -= dt;
    if (e.strafeT <= 0) { e.strafeDir = Math.random() < 0.5 ? -1 : 1; e.strafeT = 1.1 + Math.random() * 1.8; }
    var tx = -nz * e.strafeDir, tz = nx * e.strafeDir;
    var vx = (nx * move + tx * 0.75) * e.speed;
    var vz = (nz * move + tz * 0.75) * e.speed;
    p.x += vx * dt; p.z += vz * dt;
    collideCircle(p, e.radius);
    p.x = clamp(p.x, -ARENA + 1, ARENA - 1);
    p.z = clamp(p.z, -ARENA + 1, ARENA - 1);
    p.y = e.type === 0 ? Math.sin(t * 0.0024 + e.phase) * 0.12 + 0.08 : 0;
    e.group.rotation.y = Math.atan2(-nx, -nz);

    // flash
    if (e.flash > 0) {
      e.flash -= dt;
      var gm = e.group.userData.glowMat;
      if (gm) {
        if (e.flash > 0) { gm.emissive.setRGB(1, 1, 1); gm.emissiveIntensity = 2.2 + e.flash * 9; }
        else { gm.emissive.setHex(COL_RO); gm.emissiveIntensity = 2.2; }
      }
      e.group.scale.setScalar(1.3 + Math.max(0, e.flash) * 0.18);
      var au = e.group.userData.aura;
      if (au) au.material.opacity = 0.55 + Math.max(0, e.flash) * 0.45;
    }

    // fire
    e.fireCd -= dt;
    if (e.fireCd <= 0 && dist < 34) {
      fireEnemyProjectile(e);
      e.fireCd = e.fireEvery * (0.78 + Math.random() * 0.44);
    }
  }

  function fireEnemyProjectile(e) {
    var p = e.group.position;
    var oy = e.type === 1 ? 2.4 : 2.0;
    tmpV1.set(p.x, p.y + oy, p.z);
    tmpV2.set(player.pos.x, 1.2, player.pos.z);
    var dir = tmpV2.clone().sub(tmpV1).normalize();
    dir.x += (Math.random() - 0.5) * 0.05;
    dir.y += (Math.random() - 0.5) * 0.035;
    dir.z += (Math.random() - 0.5) * 0.05;
    dir.normalize();
    var grp = new T.Group();
    grp.add(new T.Mesh(orbGeo, orbMat));
    grp.add(new T.Mesh(orbHaloGeo, orbHaloMat));
    grp.position.copy(tmpV1);
    scene.add(grp);
    projectiles.push({ mesh: grp, vel: dir.multiplyScalar(e.type === 1 ? 18 : 14.5), life: 4.5, dmg: e.type === 1 ? 14 : 9, r: 0.2 });
    sfxEnemyShot();
  }

  function updateProjectiles(dt) {
    for (var i = projectiles.length - 1; i >= 0; i--) {
      var pr = projectiles[i];
      pr.life -= dt;
      pr.mesh.position.addScaledVector(pr.vel, dt);
      var pp = pr.mesh.position;
      var dx = pp.x - player.pos.x, dz = pp.z - player.pos.z;
      var dy = pp.y - 1.15;
      var hitP = (dx * dx + dz * dz < 0.42) && (dy > -1.15 && dy < 1.15);
      if (hitP) {
        spawnParticles(pp.x, pp.y, pp.z, 12, COL_RO, 5, 0.5, true);
        hurt(pr.dmg);
        removeProjectile(i);
        continue;
      }
      if (pr.life <= 0 || pointHitsWorld(pp, pr.r)) {
        spawnParticles(pp.x, Math.max(0.1, pp.y), pp.z, 7, COL_RO, 4, 0.6, true);
        removeProjectile(i);
      }
    }
  }
  function removeProjectile(i) {
    var pr = projectiles[i];
    scene.remove(pr.mesh);
    projectiles.splice(i, 1);
  }

  /* ---------------- player ---------------- */
  function addShake(v) { trauma = Math.min(1, trauma + v); }

  function hurt(dmg) {
    if (phase !== "playing" || paused) return;
    hp = Math.max(0, hp - dmg);
    hurtFlash = 1;
    addShake(0.3);
    sfxHurt();
    syncHud();
    if (hp <= 0) gameOver();
  }

  function startReload() {
    if (phase !== "playing" || paused || reloading || ammo >= AMMO_MAX) return;
    reloading = true; reloadT = 0;
    $("reloadBar").classList.add("on");
    sfxReload();
  }

  function updatePlayer(dt, t) {
    var ix = 0, iz = 0;
    if (keys.KeyW || keys.ArrowUp) iz -= 1;
    if (keys.KeyS || keys.ArrowDown) iz += 1;
    if (keys.KeyA || keys.ArrowLeft) ix -= 1;
    if (keys.KeyD || keys.ArrowRight) ix += 1;
    if (joy.active) { ix += joy.x; iz += joy.y; }
    var len = Math.sqrt(ix * ix + iz * iz);
    if (len > 1) { ix /= len; iz /= len; len = 1; }
    var sp = (keys.ShiftLeft || keys.ShiftRight) ? 10.5 : 7.0;
    var f = -iz;
    var sx = Math.sin(player.yaw), cx = Math.cos(player.yaw);
    var wx = (-sx * f + cx * ix) * sp;
    var wz = (-cx * f - sx * ix) * sp;
    player.pos.x += wx * dt;
    player.pos.z += wz * dt;
    collideCircle(player.pos, 0.45);
    player.pos.x = clamp(player.pos.x, -ARENA + 0.6, ARENA - 0.6);
    player.pos.z = clamp(player.pos.z, -ARENA + 0.6, ARENA - 0.6);

    player.moveAmt = Math.min(1, len);
    player.bob += dt * (len > 0.05 ? sp * 1.5 : 0);
    var bobY = len > 0.05 ? Math.sin(player.bob) * 0.045 : 0;

    camera.position.set(player.pos.x, EYE + bobY, player.pos.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
    // shake
    var s = trauma * trauma;
    camera.position.x += (Math.random() * 2 - 1) * s * 0.32;
    camera.position.y += (Math.random() * 2 - 1) * s * 0.28;
    camera.rotation.z = (Math.random() * 2 - 1) * s * 0.055;

    // gun recoil / bob / reload animation
    recoil = Math.max(0, recoil - dt * 6.5);
    var rl = reloading ? Math.sin(Math.min(1, reloadT / RELOAD_TIME) * Math.PI) : 0;
    gun.position.set(
      0.34 + Math.sin(player.bob * 0.5) * 0.006 * player.moveAmt,
      -0.26 + Math.sin(player.bob) * 0.009 * player.moveAmt - rl * 0.16,
      -0.46 + recoil * 0.11
    );
    gun.rotation.x = recoil * 0.16 - rl * 0.7;
    gun.rotation.z = -ix * 0.03;

    // reload
    if (reloading) {
      reloadT += dt;
      $("reloadFill").style.width = Math.min(100, (reloadT / RELOAD_TIME) * 100) + "%";
      if (reloadT >= RELOAD_TIME) {
        reloading = false; ammo = AMMO_MAX;
        $("reloadBar").classList.remove("on");
        $("reloadFill").style.width = "0%";
        sfxReloadDone();
        syncHud();
      }
    }
  }

  /* ---------------- shooting ---------------- */
  function muzzleWorld(out) {
    return muzzle.getWorldPosition(out);
  }

  function shoot() {
    if (phase !== "playing" || paused || reloading) return;
    if (nowMs < nextShot) return;
    if (ammo <= 0) { sfxEmpty(); startReload(); return; }
    ammo--; nextShot = nowMs + FIRE_MS;
    recoil = Math.min(1, recoil + 0.5);
    addShake(0.055);
    sfxShoot();
    syncHud();

    muzzleT = 0.055;
    muzzleFlash.visible = true;
    muzzleFlash.material.rotation = Math.random() * Math.PI;
    muzzleFlash.scale.setScalar(0.42 + Math.random() * 0.22);
    muzzleLight.intensity = 70;

    var dir = tmpV1.set(0, 0, -1).applyQuaternion(camera.quaternion);
    var spread = 0.007 + player.moveAmt * 0.009 + recoil * 0.01;
    dir.x += (Math.random() - 0.5) * spread * 2;
    dir.y += (Math.random() - 0.5) * spread * 2;
    dir.z += (Math.random() - 0.5) * spread * 2;
    dir.normalize();

    ray.set(camera.position, dir);
    ray.far = 140;
    var eHits = enemyGroups.length ? ray.intersectObjects(enemyGroups, true) : [];
    var wHits = ray.intersectObjects(worldMeshes, false);
    var eHit = eHits.length ? eHits[0] : null;
    var wHit = wHits.length ? wHits[0] : null;
    var end = tmpV2.copy(camera.position).addScaledVector(dir, 95);

    if (eHit && (!wHit || eHit.distance < wHit.distance)) {
      var e = rootEnemy(eHit.object);
      if (e) {
        var critY = e.type === 1 ? 2.35 : 2.05;
        var crit = eHit.point.y > critY;
        damageEnemy(e, crit ? 70 : 35, eHit.point, crit);
        end.copy(eHit.point);
      }
    } else if (wHit) {
      end.copy(wHit.point);
      spawnParticles(wHit.point.x, wHit.point.y + 0.02, wHit.point.z, 6, 0x9ff5e0, 4.5, 0.4, true);
    }
    muzzleWorld(tmpV3);
    if (tmpV3.distanceTo(end) > 1.2) spawnTracer(tmpV3, end);
  }

  /* ---------------- waves ---------------- */
  function banner(txt, sub) {
    var b = $("banner");
    $("bannerTxt").textContent = txt;
    $("bannerSub").textContent = sub || "";
    b.classList.remove("show");
    void b.offsetWidth;
    b.classList.add("show");
  }

  function startWave(n) {
    wave = n;
    toSpawn = 4 + Math.floor(n * 1.6);
    maxAlive = Math.min(8, 4 + Math.floor(n * 0.7));
    spawnT = 0.35;
    intermission = 0;
    banner("الموجة " + n, n === 1 ? "اقضِ على كل الأعداء" : toSpawn + " أعداء قادمون");
    sfxWave();
    syncHud();
  }

  function updateWave(dt) {
    if (intermission > 0) {
      intermission -= dt;
      if (intermission <= 0) startWave(wave + 1);
      return;
    }
    if (toSpawn > 0) {
      spawnT -= dt;
      if (spawnT <= 0 && enemies.length < maxAlive) {
        spawnEnemy(); toSpawn--;
        spawnT = Math.max(0.35, 1.15 - wave * 0.05);
      }
    } else if (enemies.length === 0) {
      intermission = 3.4;
      banner("تمت الموجة " + wave, "استعد…");
      hp = Math.min(MAXHP, hp + 15);
      syncHud();
    }
  }

  /* ---------------- HUD ---------------- */
  function syncHud() {
    $("hpFill").style.width = (hp / MAXHP * 100) + "%";
    $("hpTxt").textContent = Math.ceil(hp);
    $("hpBar").classList.toggle("low", hp <= 30);
    $("hpTxt").style.color = hp <= 30 ? "#ff5d73" : "#12d6a0";
    $("scoreTxt").textContent = score;
    $("waveTxt").textContent = wave;
    $("ammoTxt").textContent = ammo;
    $("ammoMax").textContent = "/ " + AMMO_MAX;
    $("ammoWrap").classList.toggle("low", ammo <= 6);
  }

  function updateFx(dt) {
    // particles / tracers
    updateParticles(dt);
    updateTracers(dt);

    // muzzle flash
    if (muzzleT > 0) {
      muzzleT -= dt;
      muzzleLight.intensity = Math.max(0, muzzleT / 0.055) * 70;
      if (muzzleT <= 0) { muzzleFlash.visible = false; muzzleLight.intensity = 0; }
    }
    // hitmarker
    var hm = $("hitm");
    if (hitmT > 0) {
      hitmT -= dt;
      hm.classList.add("on");
      hm.classList.toggle("crit", critT > 0);
      if (critT > 0) critT -= dt;
      $("cross").classList.add("hit");
      $("cross").classList.toggle("crit", critT > 0);
    } else {
      hm.classList.remove("on", "crit");
      $("cross").classList.remove("hit", "crit");
    }
    // trauma decay
    trauma = Math.max(0, trauma - dt * 1.5);
    // hurt vignette
    hurtFlash = Math.max(0, hurtFlash - dt * 2.6);
    $("vig").style.opacity = (hurtFlash * 0.9).toFixed(3);
    // low hp pulse
    var low = (phase === "playing" && hp > 0 && hp <= 30) ? (0.35 + 0.3 * Math.sin(nowMs * 0.008)) * (1 - hp / 30 * 0.3) : 0;
    $("lowhp").style.opacity = low.toFixed(3);

    // crosshair spread
    var gap = 6 + recoil * 9 + player.moveAmt * 4;
    $("cross").style.setProperty("--gap", gap.toFixed(1) + "px");

    // ambient: pad rings & pillar glows
    padRing.rotation.z += dt * 0.35;
    padRing2.rotation.z -= dt * 0.22;
    var pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.002);
    centerLight.intensity = 200 + pulse * 140;
    for (var i = 0; i < pillarGlows.length; i++) {
      var pg = pillarGlows[i];
      pg.mat.color.setHex(pg.base).multiplyScalar(0.75 + pulse * 0.35);
    }
  }

  function updateGame(dt) {
    updatePlayer(dt, nowMs);
    if (firing) shoot();
    for (var i = enemies.length - 1; i >= 0; i--) updateEnemy(enemies[i], dt, nowMs);
    updateProjectiles(dt);
    updateWave(dt);
    // reload bar
    if (!reloading) $("reloadFill").style.width = "0%";
  }

  /* ---------------- flow ---------------- */
  function resetAll() {
    for (var i = enemies.length - 1; i >= 0; i--) scene.remove(enemies[i].group);
    enemies.length = 0; enemyGroups.length = 0;
    for (var j = projectiles.length - 1; j >= 0; j--) scene.remove(projectiles[j].mesh);
    projectiles.length = 0;
    for (var k = tracers.length - 1; k >= 0; k--) { scene.remove(tracers[k].l); tracers[k].l.geometry.dispose(); tracers[k].l.material.dispose(); }
    tracers.length = 0;
    for (var q = 0; q < P_MAX; q++) { pLife[q] = 0; pCol[q * 3] = 0; pCol[q * 3 + 1] = 0; pCol[q * 3 + 2] = 0; pPos[q * 3 + 1] = -50; }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;

    hp = MAXHP; score = 0; kills = 0; wave = 0; ammo = AMMO_MAX;
    reloading = false; reloadT = 0; nextShot = 0; recoil = 0;
    firing = false; mouseDown = false; keys = {};
    trauma = 0; hurtFlash = 0; muzzleT = 0; hitmT = 0; critT = 0;
    toSpawn = 0; intermission = 0; spawnT = 0;
    paused = false;
    joy.active = false; joy.x = 0; joy.y = 0; $("joyKnob").style.transform = "";
    player.pos.set(0, 0, 6); player.yaw = 0; player.pitch = 0; player.bob = 0; player.moveAmt = 0;
    camera.position.set(0, EYE, 6); camera.rotation.set(0, 0, 0);
    $("reloadBar").classList.remove("on");
    $("ovPause").classList.add("hide");
    syncHud();
  }

  function startGame() {
    ensureAudio();
    resetAll();
    phase = "playing";
    $("ovStart").classList.add("hide");
    $("ovOver").classList.add("hide");
    $("hud").classList.add("on");
    $("touch").classList.toggle("on", isTouch);
    if (isTouch) document.body.classList.add("touch");
    requestLock();
    startWave(1);
    lastT = 0;
  }

  function gameOver() {
    phase = "over";
    firing = false; mouseDown = false;
    $("goScore").textContent = score;
    $("goWave").textContent = wave;
    $("goKills").textContent = kills;
    $("ovOver").classList.remove("hide");
    $("touch").classList.remove("on");
    sfxKill();
    if (document.pointerLockElement && document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) { } }
  }

  function requestLock() {
    if (isTouch || !canvas.requestPointerLock) return;
    try {
      var p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(function () { });
    } catch (e) { }
  }

  function setPaused(p) {
    if (phase !== "playing") return;
    paused = p;
    $("ovPause").classList.toggle("hide", !p);
    if (p) { firing = false; mouseDown = false; keys = {}; if (joy.active) { joy.active = false; joy.x = 0; joy.y = 0; $("joyKnob").style.transform = ""; } }
    lastT = 0;
  }

  document.addEventListener("pointerlockchange", function () {
    var locked = document.pointerLockElement === canvas;
    if (locked) { hadLock = true; setPaused(false); }
    else if (hadLock && phase === "playing") setPaused(true);
  });

  /* ---------------- input ---------------- */
  document.addEventListener("mousemove", function (e) {
    if (phase !== "playing" || paused) return;
    if (document.pointerLockElement === canvas || mouseDown) {
      player.yaw -= (e.movementX || 0) * SENS;
      player.pitch -= (e.movementY || 0) * SENS;
      player.pitch = clamp(player.pitch, -1.45, 1.45);
    }
  });
  canvas.addEventListener("mousedown", function (e) {
    if (e.button !== 0) return;
    if (phase === "playing" && !paused) {
      if (document.pointerLockElement !== canvas && !isTouch) requestLock();
      mouseDown = true; firing = true;
    }
  });
  window.addEventListener("mouseup", function () { mouseDown = false; firing = false; });
  window.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  window.addEventListener("keydown", function (e) {
    keys[e.code] = true;
    if (e.code === "KeyR" && phase === "playing" && !paused) startReload();
    if (e.code === "Escape" && phase === "playing" && !hadLock) setPaused(!paused);
    if (e.code === "Space" || e.code === "ArrowUp" || e.code === "ArrowDown" || e.code === "ArrowLeft" || e.code === "ArrowRight") e.preventDefault();
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });
  window.addEventListener("blur", function () { keys = {}; firing = false; mouseDown = false; });

  // overlays
  $("shStartBtn").addEventListener("click", function () { startGame(); });
  $("shAgainBtn").addEventListener("click", function () { startGame(); });
  $("ovPause").addEventListener("pointerdown", function () {
    if (isTouch || hadLock) requestLock();
    setPaused(false);
  });

  // touch controls
  function bindTouch() {
    if (!isTouch) return;
    document.body.classList.add("touch");
    var joyEl = $("joy"), knob = $("joyKnob");
    var fireBtn = $("fireBtn"), reloadBtn = $("reloadBtn");

    joyEl.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      if (joy.active) return;
      joy.active = true; joy.id = e.pointerId;
      var r = joyEl.getBoundingClientRect();
      joy.ox = r.left + r.width / 2; joy.oy = r.top + r.height / 2;
      try { joyEl.setPointerCapture(e.pointerId); } catch (err) { }
    });
    joyEl.addEventListener("pointermove", function (e) {
      if (!joy.active || e.pointerId !== joy.id) return;
      var dx = e.clientX - joy.ox, dy = e.clientY - joy.oy;
      var maxR = 48;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
      joy.x = dx / maxR; joy.y = dy / maxR;
      knob.style.transform = "translate(" + dx + "px," + dy + "px)";
    });
    function endJoy(e) {
      if (e.pointerId !== joy.id) return;
      joy.active = false; joy.id = -1; joy.x = 0; joy.y = 0;
      knob.style.transform = "";
    }
    joyEl.addEventListener("pointerup", endJoy);
    joyEl.addEventListener("pointercancel", endJoy);

    // look zone: any pointer on the canvas (not on controls) drags the view
    canvas.addEventListener("pointerdown", function (e) {
      if (phase !== "playing" || paused) return;
      if (lookTouch.id !== -1) return;
      lookTouch.id = e.pointerId; lookTouch.lx = e.clientX; lookTouch.ly = e.clientY;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { }
    });
    canvas.addEventListener("pointermove", function (e) {
      if (e.pointerId !== lookTouch.id) return;
      var dx = e.clientX - lookTouch.lx, dy = e.clientY - lookTouch.ly;
      lookTouch.lx = e.clientX; lookTouch.ly = e.clientY;
      player.yaw -= dx * 0.0045;
      player.pitch = clamp(player.pitch - dy * 0.0045, -1.45, 1.45);
    });
    function endLook(e) { if (e.pointerId === lookTouch.id) lookTouch.id = -1; }
    canvas.addEventListener("pointerup", endLook);
    canvas.addEventListener("pointercancel", endLook);

    fireBtn.addEventListener("pointerdown", function (e) {
      e.preventDefault(); fireBtn.classList.add("on"); firing = true;
      try { fireBtn.setPointerCapture(e.pointerId); } catch (err) { }
      if (phase === "playing" && !paused) shoot();
    });
    function endFire() { fireBtn.classList.remove("on"); firing = false; }
    fireBtn.addEventListener("pointerup", endFire);
    fireBtn.addEventListener("pointercancel", endFire);
    reloadBtn.addEventListener("pointerdown", function (e) { e.preventDefault(); startReload(); });
  }

  /* ---------------- loop ---------------- */
  var lastT = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    // dt من فرق الطوابع الزمنية لـ rAF فقط (لا mix مع performance.now) — بأمان دائماً >= 0
    var dt = lastT ? Math.min(0.05, Math.max(0, (t - lastT) / 1000)) : 0.016;
    lastT = t;
    nowMs = t;
    if (phase === "playing" && !paused) updateGame(dt);
    updateFx(dt);
    renderer.render(scene, camera);
  }

  window.addEventListener("resize", function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // initial camera view (menu shows the arena)
  camera.position.set(0, EYE, 6);
  camera.rotation.set(0, 0, 0);
  bindTouch();
  syncHud();
  requestAnimationFrame(frame);

  /* ---------------- debug/QA API ---------------- */
  window.__shooter = {
    state: function () {
      return {
        phase: phase, paused: paused, hp: hp, score: score, kills: kills, wave: wave, ammo: ammo,
        reloading: reloading, enemies: enemies.length, projectiles: projectiles.length,
        player: { x: +player.pos.x.toFixed(2), z: +player.pos.z.toFixed(2), yaw: +player.yaw.toFixed(3), pitch: +player.pitch.toFixed(3) },
        hasTHREE: !!T, renderer: renderer.info.render
      };
    },
    start: startGame,
    shoot: shoot,
    reload: startReload,
    setYaw: function (y) { player.yaw = y; },
    setPitch: function (p) { player.pitch = clamp(p, -1.45, 1.45); },
    setPos: function (x, z) { player.pos.set(x, 0, z); },
    spawn: function (type) { wave = Math.max(wave, 2); spawnEnemy(); return enemies.length; },
    enemies: function () { return enemies.map(function (e) { return { type: e.type, hp: e.hp, x: +e.group.position.x.toFixed(2), z: +e.group.position.z.toFixed(2) }; }); },
    setFiring: function (v) { firing = !!v; },
    fireRateMs: FIRE_MS,
    _dbg: function () { return { toSpawn: toSpawn, spawnT: spawnT, intermission: intermission, maxAlive: maxAlive, nowMs: nowMs }; },
    hurt: function (d) { hurt(d); },
    _cam: function () { return { rx: +camera.rotation.x.toFixed(3), ry: +camera.rotation.y.toFixed(3), rz: +camera.rotation.z.toFixed(3), px: +camera.position.x.toFixed(2), py: +camera.position.y.toFixed(2), pz: +camera.position.z.toFixed(2) }; }
  };
})();
