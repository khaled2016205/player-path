/* =========================================================
   The Heat Zone / خريطة الحرارة — محرك اللعبة (الإصدار 3)
   تعديلات هذه النسخة:
   • الخلايا ظاهرة دائمًا (اسم الفئة + الشعار) وقابلة للسرقة مع حدود ملوّنة
   • سلاسل أطول: لاعبان لهما نفس الاسم/الشهرة يربطان فئتين — تسلسل عبر
     «اسم اللاعب» وليس بالكتابة فقط، وتشمل الخلايا المتجاورة (مع نسبة
     تطابق واضحة لكل خلية)
   • عجلة اختيار اللاعب (روليت) داخل النافذة: تلفّ ثم تبحث عن لاعب مطابق
   • لوحة أكبر وتظهر كاملة في الشاشة، وأربط بين الخلايا بخطوط قريبة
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
    const t = k => { const d = I18N[LANG] || {}; return d[k] != null ? d[k] : (I18N.ar || {})[k]; };
    function tpl(s, vars) { return String(s || "").replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ""); }

    /* ---------- بيانات ---------- */
    const PLAYERS = window.HZ_PLAYERS;
    const BOARD_CATEGORIES = window.HZ_CATEGORIES;
    const CAT_BY_ID = new Map(BOARD_CATEGORIES.map(c => [c.id, c]));

    const PLAYERS_BY_CAT = new Map();
    PLAYERS.forEach(p => p.tags.forEach(tag => {
      let a = PLAYERS_BY_CAT.get(tag);
      if (!a) PLAYERS_BY_CAT.set(tag, a = []);
      a.push(p);
    }));
    /* فهرس «التنقّل بالاسم»: نفس اللاعب (نفس الاسم) في أكثر من فئة */
    const NAME_TO_CATS = new Map();
    PLAYERS.forEach(p => {
      const k = norm2(p.name);
      let s = NAME_TO_CATS.get(k);
      if (!s) NAME_TO_CATS.set(k, s = new Set());
      p.tags.forEach(tag => s.add(tag));
    });
    function norm2(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim(); }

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

    /* ---------- الحالة ---------- */
    const board = [];
    const cellIndex = new Map();
    const key = (q, r) => q + "," + r;
    let score = 0, moves = 0, bestMove = 0, selectedCell = null;
    let mode = "solo";
    let turn = 1;
    let duoScore = { 1: 0, 2: 0 };
    let best = null; try { best = JSON.parse(localStorage.getItem("hz_best")); } catch (e) { }

    /* ---------- بناء اللوحة ---------- */
    function buildBoard() {
      board.length = 0; cellIndex.clear();
      const total = ROW_WIDTHS.reduce((a, b) => a + b, 0) - 1;
      const NO_ICON = new Set([88, 91]);
      const pool = BOARD_CATEGORIES.filter(c => !NO_ICON.has(c.id) && (PLAYERS_BY_CAT.get(c.id) || []).length >= 6).slice().sort((a, b) => b.count - a.count);
      const top = pool.slice(0, 80);
      for (let i = top.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[top[i], top[j]] = [top[j], top[i]]; }
      const seen = new Set(); const uniq = [];
      for (const c of top) { if (!seen.has(c.id)) { seen.add(c.id); uniq.push(c); } if (uniq.length >= total) break; }
      for (const c of pool) { if (uniq.length >= total) break; if (!seen.has(c.id)) { seen.add(c.id); uniq.push(c); } }
      for (let i = uniq.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[uniq[i], uniq[j]] = [uniq[j], uniq[i]]; }
      let k = 0;
      ROW_WIDTHS.forEach((n, r) => {
        for (let q = 0; q < n; q++) {
          if (r === MISSING.r && q === MISSING.q) continue;
          const cat = uniq[k++];
          if (!cat) continue;
          cellIndex.set(key(q, r), board.length);
          board.push({ q, r, catId: cat.id, state: "empty", player: null, owner: 0, heatScore: null, reveal: 0 });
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
        .filter(([nq, nr]) => nr >= 0 && nr < ROW_WIDTHS.length && nq >= 0 && nq < ROW_WIDTHS[nr])
        .map(([nq, nr]) => cellIndex.get(key(nq, nr)))
        .filter(i => i !== undefined);
    }

    /* ---------- DOM ---------- */
    const $ = id => document.getElementById(id);
    const boardEl = $("board");
    const toastEl = $("toast");
    const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    const HEX_W = 86.6025403784, HEX_H = 100;
    function hexSVG() {
      return `<svg viewBox="0 0 ${HEX_W} ${HEX_H}" preserveAspectRatio="none" class="hz-hex-svg" aria-hidden="true">
      <polygon points="43.3,2 84.6,26 84.6,74 43.3,98 2,74 2,26"></polygon></svg>`;
    }

    /* ---------- عرض ---------- */
    function hexCellEl(cell, idx) {
      const div = document.createElement("div");
      div.className = "hz-cell hz-r" + cell.r;
      const claimed = cell.state === "claimed";
      const h = claimed ? HEAT_CLAMP(cell.heatScore || 0) : 0;
      const heatCls = claimed ? " hz-heat-" + Math.min(Math.max(h, 1), 5) : "";
      const ownerCls = claimed && cell.owner ? " hz-owner-" + cell.owner : "";
      const links = cell.reveal ? " hz-linked" : "";
      const name = catShort(cell.catId);
      /* الخلايا غير المسلوبة تبقى ظاهرة دائمًا + تُظهر نسبة تطابق اللاعب النشط */
      const active = activePlayer();
      let pct = null;
      if (!claimed && active) {
        const pool = PLAYERS_BY_CAT.get(cell.catId) || [];
        const total = pool.length;
        const cn = active.__cats || (active.__cats = new Set(active.tags));
        const hit = pool.filter(p => cn.has(p.tags[0]) || p.name === active.name).length;
        pct = total ? Math.round(hit / total * 100) : 0;
      }
      const label = claimed
        ? `<span class="hz-player">${esc(cell.player)}</span>
           <span class="hz-heat">${h > 0 ? "🔥".repeat(Math.min(h, 3)) : ""}${h > 3 ? "+" : ""}</span>`
        : `<span class="hz-cat">${esc(name)}</span>
           <img class="hz-icon" src="${ICON_BASE}media/categories/${cell.catId}.webp" alt="" loading="eager" decoding="async" draggable="false"
             onload="this.previousElementSibling.style.display='none'"
             onerror="this.remove()">` +
          (pct !== null && active ? `<span class="hz-pct" title="${LANG === "ar" ? "نسبة لاعبي الفئة المطابقين" : "match rate"}">${pct}%</span>` : "");

      div.innerHTML = `
      <button type="button" class="hz-btn"
        aria-label="${esc(catName(cell.catId))}${claimed ? " · " + esc(cell.player) : ""}"
        data-idx="${idx}"></button>
      <div class="hz-inner${heatCls}${ownerCls}${links}">
        ${hexSVG()}
        <div class="hz-label">${label}</div>
      </div>`;
      return div;
    }

    function activePlayer() { return window.__hzActive || null; }
    window.__hzActive = null;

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
      if (mode === "duo") { $("p1Score").textContent = duoScore[1]; $("p2Score").textContent = duoScore[2]; }
    }

    /* ---------- السلسلة ---------- */
    /* الحركة: اختر خلية → يحدد اللاعب ← نأخذ الخلية، ثم كل خلية مجاورة
       مفتوحة يطابقها نفس اللاعب (أو خلية مسلوبة بنفس الاسم «تشتعل»)،
       ونتوسّع عبر الفئات المتصلة باسم اللاعب — بدون سقف ٣ خلايا. */
    function computeChain(startIdx, player) {
      const owned = new Set(player.__cats || player.tags);
      const newCells = [], reheated = [], visited = new Set([startIdx]);
      const queue = [startIdx];
      while (queue.length) {
        const idx = queue.shift();
        const cell = board[idx];
        if (!owned.has(cell.catId)) continue;
        if (cell.state === "claimed") reheated.push(idx);
        else newCells.push(idx);
        for (const nIdx of neighbors(cell.q, cell.r)) {
          if (visited.has(nIdx)) continue;
          visited.add(nIdx);
          queue.push(nIdx);
        }
      }
      return { newCells, reheated };
    }

    function applyMove(player, startIdx) {
      player.__cats = new Set(player.tags);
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
        board[idx].reveal = 1;
      });
      reheated.forEach(idx => { board[idx].heatScore = (board[idx].heatScore || 0) + 1; });
      const combo = (n * (n + 1)) / 2;
      const gained = combo + reheated.length;
      score += gained; moves += 1;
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
        if (btn) { const cell = btn.closest(".hz-cell"); cell.classList.add(cls); setTimeout(() => cell.classList.remove(cls), 650); }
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

    /* ---------- عجلة اللاعب ---------- */
    let reelTimer = null;
    function reelCats(cats, done) {
      const strip = $("hzReelStrip");
      const items = cats.map(c => catShort(c.id));
      const all = items.concat(items, items, items);
      strip.innerHTML = all.map(x => `<div>${esc(x)}</div>`).join("");
      const winIdx = cats.length + Math.floor(Math.random() * cats.length);
      strip.style.transition = "none";
      strip.style.transform = "translateY(0)";
      reel.classList.add("spinning");
      reel.classList.remove("stopped");
      setTimeout(() => {
        const cellH = parseFloat(getComputedStyle(strip.firstElementChild || strip).height) || 30;
        strip.style.transition = "transform 1.6s cubic-bezier(.12,.86,.16,1)";
        strip.style.transform = "translateY(-" + (winIdx * cellH) + "px)";
      }, 30);
      try { if (navigator.vibrate) navigator.vibrate(20); } catch (e) { }
      setTimeout(() => {
        reel.classList.remove("spinning");
        reel.classList.add("stopped");
        done();
      }, 1750);
    }
    const reel = { get classList() { return $("hzReel").classList; } };

    /* ---------- نافذة اختيار اللاعب ---------- */
    function openPicker(idx) {
      selectedCell = idx;
      $("pickerCategory").textContent = catName(board[idx].catId);
      $("playerSearch").value = "";
      renderResults("");
      const pool = PLAYERS_BY_CAT.get(board[idx].catId) || [];
      $("hintText").textContent = tpl(t("hintCell"), { c: catName(board[idx].catId), n: pool.length });
      $("pickerModal").classList.remove("hidden");
      // ابدأ العجلة: فئات مرشحة تشمل خلايا مجاورة + الفئة المختارة
      const cand = [board[idx]];
      neighbors(board[idx].q, board[idx].r).forEach(ni => { if (board[ni] && board[ni].state !== "claimed") cand.push(board[ni]); });
      const cats = [];
      cand.forEach(c => { const cc = CAT_BY_ID.get(c.catId); if (cc && cats.every(x => x.id !== cc.id)) cats.push(cc); });
      stopReel();
      reelCats(cats, () => {
        $("hzReelWin").textContent = catShort(board[idx].catId);
      });
      // ابدأ بكشف عضو فريق سابق من نفس الفئة لتشجيع التسلسل
      setTimeout(() => { if (!$("playerSearch").value) prefillFirst(); }, 1800);
    }
    function prefillFirst() {
      if (selectedCell === null) return;
      const box = $("playerResults");
      const pool = PLAYERS_BY_CAT.get(board[selectedCell].catId) || [];
      const near = new Set();
      neighbors(board[selectedCell].q, board[selectedCell].r).forEach(ni => { if (board[ni] && board[ni].state === "claimed" && board[ni].player) near.add(board[ni].player); });
      const sugg = pool.filter(p => near.has(p.name) || NAME_TO_CATS.get(norm2(p.name)) && [...board].some(c => c.state === "claimed" && c.player === p.name));
      box.innerHTML = "";
      const suggest = (sugg.length ? sugg : pool).slice(0, 6);
      if (!suggest.length) return;
      const head = document.createElement("div");
      head.className = "hz-empty";
      head.textContent = LANG === "ar" ? "🔗 أسماء تربط بين خلايا مجاورة — جرّبها" : "🔗 names that link neighbouring cells";
      box.appendChild(head);
      suggest.forEach(p => {
        const btn = document.createElement("button");
        btn.type = "button"; btn.className = "hz-result";
        btn.innerHTML = `<span>${esc(LANG === "ar" ? (p.nameAr || p.name) : p.name)}</span><span class="hz-meta">${esc(p.pos || "")} · ${(NAME_TO_CATS.get(norm2(p.name)) || new Set()).size} ${LANG === "ar" ? "فئات" : "cats"}</span>`;
        btn.addEventListener("click", () => tryPlayer(p));
        box.appendChild(btn);
      });
    }
    function stopReel() {
      clearTimeout(reelTimer);
      $("hzReel").classList.remove("spinning");
    }
    function closePicker() {
      $("pickerModal").classList.add("hidden");
      selectedCell = null;
      $("hintText").textContent = t("hintIdle");
    }

    function normalize(s) { return norm2(s); }

    function renderResults(query) {
      const q = normalize(query.trim());
      if (q.length < 2) { prefillFirst(); return; }
      const cell = selectedCell !== null ? board[selectedCell] : null;
      const pool = cell ? (PLAYERS_BY_CAT.get(cell.catId) || []) : PLAYERS;
      const chain = cell ? chainPotential(cell) : new Map();
      const rank = p => {
        const nm = normalize(p.name);
        const starts = nm.split(/\s+/).some(w => w.startsWith(q)) ? 0 : 1;
        return [starts, -(chain.get(p.name) || 0), -p.tags.length, nm];
      };
      const byRank = (a, b) => { const ra = rank(a), rb = rank(b); for (let i = 0; i < 3; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i]; return ra[3] < rb[3] ? -1 : 1; };
      let matches = pool.filter(p => normalize(p.name).includes(q)).sort(byRank).slice(0, 10);
      let global = false;
      if (!matches.length) { matches = PLAYERS.filter(p => normalize(p.name).includes(q)).sort(byRank).slice(0, 10); global = true; }
      const box = $("playerResults");
      box.innerHTML = "";
      if (!matches.length) { box.innerHTML = `<div class="hz-empty">${t("noPlayer")}</div>`; return; }
      matches.forEach(p => {
        const btn = document.createElement("button");
        btn.type = "button"; btn.className = "hz-result";
        const disp = LANG === "ar" ? (p.nameAr || p.name) : p.name;
        const cats = (NAME_TO_CATS.get(norm2(p.name)) || new Set()).size;
        const n = chain.get(p.name) || 0;
        const meta = [p.pos, p.born].filter(Boolean).join(" · ") + (cats > 1 ? " · 🔗 " + cats : "");
        btn.innerHTML = `<span>${esc(disp)}</span><span class="hz-meta">${esc(meta)}${n ? " · +" + n : ""}</span>`;
        btn.addEventListener("click", () => tryPlayer(p));
        box.appendChild(btn);
      });
      if (global) { const note = document.createElement("div"); note.className = "hz-empty"; note.textContent = t("mayNotMatch"); box.prepend(note); }
    }

    /* كم خلية سيأخذ هذا اللاعب من الخلية المختارة (تسلسل عبر الاسم) */
    function chainPotential(cell) {
      const res = new Map();
      const pool = PLAYERS_BY_CAT.get(cell.catId) || [];
      pool.forEach(p => {
        p.__cats = new Set(p.tags);
        const c = computeChain(cellIndex.get(key(cell.q, cell.r)), p);
        if (c.newCells.length > 1 || c.reheated.length) res.set(p.name, c.newCells.length + c.reheated.length);
      });
      return res;
    }

    function tryPlayer(player) {
      if (selectedCell === null) return;
      const cell = board[selectedCell];
      if (!player.tags.includes(cell.catId)) {
        showToast("✗ " + player.name + " " + tpl(t("mismatch"), { c: catName(cell.catId) }), "bad");
        return;
      }
      const target = selectedCell;
      stopReel();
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
    boardEl.addEventListener("pointerover", e => {
      const cellEl = e.target.closest(".hz-cell");
      boardEl.querySelectorAll(".hz-cell.hz-hover").forEach(x => x !== cellEl && x.classList.remove("hz-hover"));
      if (cellEl && !cellEl.classList.contains("hz-score")) cellEl.classList.add("hz-hover");
    });
    boardEl.addEventListener("pointerleave", () => boardEl.querySelectorAll(".hz-cell.hz-hover").forEach(x => x.classList.remove("hz-hover")));
    $("playerSearch").addEventListener("input", e => renderResults(e.target.value));
    $("pickerClose").addEventListener("click", closePicker);
    $("pickerModal").addEventListener("click", e => { if (e.target === $("pickerModal")) closePicker(); });
    $("hzReelBtn").addEventListener("click", () => { stopReel(); const cell = board[selectedCell]; if (!cell) return; const cand = [cell]; neighbors(cell.q, cell.r).forEach(ni => { if (board[ni] && board[ni].state !== "claimed") cand.push(board[ni]); }); const cats = []; cand.forEach(c => { const cc = CAT_BY_ID.get(c.catId); if (cc && cats.every(x => x.id !== cc.id)) cats.push(cc); }); reelCats(cats, () => { $("hzReelWin").textContent = catShort(cell.catId); }); });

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
      window.__hzActive = null;
      buildBoard();
      renderBoard();
      $("winModal").classList.add("hidden");
      $("hintText").textContent = t("hintIdle");
      updateTurnBadge();
    }

    /* ---------- اللغة ---------- */
    function applyLang() {
      document.documentElement.lang = LANG;
      document.documentElement.dir = t("dir") || "rtl";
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
      for (let i = 1; i <= 6; i++) { $("h" + i + "t").textContent = t("help" + i + "t"); $("h" + i + "p").textContent = t("help" + i + "p"); }
      if (selectedCell === null) $("hintText").textContent = t("hintIdle");
      updateTurnBadge();
    }

    $("btnLang").addEventListener("click", () => {
      LANG = LANG === "ar" ? "en" : "ar";
      localStorage.setItem("hz_lang", LANG);
      applyLang();
      renderBoard();
      updateTurnBadge();
    });

    $("btnReset").addEventListener("click", reset);
    $("winPlayAgain").addEventListener("click", reset);
    $("btnBack").addEventListener("click", () => { location.href = "index.html"; });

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

    /* ---------- fit to screen ---------- */
    function fitBoard() {
      const wrapEl = document.querySelector(".board-wrap");
      if (!wrapEl) return;
      const maxW = Math.min(document.documentElement.clientWidth - 12, 560);
      const needed = 300; // أوسع صف: 5 خلايا
      const w = Math.max(48, Math.min(84, Math.floor(maxW / 5 * 1.0)));
      document.documentElement.style.setProperty("--hex-w", w + "px");
      document.documentElement.style.setProperty("--hex-h", Math.round(w * 1.16) + "px");
    }
    window.addEventListener("resize", fitBoard);

    /* ---------- الإقلاع ---------- */
    applyLang();
    fitBoard();
    buildBoard();
    renderBoard();
    setMode("solo");
  } catch (e) { window.__hzErr = e.message + " @ " + (e.stack || "").split("\n")[1]; console.error(e); }
})();
