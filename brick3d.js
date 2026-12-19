/* ============================================================
   NEON BREAKER — 3D brick breaker (ملف مستقل)
   أسلوب: ساحة نيون، بدائيات flat-shaded، سماوي #12d6a0 + كهرماني #ffb020،
   أحمر #ff5d73، بنفسجي #9b7bff، أزرق #4c8dff. يعتمد على window.THREE من three.min.js.
   ============================================================ */
(function () {
  "use strict";
  var T = window.THREE;
  var $ = function (id) { return document.getElementById(id); };
  if (!T) { var sb = $("brStartBtn"); if (sb) { sb.textContent = "تعذر تحميل المحرك (three.min.js)"; sb.disabled = true; } return; }
  var canvas = $("c");
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  /* ---------------- constants ---------------- */
  var COL_CY = 0x12d6a0, COL_AM = 0xffb020, COL_RO = 0xff5d73, COL_VI = 0x9b7bff, COL_BL = 0x4c8dff;
  var FIELD_HALF = 10.5;           // نصف عرض الساحة (x من -10.5 إلى 10.5)
  var WALL_Y = 17;                 // ارتفاع الجدار الخلفي
  var BACK_Z = -12;                // عمق الجدار الخلفي
  var PADDLE_Y = 0.75, PADDLE_Z = 7, PADDLE_W = 4.2, PADDLE_H = 0.55, PADDLE_D = 1.1;
  var PADDLE_MIN = -FIELD_HALF + PADDLE_W / 2 + 0.2, PADDLE_MAX = FIELD_HALF - PADDLE_W / 2 - 0.2; // (للتوثيق — الحدود تُحسب ديناميكيًا عبر paddleHalfW)
  var PADDLE_TOP = PADDLE_Y + 0.36 + PADDLE_H / 2; // أعلى لوح المنصة (حيث ترتد الكرة)
  var BALL_R = 0.5;
  var BALL_SPEED = 17, BALL_SPEED_STEP = 0.55, BALL_SPEED_MAX = 30;
  var BRICK_W = 2.28, BRICK_H = 1.0, BRICK_D = 1.6, BRICK_GAP = 0.2;
  var BRICK_Z = -6.5;
  var GRID_COLS = 9;
  var BRICK_TOP_Y = 14.2, BRICK_ROW_GAP = 0.25; // مركز الصف العلوي — الصفوف تُبنى للأسفل منه (تبقى أسفل شريط HUD دائمًا)
  var LOST_Y = 0.25;               // تنخفض الكرة تحت هذه العتبة = فقدت محاولة
  var CEIL_Y = WALL_Y - 0.4;       // سقف الساحة (ترتد عنه الكرة)
  var LIVES_START = 3;
  // أنواع الطوب: hp = عدد الضربات، score = النقاط، color = اللون
  // (الفهرس في خرائط المستويات: 0 فراغ · 1 سماوي · 2 كهرماني · 3 أحمر بونص · 4 أزرق — تخزين b.hp يزيد بـ delta أدناه)
  var TYPES = [
    { id: 0, hp: 1, score: 10, color: COL_CY, name: "عادي" },
    { id: 1, hp: 1, score: 15, color: COL_CY, name: "عادي" },
    { id: 2, hp: 2, score: 25, color: COL_AM, name: "متين" },
    { id: 3, hp: 1, score: 40, color: COL_RO, name: "بونص" },
    { id: 4, hp: 3, score: 60, color: COL_BL, name: "صلب" }
  ];
  var COMBO_WINDOW = 0.9;          // ثوانٍ بين كل ضربة يحافظ على السلسلة
  var KEY_SPEED = 22;              // م/ث بتوجيه الكيبورد
  var STORAGE_KEY = "br_best";

  /* ---------------- renderer / scene ---------------- */
  var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  if ("outputColorSpace" in renderer) renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  var scene = new T.Scene();
  scene.background = new T.Color(0x070b14);
  scene.fog = new T.FogExp2(0x070b14, 0.011);

  var FOV = 46;
  var CAM = { x: 0, y: 0, z: 0 };
  var CAM_LOOK = { x: 0, y: 0, z: 0 };
  var camera = new T.PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 0.1, 300);
  // عرض الساحة كاملًا مهما كانت نسبة الشاشة (جوال أو كمبيوتر):
  //  - المسافة تكفي لاحتواء عرض جدار الطوب وعرض مستوى المنصة (الأقرب للكاميرا)
  //  - زاوية النظر تُحل بالتنصيف: أفقيًا → المنصة عند 84% من الأعلى؛ عموديًا → أعلى الطوب عند 20%
  function fitCamera() {
    var w = window.innerWidth, h = window.innerHeight;
    var aspect = w / h;
    camera.aspect = aspect;
    var tanV = Math.tan(FOV * Math.PI / 360);
    var halfW = (FIELD_HALF + 0.6) / (tanV * aspect);
    var paddleDist = (FIELD_HALF + 0.3) / (tanV * aspect) + (PADDLE_Z - BRICK_Z);
    var dist = Math.max(34, halfW, paddleDist);
    CAM.z = BRICK_Z + dist;
    CAM.y = 15;
    CAM.x = 0;
    CAM_LOOK.x = 0;
    CAM_LOOK.z = BRICK_Z;
    var landscape = aspect >= 1;
    var anchorY = landscape ? (PADDLE_Y + 0.71) : (BRICK_TOP_Y + BRICK_H / 2 + 6 * (BRICK_H + BRICK_ROW_GAP));
    var anchorZ = landscape ? PADDLE_Z : BRICK_Z;
    var target = landscape ? 0.80 : 0.12;
    var v = new T.Vector3();
    var lo = -40, hi = 60, mid = 0;
    for (var k = 0; k < 30; k++) {
      mid = (lo + hi) / 2;
      camera.position.set(CAM.x, CAM.y, CAM.z);
      camera.lookAt(0, mid, CAM_LOOK.z);
      camera.updateMatrixWorld(true);
      v.set(0, anchorY, anchorZ).project(camera);
      if ((1 - v.y) / 2 < target) lo = mid; else hi = mid; // زيادة mid تُنزل النقطة إلى أسفل الشاشة
    }
    CAM_LOOK.y = mid;
    camera.position.set(CAM.x, CAM.y, CAM.z);
    camera.lookAt(CAM_LOOK.x, CAM_LOOK.y, CAM_LOOK.z);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
  }
  fitCamera();
  scene.add(camera);

  /* ---------------- lights ---------------- */
  scene.add(new T.HemisphereLight(0x8fd8ff, 0x0a1018, 0.95));
  var sun = new T.DirectionalLight(0xbfe9ff, 1.5);
  sun.position.set(14, 30, 18);
  scene.add(sun);
  var frontLight = new T.PointLight(0x9fe8ff, 70, 46, 2);
  frontLight.position.set(0, 8, 12);
  scene.add(frontLight);
  // ضوء واحد متحرك فقط (يتبع الكرة) — تكلفة كل ضوء إضافي عالية على المعالجات البرمجية

  /* ---------------- procedural textures ---------------- */
  function makeGridTexture() {
    var c = document.createElement("canvas"); c.width = c.height = 256;
    var x = c.getContext("2d");
    x.fillStyle = "#0a1420"; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = "rgba(18,214,160,.5)"; x.lineWidth = 4; x.strokeRect(0, 0, 256, 256);
    x.strokeStyle = "rgba(18,214,160,.12)"; x.lineWidth = 1.5;
    for (var k = 1; k < 4; k++) {
      x.beginPath(); x.moveTo(k * 64, 0); x.lineTo(k * 64, 256);
      x.moveTo(0, k * 64); x.lineTo(256, k * 64); x.stroke();
    }
    var tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    if ("colorSpace" in tex) tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }
  function makePanelTexture() {
    var c = document.createElement("canvas"); c.width = c.height = 256;
    var x = c.getContext("2d");
    x.fillStyle = "#16242f"; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = "rgba(120,200,230,.18)"; x.lineWidth = 3;
    x.strokeRect(1.5, 1.5, 253, 253);
    x.beginPath(); x.moveTo(0, 128); x.lineTo(256, 128); x.moveTo(128, 0); x.lineTo(128, 256); x.stroke();
    x.fillStyle = "rgba(18,214,160,.7)";
    [[16, 16], [240, 16], [16, 240], [240, 240]].forEach(function (p) { x.fillRect(p[0] - 3, p[1] - 3, 6, 6); });
    var tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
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
    return new T.CanvasTexture(c);
  }
  var glowTex = makeGlowTexture();
  var gridTex = makeGridTexture();
  var panelTex = makePanelTexture();

  /* ---------------- arena (floor, walls, trims) ---------------- */
  gridTex.repeat.set(16, 16);
  var floor = new T.Mesh(new T.PlaneGeometry(90, 90), new T.MeshStandardMaterial({ map: gridTex, roughness: 0.9, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.02, 0);
  scene.add(floor);

  var wallMat = new T.MeshStandardMaterial({ color: 0x6f8ea6, map: panelTex, roughness: 0.72, metalness: 0.3, emissive: 0x0a1f2c, emissiveIntensity: 0.55 });
  var trimCy = new T.MeshBasicMaterial({ color: COL_CY });
  var trimAm = new T.MeshBasicMaterial({ color: COL_AM });
  var trimVi = new T.MeshBasicMaterial({ color: COL_VI });
  function addBox(geo, mat, x, y, z) { var m = new T.Mesh(geo, mat); m.position.set(x, y, z); scene.add(m); return m; }
  // back wall + side walls (long lane from the camera to the back wall)
  addBox(new T.BoxGeometry(FIELD_HALF * 2 + 2, WALL_Y + 4, 0.8), wallMat, 0, (WALL_Y + 4) / 2 - 1, BACK_Z - 0.4);
  addBox(new T.BoxGeometry(0.8, WALL_Y + 4, 46), wallMat, -FIELD_HALF - 0.4, (WALL_Y + 4) / 2 - 1, BACK_Z + 22);
  addBox(new T.BoxGeometry(0.8, WALL_Y + 4, 46), wallMat, FIELD_HALF + 0.4, (WALL_Y + 4) / 2 - 1, BACK_Z + 22);
  // glowing trims: back wall (bottom / top) + side walls (floor line, mid line, top line)
  addBox(new T.BoxGeometry(FIELD_HALF * 2, 0.16, 0.1), trimCy, 0, 0.12, BACK_Z + 0.06);
  addBox(new T.BoxGeometry(FIELD_HALF * 2, 0.16, 0.1), trimAm, 0, WALL_Y + 2.6, BACK_Z + 0.06);
  for (var si = -1; si <= 1; si += 2) {
    var sxw = si * (FIELD_HALF - 0.06);
    addBox(new T.BoxGeometry(0.1, 0.16, 46), trimCy, sxw, 0.12, BACK_Z + 22);
    addBox(new T.BoxGeometry(0.1, 0.12, 46), trimAm, sxw, 2.6, BACK_Z + 22);
    addBox(new T.BoxGeometry(0.1, 0.12, 46), trimVi, sxw, 6.4, BACK_Z + 22);
    addBox(new T.BoxGeometry(0.1, 0.16, 46), trimCy, sxw, WALL_Y + 2.6, BACK_Z + 22);
    // footer wall panels along the lane
    addBox(new T.BoxGeometry(0.84, 2.6, 46), wallMat, si * (FIELD_HALF + 0.4), 1.3, BACK_Z + 22);
  }
  // vertical neon columns on the back wall
  for (var ci = -2; ci <= 2; ci++) {
    addBox(new T.BoxGeometry(0.14, WALL_Y - 1.6, 0.12), (ci % 2 === 0) ? trimCy : trimAm, ci * 4.4, 8.6, BACK_Z + 0.1);
  }
  // floor lane markers (dashed cyan line down the middle of the lane, under the bricks)
  for (var lz = BACK_Z + 2; lz < 16; lz += 3.2) {
    addBox(new T.BoxGeometry(0.18, 0.03, 1.5), trimAm, 0, 0.02, lz);
  }
  // horizontal depth lines on the floor
  for (var lx = -9; lx <= 9; lx += 3) {
    addBox(new T.BoxGeometry(0.05, 0.025, 38), trimCy, lx, 0.018, 2);
  }
  // back wall sign: «NEON BREAKER»
  function makeSignTexture() {
    var c = document.createElement("canvas"); c.width = 1024; c.height = 128;
    var x = c.getContext("2d");
    x.clearRect(0, 0, 1024, 128); // خلفية شفافة — النص المضيء فقط
    x.font = "bold 92px 'Segoe UI', Tahoma, Arial, sans-serif";
    x.textAlign = "center"; x.textBaseline = "middle";
    x.shadowColor = "#12d6a0"; x.shadowBlur = 26;
    x.fillStyle = "#9ff5e0"; x.fillText("N E O N   B R E A K E R", 512, 62);
    x.shadowBlur = 0; x.fillStyle = "#ffb020";
    x.fillRect(60, 110, 904, 5);
    var tex = new T.CanvasTexture(c);
    if ("colorSpace" in tex) tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return tex;
  }
  var sign = new T.Mesh(new T.PlaneGeometry(15, 1.9), new T.MeshBasicMaterial({ map: makeSignTexture(), transparent: true, depthWrite: false }));
  sign.position.set(0, 18.9, BACK_Z + 0.12);
  scene.add(sign);

  /* ---------------- particles ---------------- */
  var P_MAX = 700;
  var pPos = new Float32Array(P_MAX * 3), pCol = new Float32Array(P_MAX * 3), pBase = new Float32Array(P_MAX * 3), pVel = new Float32Array(P_MAX * 3), pLife = new Float32Array(P_MAX), pMax = new Float32Array(P_MAX);
  var pGeo = new T.BufferGeometry();
  pGeo.setAttribute("position", new T.BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new T.BufferAttribute(pCol, 3));
  for (var pi = 0; pi < P_MAX; pi++) { pPos[pi * 3 + 1] = -50; }
  var pMat = new T.PointsMaterial({ size: 0.34, vertexColors: true, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false });
  var points = new T.Points(pGeo, pMat);
  points.frustumCulled = false;
  scene.add(points);
  var pCursor = 0;
  var tmpC = new T.Color();
  function spawnParticles(x, y, z, n, hex, speed, life, up) {
    tmpC.setHex(hex);
    for (var i = 0; i < n; i++) {
      var k = pCursor; pCursor = (pCursor + 1) % P_MAX;
      pPos[k * 3] = x + (Math.random() - 0.5) * 0.6;
      pPos[k * 3 + 1] = Math.max(0.05, y + (Math.random() - 0.5) * 0.6);
      pPos[k * 3 + 2] = z + (Math.random() - 0.5) * 0.6;
      var a = Math.random() * Math.PI * 2, e = Math.random() * (up ? 1.2 : 0.7) + 0.1, sp = speed * (0.35 + Math.random() * 0.75);
      pVel[k * 3] = Math.cos(a) * sp; pVel[k * 3 + 1] = Math.sin(e) * sp * (up ? 1.1 : 0.6); pVel[k * 3 + 2] = Math.sin(a) * sp;
      var b = 0.55 + Math.random() * 0.45;
      pBase[k * 3] = tmpC.r * b; pBase[k * 3 + 1] = tmpC.g * b; pBase[k * 3 + 2] = tmpC.b * b;
      pCol[k * 3] = pBase[k * 3]; pCol[k * 3 + 1] = pBase[k * 3 + 1]; pCol[k * 3 + 2] = pBase[k * 3 + 2];
      pLife[k] = pMax[k] = life * (0.6 + Math.random() * 0.6);
    }
  }
  function updateParticles(dt) {
    var any = false;
    for (var i = 0; i < P_MAX; i++) {
      if (pLife[i] <= 0) continue;
      any = true;
      pLife[i] -= dt;
      if (pLife[i] <= 0) { pPos[i * 3 + 1] = -50; pCol[i * 3] = pCol[i * 3 + 1] = pCol[i * 3 + 2] = 0; continue; }
      pVel[i * 3 + 1] -= 16 * dt;
      pPos[i * 3] += pVel[i * 3] * dt; pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt; pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      if (pPos[i * 3 + 1] < 0.05) { pPos[i * 3 + 1] = 0.05; pVel[i * 3 + 1] *= -0.35; pVel[i * 3] *= 0.7; pVel[i * 3 + 2] *= 0.7; }
      var f = Math.max(0, pLife[i] / pMax[i]);
      pCol[i * 3] = pBase[i * 3] * f; pCol[i * 3 + 1] = pBase[i * 3 + 1] * f; pCol[i * 3 + 2] = pBase[i * 3 + 2] * f;
    }
    if (any || points.userData.was != null) {
      pGeo.attributes.position.needsUpdate = true;
      pGeo.attributes.color.needsUpdate = true;
    }
    points.userData.was = any ? 1 : null;
  }

  /* ---------------- audio ---------------- */
  var AC = null, master = null, noiseBuf = null;
  function ensureAudio() {
    if (AC) { if (AC.state === "suspended") { try { AC.resume(); } catch (e) { } } return; }
    try {
      var Ctor = window.AudioContext || window.webkitAudioContext; if (!Ctor) return;
      AC = new Ctor();
      master = AC.createGain(); master.gain.value = 0.3; master.connect(AC.destination);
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
    if (!AC || !master) return;
    var t0 = AC.currentTime + (delay || 0);
    var o = AC.createOscillator(), g = AC.createGain();
    o.type = type || "square"; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function noiseHit(dur, vol, freq, delay) {
    if (!AC || !master) return;
    var t0 = AC.currentTime + (delay || 0);
    var src = AC.createBufferSource(); src.buffer = getNoise();
    var f = AC.createBiquadFilter(); f.type = "lowpass";
    f.frequency.setValueAtTime(freq, t0); f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.3), t0 + dur);
    var g = AC.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t0); src.stop(t0 + dur + 0.03);
  }
  function sfxPaddle() { tone(330, 0.08, "square", 0.17, 520); }
  function sfxWall() { tone(210, 0.06, "triangle", 0.13); }
  function sfxBrick(hp) { tone(620 - hp * 70, 0.07, "square", 0.16, 880 - hp * 60); noiseHit(0.05, 0.14, 2600); }
  function sfxBreak() { noiseHit(0.16, 0.26, 1800); tone(880, 0.12, "triangle", 0.16, 1320); }
  function sfxLaunch() { tone(260, 0.16, "sawtooth", 0.14, 660); }
  function sfxLost() { tone(300, 0.35, "sawtooth", 0.2, 80); noiseHit(0.2, 0.22, 500); }
  function sfxLevel() { tone(523, 0.12, "triangle", 0.2); tone(659, 0.12, "triangle", 0.2, 659, 0.1); tone(784, 0.12, "triangle", 0.2, 784, 0.2); tone(1046, 0.3, "triangle", 0.22, 1046, 0.3); }
  function sfxOver() { tone(392, 0.22, "sawtooth", 0.2, 196); tone(262, 0.4, "sawtooth", 0.2, 110, 0.2); }
  function sfxBonus() { tone(660, 0.09, "triangle", 0.2); tone(880, 0.09, "triangle", 0.2, 880, 0.08); tone(1175, 0.22, "triangle", 0.22, 1175, 0.16); }

  /* ---------------- game state ---------------- */
  var phase = "menu"; // menu | playing | levelclear | over
  var paused = false;
  var nowMs = 0, lastT = 0;
  var score = 0, level = 1, lives = LIVES_START, bestScore = 0, bestLevel = 1;
  var combo = 0, comboT = 0, bricksLeft = 0, levelClearAt = 0, levelMsgT = 0;
  var wideT = 0, WIDE_TIME = 8, wideK = 0; // مكافأة المنصة العريضة من الطوب البونص (wideK: 0..1 متحرك ناعم)
  function paddleHalfW() { return PADDLE_W / 2 * (1 + 0.35 * wideK); }
  var keys = {};
  var isTouch = ("ontouchstart" in window) || (navigator.maxTouchPoints > 0);
  var touch = { left: false, right: false };
  var pointerX = null;
  var shiftT = 0; // اهتزاز الكاميرا
  var bricks = []; // { mesh, x, y, z, hp, maxHp, type, alive, glowMat, hitT }
  var brickGeo = new T.BoxGeometry(BRICK_W, BRICK_H, BRICK_D);

  try { var st = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); if (st && typeof st.score === "number") { bestScore = st.score; bestLevel = Math.max(1, st.level | 0); } } catch (e) { }

  /* ---------------- paddle ---------------- */
  var paddle = new T.Group();
  (function buildPaddle() {
    var bodyMat = new T.MeshStandardMaterial({ color: 0x123c36, roughness: 0.4, metalness: 0.75 });
    var body = new T.Mesh(new T.BoxGeometry(PADDLE_W, PADDLE_H, PADDLE_D), bodyMat);
    body.position.y = 0.35; paddle.add(body);
    var glowMat = new T.MeshBasicMaterial({ color: COL_CY });
    var runes = [-1.35, -0.45, 0.45, 1.35];
    for (var i = 0; i < runes.length; i++) {
      var r = new T.Mesh(new T.BoxGeometry(0.42, 0.1, 0.62), glowMat);
      r.position.set(runes[i], PADDLE_H + 0.36, 0); paddle.add(r);
    }
    var stripeL = new T.Mesh(new T.BoxGeometry(0.12, 0.3, PADDLE_D + 0.06), glowMat);
    stripeL.position.set(-PADDLE_W / 2 + 0.12, 0.35, 0); paddle.add(stripeL);
    var stripeR = stripeL.clone(); stripeR.position.x = PADDLE_W / 2 - 0.12; paddle.add(stripeR);
    var face = new T.Mesh(new T.BoxGeometry(PADDLE_W - 0.9, 0.06, 0.5), new T.MeshStandardMaterial({ color: 0x0b1a20, roughness: 0.2, metalness: 0.9 }));
    face.position.set(0, PADDLE_H + 0.36, 0); paddle.add(face);
    var aura = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: COL_CY, transparent: true, opacity: 0.36, blending: T.AdditiveBlending, depthWrite: false }));
    aura.scale.set(8, 4.2, 1); aura.position.y = 0.25; paddle.add(aura);
    paddle.position.set(0, 0, PADDLE_Z);
    scene.add(paddle);
  })();
  var paddleX = 0, paddleTarget = null, paddleHitFx = 0, paddleVX = 0;

  /* ---------------- ball ---------------- */
  var ball = new T.Mesh(new T.SphereGeometry(BALL_R, 20, 14), new T.MeshBasicMaterial({ color: 0xd9fff4 }));
  var ballHalo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: COL_CY, transparent: true, opacity: 0.75, blending: T.AdditiveBlending, depthWrite: false }));
  ballHalo.scale.set(3.4, 3.4, 1);
  scene.add(ballHalo);
  scene.add(ball);
  var bx = 0, by = 1.15, bz = PADDLE_Z - 0.3, bvx = 0, bvy = 0, bvz = 0;
  var ballOnPaddle = true, ballSpeed = BALL_SPEED;
  // trail: أثر مضيء خلف الكرة
  var TRAIL = 26, trailArr = [];
  var trailGeo = new T.BufferGeometry();
  var trPos = new Float32Array(TRAIL * 3), trCol = new Float32Array(TRAIL * 3);
  trailGeo.setAttribute("position", new T.BufferAttribute(trPos, 3));
  trailGeo.setAttribute("color", new T.BufferAttribute(trCol, 3));
  var trail = new T.Points(trailGeo, new T.PointsMaterial({ size: 0.42, vertexColors: true, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false }));
  trail.frustumCulled = false;
  scene.add(trail);
  for (var ti = 0; ti < TRAIL; ti++) { trPos[ti * 3 + 1] = -50; trailArr.push({ x: 0, y: -50, z: 0 }); }
  var trailHead = 0;
  function pushTrail(x, y, z) {
    trailArr[trailHead].x = x; trailArr[trailHead].y = y; trailArr[trailHead].z = z;
    trailHead = (trailHead + 1) % TRAIL;
    for (var i = 0; i < TRAIL; i++) {
      var p = trailArr[(trailHead + i) % TRAIL];
      var f = (i / TRAIL);
      trPos[i * 3] = p.x; trPos[i * 3 + 1] = p.y; trPos[i * 3 + 2] = p.z;
      trCol[i * 3] = 0.07 * f * f; trCol[i * 3 + 1] = 0.84 * f * f; trCol[i * 3 + 2] = 0.62 * f * f;
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
  }
  function clearTrail() {
    for (var i = 0; i < TRAIL; i++) { trailArr[i].y = -50; trPos[i * 3 + 1] = -50; trCol[i * 3] = trCol[i * 3 + 1] = trCol[i * 3 + 2] = 0; }
    trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true;
  }

  // shadow blob under the ball & paddle (visual grounding)
  var shadowMat = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
  var ballShadow = new T.Mesh(new T.CircleGeometry(BALL_R * 1.25, 18), shadowMat);
  ballShadow.rotation.x = -Math.PI / 2; ballShadow.position.y = 0.012;
  scene.add(ballShadow);
  var paddleShadow = new T.Mesh(new T.PlaneGeometry(PADDLE_W + 0.6, PADDLE_D + 0.5), shadowMat.clone());
  paddleShadow.rotation.x = -Math.PI / 2; paddleShadow.position.y = 0.011;
  scene.add(paddleShadow);

  /* ---------------- levels ---------------- */
  // كل مستوى: خريطة صفوف (من الأسفل للأعلى) + سرعة + أنماط
  // كل مستوى: خريطة صفوف (من الأسفل للأعلى) — 0 فراغ، 1 سماوي (ضربة)، 2 كهرماني (ضربتان)، 3 أحمر بونص (ضربة)، 4 أزرق (3 ضربات)
  var LEVELS = [
    {
      name: "البداية", speed: 17,
      rows: [
        [0, 0, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 1, 1, 1, 0, 1, 0],
        [1, 1, 1, 1, 3, 1, 1, 1, 1],
        [1, 1, 1, 1, 1, 1, 1, 1, 1],
        [1, 1, 0, 1, 1, 1, 0, 1, 1]
      ]
    },
    {
      name: "الجدران", speed: 17.8,
      rows: [
        [2, 0, 0, 0, 3, 0, 0, 0, 2],
        [1, 1, 0, 0, 0, 0, 0, 1, 1],
        [1, 1, 1, 0, 1, 0, 1, 1, 1],
        [2, 1, 1, 1, 3, 1, 1, 1, 2],
        [0, 2, 1, 1, 1, 1, 1, 2, 0],
        [0, 0, 2, 0, 0, 0, 2, 0, 0]
      ]
    },
    {
      name: "الهرم", speed: 18.6,
      rows: [
        [0, 0, 0, 0, 4, 0, 0, 0, 0],
        [0, 0, 0, 1, 2, 1, 0, 0, 0],
        [0, 0, 1, 2, 3, 2, 1, 0, 0],
        [0, 1, 2, 3, 2, 3, 2, 1, 0],
        [1, 2, 3, 2, 3, 2, 3, 2, 1],
        [2, 1, 2, 1, 2, 1, 2, 1, 2]
      ]
    },
    {
      name: "القلعة", speed: 19.4,
      rows: [
        [4, 1, 1, 1, 4, 1, 1, 1, 4],
        [1, 0, 1, 0, 1, 0, 1, 0, 1],
        [1, 1, 0, 1, 0, 1, 0, 1, 1],
        [4, 0, 1, 1, 1, 1, 1, 0, 4],
        [1, 1, 1, 3, 1, 3, 1, 1, 1],
        [2, 0, 1, 1, 3, 1, 1, 0, 2],
        [0, 2, 0, 1, 1, 1, 0, 2, 0]
      ]
    },
    {
      name: "العاصفة", speed: 20.2,
      rows: [
        [4, 4, 0, 4, 4, 4, 0, 4, 4],
        [3, 0, 3, 2, 3, 2, 3, 0, 3],
        [2, 2, 1, 2, 3, 2, 1, 2, 2],
        [0, 3, 0, 3, 4, 3, 0, 3, 0],
        [2, 1, 2, 1, 3, 1, 2, 1, 2],
        [0, 1, 1, 1, 1, 1, 1, 1, 0]
      ]
    },
    {
      name: "الخلود", speed: 21,
      rows: [
        [4, 3, 4, 3, 4, 3, 4, 3, 4],
        [3, 0, 3, 0, 3, 0, 3, 0, 3],
        [4, 2, 4, 2, 3, 2, 4, 2, 4],
        [0, 4, 0, 4, 4, 4, 0, 4, 0],
        [3, 2, 3, 2, 3, 2, 3, 2, 3],
        [2, 0, 2, 0, 2, 0, 2, 0, 2],
        [1, 3, 1, 3, 4, 3, 1, 3, 1]
      ]
    }
  ];
  function levelDef(n) {
    var base = LEVELS[(n - 1) % LEVELS.length];
    var loops = Math.floor((n - 1) / LEVELS.length); // بعد اكتمال جميع المستويات نُعيدها أسرع وأقوى
    return { name: base.name, speed: base.speed + loops * 1.4, rows: base.rows, loops: loops };
  }

  function disposeBricks() {
    for (var i = 0; i < bricks.length; i++) {
      scene.remove(bricks[i].mesh);
      if (bricks[i].glowMat) bricks[i].glowMat.dispose();
      bricks[i].mesh.material.dispose();
    }
    bricks.length = 0;
  }
  // إطار النيون الموحد (شريط مركزي + 4 قضبان حول الحواف) كهندسة واحدة مشتركة => mesh واحد لكل طوبة بدل 5 (أداء أعلى بكثير)
  var frameGeo = (function () {
    var parts = [
      [BRICK_W * 0.7, BRICK_H * 0.16, 0.08, 0, 0, BRICK_D / 2 + 0.03],
      [BRICK_W + 0.08, 0.09, 0.05, 0, BRICK_H / 2, BRICK_D / 2 + 0.02],
      [BRICK_W + 0.08, 0.09, 0.05, 0, -BRICK_H / 2, BRICK_D / 2 + 0.02],
      [0.09, BRICK_H + 0.08, 0.05, -BRICK_W / 2, 0, BRICK_D / 2 + 0.02],
      [0.09, BRICK_H + 0.08, 0.05, BRICK_W / 2, 0, BRICK_D / 2 + 0.02]
    ];
    var pos = [], idx = [], vi = 0;
    parts.forEach(function (p) {
      var g = new T.BoxGeometry(p[0], p[1], p[2]).toNonIndexed();
      var a = g.attributes.position.array;
      for (var k = 0; k < a.length; k += 3) { pos.push(a[k] + p[3], a[k + 1] + p[4], a[k + 2] + p[5]); }
      var n = a.length / 3;
      for (var v = 0; v < n; v++) idx.push(vi + v);
      vi += n;
      g.dispose();
    });
    var geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.BufferAttribute(new Float32Array(pos), 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  })();
  function buildBricks(def) {
    disposeBricks();
    bricksLeft = 0;
    var rows = def.rows;
    var nRows = rows.length;
    // الصف الأخير (الأعلى) عند BRICK_TOP_Y والصفوف تُبنى للأسفل نحو اللاعب
    for (var r = 0; r < nRows; r++) {
      var row = rows[r];
      for (var c = 0; c < GRID_COLS; c++) {
        var t = row[c];
        if (t === 0 || t == null) continue;
        var type = TYPES[t] || TYPES[0];
        var hp = type.hp + (t === 3 ? 0 : (def.loops || 0)); // في الدورات اللاحقة طوب أقوى (البونص يبقى ضربة واحدة)
        var x = (c - (GRID_COLS - 1) / 2) * (BRICK_W + BRICK_GAP);
        var y = BRICK_TOP_Y - (nRows - 1 - r) * (BRICK_H + BRICK_ROW_GAP);
        var z = BRICK_Z;
        var mat = new T.MeshStandardMaterial({ color: type.color, roughness: 0.35, metalness: 0.55, emissive: type.color, emissiveIntensity: 0.28 });
        var mesh = new T.Mesh(brickGeo, mat);
        mesh.position.set(x, y, z);
        var glowMat = new T.MeshBasicMaterial({ color: type.color });
        var frame = new T.Mesh(frameGeo, glowMat);
        mesh.add(frame);
        scene.add(mesh);
        bricks.push({ mesh: mesh, frame: frame, x: x, y: y, z: z, hp: hp, maxHp: hp, type: type, alive: true, glowMat: glowMat, hitT: 0, seed: Math.random() * 10, baseY: y });
        bricksLeft++;
      }
    }
  }
  function refreshBrickVisual(b) {
    var f = b.hp / b.maxHp;
    var col = b.type.color;
    b.mesh.material.emissiveIntensity = 0.22 + 0.3 * f;
    b.mesh.material.color.setHex(col).multiplyScalar(0.65 + 0.35 * f);
    b.glowMat.color.setHex(col).multiplyScalar(0.55 + 0.45 * f);
    if (b.frame) b.frame.scale.setScalar(Math.max(0.35, 0.55 + 0.45 * f));
  }

  /* ---------------- HUD ---------------- */
  function updateHud() {
    $("scoreTxt").textContent = score;
    $("lvlTxt").textContent = level;
    var l = "";
    for (var i = 0; i < LIVES_START; i++) l += i < lives ? "❤" : "🖤";
    $("livesTxt").textContent = l;
  }
  function banner(txt, sub) {
    var b = $("banner");
    $("bannerTxt").textContent = txt;
    $("bannerSub").textContent = sub || "";
    b.classList.remove("show");
    void b.offsetWidth;
    b.classList.add("show");
  }
  function showCombo() {
    var el = $("combo");
    if (combo >= 2) { el.textContent = "×" + combo + " سلسلة!"; el.classList.add("on"); }
    else el.classList.remove("on");
  }

  /* ---------------- helpers ---------------- */
  function addShake(v) { shiftT = Math.min(1, shiftT + v); }
  function saveBest() {
    if (score > bestScore) bestScore = score;
    if (level > bestLevel) bestLevel = level;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ score: bestScore, level: bestLevel })); } catch (e) { }
  }
  var REST_Y = PADDLE_TOP + BALL_R;
  function resetBallOnPaddle() {
    ballOnPaddle = true;
    ballSpeed = BALL_SPEED;
    bx = paddleX; by = REST_Y; bz = PADDLE_Z;
    bvx = 0; bvy = 0; bvz = 0;
    combo = 0; comboT = 0; showCombo();
    clearTrail();
  }
  function launchBall() {
    if (phase !== "playing" || paused || !ballOnPaddle) return;
    ballOnPaddle = false;
    // زاوية انطلاق عشوائية لطيفة بعيدًا عن الخط الأفقي الممل
    var ang = (Math.random() - 0.5) * 0.8; // راديان حول الأعلى
    var sp = ballSpeed;
    bvx = Math.sin(ang) * sp; bvy = Math.cos(ang) * sp; bvz = -sp;
    sfxLaunch();
    banner("انطلق!", "");
  }
  function levelClear() {
    phase = "levelclear";
    levelClearAt = nowMs + 1900; // ساعة الحائط — لا تتأثر ببطء الإطارات
    levelMsgT = 2.0;
    saveBest();
    sfxLevel();
    banner("أحسنت! المستوى " + level + " مكتمل", "استعد للمستوى " + (level + 1));
  }
  function gameOver() {
    phase = "over";
    saveBest();
    $("goScore").textContent = score;
    $("goLvl").textContent = level;
    $("ovOver").classList.remove("hide");
    $("touch").classList.remove("on");
    $("hud").classList.remove("on");
    $("combo").classList.remove("on");
    sfxOver();
  }
  function startGame() {
    ensureAudio();
    disposeBricks();
    score = 0; level = 1; lives = LIVES_START;
    combo = 0; comboT = 0; shiftT = 0;
    wideT = 0; wideK = 0;
    paddleX = 0; paddleTarget = null; paddleVX = 0;
    paddle.position.x = 0;
    keys = {}; touch.left = touch.right = false; pointerX = null;
    paused = false;
    $("ovStart").classList.add("hide");
    $("ovPause").classList.add("hide");
    $("ovOver").classList.add("hide");
    $("hud").classList.add("on");
    $("touch").classList.toggle("on", isTouch);
    if (isTouch) document.body.classList.add("touch");
    loadLevel(1);
    lastT = 0;
  }
  function loadLevel(n) {
    level = n;
    var def = levelDef(n);
    buildBricks(def);
    BALL_SPEED = def.speed;
    phase = "playing";
    wideT = 0; wideK = 0;
    resetBallOnPaddle();
    updateHud();
    if (n === 1) banner("المستوى 1", def.name + " · " + bricksLeft + " طوبة");
    else banner("المستوى " + n, def.name + " · " + bricksLeft + " طوبة");
  }
  function nextLevel() {
    loadLevel(level + 1);
  }

  /* ---------------- paddle input ---------------- */
  function updatePaddle(dt) {
    var kb = 0;
    if (keys.ArrowLeft || keys.KeyA) kb -= 1;
    if (keys.ArrowRight || keys.KeyD) kb += 1;
    if (touch.left) kb -= 1;
    if (touch.right) kb += 1;
    var prevX = paddleX;
    if (kb !== 0) {
      paddleX += kb * KEY_SPEED * dt;
      paddleTarget = null;
    } else if (paddleTarget != null) {
      var d = paddleTarget - paddleX;
      var step = Math.sign(d) * Math.min(Math.abs(d), KEY_SPEED * 1.35 * dt);
      paddleX += step;
    }
    paddleX = clamp(paddleX, -FIELD_HALF + paddleHalfW() + 0.2, FIELD_HALF - paddleHalfW() - 0.2);
    paddleVX = (paddleX - prevX) / Math.max(dt, 0.0001);
    paddle.position.x = paddleX;
  }

  /* ---------------- ball physics ---------------- */
  // الفيزياء في المستوى x/y (كلاسيكو البريك أوت) — و z يتحرك بصريًا مع الارتفاع لإحساس العمق:
  // الكرة قريبة من الكاميرا عند المنصة (z=PADDLE_Z) وبعيدة عند جدار الطوب (قرب BRICK_Z)
  var PLAY_TOP = CEIL_Y - BALL_R;
  var PLAY_LEFT = -FIELD_HALF + BALL_R + 0.15, PLAY_RIGHT = FIELD_HALF - BALL_R - 0.15;
  var BRICK_FRONT_Z = BRICK_Z + BRICK_D / 2;
  function ballZFor(y) {
    var t = clamp((y - REST_Y) / (CEIL_Y - REST_Y), 0, 1);
    return lerp(PADDLE_Z - 0.2, BRICK_FRONT_Z + BALL_R + 0.35, t);
  }
  function hitBrick(b) {
    b.hp--;
    b.hitT = 0.2;
    addShake(0.1);
    combo++;
    comboT = COMBO_WINDOW;
    showCombo();
    var gain = b.type.score + Math.max(0, combo - 1) * 5;
    score += gain;
    updateHud();
    var col = b.type.color;
    if (b.hp <= 0) {
      b.alive = false;
      b.mesh.visible = false;
      bricksLeft--;
      sfxBrick(b.maxHp); sfxBreak();
      spawnParticles(b.x, b.y, b.z + BRICK_D / 2, 22, col, 9, 0.7, true);
      // الطوب البونص (الأحمر) يمنح منصة أعرض لثمانية ثوانٍ ونقاطًا إضافية
      if (b.type.id === 3) {
        wideT = WIDE_TIME;
        score += 50;
        updateHud();
        banner("بونص! منصة عريضة", "+50 نقطة");
        sfxBonus();
      }
      if (bricksLeft <= 0) levelClear();
    } else {
      refreshBrickVisual(b);
      sfxBrick(b.maxHp - b.hp);
      spawnParticles(b.x, b.y, b.z + BRICK_D / 2, 8, col, 5, 0.4, false);
    }
  }
  function updateBall(dt) {
    if (ballOnPaddle) {
      bx = paddleX; by = REST_Y; bz = PADDLE_Z;
      return;
    }
    // خطوات صغيرة لتجنب النفاذ عبر الطوب
    var travel = Math.sqrt(bvx * bvx + bvy * bvy) * dt;
    var steps = Math.max(1, Math.ceil(travel / 0.3));
    var h = dt / steps;
    for (var s = 0; s < steps; s++) {
      bx += bvx * h; by += bvy * h;
      // جدران جانبية
      if (bx < PLAY_LEFT) { bx = PLAY_LEFT; bvx = Math.abs(bvx); sfxWall(); spawnParticles(bx, by, BRICK_FRONT_Z + 0.6, 3, COL_CY, 3, 0.25, false); }
      else if (bx > PLAY_RIGHT) { bx = PLAY_RIGHT; bvx = -Math.abs(bvx); sfxWall(); spawnParticles(bx, by, BRICK_FRONT_Z + 0.6, 3, COL_CY, 3, 0.25, false); }
      // سقف
      if (by > PLAY_TOP) { by = PLAY_TOP; bvy = -Math.abs(bvy); sfxWall(); spawnParticles(bx, by, BRICK_FRONT_Z + 0.6, 3, COL_CY, 3, 0.25, false); }
      // المنصة: ترتد الكرة إذا كانت تنزل ووصلت أعلى المنصة داخل عرضها
      // ملاحظة: لكل خطوة فرعية إزاحة ≤ 0.3، فنافذة الالتقاط بعرض 0.5 كافية دائمًا
      if (bvy < 0 && by <= PADDLE_TOP + BALL_R && by > PADDLE_TOP - 0.5 && Math.abs(bx - paddleX) <= paddleHalfW() + BALL_R * 0.7) {
        by = PADDLE_TOP + BALL_R;
        var rel = clamp((bx - paddleX) / paddleHalfW(), -1, 1);
        var ang = rel * 1.0; // حتى ~57 درجة
        var spNow = Math.min(BALL_SPEED_MAX, ballSpeed + BALL_SPEED_STEP * 0.25 * Math.min(10, level - 1));
        bvx = Math.sin(ang) * spNow + clamp(paddleVX, -30, 30) * 0.08;
        bvy = Math.cos(ang) * spNow;
        var spd = Math.sqrt(bvx * bvx + bvy * bvy) || 1;
        bvx = bvx / spd * spNow; bvy = bvy / spd * spNow;
        // لا تجعل المسار أفقيًا جدًا أبدًا
        if (Math.abs(bvx) > spNow * 0.86) { bvx = Math.sign(bvx) * spNow * 0.86; bvy = Math.sqrt(spNow * spNow - bvx * bvx); }
        combo = 0; comboT = 0; showCombo();
        paddleHitFx = 1; sfxPaddle(); addShake(0.06);
        spawnParticles(bx, PADDLE_TOP, PADDLE_Z, 5, COL_CY, 4, 0.3, false);
        break;
      }
      // الطوب (مستطيلات AABB في المستوى x/y)
      var hit = null;
      for (var i = 0; i < bricks.length; i++) {
        var b = bricks[i];
        if (!b.alive) continue;
        if (Math.abs(bx - b.x) <= BRICK_W / 2 + BALL_R && Math.abs(by - b.y) <= BRICK_H / 2 + BALL_R) { hit = b; break; }
      }
      if (hit) {
        // الارتداد حسب محور الاختراق الأقل: جانبي إن اقتربت من الحافة، رأسي إن ضربت الوجه
        var ox = BRICK_W / 2 + BALL_R - Math.abs(bx - hit.x);
        var oy = BRICK_H / 2 + BALL_R - Math.abs(by - hit.y);
        if (ox < oy) {
          bvx = (bx < hit.x ? -1 : 1) * Math.abs(bvx);
          bx = hit.x + (bx < hit.x ? -1 : 1) * (BRICK_W / 2 + BALL_R + 0.01);
        } else {
          bvy = (by < hit.y ? -1 : 1) * Math.abs(bvy);
          by = hit.y + (by < hit.y ? -1 : 1) * (BRICK_H / 2 + BALL_R + 0.01);
        }
        hitBrick(hit);
        if (phase !== "playing") return; // آخر طوبة -> بدأ انتقال المستوى
        break;
      }
      // سقوط تحت مستوى المنصة
      if (by < LOST_Y) { ballLost(); return; }
    }
  }
  function ballLost() {
    lives--;
    combo = 0; comboT = 0; showCombo();
    updateHud();
    sfxLost(); addShake(0.45);
    spawnParticles(bx, 0.5, PADDLE_Z, 18, COL_RO, 7, 0.6, true);
    clearTrail();
    if (lives <= 0) { gameOver(); return; }
    banner("فقدت كرة", "تبقى " + lives + " محاولات");
    resetBallOnPaddle();
  }

  /* ---------------- flow ---------------- */
  function setPaused(p) {
    if (phase !== "playing" && phase !== "levelclear") return;
    paused = p;
    $("ovPause").classList.toggle("hide", !p);
    if (p) { keys = {}; touch.left = touch.right = false; }
    lastT = 0;
  }

  /* ---------------- input ---------------- */
  window.addEventListener("keydown", function (e) {
    keys[e.code] = true;
    if (e.code === "Escape") { if (phase === "playing" || phase === "levelclear") setPaused(!paused); }
    if ((e.code === "Space" || e.code === "Enter") && phase === "playing" && !paused) { e.preventDefault(); if (ballOnPaddle) launchBall(); }
    if (e.code === "KeyR" && phase === "over") startGame();
    if (e.code === "ArrowUp" || e.code === "ArrowDown" || e.code === "ArrowLeft" || e.code === "ArrowRight" || e.code === "Space") e.preventDefault();
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });
  window.addEventListener("blur", function () { keys = {}; touch.left = touch.right = false; });

  var _ray = new T.Raycaster(), _ndc = new T.Vector2(), _hitP = new T.Vector3(), _paddlePlane = new T.Plane(new T.Vector3(0, 0, 1), -PADDLE_Z);
  function pointerToBoardX(e) {
    var r = canvas.getBoundingClientRect();
    _ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    _ndc.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    _ray.setFromCamera(_ndc, camera);
    if (_ray.ray.intersectPlane(_paddlePlane, _hitP)) return clamp(_hitP.x, -FIELD_HALF + paddleHalfW() + 0.2, FIELD_HALF - paddleHalfW() - 0.2);
    return paddleTarget == null ? paddleX : paddleTarget;
  }
  canvas.addEventListener("pointermove", function (e) {
    if (phase !== "playing" || paused) return;
    pointerX = pointerToBoardX(e);
    paddleTarget = pointerX;
  });
  canvas.addEventListener("pointerdown", function (e) {
    if (phase !== "playing" || paused) return;
    paddleTarget = pointerToBoardX(e);
    if (ballOnPaddle) launchBall();
  });

  $("brStartBtn").addEventListener("click", function () { startGame(); });
  $("brAgainBtn").addEventListener("click", function () { startGame(); });
  $("brResumeBtn").addEventListener("click", function () { setPaused(false); });

  function bindBtn(id, on, off) {
    var el = $(id); if (!el) return;
    var down = function (e) { e.preventDefault(); el.classList.add("on"); on(); };
    var up = function () { el.classList.remove("on"); off(); };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", up);
  }
  bindBtn("tLeft", function () { touch.left = true; }, function () { touch.left = false; });
  bindBtn("tRight", function () { touch.right = true; }, function () { touch.right = false; });
  bindBtn("tLaunch", function () { launchBall(); }, function () { });
  if (isTouch) document.body.classList.add("touch");

  window.addEventListener("resize", function () {
    fitCamera();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  /* ---------------- per-frame visuals ---------------- */
  function updateFx(dt) {
    updateParticles(dt);
    // الكرة: z بصري مشتق من الارتفاع (الكرة تصغر كلما ارتفعت نحو الطوب)
    bz = ballZFor(by);
    ball.position.set(bx, by, bz);
    var shrink = lerp(1, 0.78, clamp((by - REST_Y) / (CEIL_Y - REST_Y), 0, 1));
    ball.scale.setScalar(shrink);
    ballHalo.position.set(bx, by, bz); ballHalo.scale.set(3.4 * shrink, 3.4 * shrink, 1);
    frontLight.position.set(bx, by + 1.6, bz + 4);
    var sh = clamp(1 - by / 16, 0.25, 1);
    ballShadow.position.set(bx, 0.012, bz);
    ballShadow.scale.setScalar(sh * shrink); ballShadow.material.opacity = 0.35 * sh;
    paddleShadow.position.set(paddleX, 0.011, PADDLE_Z);
    if (phase === "playing" && !paused && !ballOnPaddle) pushTrail(bx, by, bz);
    // وميض ارتداد المنصة + مكافأة المنصة العريضة
    paddleHitFx = Math.max(0, paddleHitFx - dt * 5);
    paddle.position.y = paddleHitFx * 0.18;
    if (phase === "playing" && !paused && wideT > 0) wideT = Math.max(0, wideT - dt);
    wideK = lerp(wideK, wideT > 0 ? 1 : 0, Math.min(1, dt * 10));
    if (wideK < 0.001) wideK = 0;
    var psx = 1 + 0.35 * wideK;
    paddle.scale.x = psx;
    paddleShadow.scale.x = psx;
    // الطوب: نبض خفيف + ارتداد عند الإصابة
    for (var i = 0; i < bricks.length; i++) {
      var b = bricks[i];
      if (!b.alive) continue;
      var pulse = 0.5 + 0.5 * Math.sin(nowMs * 0.004 + b.seed);
      if (b.hitT > 0) {
        b.hitT -= dt;
        var kick = Math.max(0, b.hitT / 0.2);
        b.mesh.position.z = b.z - kick * 0.45;
        b.mesh.scale.setScalar(1 + kick * 0.06);
      } else { b.mesh.position.z = b.z; b.mesh.scale.setScalar(1); }
      b.glowMat.color.setHex(b.type.color).multiplyScalar(0.6 + 0.4 * pulse + (b.hp / b.maxHp) * 0.25);
    }
    // اهتزاز الكاميرا
    shiftT = Math.max(0, shiftT - dt * 2.2);
    var s = shiftT * shiftT;
    camera.position.set(CAM.x + (Math.random() * 2 - 1) * s * 0.35, CAM.y + (Math.random() * 2 - 1) * s * 0.3, CAM.z);
    camera.lookAt(CAM_LOOK.x, CAM_LOOK.y, CAM_LOOK.z);
    // عدّاد السلسلة
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) { combo = 0; showCombo(); } }
    // لافتة انتهاء المستوى
    if (levelMsgT > 0) { levelMsgT -= dt; }
  }

  function updateGame(dt) {
    if (phase === "levelclear") {
      updatePaddle(dt);
      if (nowMs >= levelClearAt) nextLevel();
      return;
    }
    if (phase !== "playing") return;
    updatePaddle(dt);
    updateBall(dt);
  }

  function frame(t) {
    requestAnimationFrame(frame);
    // dt من فرق الطوابع الزمنية لـ rAF فقط — بأمان دائماً >= 0
    var dt = lastT ? Math.min(0.05, Math.max(0, (t - lastT) / 1000)) : 0.016;
    lastT = t; nowMs = t;
    if (!paused) updateGame(dt);
    updateFx(dt);
    renderer.render(scene, camera);
  }

  /* ---------------- debug/QA API ---------------- */
  function state() {
    var alive = 0, total = bricks.length;
    for (var i = 0; i < bricks.length; i++) if (bricks[i].alive) alive++;
    return {
      phase: phase, paused: paused, score: score, level: level, lives: lives, combo: combo,
      bricks: total, bricksLeft: alive, ballOnPaddle: ballOnPaddle, ballSpeed: +ballSpeed.toFixed(1), wide: +wideT.toFixed(1), wideK: +wideK.toFixed(2),
      ball: { x: +bx.toFixed(2), y: +by.toFixed(2), z: +bz.toFixed(2), vx: +bvx.toFixed(2), vy: +bvy.toFixed(2), vz: +bvz.toFixed(2) },
      paddle: { x: +paddleX.toFixed(2), target: paddleTarget == null ? null : +paddleTarget.toFixed(2) },
      best: { score: bestScore, level: bestLevel },
      hasTHREE: !!T, renderer: renderer.info.render
    };
  }
  window.__brick = {
    state: state,
    start: startGame,
    launch: launchBall,
    setPaused: setPaused,
    setPointer: function (x) { paddleTarget = clamp(x, -FIELD_HALF + paddleHalfW() + 0.2, FIELD_HALF - paddleHalfW() - 0.2); pointerX = paddleTarget; },
    press: function (code, down) { keys[code] = !!down; },
    setBall: function (x, y, vx, vy) {
      if (phase !== "playing") return;
      ballOnPaddle = false;
      bx = x; by = y; bvx = vx || 0; bvy = vy || 0;
    },
    skipLevel: function () { if (phase === "playing") { for (var i = 0; i < bricks.length; i++) if (bricks[i].alive) { bricks[i].alive = false; bricks[i].mesh.visible = false; } bricksLeft = 0; levelClear(); } },
    goLevel: function (n) { loadLevel(clamp(n | 0, 1, 999)); },
    lose: function () { if (phase === "playing") ballLost(); },
    bricksInfo: function () { return bricks.filter(function (b) { return b.alive; }).map(function (b) { return { x: +b.x.toFixed(2), y: +b.y.toFixed(2), hp: b.hp, type: b.type.id, w: BRICK_W, h: BRICK_H }; }); },
    mesh: function () { return paddle; },
    hitType: function (t) { for (var i = 0; i < bricks.length; i++) { if (bricks[i].alive && bricks[i].type.id === t) { hitBrick(bricks[i]); return true; } } return false; },
    consts: { W: BRICK_W, H: BRICK_H, half: FIELD_HALF, paddleW: PADDLE_W, paddleTop: PADDLE_TOP, restY: REST_Y, ceil: PLAY_TOP, brickZ: BRICK_Z, paddleZ: PADDLE_Z }
  };

  updateHud();
  // المعاينة في القائمة الرئيسية: نعرض جدار المستوى الأول خلف البطاقة (لا يُعاد بناؤه عند البدء)
  buildBricks(levelDef(1));
  resetBallOnPaddle();
  requestAnimationFrame(frame);
})();
