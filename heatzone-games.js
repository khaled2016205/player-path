/* =========================================================
   Heat Zone — الألعاب الجماعية الإضافية (AR/EN)
   1) Tiki-Taka-Toe : إكس-أو كروي (لاعبان) — خلية = تقاطع فئتين
   2) Tenable       : اذكر أفضل الإجابات (نقاط نادرة)
   3) Bingo         : أكمل بطاقة بينغو بتسمية لاعبين
   يعتمد على heatzone-data.js (window.HZ_PLAYERS / HZ_CATEGORIES)
   ========================================================= */
(() => {
  "use strict";
  const PLAYERS = window.HZ_PLAYERS;
  const CATS = window.HZ_CATEGORIES;
  const I18N = window.I18N;
  let LANG = localStorage.getItem("hz_lang") === "en" ? "en" : "ar";
  const $ = id => document.getElementById(id);
  const t = k => I18N[LANG][k];
  const T = (ar, en) => LANG === "ar" ? ar : en;
  const catLabel = c => LANG === "ar" ? (window.CAT_AR[c.id] || c.label) : c.label;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  /* فهرس: فئة -> لاعبون */
  const byCat = new Map();
  PLAYERS.forEach(p => p.tags.forEach(tag => { let a = byCat.get(tag); if (!a) byCat.set(tag, a = []); a.push(p); }));
  const usableCats = CATS.filter(c => (byCat.get(c.id) || []).length >= 20);

  /* تقاطع فئتين */
  const interCache = new Map();
  function intersect(a, b) {
    const k = a < b ? a + "|" + b : b + "|" + a;
    if (interCache.has(k)) return interCache.get(k);
    const sa = new Set((byCat.get(a) || []).map(p => p.name));
    const res = (byCat.get(b) || []).filter(p => sa.has(p.name));
    interCache.set(k, res);
    return res;
  }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /* =========================================================
     1) TIKI-TAKA-TOE
     ========================================================= */
  const TTT = {
    rows: [], cols: [], grid: [], // grid[r][c] = null|1|2
    turn: 1, steals: { 1: 3, 2: 3 }, done: false, sel: null, stealMode: false,
  };

  function tttBuild() {
    // اختر 3 فئات صفوف و3 أعمدة بحيث معظم التقاطعات غنية باللاعبين
    let tries = 0;
    do {
      TTT.rows = [pick(usableCats), pick(usableCats), pick(usableCats)];
      TTT.cols = [pick(usableCats), pick(usableCats), pick(usableCats)];
      tries++;
    } while (tries < 120 && !tttValid());
    if (tries >= 120) {
      // fallback: فئات كبيرة معروفة لضمان صحة الشبكة
      const big = usableCats.filter(c => (byCat.get(c.id) || []).length >= 60).slice(0, 12);
      TTT.rows = [big[0], big[1], big[2]]; TTT.cols = [big[3], big[4], big[5]];
    }
    TTT.grid = [[null, null, null], [null, null, null], [null, null, null]];
    TTT.turn = 1; TTT.steals = { 1: 3, 2: 3 }; TTT.done = false; TTT.sel = null; TTT.stealMode = false;
  }
  function tttValid() {
    // كل تقاطع يجب أن يملك عدة لاعبين (>=3) ليكون صالحًا للعب
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      if (TTT.rows[r].id === TTT.cols[c].id) return false;
      if (intersect(TTT.rows[r].id, TTT.cols[c].id).length < 3) return false;
    }
    const ids = [...TTT.rows, ...TTT.cols].map(c => c.id);
    return new Set(ids).size === 6;
  }

  function tttWinner() {
    const g = TTT.grid;
    const lines = [];
    for (let r = 0; r < 3; r++) lines.push([[r, 0], [r, 1], [r, 2]]);
    for (let c = 0; c < 3; c++) lines.push([[0, c], [1, c], [2, c]]);
    lines.push([[0, 0], [1, 1], [2, 2]]); lines.push([[0, 2], [1, 1], [2, 0]]);
    for (const line of lines) {
      const [a, b, c] = line.map(([r, c]) => g[r][c]);
      if (a && a === b && b === c) return { who: a, line };
    }
    return null;
  }

  function tttRender() {
    $("tttTitle").textContent = T("تيكي-تاكا-تو", "Tiki-Taka-Toe");
    $("tttSub").textContent = T("إكس-أو كروي: املأ مربعًا بتسمية لاعب يطابق فئة الصف والعمود معًا", "Football tic-tac-toe: fill a square by naming a player matching both row & column categories");
    // شبكة واحدة متماسكة: زاوية + 3 رؤوس أعمدة، ثم 3 صفوف (رأس صف + 3 خلايا)
    const grid = $("tttGrid");
    let html = `<div class="ttt-corner"></div>`;
    html += TTT.cols.map(c => `<div class="ttt-colh">${esc(catLabel(c))}</div>`).join("");
    TTT.rows.forEach((rc, r) => {
      html += `<div class="ttt-rowh">${esc(catLabel(rc))}</div>`;
      TTT.grid[r].forEach((v, c) => {
        const cls = v === 1 ? "x" : v === 2 ? "o" : "";
        html += `<button class="ttt-cell ${cls}" data-r="${r}" data-c="${c}" ${TTT.done ? "disabled" : ""}>${v === 1 ? "✕" : v === 2 ? "◯" : ""}</button>`;
      });
    });
    grid.innerHTML = html;
    // شريط الدور
    const turnEl = $("tttTurn");
    if (TTT.done) { const w = tttWinner(); turnEl.textContent = w ? T("فاز " + (w.who === 1 ? "اللاعب 1 ✕" : "اللاعب 2 ◯") + "! 🏆", (w.who === 1 ? "Player 1 ✕" : "Player 2 ◯") + " wins! 🏆") : T("تعادل! 🤝", "Draw! 🤝"); turnEl.className = "ttt-turn done"; }
    else { turnEl.textContent = TTT.turn === 1 ? T("دور اللاعب 1 ✕", "Player 1 ✕ turn") : T("دور اللاعب 2 ◯", "Player 2 ◯ turn"); turnEl.className = "ttt-turn p" + TTT.turn; }
    $("tttSteal1").textContent = "✕ " + T("سرقات", "steals") + ": " + TTT.steals[1];
    $("tttSteal2").textContent = "◯ " + T("سرقات", "steals") + ": " + TTT.steals[2];
  }

  function tttOpenPicker(r, c) {
    if (TTT.done) return;
    const val = TTT.grid[r][c];
    if (val === TTT.turn) { toast(T("هذا المربع لك بالفعل", "That square is already yours")); return; }
    if (val && val !== TTT.turn) {
      // محاولة سرقة
      if (TTT.steals[TTT.turn] <= 0) { toast(T("لا سرقات متبقية!", "No steals left!")); return; }
      TTT.stealMode = true;
    } else TTT.stealMode = false;
    TTT.sel = { r, c };
    const rc = TTT.rows[r], cc = TTT.cols[c];
    $("tttPickerCat").innerHTML = `<b>${esc(catLabel(rc))}</b> + <b>${esc(catLabel(cc))}</b>` + (TTT.stealMode ? ` <span class="steal-tag">${T("وضع السرقة", "STEAL MODE")}</span>` : "");
    $("tttSearch").value = "";
    tttResults("");
    $("tttModal").classList.remove("hidden");
    setTimeout(() => $("tttSearch").focus(), 50);
  }

  function tttResults(q) {
    q = norm(q.trim());
    const box = $("tttResults");
    if (!TTT.sel) return;
    const inter = intersect(TTT.rows[TTT.sel.r].id, TTT.cols[TTT.sel.c].id);
    if (q.length < 2) {
      // عرض المطابقين كاقتراحات أولية (حتى يعرف اللاعب من يبحث)
      if (!inter.length) { box.innerHTML = `<div class="hz-empty">${T("لا يوجد لاعب للفئتين", "No player for both")}</div>`; return; }
      const top = inter.slice().sort((a, b) => b.tags.length - a.tags.length).slice(0, 6);
      box.innerHTML = `<div class="hz-empty">${T("مثال: " + top.map(p => LANG === "ar" ? (p.nameAr || p.name) : p.name).join(" · "), "Try: " + top.map(p => p.name).join(" · "))}</div>`;
      return;
    }
    const matches = inter.filter(p => norm(p.name).includes(q) || norm(p.nameAr || "").includes(q)).slice(0, 8);
    if (!matches.length) { box.innerHTML = `<div class="hz-empty">${T("لا يوجد لاعب مطابق للفئتين بهذا الاسم", "No player matches both with that name")}</div>`; return; }
    box.innerHTML = "";
    matches.forEach(p => {
      const b = document.createElement("button"); b.className = "hz-result";
      const disp = LANG === "ar" ? (p.nameAr || p.name) : p.name;
      b.innerHTML = `<span>${esc(disp)}</span><span class="hz-meta">${esc(p.pos || "")}</span>`;
      b.onclick = () => tttPlay(p);
      box.appendChild(b);
    });
  }

  function tttPlay(p) {
    if (!TTT.sel) return;
    const { r, c } = TTT.sel;
    const inter = intersect(TTT.rows[r].id, TTT.cols[c].id);
    if (!inter.some(x => x.name === p.name)) { toast(T("✗ لا يطابق الفئتين", "✗ Doesn't match both"), "bad"); return; }
    if (TTT.stealMode) { TTT.steals[TTT.turn]--; toast(T("سرقة ناجحة! 🔥", "Steal successful! 🔥"), "good"); }
    TTT.grid[r][c] = TTT.turn;
    $("tttModal").classList.add("hidden");
    TTT.sel = null; TTT.stealMode = false;
    const w = tttWinner();
    if (w) TTT.done = true;
    else if (TTT.grid.flat().every(v => v)) TTT.done = true;
    else TTT.turn = TTT.turn === 1 ? 2 : 1;
    tttRender();
  }

  /* =========================================================
     2) TENABLE (اذكر أفضل الإجابات)
     ========================================================= */
  const TEN = { cat: null, answers: [], found: [], lives: 3, score: 0, done: false, max: 10 };

  function tenStart() {
    // اختر فئة غنية (>= 20 لاعب)
    const rich = usableCats.filter(c => (byCat.get(c.id) || []).length >= 30);
    TEN.cat = pick(rich);
    // "أفضل الإجابات" = الأكثر شهرة (عدد الفئات tags) — نأخذ أفضل max
    const pool = (byCat.get(TEN.cat.id) || []).slice().sort((a, b) => b.tags.length - a.tags.length || (b.mv || 0) - (a.mv || 0));
    // dedupe by name
    const seen = new Set(); const ans = [];
    for (const p of pool) { if (!seen.has(p.name)) { seen.add(p.name); ans.push(p); } if (ans.length >= TEN.max) break; }
    TEN.answers = ans;
    TEN.found = []; TEN.lives = 3; TEN.score = 0; TEN.done = false;
    tenRender();
  }

  function tenRender() {
    $("tenTitle").textContent = T("تِنابل", "Tenable");
    $("tenSub").textContent = T("اذكر أكبر عدد من اللاعبين المطابقين للفئة — كل إجابة صحيحة نقطة، وكل خطأ يفقد قلبًا", "Name as many players matching the category — each correct is a point, each wrong loses a heart");
    $("tenCat").textContent = catLabel(TEN.cat);
    $("tenLives").textContent = "❤️".repeat(Math.max(0, TEN.lives)) + "🖤".repeat(Math.max(0, 3 - TEN.lives));
    $("tenScore").textContent = TEN.score;
    $("tenCount").textContent = TEN.found.length + "/" + TEN.answers.length;
    const list = $("tenList");
    list.innerHTML = TEN.answers.map((p, i) => {
      const got = TEN.found.includes(p.name);
      return `<div class="ten-item ${got ? "got" : ""}"><span class="ten-num">${i + 1}</span><span class="ten-name">${got ? esc(LANG === "ar" ? (p.nameAr || p.name) : p.name) : "؟؟؟"}</span></div>`;
    }).join("");
    $("tenInput").disabled = TEN.done;
    if (TEN.done) {
      $("tenMsg").textContent = TEN.lives <= 0 ? T("انتهت القلوب! 💔", "Out of hearts! 💔") : T("أكملت القائمة! 🏆", "You cleared the list! 🏆");
    }
  }

  function tenGuess(name) {
    if (TEN.done || !name.trim()) return;
    const q = norm(name.trim());
    const hit = TEN.answers.find(p => !TEN.found.includes(p.name) &&
      (norm(p.name) === q || norm(p.nameAr || "") === q || norm(p.name).includes(q)));
    if (hit) {
      TEN.found.push(hit.name);
      // نقاط: كلما ظهر أبكر زادت
      const rank = TEN.answers.indexOf(hit);
      TEN.score += (TEN.max - rank);
      toast(T("✓ " + (LANG === "ar" ? (hit.nameAr || hit.name) : hit.name) + " +" + (TEN.max - rank), "✓ " + hit.name + " +" + (TEN.max - rank)), "good");
      if (TEN.found.length >= TEN.answers.length) TEN.done = true;
    } else {
      TEN.lives--;
      toast(T("✗ غير موجود أو مكرر", "✗ Not found / duplicate"), "bad");
      if (TEN.lives <= 0) TEN.done = true;
    }
    tenRender();
  }

  /* =========================================================
     3) BINGO
     ========================================================= */
  const BIN = { card: [], marked: [], done: false };

  function binStart() {
    const NO_ICON = new Set([88, 91]);
    const rich = usableCats.filter(c => (byCat.get(c.id) || []).length >= 15 && !NO_ICON.has(c.id));
    const picks = [];
    const used = new Set();
    while (picks.length < 9) { const c = pick(rich); if (!used.has(c.id)) { used.add(c.id); picks.push(c); } }
    BIN.card = picks; BIN.marked = new Array(9).fill(false); BIN.done = false;
    binRender();
  }
  function binLines() {
    const L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
    return L.some(line => line.every(i => BIN.marked[i]));
  }
  function binRender() {
    $("binTitle").textContent = T("بينغو كروي", "Football Bingo");
    $("binSub").textContent = T("اضغط خلية وسمِّ لاعبًا يطابق فئتها لتضع علامة. أكمل صفًا أو عمودًا أو قطرًا للفوز!", "Tap a cell and name a player matching its category to mark it. Complete a line to win!");
    const grid = $("binGrid");
    grid.innerHTML = BIN.card.map((c, i) => `
      <button class="bin-cell ${BIN.marked[i] ? "marked" : ""}" data-i="${i}" ${BIN.done ? "disabled" : ""}>
        <div class="bin-top">
          <img src="https://cdn.playfootball.games/media/categories/${c.id}.webp" alt="" onerror="this.remove()">
        </div>
        <span class="bin-cat">${esc(catLabel(c))}</span>
        ${BIN.marked[i] ? '<span class="bin-check">✓</span>' : ''}
      </button>`).join("");
    $("binMsg").textContent = BIN.done ? T("بينغو! 🎉", "BINGO! 🎉") : "";
  }
  function binOpen(i) {
    if (BIN.done || BIN.marked[i]) return;
    BIN.sel = i;
    $("binPickerCat").textContent = catLabel(BIN.card[i]);
    $("binSearch").value = ""; binResults("");
    $("binModal").classList.remove("hidden");
    setTimeout(() => $("binSearch").focus(), 50);
  }
  function binResults(q) {
    q = norm(q.trim());
    const box = $("binResults");
    if (q.length < 2) { box.innerHTML = `<div class="hz-empty">${t("minChars")}</div>`; return; }
    const pool = byCat.get(BIN.card[BIN.sel].id) || [];
    const matches = pool.filter(p => norm(p.name).includes(q) || norm(p.nameAr || "").includes(q)).slice(0, 8);
    if (!matches.length) { box.innerHTML = `<div class="hz-empty">${t("noPlayer")}</div>`; return; }
    box.innerHTML = "";
    matches.forEach(p => {
      const b = document.createElement("button"); b.className = "hz-result";
      b.innerHTML = `<span>${esc(LANG === "ar" ? (p.nameAr || p.name) : p.name)}</span><span class="hz-meta">${esc(p.pos || "")}</span>`;
      b.onclick = () => binMark(p);
      box.appendChild(b);
    });
  }
  function binMark(p) {
    if (BIN.sel == null) return;
    const pool = byCat.get(BIN.card[BIN.sel].id) || [];
    if (!pool.some(x => x.name === p.name)) { toast(T("✗ لا يطابق", "✗ No match"), "bad"); return; }
    BIN.marked[BIN.sel] = true;
    $("binModal").classList.add("hidden");
    if (binLines()) BIN.done = true;
    binRender();
    if (BIN.done) toast(T("بينغو! 🎉", "BINGO! 🎉"), "good");
  }

  /* =========================================================
     توست + تنقل + لغة
     ========================================================= */
  let toastTimer = null;
  function toast(msg, kind) {
    const el = $("gToast"); el.textContent = msg; el.className = "hz-toast " + (kind || "");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add("hidden"), 2400);
  }

  function applyLangAll() {
    document.documentElement.lang = LANG; document.documentElement.dir = LANG === "ar" ? "rtl" : "ltr";
    $("gTitle").textContent = T("ألعاب جماعية", "Group Games");
    $("gBack").textContent = t("back");
    $("gLang").textContent = t("langLabel");
    $("tabTTT").textContent = T("تيكي-تاكا-تو", "Tiki-Taka-Toe");
    $("tabTEN").textContent = T("تِنابل", "Tenable");
    $("tabBIN").textContent = T("بينغو", "Bingo");
    $("tttNew").textContent = t("newGame");
    $("tenNew").textContent = t("newGame");
    $("binNew").textContent = t("newGame");
    $("tenInput").placeholder = t("searchPlaceholder");
    $("tttSearch").placeholder = t("searchPlaceholder");
    $("binSearch").placeholder = t("searchPlaceholder");
    $("tttHint").textContent = T("الفائز: 3 في صف/عمود/قطر. لديك 3 سرقات لتأخذ مربع الخصم بلاعب آخر مطابق.", "Win: 3 in a row/column/diagonal. You have 3 steals to take an opponent's square with another matching player.");
    $("tenHint").textContent = T("أعلى الإجابات = أشهر اللاعبين المطابقين. أخطاؤك تفقدك القلوب!", "Top answers = most famous matching players. Wrong guesses cost hearts!");
    $("binHint").textContent = T("كل خلية فئة — سمِّ لاعبًا يطابقها لتضع ✓. أكمل خطًا كاملًا.", "Each cell is a category — name a matching player to mark ✓. Complete a full line.");
  }

  /* تبويبات */
  function showGame(k) {
    ["ttt", "ten", "bin"].forEach(x => { $("panel-" + x).classList.toggle("on", x === k); $("tab" + x.toUpperCase()).classList.toggle("on", x === k); });
    if (k === "ttt") tttRender();
    if (k === "ten") tenRender();
    if (k === "bin") binRender();
  }

  /* ربط الأحداث */
  function bind() {
    $("gLang").onclick = () => { LANG = LANG === "ar" ? "en" : "ar"; localStorage.setItem("hz_lang", LANG); applyLangAll(); tttRender(); tenRender(); binRender(); };
    $("gBack").onclick = () => { location.href = "index.html"; };
    $("tabTTT").onclick = () => showGame("ttt");
    $("tabTEN").onclick = () => showGame("ten");
    $("tabBIN").onclick = () => showGame("bin");

    $("tttNew").onclick = () => { tttBuild(); tttRender(); };
    $("tttGrid").addEventListener("click", e => { const b = e.target.closest(".ttt-cell"); if (b) tttOpenPicker(+b.dataset.r, +b.dataset.c); });
    $("tttSearch").addEventListener("input", e => tttResults(e.target.value));
    $("tttClose").onclick = () => $("tttModal").classList.add("hidden");
    $("tttModal").addEventListener("click", e => { if (e.target === $("tttModal")) $("tttModal").classList.add("hidden"); });

    $("tenNew").onclick = tenStart;
    $("tenInput").addEventListener("keydown", e => { if (e.key === "Enter") { tenGuess(e.target.value); e.target.value = ""; } });
    $("tenGo").onclick = () => { const v = $("tenInput").value; tenGuess(v); $("tenInput").value = ""; $("tenInput").focus(); };

    $("binNew").onclick = binStart;
    $("binGrid").addEventListener("click", e => { const b = e.target.closest(".bin-cell"); if (b) binOpen(+b.dataset.i); });
    $("binSearch").addEventListener("input", e => binResults(e.target.value));
    $("binClose").onclick = () => $("binModal").classList.add("hidden");
    $("binModal").addEventListener("click", e => { if (e.target === $("binModal")) $("binModal").classList.add("hidden"); });

    document.addEventListener("keydown", e => { if (e.key === "Escape") document.querySelectorAll(".hz-backdrop").forEach(m => m.classList.add("hidden")); });
  }

  /* إقلاع */
  applyLangAll();
  bind();
  tttBuild(); tttRender();
  tenStart();
  binStart();
  showGame("ttt");
})();
