/* =========================================================
   The Heat Zone / خريطة الحرارة — محرك اللعبة
   تصميم وتنفيذ جديد مستوحى من قواعد The Heatmap الأصلية.
   الميزات: خلايا بلا تكرار · تسلسل متصل · وضع لاعبين · عربي/إنجليزي · تلميح.
   ========================================================= */
(() => {
  "use strict";
  try {
  window.__hzBooted = "start";

  /* ---------- ثوابت اللوحة ---------- */
  const ROW_WIDTHS = [4, 5, 4, 5, 4, 5, 4];   // 30 خلية
  const MISSING = { q: 2, r: 3 };              // فراغ SCORE المركزي
  const ICON_BASE = "https://cdn.playfootball.games/";
  const HEAT_CLAMP = h => h <= 0 ? 0 : h >= 7 ? 7 : h;

  /* ---------- اللغة ---------- */
  const I18N = window.I18N;
  const CAT_AR = window.CAT_AR || {};
  if (!I18N) { document.body.insertAdjacentHTML("afterbegin", "<pre style='color:red;padding:20px'>i18n failed to load</pre>"); throw new Error("I18N missing"); }
  let LANG = (localStorage.getItem("hz_lang") === "en") ? "en" : "ar";
  const t = k => I18N[LANG][k];
  function tpl(s, vars) { return s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ""); }

  /* ---------- بيانات الفئات واللاعبين (القاعدة الموحّدة) ---------- */
  const PLAYERS = window.HZ_PLAYERS;
  const BOARD_CATEGORIES = window.HZ_CATEGORIES;
  const CAT_BY_ID = new Map(BOARD_CATEGORIES.map(c => [c.id, c]));
  window.__hzProbe = () => ({
    players: PLAYERS.length,
    cats: BOARD_CATEGORIES.length,
    byCatKeys: PLAYERS_BY_CAT.size,
    sampleTags: PLAYERS[0] ? PLAYERS[0].tags.slice(0, 4) : [],
    tagType: PLAYERS[0] && PLAYERS[0].tags[0] != null ? typeof PLAYERS[0].tags[0] : "?",
    catIdType: BOARD_CATEGORIES[0] && typeof BOARD_CATEGORIES[0].id,
    firstCatPlayers: (PLAYERS_BY_CAT.get(600) || []).length,
  });
  function catName(id) {
    const c = CAT_BY_ID.get(id);
    if (!c) return "?";
    if (LANG === "ar") return CAT_AR[id] || c.label;
    return c.label;
  }
  function catShort(id) {
    const c = CAT_BY_ID.get(id);
    if (!c) return "?";
    if (LANG === "ar") return CAT_AR[id] || c.short;
    return c.short;
  }
  const PLAYERS_BY_CAT = new Map();
  PLAYERS.forEach(p => p.tags.forEach(tag => {
    let a = PLAYERS_BY_CAT.get(tag);
    if (!a) PLAYERS_BY_CAT.set(tag, a = []);
    a.push(p);
  }));

  /* ---------- حالة اللعبة ---------- */
  const board = [];                 // {q,r,catId,state,player,owner,heatScore}
  const cellIndex = new Map();
  const key = (q, r) => q + "," + r;

  let score = 0, moves = 0, bestMove = 0, selectedCell = null;
  let mode = "solo";                // solo | duo
  let turn = 1;                     // 1 | 2 (duo)
  let duoScore = { 1: 0, 2: 0 };
  let best = null; try { best = JSON.parse(localStorage.getItem("hz_best")); } catch (e) { }

  /* ---------- بناء اللوحة (بلا تكرار فئات) ---------- */
  function buildBoard() {
    board.length = 0; cellIndex.clear();
    const total = ROW_WIDTHS.reduce((a, b) => a + b, 0) - 1; // 30 - 1 (الفراغ)
    // اختيار فئات فريدة بلا تكرار، نفضّل الأكبر عددًا من اللاعبين
    // استبعاد الفئات التي لا شعار لها على CDN (88 دورتموند، 91 بايرن)
    const NO_ICON = new Set([88, 91]);
    const pool = BOARD_CATEGORIES.filter(c => !NO_ICON.has(c.id)).slice().sort((a, b) => b.count - a.count);
    // خلط معيّن: نأخذ من أول 60 فئة عشوائيًا لتنوّع أفضل
    const top = pool.slice(0, 70);
    for (let i = top.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[top[i], top[j]] = [top[j], top[i]]; }
    const chosen = top.slice(0, total);
    // تأكد ألا تتكرر
    const seen = new Set(); const uniq = [];
    for (const c of chosen) { if (!seen.has(c.id)) { seen.add(c.id); uniq.push(c); } }
    for (const c of pool) { if (uniq.length >= total) break; if (!seen.has(c.id)) { seen.add(c.id); uniq.push(c); } }
    // رتّب عشوائيًا في الخلايا
    for (let i = uniq.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[uniq[i], uniq[j]] = [uniq[j], uniq[i]]; }

    let k = 0;
    ROW_WIDTHS.forEach((n, r) => {
      for (let q = 0; q < n; q++) {
        if (r === MISSING.r && q === MISSING.q) continue;
        const cat = uniq[k++];
        cellIndex.set(key(q, r), board.length);
        board.push({ q, r, catId: cat.id, state: "empty", player: null, owner: 0, heatScore: null });
      }
    });
  }

  /* ---------- الجيران (odd-r) ---------- */
  function neighbors(q, r) {
    const even = r % 2 === 0;
    const dirs = even
      ? [[+1, 0], [-1, 0], [0, -1], [-1, -1], [0, +1], [-1, +1]]
      : [[+1, 0], [-1, 0], [+1, -1], [0, -1], [+1, +1], [0, +1]];
    return dirs.map(([dq, dr]) => [q + dq, r + dr])
      .filter(([nq, nr]) => nr >= 0 && nr < ROW_WIDTHS.length && nq >= 0 && nq < ROW_WIDTHS[nr]);
  }

  /* ---------- عناصر DOM ---------- */
  const $ = id => document.getElementById(id);
  const boardEl = $("board");
  const toastEl = $("toast");

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  const HEX_W = 86.6025403784, HEX_H = 100;
  function hexSVG() {
    return `<svg viewBox="0 0 ${HEX_W} ${HEX_H}" preserveAspectRatio="none" class="hz-hex-svg" aria-hidden="true">
      <polygon points="43.3,2 84.6,26 84.6,74 43.3,98 2,74 2,26"></polygon></svg>`;
  }

  /* ---------- عرض ---------- */
  function hexCellEl(cell, idx) {
    const div = document.createElement("div");
    div.className = "hz-cell";
    const claimed = cell.state === "claimed";
    const h = claimed ? HEAT_CLAMP(cell.heatScore || 0) : 0;
    const heatCls = claimed ? " hz-heat-" + Math.min(Math.max(h, 1), 5) : "";
    const ownerCls = claimed && cell.owner ? " hz-owner-" + cell.owner : "";
    const name = catShort(cell.catId);
    const label = claimed
      ? `<span class="hz-player">${escapeHtml(cell.player)}</span>
         <span class="hz-heat">${h > 0 ? "🔥".repeat(Math.min(h, 3)) : ""}${h > 3 ? "+" : ""}</span>`
      : `<span class="hz-cat">${escapeHtml(name)}</span>
         <img class="hz-icon" src="${ICON_BASE}media/categories/${cell.catId}.webp" alt="" loading="eager" decoding="async" draggable="false"
           onload="this.previousElementSibling.style.display='none'"
           onerror="this.remove()">`;

    div.innerHTML = `
      <button type="button" class="hz-btn" ${claimed ? "disabled" : ""}
        aria-label="${escapeHtml(catName(cell.catId))}${claimed ? " · " + escapeHtml(cell.player) : ""}"
        data-idx="${idx}"></button>
      <div class="hz-inner${heatCls}${ownerCls}">
        ${hexSVG()}
        <div class="hz-label">${label}</div>
      </div>`;
    return div;
  }

  function renderBoard() {
    boardEl.innerHTML = "";
    const rows = ROW_WIDTHS.map(() => []);
    board.forEach((cell, idx) => rows[cell.r].push({ cell, idx }));

    rows.forEach((items, r) => {
      const rowEl = document.createElement("div");
      rowEl.className = "hz-row";
      if (r === MISSING.r) {
        const sc = document.createElement("div");
        sc.className = "hz-cell hz-score";
        sc.innerHTML = `<div class="hz-sc-lbl">${mode === "duo" ? "SCORE" : "SCORE"}</div><div class="hz-sc-val" id="boardScoreVal">${mode === "duo" ? duoScore[1] + " – " + duoScore[2] : score}</div>`;
        items.splice(MISSING.q, 0, { scoreCell: sc, isScore: true });
      }
      items.forEach(it => rowEl.appendChild(it.isScore ? it.scoreCell : hexCellEl(it.cell, it.idx)));
      boardEl.appendChild(rowEl);
    });
    $("total").textContent = board.length;
    updateStats();
  }

  function updateStats() {
    const bsv = $("boardScoreVal");
    if (bsv) bsv.textContent = mode === "duo" ? duoScore[1] + " – " + duoScore[2] : score;
    $("score").textContent = score;
    $("moves").textContent = moves;
    $("bestMove").textContent = bestMove;
    const claimedCells = board.filter(c => c.state === "claimed");
    $("claimed").textContent = claimedCells.length;
    const totalHeat = claimedCells.reduce((s, c) => s + HEAT_CLAMP(c.heatScore || 0), 0);
    $("heatDensity").textContent = (claimedCells.length ? totalHeat / claimedCells.length : 0).toFixed(2) + "x";
    // شريط اللاعبين
    if (mode === "duo") {
      $("p1Score").textContent = duoScore[1];
      $("p2Score").textContent = duoScore[2];
    }
  }

  /* ---------- التسلسل (BFS) ---------- */
  function computeChain(startIdx, player) {
    const newCells = [], reheated = [];
    const visited = new Set([startIdx]);
    const queue = [startIdx];
    while (queue.length) {
      const idx = queue.shift();
      const cell = board[idx];
      if (!player.tags.includes(cell.catId)) continue; // توقف
      if (cell.state === "claimed") reheated.push(idx);
      else newCells.push(idx);
      for (const [nq, nr] of neighbors(cell.q, cell.r)) {
        const nIdx = cellIndex.get(key(nq, nr));
        if (nIdx === undefined || visited.has(nIdx)) continue;
        visited.add(nIdx);
        queue.push(nIdx);
      }
    }
    return { newCells, reheated };
  }

  /* ---------- تنفيذ الحركة ---------- */
  function applyMove(player, startIdx) {
    const { newCells, reheated } = computeChain(startIdx, player);
    const n = newCells.length;
    if (n === 0) return false;
    const chainLen = n + reheated.length;

    const owner = mode === "duo" ? turn : 0;
    newCells.forEach(idx => {
      board[idx].state = "claimed";
      board[idx].player = player.name;
      board[idx].owner = owner;
      board[idx].heatScore = chainLen;
    });
    reheated.forEach(idx => { board[idx].heatScore = (board[idx].heatScore || 0) + 1; });

    const combo = (n * (n + 1)) / 2;
    const gained = combo + reheated.length;
    score += gained;
    moves += 1;
    bestMove = Math.max(bestMove, gained);
    if (mode === "duo") duoScore[turn] += gained;

    renderBoard();
    flashCells(newCells, "hz-flip");
    flashCells(reheated, "hz-reheat");

    const parts = [tpl(t("toastPts"), { n: gained, p: player.name })];
    if (n > 1) parts.push(tpl(t("toastCombo"), { n }));
    if (reheated.length) parts.push(tpl(t("toastReheat"), { n: reheated.length }));
    showToast(parts.join(" · "), "good");

    selectedCell = null;
    if (mode === "duo") { turn = turn === 1 ? 2 : 1; updateTurnBadge(); }
    checkWin();
    return true;
  }

  function flashCells(indices, cls) {
    indices.forEach(idx => {
      const btn = boardEl.querySelector(`[data-idx="${idx}"]`);
      if (btn) { const cell = btn.closest(".hz-cell"); cell.classList.add(cls); setTimeout(() => cell.classList.remove(cls), 600); }
    });
  }

  function checkWin() {
    if (!board.every(c => c.state === "claimed")) return;
    const claimedCells = board.filter(c => c.state === "claimed");
    const totalHeat = claimedCells.reduce((s, c) => s + HEAT_CLAMP(c.heatScore || 0), 0);
    const density = totalHeat / claimedCells.length;
    if (mode === "duo") {
      $("winTitle").textContent = duoScore[1] === duoScore[2] ? t("duoDraw") : tpl(t("duoWin"), { p: duoScore[1] > duoScore[2] ? t("p1") : t("p2") });
      $("winScore").textContent = duoScore[1] + " – " + duoScore[2];
    } else {
      $("winTitle").textContent = t("win");
      $("winScore").textContent = score;
    }
    $("winMoves").textContent = moves;
    $("winBest").textContent = bestMove;
    $("winDensity").textContent = density.toFixed(2) + "x";
    try { if (!best || score > best.score) { best = { score, moves, bestMove, density }; localStorage.setItem("hz_best", JSON.stringify(best)); } } catch (e) { }
    setTimeout(() => $("winModal").classList.remove("hidden"), 500);
  }

  /* ---------- التوست ---------- */
  let toastTimer = null;
  function showToast(msg, kind) {
    toastEl.textContent = msg;
    toastEl.className = "hz-toast " + (kind || "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2800);
  }

  /* ---------- نافذة اختيار اللاعب ---------- */
  function openPicker(idx) {
    selectedCell = idx;
    $("pickerCategory").textContent = catName(board[idx].catId);
    $("playerSearch").value = "";
    renderResults("");
    // التلميح تحت اللعبة
    const pool = PLAYERS_BY_CAT.get(board[idx].catId) || [];
    $("hintText").textContent = tpl(t("hintCell"), { c: catName(board[idx].catId), n: pool.length });
    $("pickerModal").classList.remove("hidden");
    setTimeout(() => $("playerSearch").focus(), 60);
  }
  function closePicker() {
    $("pickerModal").classList.add("hidden");
    selectedCell = null;
    $("hintText").textContent = t("hintIdle");
  }

  function normalize(s) {
    return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function renderResults(query) {
    const q = normalize(query.trim());
    if (q.length < 2) { $("playerResults").innerHTML = `<div class="hz-empty">${t("minChars")}</div>`; return; }
    const cell = selectedCell !== null ? board[selectedCell] : null;
    const pool = cell ? (PLAYERS_BY_CAT.get(cell.catId) || []) : PLAYERS;
    const rank = p => { const nm = normalize(p.name); const starts = nm.split(/\s+/).some(w => w.startsWith(q)) ? 0 : 1; return [starts, -p.tags.length, nm]; };
    const byRank = (a, b) => { const ra = rank(a), rb = rank(b); if (ra[0] !== rb[0]) return ra[0] - rb[0]; if (ra[1] !== rb[1]) return ra[1] - rb[1]; return ra[2] < rb[2] ? -1 : 1; };
    let matches = pool.filter(p => normalize(p.name).includes(q)).sort(byRank).slice(0, 8);
    let global = false;
    if (!matches.length) { matches = PLAYERS.filter(p => normalize(p.name).includes(q)).sort(byRank).slice(0, 8); global = true; }
    const box = $("playerResults");
    box.innerHTML = "";
    if (!matches.length) { box.innerHTML = `<div class="hz-empty">${t("noPlayer")}</div>`; return; }
    matches.forEach(p => {
      const btn = document.createElement("button");
      btn.type = "button"; btn.className = "hz-result";
      const disp = LANG === "ar" ? (p.nameAr || p.name) : p.name;
      const meta = [p.pos, p.born].filter(Boolean).join(" · ");
      btn.innerHTML = `<span>${escapeHtml(disp)}</span><span class="hz-meta">${escapeHtml(meta)}</span>`;
      btn.addEventListener("click", () => tryPlayer(p));
      box.appendChild(btn);
    });
    if (global) { const note = document.createElement("div"); note.className = "hz-empty"; note.textContent = t("mayNotMatch"); box.prepend(note); }
  }

  function tryPlayer(player) {
    if (selectedCell === null) return;
    const cell = board[selectedCell];
    if (!player.tags.includes(cell.catId)) {
      showToast("✗ " + player.name + " " + tpl(t("mismatch"), { c: catName(cell.catId) }), "bad");
      return;
    }
    const target = selectedCell;
    $("pickerModal").classList.add("hidden");
    applyMove(player, target);
    $("hintText").textContent = t("hintIdle");
  }

  /* ---------- الأحداث ---------- */
  boardEl.addEventListener("click", e => {
    const btn = e.target.closest(".hz-btn");
    if (!btn || btn.disabled) return;
    openPicker(parseInt(btn.dataset.idx, 10));
  });
  $("playerSearch").addEventListener("input", e => renderResults(e.target.value));
  $("pickerClose").addEventListener("click", closePicker);
  $("pickerModal").addEventListener("click", e => { if (e.target === $("pickerModal")) closePicker(); });

  $("btnHelp").addEventListener("click", () => $("helpModal").classList.remove("hidden"));
  $("helpClose").addEventListener("click", () => $("helpModal").classList.add("hidden"));
  $("helpModal").addEventListener("click", e => { if (e.target === $("helpModal")) $("helpModal").classList.add("hidden"); });

  function updateTurnBadge() {
    const badge = $("turnBadge");
    if (mode === "duo") {
      badge.style.display = "";
      badge.textContent = turn === 1 ? t("p1Turn") : t("p2Turn");
      badge.className = "hz-turn p" + turn;
    } else badge.style.display = "none";
  }

  function reset() {
    score = 0; moves = 0; bestMove = 0; selectedCell = null; turn = 1;
    duoScore = { 1: 0, 2: 0 };
    buildBoard();
    renderBoard();
    $("winModal").classList.add("hidden");
    $("hintText").textContent = t("hintIdle");
    updateTurnBadge();
  }

  /* ---------- اللغة ---------- */
  function applyLang() {
    document.documentElement.lang = LANG;
    document.documentElement.dir = t("dir");
    // نصوص ثابتة
    document.title = t("title") + " · Heat Zone";
    $("hTitle").textContent = t("title");
    $("hSub").textContent = t("subtitle");
    $("banner").textContent = t("topBanner");
    $("btnBack").textContent = t("back");
    $("btnHelp").textContent = t("help");
    $("lblScore").textContent = t("stats").score;
    $("lblGuesses").textContent = t("stats").guesses;
    $("lblBest").textContent = t("stats").best;
    $("lblClaimed").textContent = t("stats").claimed;
    $("lblDensity").textContent = t("stats").density;
    $("btnReset").textContent = t("newGame");
    $("helpTitle").textContent = t("helpTitle");
    $("btnLang").textContent = t("langLabel");
    $("pickerCatLabel").textContent = t("categoryLabel");
    $("playerSearch").placeholder = t("searchPlaceholder");
    $("searchHint").textContent = t("searchHint");
    $("hintTitle").textContent = t("hintTitle");
    $("winPlayAgain").textContent = t("playAgain");
    $("winScoreLbl").textContent = t("winScore");
    $("winMovesLbl").textContent = t("winGuesses");
    $("winBestLbl").textContent = t("winBest");
    $("winDensityLbl").textContent = t("winDensity");
    $("lblP1").textContent = t("p1Score");
    $("lblP2").textContent = t("p2Score");
    $("modeSolo").textContent = t("modes").solo;
    $("modeDuo").textContent = t("modes").duo;
    const dh = $("duoHint"); if (dh) dh.textContent = t("duoHint");
    // المساعدة
    for (let i = 1; i <= 6; i++) { $("h" + i + "t").textContent = t("help" + i + "t"); $("h" + i + "p").textContent = t("help" + i + "p"); }
    if (selectedCell === null) $("hintText").textContent = t("hintIdle");
    updateTurnBadge();
  }

  $("btnLang").addEventListener("click", () => {
    LANG = LANG === "ar" ? "en" : "ar";
    localStorage.setItem("hz_lang", LANG);
    applyLang();
    renderBoard();          // لإعادة رسم النصوص حسب اللغة
    updateTurnBadge();
  });

  $("btnReset").addEventListener("click", reset);
  $("winPlayAgain").addEventListener("click", reset);
  $("btnBack").addEventListener("click", () => { location.href = "index.html"; });

  // أوضاع اللعب
  function setMode(m) {
    mode = m;
    $("modeSolo").classList.toggle("on", m === "solo");
    $("modeDuo").classList.toggle("on", m === "duo");
    $("duoBar").style.display = m === "duo" ? "" : "none";
    reset();
  }
  $("modeSolo").addEventListener("click", () => setMode("solo"));
  $("modeDuo").addEventListener("click", () => setMode("duo"));

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { $("pickerModal").classList.add("hidden"); $("helpModal").classList.add("hidden"); }
  });

  /* ---------- الإقلاع ---------- */
  applyLang();
  buildBoard();
  renderBoard();
  setMode("solo");
  } catch (e) { window.__hzErr = e.message + " @ " + (e.stack || "").split("\n")[1]; console.error(e); }
})();
