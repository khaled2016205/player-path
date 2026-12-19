/* ============================================================
   DRAFT 11 — إصدار 2  (يبني صفحة الدرافت كاملة داخل draft11.html)
   • عجلة اختيار الفريق/الموسم ظاهرة أمام اللاعب (روليت SPIN)
   • لوحة خلايا: كل التصحيحات علنية؛ لاعبك يبني سلسلته، ومن يسجّل
     لاعبًا متطابقًا مع خلية ملاصقة يأخذها (سرقة) — بلا حد 3 خلايا
   • ثلاث دورات اختيار بينك وبين الكمبيوتر + خلايا «مفتوحة» مشتركة
   • الخصم: تشكيلته تبقى معروضة في الملعب وفي تقرير النهاية، ويمكنك
     اختيار فريق الخصم يدويًا أو تركه عشوائيًا
   • فلاتر: كل الفرق / آخر 5 مواسم / العصر الذهبي / الأكثر ترابطًا
   • استثناءات: الشاب (تحت 23) · سابق (A/B) · كان في فريقَي الجولة
   ============================================================ */
(function () {
  "use strict";
  var FORM = [["GK", 1], ["DEF", 4], ["MID", 4], ["FWD", 2]];
  var ROLE_AR = { GK: "حراسة", DEF: "دفاع", MID: "وسط", FWD: "هجوم" };
  var ROLE_IC = { GK: "🧤", DEF: "🛡️", MID: "🎯", FWD: "⚡" };
  var TURNS_PER_SIDE = 11;            // 11 picks per side → a full 1-4-4-2
  var OPEN_ROUND = 7;                 // from round 7 you may draft any pickable player

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]); }); }
  function last(n) { return String(n || "").split(" ").pop(); }
  function rnd(n) { return Math.floor(Math.random() * n); }
  function pick(a) { return a[rnd(a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function ld(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function sv(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function toast(m, k) { var el = $("drToast"); if (!el) return; el.textContent = m; el.className = "dr-toast " + (k || ""); el.style.opacity = "1"; clearTimeout(el._t); el._t = setTimeout(function () { el.style.opacity = "0"; }, 2400); }
  function hideToast() { var el = $("drToast"); if (!el) return; clearTimeout(el._t); el.style.opacity = "0"; }
  function haptic(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { } }

  /* ---------------- data ---------------- */
  var BAD = /retired|without club|no club/i;
  var ALLSQ = (window.SQUADS || []).concat(window.SQUADS_CLASSIC || []);
  var SQ = ALLSQ.filter(function (s) { return s.club && !BAD.test(s.club) && s.players && s.players.length >= 16; });
  var ERA_MAX = Math.max.apply(null, [2010].concat(SQ.map(function (s) { return s.season; })));
  var ERA_MIN = Math.min.apply(null, SQ.map(function (s) { return s.season; }));
  var GOLD_FROM = Math.min(2012, Math.max(ERA_MIN, ERA_MAX - 14));   // العصر الذهبي: أقدم الفرق المتوفرة
  function canFill(s) {
    var c = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
    s.players.forEach(function (p) { if (c[p.p] != null) c[p.p]++; });
    return c.GK >= 1 && c.DEF >= 4 && c.MID >= 4 && c.FWD >= 2;
  }
  var FILL = SQ.filter(canFill);
  var CLUBS = Array.from(new Set(SQ.map(function (s) { return s.club; }))).sort();
  function teamOf(club, season) { for (var i = 0; i < SQ.length; i++) if (SQ[i].club === club && +SQ[i].season === +season) return SQ[i]; return null; }
  function allNames() {
    var set = {}; SQ.forEach(function (s) { s.players.forEach(function (p) { set[p.n] = 1; }); });
    return Object.keys(set);
  }
  var ALL_NAMES = allNames();

  /* ---------------- state ---------------- */
  var G = null;

  function newGame(opts) {
    opts = opts || {};
    G = {
      phase: "spin",
      userTurns: 0, rivalTurns: 0,
      picked: [],                       // side order: "you" / "ai"
      yourRound: null, rivalRound: null,
      ySquad: { GK: [], DEF: [], MID: [], FWD: [] },
      rSquad: { GK: [], DEF: [], MID: [], FWD: [] },
      board: [], allTeams: [], used: {},
      rivalMode: opts.rivalMode || ld("dr_rival", "auto"),
      rivalTeam: null,                  // {club, season}
      lastPlayer: null,
      combo: 0, maxCombo: 0,
      steals: { you: 0, ai: 0 },
      log: [],
      done: false, blocked: { you: false, ai: false }
    };
  }

  function roleNeed(squad) {
    var need = [];
    FORM.forEach(function (f) {
      var have = squad[f[0]].length;
      for (var i = have; i < f[1]; i++) need.push(f[0]);
    });
    return need;
  }
  /* رصيد كل مركز: كم لاعبًا في هذا المركز ما زال بالإمكان إضافته دون تجاوز 1-4-4-2 */
  function roleSlot(squad, role) {
    var cap = 0;
    FORM.forEach(function (f) { if (f[0] === role) cap = f[1]; });
    return Math.max(0, cap - (squad[role] || []).length);
  }
  /* هل يستطيع هذا الفريق إكمال المراكز الناقصة لصاحب الدور؟ */
  function teamCanFill(team, side) {
    var sq = side === "you" ? G.ySquad : G.rSquad;
    var need = roleNeed(sq);
    return team.players.some(function (p) { return !G.used[p.n] && roleSlot(sq, p.p) > 0 && need.indexOf(p.p) >= 0; });
  }

  /* المرشحون من فريق واحد: المراكز الناقصة + كل اللاعبين (لا يختفي أحد) */
  function optionsFor(team, side) {
    var my = side === "you" ? G.ySquad : G.rSquad;
    var need = roleNeed(my);
    var taken = G.used;
    var list = team.players.filter(function (p) { return !taken[p.n]; });
    var ok = list.filter(function (p) { return roleSlot(my, p.p) > 0 && need.indexOf(p.p) >= 0; });
    var other = list.filter(function (p) { return roleSlot(my, p.p) > 0 && need.indexOf(p.p) < 0; });
    return { need: need, primary: ok, other: openPhase() ? other.concat(ok) : other, all: list };
  }
  function hasSupply(team, side) {
    var o = optionsFor(team, side);
    return o.primary.length > 0;
  }
  /* بعد OPEN_ROUND يصير أي لاعب من الفريق المتاح متاحًا (لا يقيّدك وضع 1-4-4-2 حتى النهاية) */
  function openPhase() { return !!G && G.userTurns >= OPEN_ROUND; }

  /* ---------------- spin (roulette) ---------------- */
  function poolFor(rival) {
    var era = ld("dr_era", "all");
    var rubric = ld("dr_rubric", "balanced");
    var src = era === "recent" ? FILL.filter(function (s) { return s.season >= ERA_MAX - 4; }) : era === "gold" ? FILL.filter(function (s) { return s.season <= GOLD_FROM + 6; }) : FILL.slice();
    if (rubric === "cohesion") {
      var cnt = {}; SQ.forEach(function (s) { cnt[s.club] = (cnt[s.club] || 0) + 1; });
      src = src.slice().sort(function (a, b) { return (cnt[b.club] || 0) - (cnt[a.club] || 0); }).slice(0, Math.max(40, Math.ceil(src.length / 3)));
    } else if (rubric === "variety") {
      src = shuffle(src);
    }
    if (!src.length) src = FILL.slice();
    if (rival) {
      var matches = src.filter(function (s) { return s.club === rival.club; });
      return matches.length ? matches : [rival];
    }
    // فضّل فريقًا يقدّم مركزًا ناقصًا للاعب الذي بدوره
    var forSide = G && G.rivalMode === "pick" && G.rivalTurns === 0 && !rival ? "ai" : (G ? sideForTurn() : "you");
    var good = src.filter(function (s) { return teamCanFill(s, forSide); });
    if (good.length && Math.random() < 0.7) src = good;
    return src;
  }

  function spin(reelClub, reelYear, labelEl, team, done) {
    var items = shuffle(CLUBS).slice(0, 18);
    var pos = items.indexOf(team.club);
    if (pos < 0) { items[rnd(items.length)] = team.club; pos = items.indexOf(team.club); }
    var yearItems = shuffle(SQ.filter(function (s) { return s.club === team.club; }).map(function (s) { return s.season; }));
    if (yearItems.indexOf(team.season) < 0) yearItems.push(team.season);
    yearItems = shuffle(yearItems);
    var yPos = yearItems.indexOf(team.season);

    fillReel(reelClub, items);
    fillReel(reelYear, yearItems.map(String));
    reelClub.classList.remove("stopped"); reelYear.classList.remove("stopped");
    reelClub.classList.add("spinning"); reelYear.classList.add("spinning");
    if (labelEl) labelEl.textContent = "…" + ("لفّ العجلة").slice(0, 0);
    haptic(30);

    var CELL = 46;
    setTimeout(function () {
      scrollReel(reelClub, pos * CELL, 1500);
      if (labelEl) labelEl.textContent = team.club;
    }, 40);
    setTimeout(function () {
      scrollReel(reelYear, yPos * CELL, 1300);
    }, 420);
    setTimeout(function () {
      reelClub.classList.remove("spinning"); reelYear.classList.remove("spinning");
      reelClub.classList.add("stopped"); reelYear.classList.add("stopped");
      haptic([25, 40, 25]);
      done && done();
    }, 2300);
  }
  function fillReel(el, items) {
    var strip = el.querySelector(".strip");
    strip.innerHTML = items.concat(items).map(function (t) { return '<div class="cell">' + esc(t) + "</div>"; }).join("");
    strip.style.transition = "none";
    strip.style.transform = "translateY(0)";
  }
  function scrollReel(el, target, ms) {
    var strip = el.querySelector(".strip");
    requestAnimationFrame(function () {
      strip.style.transition = "transform " + ms + "ms cubic-bezier(.12,.86,.16,1)";
      strip.style.transform = "translateY(-" + target + "px)";
    });
  }

  /* ---------------- board ---------------- */
  function buildBoard(teamA, teamB) {
    var cells = [];
    cells.push({ i: 0, type: "player", side: "you", label: last(G.lastPlayer || ""), owner: "you", locked: false, h: 2, kind: "start" });
    var a1 = { i: 1, type: "team", side: "you", label: teamA.club + " " + teamA.season, owner: "you", locked: true, h: 6, kind: "team" };
    var a2 = { i: 2, type: "team", side: "you", label: teamB.club + " " + teamB.season, owner: "ai", locked: true, h: 6, kind: "team" };
    cells.push(a1, a2);
    var shared = pick(SQ.filter(function (s) { return s !== teamA && s !== teamB; })) || teamA;
    cells.push({ i: 3, type: "team", side: "open", label: shared.club + " " + shared.season, owner: "", locked: false, h: 3, kind: "open" });
    // تذكّر الفريق المشترك لاستخدامه عند السرقة
    G.sharedTeam = shared;
    // لاعب من فريقك نفسه يفتح خطًا
    var ownStar = pick(teamA.players.filter(function (p) { return p.p !== "GK"; })) || teamA.players[0];
    cells.push({ i: 4, type: "player", side: "you", label: last(ownStar.n), owner: "you", locked: true, h: 4, kind: "star" });
    // خلية ضيف مشترك (أي اسم لاعب مسجّل يطابقها)
    cells.push({ i: 5, type: "player", side: "open", label: "", owner: "", locked: false, h: 1, kind: "free" });
    G.board = cells;
    G.allTeams = [teamA, teamB, shared];
  }

  function boardRender() {
    var box = $("drBoard");
    box.innerHTML =
      '<div class="dr-b-head"><b>🃏 لوحة الخلايا</b><span>اضغط خلية ظاهرة لتأخذها بكتابة لاعب مطابق</span></div>' +
      linearBoard() +
      '<div class="dr-b-legend"><span><i class="lb you"></i> لك</span><span><i class="lb ai"></i> للكمبيوتر</span><span><i class="lb open"></i> مفتوحة — من يكتب لاعبًا صحيحًا يأخذها</span></div>';
    box.classList.remove("dr-claim-hide");
  }
  function linearBoard() {
    var order = [[0, 1], [1, 2, 4], [3, 5]];
    var rows = ["", "", ""];
    order.forEach(function (row, ri) {
      rows[ri] = '<div class="dr-b-row">' + row.map(function (i) {
        var c = G.board[i];
        var cls = "dr-bc " + (c.owner ? "own-" + c.owner : "open") + (c.locked ? " locked" : " claimable") + " k-" + c.kind;
        var label = c.type === "player" ? (c.label ? "⚽ " + c.label : "⚽ …") : "🏟️ " + c.label;
        return '<button class="' + cls + '" data-c="' + c.i + '" type="button"><span class="dr-bc-h">' + ("🔥".repeat(Math.min(c.h, 3))) + "</span><span>" + esc(label) + "</span>" +
          (c.owner ? '<small>' + (c.owner === "you" ? "لك" : c.owner === "ai" ? "للخصم" : "مفتوحة") + (c.locked ? " · مقفلة" : "") + "</small>" : '<small>ظاهرة · تُسرق</small>') + "</button>";
      }).join("") + "</div>";
    });
    return rows.join("");
  }

  function claimCell(idx, side, playerName) {
    var c = G.board[idx];
    if (!c || c.locked) return false;
    c.owner = side === "you" ? "you" : "ai";
    c.label = playerName || c.label;
    c.locked = true;
    G.steals[side] = (G.steals[side] || 0) + (c.kind === "open" ? 1 : 0);
    G.log.unshift((side === "you" ? "🟢 أنت" : "🔴 الخصم") + " أخذ خلية «" + (playerName || c.label) + "»");
    return true;
  }

  /* ---------------- flow ---------------- */
  function startGame(opts) {
    newGame(opts);
    var chips = ld("dr_start", "Random Player");
    G.lastPlayer = chips === "Random Player" ? pick(ALL_NAMES) : chips;
    $("drResult").classList.remove("on");
    $("drGame").classList.add("on");
    $("drSetup").style.display = "none";
    // لوحة الخلايا تحتاج فريقين افتتاحيين + فريق مشترك مفتوح
    var pool0 = shuffle(FILL).slice(0, 2);
    var teamA = pool0[0] || pick(FILL), teamB = pool0[1] || pick(FILL);
    if (G.rivalMode === "pick" && G.rivalTeam) teamB = G.rivalTeam;
    buildBoard(teamA, teamB);
    boardRender();
    renderScores();
    nextTeam();
  }

  function sideForTurn() { return G.picked.length % 2 === 0 ? "you" : "ai"; }
  function pickableTeam(side) {
    var pool = poolFor(side === "ai" && G.rivalMode === "pick" && G.rivalTurns === 0 && G.rivalTeam ? G.rivalTeam : null);
    var good = pool.filter(function (s) { return teamCanFill(s, side); });
    if (good.length) return pick(good);
    var allGood = SQ.filter(function (s) { return teamCanFill(s, side); });
    return allGood.length ? pick(allGood) : pick(pool);
  }

  function nextTeam() {
    if (G.userTurns >= TURNS_PER_SIDE && G.rivalTurns >= TURNS_PER_SIDE) return finish();
    var side = sideForTurn();
    if (side === "you" && G.userTurns >= TURNS_PER_SIDE) { G.picked.push("you"); return nextTeam(); }
    if (side === "ai" && G.rivalTurns >= TURNS_PER_SIDE) { G.picked.push("ai"); return nextTeam(); }
    var wantRival = side === "ai";
    var team;
    if (wantRival && G.rivalMode === "pick" && G.rivalTurns === 0 && G.rivalTeam) team = G.rivalTeam;
    else team = pickableTeam(side);
    G.phase = "spin";
    renderTurn();
    $("drSelBar").classList.remove("on");
    $("drSelTeam").textContent = "؟";
    $("drTheirsNm").textContent = "؟"; $("drTheirsYr").textContent = "؟";
    var btn = $("drSpin");
    btn.disabled = false; btn.textContent = "SPIN 🎰";
    $("drSpinHint").textContent = (side === "you" ? "دورك" : "دور الكمبيوتر") + " — اضغط SPIN لاختيار فريق الجولة ولفّ العجلة";
    $("drReelClub").classList.remove("stopped"); $("drReelYear").classList.remove("stopped");
    G._pending = team;
    // الكمبيوتر يلفّ وحده
    if (side === "ai") setTimeout(function () { if (G && G.phase === "spin") doSpin(); }, 700);
  }

  function doSpin() {
    if (!G || G.phase !== "spin") return;
    var side = sideForTurn();
    var team = G._pending || pickableTeam(side);
    if (side === "ai" && G.rivalMode === "pick" && G.rivalTurns === 0 && G.rivalTeam) team = G.rivalTeam;
    G.phase = "spinning";
    var btn = $("drSpin");
    btn.disabled = true; btn.textContent = "لفّ…";
    spin($("drReelClub"), $("drReelYear"), $("drSelTeam"), team, function () {
      G.phase = "pick";
      if (side === "you") {
        G.yRound = team;
        G.claimTarget = null;
        $("drTheirsNm").textContent = team.club; $("drTheirsYr").textContent = team.season;
        $("drSelBar").classList.add("on"); $("drSelTeam").textContent = team.club + " · " + team.season;
        $("drSpinHint").textContent = "اختر لاعبًا من " + team.club + " " + team.season + " — مراكزك الناقصة تظهر أولًا";
        renderPicks(team, "you", $("drListYou"));
        $("drSpin").textContent = "SPIN 🎰";
        $("drSpin").disabled = true;
        $("drGame").classList.add("choose-you");
      } else {
        G.rivalRound = team;
        $("drTheirsNm").textContent = team.club; $("drTheirsYr").textContent = team.season;
        aiChoose(team);
      }
    });
  }

  function renderPicks(team, side, listEl) {
    var o = optionsFor(team, side);
    var roleTag = function (p) { return '<span class="rp">' + ROLE_AR[p.p] + (p.hm ? " · " + Math.round(p.hm / 1e6 * 10) / 10 + "M€" : "") + "</span>"; };
    var card = function (p, primary) {
      return '<button class="rcard' + (primary ? "" : " ghost") + '" data-p="' + esc(p.n) + '" type="button">' +
        (p.img ? '<img src="' + esc(p.img) + '" loading="lazy" onerror="this.outerHTML=\'<div class=noimg>👤</div>\'">' : '<div class="noimg">👤</div>') +
        '<div><div class="rn">' + esc(p.n) + "</div>" + roleTag(p) + "</div></button>";
    };
    var head = '<div class="dr-pick-head">' + esc(team.club) + " · " + esc(team.season) +
      '<small>المراكز الناقصة: ' + (o.need.length ? o.need.map(function (r) { return ROLE_AR[r]; }).join(" · ") : "مكتملة") + "</small></div>";
    var flex = "";
    if (side === "you" && o.need.length) {
      flex = '<div class="dr-flex"><span>⭐ خيار مرن: أي لاعب من أي فريق ·</span><b>خلايا ملاصقة</b></div>' +
        '<button class="dr-flex-btn" id="drFree" type="button">✏️ اكتب اسم أي لاعب (ينفع لخلايا لوحة الخلايا)</button>';
    }
    listEl.innerHTML = head + '<div class="dr-cards">' + o.primary.map(function (p) { return card(p, true); }).join("") +
      (o.other.length ? o.other.map(function (p) { return card(p, false); }).join("") : "") + "</div>" + flex;
  }

  function addToSquad(side, p) {
    var sq = side === "you" ? G.ySquad : G.rSquad;
    if (!sq[p.p]) return false;
    var need = roleNeed(sq);
    if (need.length) {
      // ما دامت المراكز الناقصة موجودة: اضبط صاحب اللاعب على أول مركز ناقص
      if (need.indexOf(p.p) < 0) {
        var role = need[0];
        sq[role].push({ n: p.n, p: role, img: p.img || "", hm: p.hm || 0 });
        G.used[p.n] = 1;
        return true;
      }
    }
    if (roleSlot(sq, p.p) <= 0) return false;
    sq[p.p].push(p);
    G.used[p.n] = 1;
    return true;
  }
  function squadAll(sq) { return sq.GK.concat(sq.DEF, sq.MID, sq.FWD); }

  function userPick(p) {
    if (!G || G.phase !== "pick" || !G.yRound) return;
    if (G.used[p.n]) { toast("اللاعب تم اختياره سابقًا", "bad"); return; }
    var need = roleNeed(G.ySquad);
    if (need.length && need.indexOf(p.p) < 0 && !openPhase()) { toast("تحتاج مركز " + need.map(function (r) { return ROLE_AR[r]; }).join(" / ") + " الآن", "bad"); return; }
    if (!addToSquad("you", p)) { toast("لا مكان لهذا المركز", "bad"); return; }
    G.lastPlayer = p.n;
    if (G.picked.length === 0 && G.board.length) G.board[0].label = last(p.n);
    // بناء/توسيع اللوحة بإجابة اللاعب
    var cellIdx = G.board.length ? (G.claimTarget != null ? G.claimTarget : null) : null;
    if (cellIdx != null && G.board[cellIdx] && !G.board[cellIdx].locked) claimCell(cellIdx, "you", last(p.n));
    else {
      // خلية مجاورة جديدة ملتصقة بلوحتك الحالية
      var newIdx = G.board.length;
      G.board.push({ i: newIdx, type: "player", side: "you", label: last(p.n), owner: "you", locked: true, h: 2 + Math.min(3, Math.floor(newIdx / 3)), kind: "chain" });
      G.combo++;
      G.maxCombo = Math.max(G.maxCombo, G.combo);
    }
    G.claimTarget = null;
    G.userTurns++;
    G.picked.push("you");
    renderAll();
    toast("✅ " + p.n + " انضم لتشكيلتك" + (G.steals.you ? " · سرقات: " + G.steals.you : ""), "good");
    setTimeout(nextTeam, 500);
  }

  function freePick(name) {
    if (!G || G.phase !== "pick") return;
    name = String(name || "").trim();
    if (!/^[\u0621-\u064Aa-zA-Z' .-]{3,}$/.test(name)) { toast("اكتب اسم لاعب أوّلًا", "bad"); return; }
    G.lastPlayer = name;
    // تبحث في كل الفرق عن اللاعب
    var hit = null;
    for (var i = 0; i < SQ.length && !hit; i++) for (var j = 0; j < SQ[i].players.length; j++) if (SQ[i].players[j].n.toLowerCase() === name.toLowerCase()) { hit = { team: SQ[i], p: SQ[i].players[j] }; break; }
    if (hit && G.phase === "pick") return userPick(hit.p);
    // اسم حر: يملأ أول مركز ناقص عندك ويأخذ خلية مجاورة
    var need = roleNeed(G.ySquad);
    if (!need.length) { toast("تشكيلتك مكتملة", "bad"); return; }
    var fake = { n: name, p: need[0], hm: 0 };
    userPick(fake);
  }

  function aiChoose(team) {
    var o = optionsFor(team, "ai");
    var list = o.primary.length ? o.primary : o.other;
    if (!list.length) { G.rivalTurns++; G.picked.push("ai"); renderAll(); return setTimeout(nextTeam, 400); }
    // إذا ما زال للكمبيوتر مراكز ناقصة لا يملكها هذا الفريق، يختار لاعبًا من كل الفرق ثم يُسجَّل في أول مركز ناقص
    if (!o.primary.length && roleNeed(G.rSquad).length) {
      list = SQ.reduce(function (acc, s) { return acc.concat(s.players.filter(function (p) { return !G.used[p.n]; })); }, []);
    }
    list = list.slice().sort(function (a, b) { return (b.hm || 0) - (a.hm || 0); });
    var top = list.slice(0, Math.min(3, list.length));
    var choice = Math.random() < 0.8 ? top[0] : pick(top);
    addToSquad("ai", choice);
    // الكمبيوتر قد يأخذ خلية ظاهرة إن كان الاسم حرًا لم يتبعه
    var open = G.board.filter(function (c) { return !c.locked && c.kind !== "player"; });
    if (open.length && Math.random() < 0.45) claimCell(open[0].i, "ai", choice.n);
    G.rivalTurns++;
    G.picked.push("ai");
    renderAll();
    toast("🔴 الكمبيوتر اختار " + choice.n + " (" + team.club + ")", "");
    setTimeout(nextTeam, 900);
  }

  /* ---------------- render ---------------- */
  function renderTurn() {
    var side = sideForTurn();
    $("drRoundNo").textContent = G.picked.length + 1;
    $("drYoursNm").textContent = last(G.lastPlayer || "") || "—";
    $("drYoursYr").textContent = squadAll(G.ySquad).length + "/11";
    $("drTurnBadge").textContent = side === "you" ? "🟢 دورك" : "🔴 دور الكمبيوتر";
    $("drTurnBadge").className = "dr-turn " + side;
    $("drGame").classList.toggle("ai", side === "ai");
    if (side === "ai") { $("drListYou").innerHTML = '<div class="dr-wait">🔴 الكمبيوتر يلفّ العجلة ويختار…</div>'; }
  }
  function renderAll() {
    renderTurn();
    $("drYoursYr").textContent = squadAll(G.ySquad).length + "/11";
    boardRender();
    renderScores();
    if (G.yRound && G.phase === "pick") renderPicks(G.yRound, "you", $("drListYou"));
    $("drSubmit").disabled = squadAll(G.ySquad).length < 11;
  }

  function powerOf(sq) { return Math.round(squadAll(sq).reduce(function (s, p) { return s + (p.hm || 0); }, 0) / 1e6); }

  function renderPitch(sq, el) {
    var rows = ["GK", "DEF", "MID", "FWD"];
    el.innerHTML = rows.map(function (r) {
      var n = r === "GK" ? 1 : r === "DEF" ? 4 : r === "MID" ? 4 : 2;
      var html = "";
      for (var i = 0; i < n; i++) {
        var p = (sq[r] || [])[i];
        html += '<div class="slot' + (p ? " filled" : "") + '" data-role="' + r + '"><div class="ph">' +
          (p ? (p.img ? '<img src="' + esc(p.img) + '" onerror="this.outerHTML=\'<span>👤</span>\'">' : "👤") : ROLE_IC[r]) +
          '</div><div class="nm">' + (p ? esc(last(p.n)) : "&nbsp;") + "</div></div>";
      }
      return '<div class="row r-' + r + '">' + html + "</div>";
    }).join("");
  }

  function renderScores() {
    var mine = powerOf(G.ySquad), theirs = powerOf(G.rSquad);
    renderPitch(G.ySquad, $("drPitchYou"));
    renderPitch(G.rSquad, $("drPitchAi"));
    $("drPowerYou").textContent = mine + "M€";
    $("drPowerAi").textContent = theirs + "M€";
    $("drLead").textContent = (mine - theirs > 0 ? "+" : "") + (mine - theirs) + "M€";
    $("drLead").className = "dr-lead " + (mine > theirs ? "up" : mine < theirs ? "down" : "");
    $("drAiName").textContent = (G.rivalTeam ? G.rivalTeam.club + " " + G.rivalTeam.season : "") || "الكمبيوتر";
    $("drYourName").textContent = (window.ME && window.ME.n) ? window.ME.n : "أنت";
    $("drLogBox").innerHTML = G.log.length ? G.log.slice(0, 5).map(function (l) { return "<div>• " + esc(l) + "</div>"; }).join("") : "<div>لا توجد سرقات بعد — الخلايا المفتوحة في انتظارك</div>";
  }

  /* ---------------- finish ---------------- */
  function finish() {
    G.phase = "done";
    G.yRound = null;
    var mine = powerOf(G.ySquad), theirs = powerOf(G.rSquad);
    var won = mine > theirs;
    var score = Math.max(20, Math.min(120, Math.round(mine / 6) + G.steals.you * 3 + G.maxCombo * 2));
    var best = +ld("pp_draft_best", 0);
    if (score > best) { sv("pp_draft_best", score); best = score; $("drBestTag").textContent = "⭐ رقم قياسي جديد!"; }
    else $("drBestTag").textContent = "أفضل نتيجة لك: " + best;
    $("drGame").classList.remove("on");
    $("drResult").classList.add("on");
    hideToast();
    $("drResultTitle").textContent = won ? "🏆 فزت على الكمبيوتر!" : mine === theirs ? "🤝 تعادل — قيمتان متساويتان" : "💻 خسرت أمام الكمبيوتر";
    $("drResultSub").textContent = "أنت " + mine + "M€ — " + (G.rivalTeam ? G.rivalTeam.club : "الكمبيوتر") + " " + theirs + "M€ · سرقاتك: " + G.steals.you + " · أطول سلسلة: " + G.maxCombo;
    renderPitch(G.ySquad, $("drResYou"));
    renderPitch(G.rSquad, $("drResAi"));
    $("drResYouNm").textContent = "تشكيلتك · " + mine + "M€";
    $("drResAiNm").textContent = (G.rivalTeam ? G.rivalTeam.club + " " + G.rivalTeam.season : "الكمبيوتر") + " · " + theirs + "M€";
    $("drResMissing").innerHTML = roleNeed(G.ySquad).length ? "⚠️ تشكيلتك ناقصة: " + roleNeed(G.ySquad).map(function (r) { return ROLE_AR[r]; }).join(" · ") : "✅ تشكيلة كاملة 1-4-4-2";
    haptic([40, 60, 40]);
    if (window.ARENA && window.ARENA.reward) {
      try { window.ARENA.reward({ game: "draft", xp: score, coins: Math.round(score / 2), won: won }); } catch (e) { }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------------- setup screen ---------------- */
  function renderSetup() {
    var rv = ld("dr_rival", "auto"), era = ld("dr_era", "all"), rub = ld("dr_rubric", "balanced");
    $("drRivalMode").innerHTML = [["auto", "🎲 فريق الخصم: عشوائي"], ["pick", "🎯 أنا أختار فريق الخصم"]].map(function (o) {
      return '<button class="dr-seg' + (rv === o[0] ? " on" : "") + '" data-rv="' + o[0] + '" type="button">' + o[1] + "</button>";
    }).join("");
    $("drEra").innerHTML = [["all", "⏳ كل الفرق"], ["recent", "🆕 آخر 5 مواسم"], ["gold", "🥇 العصر الذهبي"]].map(function (o) {
      return '<button class="dr-seg' + (era === o[0] ? " on" : "") + '" data-era="' + o[0] + '" type="button">' + o[1] + "</button>";
    }).join("");
    $("drRubric").innerHTML = [["balanced", "⚖️ متوازن"], ["cohesion", "🔗 الأكثر ترابطًا"], ["variety", "🎲 تنوّع"]].map(function (o) {
      return '<button class="dr-seg' + (rub === o[0] ? " on" : "") + '" data-rub="' + o[0] + '" type="button">' + o[1] + "</button>";
    }).join("");
    $("drRivalPick").style.display = rv === "pick" ? "" : "none";
    var clubSel = $("drRivalClub"), yearSel = $("drRivalYear");
    if (!clubSel.options.length) {
      CLUBS.forEach(function (c) { var o = document.createElement("option"); o.value = c; o.textContent = c; clubSel.appendChild(o); });
    }
    function fillYears() {
      var club = clubSel.value;
      var yrs = SQ.filter(function (s) { return s.club === club; }).map(function (s) { return s.season; }).sort(function (a, b) { return a - b; });
      yearSel.innerHTML = yrs.map(function (y) { return '<option value="' + y + '">' + y + "</option>"; }).join("");
    }
    clubSel.onchange = fillYears;
    if (!clubSel.value) clubSel.value = "Real Madrid";
    if (!yearSel.options.length) fillYears();
    $("drEraInfo").textContent = "المتاح الآن: " + CLUBS.length + " فريقًا · " + ERA_MIN + "–" + ERA_MAX + " · منها " + FILL.filter(function (s) { return s.season <= GOLD_FROM + 6; }).length + " فريقًا من العصر الذهبي";
  }

  /* ---------------- wire ---------------- */
  function wire() {
    if (window.__draftV2Wired) return; window.__draftV2Wired = true;

    $("drSetupBtn").onclick = function () {
      var rv = ld("dr_rival", "auto");
      var rivalTeam = null;
      if (rv === "pick") {
        var club = $("drRivalClub").value, yr = +$("drRivalYear").value;
        rivalTeam = teamOf(club, yr) || pick(SQ.filter(function (s) { return s.club === club; }));
        if (!rivalTeam) { toast("اختر فريقًا صالحًا للخصم", "bad"); return; }
      }
      $("drSetup").style.display = "none";
      startGame({ rivalMode: rv, rivalTeam: rivalTeam });
      if (rivalTeam) G.rivalTeam = rivalTeam;
    };
    document.addEventListener("click", function (e) {
      var seg = e.target.closest && e.target.closest(".dr-seg");
      if (seg) {
        if (seg.dataset.rv) sv("dr_rival", seg.dataset.rv);
        if (seg.dataset.era) sv("dr_era", seg.dataset.era);
        if (seg.dataset.rub) sv("dr_rubric", seg.dataset.rub);
        renderSetup();
        return;
      }
      var card = e.target.closest && e.target.closest("#drListYou .rcard");
      if (card) {
        var name = card.getAttribute("data-p");
        var team = G && G.yRound;
        if (!team) return;
        var p = team.players.filter(function (x) { return x.n === name; })[0];
        if (p) userPick(p);
        return;
      }
      var cell = e.target.closest && e.target.closest(".dr-bc");
      if (cell) {
        var c = G.board[+cell.getAttribute("data-c")];
        if (!c) return;
        if (c.locked) { toast("هذه الخلية مقفلة بالفعل", "bad"); return; }
        G.claimTarget = c.i;
        toast("🎯 اخترت خلية «" + (c.label || "حرة") + "» — اكتب لاعبًا مطابقًا لتأخذها", "good");
        var inp = $("drFreeInput"); if (inp) inp.focus();
        if (G.yRound) renderPicks(G.yRound, "you", $("drListYou"));
        return;
      }
      var freeBtn = e.target.closest && e.target.closest("#drFree");
      if (freeBtn) { $("drFreeInput").focus(); return; }
    });
    $("drFreeGo").onclick = function () { freePick($("drFreeInput").value); $("drFreeInput").value = ""; };
    $("drFreeInput").addEventListener("keydown", function (e) { if (e.key === "Enter") { freePick(e.target.value); e.target.value = ""; } });
    $("drSpin").onclick = doSpin;
    $("drAgain").onclick = function () { $("drResult").classList.remove("on"); $("drGame").classList.remove("on"); $("drSetup").style.display = ""; renderSetup(); };
    $("drBack").onclick = function () { $("drResult").classList.remove("on"); $("drGame").classList.remove("on"); $("drSetup").style.display = ""; renderSetup(); };
    $("drSubmit").onclick = function () { if (squadAll(G.ySquad).length >= 11) finish(); else toast("أكمل 11 لاعبًا أولًا", "bad"); };
  }

  /* ---------------- boot ---------------- */
  function boot() {
    if (!SQ.length) { var tip = $("drLoading"); if (tip) tip.textContent = "تعذر تحميل بيانات الفرق"; return; }
    wire();
    renderSetup();
    var startChips = $("drStart");
    if (startChips) startChips.innerHTML = ["Random Player", "عشوائي", "أسطورة"].map(function (k, i) {
      return '<button class="dr-seg' + (i === 0 ? " on" : "") + '" data-start="' + k + '" type="button">' + k + "</button>";
    }).join("");
    document.addEventListener("click", function (e) {
      var s = e.target.closest && e.target.closest("[data-start]");
      if (s) { sv("dr_start", s.dataset.start); $("drStart").querySelectorAll(".dr-seg").forEach(function (b) { b.classList.toggle("on", b === s); }); }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.DRAFT_V2 = true;
})();
