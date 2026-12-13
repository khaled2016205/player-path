/* ============================================================
   ARENA-UI.JS — screens, hub, profile, trophies, leaderboard,
   game runner, and hub injection.
   ============================================================ */
(function () {
  "use strict";
  var A = window.ARENA; if (!A) return;
  var $ = function (id) { return document.getElementById(id); };
  var EL = A.EL, esc = A.esc;

  var GAME_FN = {
    arena_ladder: "gameLadder", arena_duel: "gameDuel", arena_survive: "gameSurvive",
    arena_blitz: "gameBlitz", arena_odds: "gameOdds", arena_joker: "gameJoker",
    arena_marbles: "gameMarbles", arena_tug: "gameTug", arena_code: "gameCode",
    arena_sabaho: "gameSabaho", arena_taboo: "gameTaboo", arena_who: "gameWho",
    arena_mbappe: "gameMbappe", arena_penalty: "gamePenalty", arena_lineup: "gameLineup",
    arena_quiz: "gameQuiz"
  };
  var GAME_BY_ID = {};
  A.GAMES.forEach(function (g) { GAME_BY_ID[g.id] = g; });

  /* ---------- create screens ---------- */
  var arena = EL("section", "gscr"); arena.id = "arena";
  var runner = EL("section", "gscr"); runner.id = "arenaGame";
  var profile = EL("section", "gscr"); profile.id = "arenaProfile";
  var hub = $("hub");
  if (hub && hub.parentNode) {
    hub.parentNode.insertBefore(runner, hub.nextSibling);
    hub.parentNode.insertBefore(arena, runner.nextSibling);
    hub.parentNode.insertBefore(profile, runner.nextSibling);
  } else {
    var app = $("app") || document.body;
    app.appendChild(arena); app.appendChild(runner); app.appendChild(profile);
  }

  function go(id) {
    var scr = window.SCREENS;
    if (Array.isArray(scr)) { ["arena", "arenaGame", "arenaProfile"].forEach(function (s) { if (scr.indexOf(s) < 0) scr.push(s); }); }
    if (typeof window.show === "function") window.show(id);
    else document.querySelectorAll(".gscr").forEach(function (s) { s.classList.toggle("on", s.id === id); });
  }
  A.go = go;

  var currentGameCleanup = null;

  function snapshot() { var s = A.state(); return { xp: s.xp, coins: s.coins, lvl: s.lvl, streak: s.streak, plays: s.plays, wins: s.wins, perfect: s.perfect }; }

  function statsRow() {
    var s = snapshot();
    var prog = A.lvProgress();
    var next = A.thresholds[s.lvl] != null ? A.thresholds[s.lvl] : null;
    var need = next != null ? (next - s.xp) : 0;
    return '<div class="ar-stat-row">' +
      '<span class="ar-chip hot">💰 <b>' + s.coins + '</b> عملة</span>' +
      '<span class="ar-chip gold">⭐ المستوى <b>' + s.lvl + '</b></span>' +
      '<span class="ar-chip">🔥 سلسلة <b>' + s.streak + '</b></span>' +
      '<span class="ar-chip">🎮 جولات <b>' + s.plays + '</b></span>' +
      '</div><div class="ar-bar"><i><i style="width:' + prog.toFixed(1) + '%"></i></i></div>' +
      (need ? '<p class="ar-sub" style="margin-top:-8px">' + need + ' XP للمستوى التالي</p>' : '');
  }

  /* ---------- HUB ---------- */
  function renderArena() {
    var nA = A.GAMES.filter(function (g) { return g.room === "arena"; }).length;
    var nS = A.GAMES.filter(function (g) { return g.room === "squid"; }).length;
    var nP = A.GAMES.filter(function (g) { return g.room === "party"; }).length;
    arena.innerHTML =
      '<div class="ar-wrap">' +
      '<div class="ar-head"><h2>🏟️ ساحة التنافس</h2><button class="pill" id="arBack" type="button">← الرئيسية</button></div>' +
      '<p class="ar-sub">16 لعبة تنافسية — اجمع النقاط، ارفع مستواك، واكسب الجوائز.</p>' +
      statsRow() +
      '<div class="duel-strip">' +
      '<button class="dpill" id="arRandom" type="button">🎲 لعبة عشوائية</button>' +
      '<button data-open-profile class="dpill" type="button">👤 ملفي</button>' +
      '<button data-open-trophies class="dpill" type="button">🏆 الجوائز</button>' +
      '</div>' +
      '<div class="sec"><b>🔥 ألعاب سريعة</b><span class="ln"></span><span class="tag">' + nA + '</span></div>' +
      '<div id="arGridMain" class="ar-mode-grid"></div>' +
      '<div class="sec"><b>🤡 أسلوب لعبة الحبار</b><span class="ln"></span><span class="tag">' + nS + '</span></div>' +
      '<div id="arGridSquid" class="ar-mode-grid"></div>' +
      '<div class="sec"><b>🎉 ألعاب جماعية</b><span class="ln"></span><span class="tag">' + nP + '</span></div>' +
      '<div id="arGridParty" class="ar-mode-grid"></div>' +
      '<div class="sec"><b>📊 لوحة الشرف</b><span class="ln"></span></div>' +
      '<div id="arLeaderboard"></div>' +
      '</div>';

    function cards(room, mount) {
      A.GAMES.filter(function (g) { return g.room === room; }).forEach(function (g) {
        var best = A.best(g.id);
        var card = EL("button", "gcard arena-card");
        card.type = "button";
        card.setAttribute("data-game", g.id);
        card.title = g.t;
        card.innerHTML = '<span class="ico">' + g.ic + '</span><span class="t"><b>' + esc(g.t) + '</b><small>' + esc(g.d) + '</small>' +
          (best ? '<small style="color:var(--ac)">أفضل: ' + best + '</small>' : '') + '</span><span class="go">‹</span>';
        card.onclick = function () { startGame(g.id); };
        mount.appendChild(card);
      });
    }
    cards("arena", $("arGridMain"));
    cards("squid", $("arGridSquid"));
    cards("party", $("arGridParty"));
    renderLeaderboard($("arLeaderboard"));

    $("arBack").onclick = function () { go("hub"); };
    $("arRandom").onclick = function () { var g = A.GAMES[Math.floor(Math.random() * A.GAMES.length)]; if (g) startGame(g.id); };
    arena.querySelectorAll("[data-jump]").forEach(function (b) { b.onclick = function () { startGame(b.dataset.jump); }; });
    arena.querySelector("[data-open-profile]").onclick = function () { renderProfile(); go("arenaProfile"); };
    arena.querySelector("[data-open-trophies]").onclick = function () { renderProfile(); go("arenaProfile"); };
  }

  function renderLeaderboard(mount) {
    var s = snapshot();
    var name = (window.ME && window.ME.n) || "أنت";
    var seed = 0, day = new Date().toDateString();
    for (var i = 0; i < day.length; i++) seed = (seed * 31 + day.charCodeAt(i)) & 0x7fffffff;
    function rand() { seed = (seed * 1664525 + 1013904223) & 0x7fffffff; return seed / 0x7fffffff; }
    var bots = [
      { n: "أبو المواهب", e: "😎" }, { n: "كابتن ماجد", e: "⚽" }, { n: "برو سكاوت", e: "🔎" },
      { n: "قنّاص المسار", e: "🎯" }, { n: "صقر الملاعب", e: "🦅" }, { n: "ليو الصغير", e: "🐐" }
    ].map(function (b) { return { n: b.n, e: b.e, sc: Math.round(120 + rand() * 900) }; });
    bots.push({ n: name, e: "⭐", sc: s.xp, me: true });
    bots.sort(function (a, b) { return b.sc - a.sc; });
    mount.innerHTML = bots.map(function (b, i) {
      return '<div class="lb-row' + (b.me ? " me" : "") + '"><span class="lb-rank">' + (i + 1) + '</span>' +
        '<span class="lb-name">' + b.e + ' ' + esc(b.n) + (b.me ? ' <small style="display:inline;color:var(--ac)">(أنت)</small>' : '') + '</span>' +
        '<span class="lb-score">' + b.sc + '</span></div>';
    }).join("");
  }

  /* ---------- PROFILE ---------- */
  function renderProfile() {
    var s = A.state();
    var name = (window.ME && window.ME.n) || "لاعب";
    var av = (window.obAv && window.ME) ? window.obAv(window.ME.n) : String(name).charAt(0).toUpperCase();
    var unlocked = A.unlocked();
    var achieved = A.achievements.filter(function (a) { return unlocked[a.id]; }).length;
    var PERKS = { 2: "🔥 سلاسل الفوز", 3: "🎟️ بطاقة الحظ", 4: "⚡ وضع الوقت الحاد", 5: "🏆 جوائز كبرى", 7: "👑 شارة المتفوق", 10: "💎 وسام الأسطورة" };
    var nextPerk = "";
    for (var k in PERKS) { if (+k > s.lvl) { nextPerk = "المستوى " + k + ": " + PERKS[k]; break; } }

    function statCard(ic, lb, v) {
      return '<div class="mode-card" style="cursor:default"><span class="me">' + ic + '</span><div class="mt">' + v + '</div><div class="md">' + lb + '</div></div>';
    }

    profile.innerHTML =
      '<div class="ar-wrap">' +
      '<div class="ar-head"><h2>👤 ملفي</h2><button class="pill" id="prBack" type="button">← الساحة</button></div>' +
      '<div class="ar-avatar">' + esc(av) + '</div>' +
      '<h3 style="text-align:center;margin:0 0 2px">' + esc(name) + '</h3>' +
      '<p class="ar-sub" style="text-align:center;margin:2px 0 16px">المستوى ' + s.lvl + ' · ' + s.xp + ' XP' + (nextPerk ? ' · التالي: ' + nextPerk : '') + '</p>' +
      statsRow() +
      '<div class="ar-mode-grid">' +
      statCard("🎯", "الانتصارات", s.wins) +
      statCard("💯", "جولات مثالية", s.perfect) +
      statCard("🔥", "أطول سلسلة", s.bestStreak || 0) +
      statCard("🏆", "إنجازات", achieved + "/" + A.achievements.length) +
      '</div>' +
      '<div class="sec" id="trophySection"><b>🏆 خزانة الجوائز</b><span class="ln"></span></div>' +
      '<div class="trophy-grid" id="trophyGrid"></div>' +
      '<div class="sec"><b>📈 أفضل نتائجي</b><span class="ln"></span></div>' +
      '<div id="bestList"></div>' +
      '<div class="ar-actions"><button class="btn" id="prPlay" type="button">🎮 العب الآن</button></div>' +
      '</div>';

    $("trophyGrid").innerHTML = A.achievements.map(function (a) {
      var on = !!unlocked[a.id];
      return '<div class="trophy ' + (on ? "unlocked" : "locked") + '">' +
        '<span class="ic">' + (on ? a.ic : "🔒") + '</span>' +
        '<div class="tt">' + esc(a.t) + '</div><div class="td">' + esc(a.d) + '</div>' +
        '<div class="tp">+' + Math.round(a.p / 2) + ' 🪙</div></div>';
    }).join("");

    var bests = A.GAMES.map(function (g) { return { g: g, b: A.best(g.id) }; }).filter(function (x) { return x.b > 0; })
      .sort(function (a, b) { return b.b - a.b; });
    $("bestList").innerHTML = bests.length ? bests.map(function (x) {
      return '<div class="lb-row"><span class="lb-rank">' + x.g.ic + '</span><span class="lb-name">' + esc(x.g.t) + '</span><span class="lb-score">' + x.b + '</span></div>';
    }).join("") : '<p class="ar-sub">لم تلعب بعد — ابدأ من الساحة!</p>';

    $("prBack").onclick = function () { renderArena(); go("arena"); };
    $("prPlay").onclick = function () { renderArena(); go("arena"); };
  }

  /* ---------- GAME RUNNER ---------- */
  function startGame(id) {
    var meta = GAME_BY_ID[id];
    var fn = A[GAME_FN[id]];
    if (!meta || typeof fn !== "function") { A.toast("اللعبة غير متوفرة", "bad"); return; }
    if (typeof currentGameCleanup === "function") { try { currentGameCleanup(); } catch (e) {} }

    runner.innerHTML =
      '<div class="ar-wrap">' +
      '<div class="ar-head"><h2>' + meta.ic + ' ' + esc(meta.t) + '</h2><button class="pill" id="arQuit" type="button">✕ خروج</button></div>' +
      '<p class="ar-sub">' + esc(meta.d) + '</p>' +
      '<div id="arGameMount"></div></div>';

    $("arQuit").onclick = function () {
      if (typeof currentGameCleanup === "function") { try { currentGameCleanup(); } catch (e) {} }
      renderArena(); go("arena");
    };

    var mount = $("arGameMount");
    var finished = false;
    function done(res) {
      if (finished) return;
      finished = true;
      var out = A.reward({ game: res.game, xp: res.xp, coins: res.coins, won: res.won, perfect: res.perfect, daredevil: res.daredevil, lucky: res.lucky });
      A.setBest(id, res.score != null ? res.score : A.best(id));
      var r = EL("div", "ar-result " + (res.won ? "win" : "lose"));
      r.innerHTML = res.won
        ? '<span class="r-emoji">🏆</span><div class="r-title">فوز رائع!</div><div class="r-sub">+' + out.xp + ' XP · +' + out.coins + ' 🪙</div>' + (out.streak > 1 ? '<div class="ar-reward">🔥 سلسلة ' + out.streak + '</div>' : '')
        : '<span class="r-emoji">💪</span><div class="r-title">جولة جيّدة</div><div class="r-sub">+' + out.xp + ' XP · +' + out.coins + ' 🪙</div>';
      r.innerHTML += '<div class="ar-actions"><button class="btn" data-again type="button">🔁 العب مجددًا</button><button class="btn o" data-arena type="button">🏟️ الساحة</button></div>';
      mount.innerHTML = "";
      mount.appendChild(r);
      if (res.won) A.confetti();
      r.querySelector("[data-again]").onclick = function () { startGame(id); };
      r.querySelector("[data-arena]").onclick = function () { renderArena(); go("arena"); };
    }
    showIt();
    fn(mount, { done: done, root: mount });
    currentGameCleanup = function () { if (mount && typeof mount.__cleanup === "function") try { mount.__cleanup(); } catch (e) {} };
    // cleanup hook: game may set mount.__cleanup
    function showIt() { go("arenaGame"); }
  }
  A.startGame = startGame;

  /* ---------- inject entry on the main hub ---------- */
  function injectHubEntry() {
    var h = $("hub");
    if (!h || h.querySelector("[data-open-arena]")) return;
    var sec = EL("div", "sec");
    sec.innerHTML = '<b>🏟️ ساحة التنافس</b><span class="ln"></span><span class="tag">جديد</span>';
    var card = EL("button", "gcard arena-card");
    card.type = "button";
    card.setAttribute("data-open-arena", "1");
    card.innerHTML = '<span class="tag-mini">جديد 🔥</span><span class="ico">🏟️</span><span class="t"><b>ساحة التنافس</b><small>16 لعبة تنافسية · نقاط · مستويات · جوائز</small></span><span class="go">‹</span>';
    card.onclick = function () { renderArena(); go("arena"); };
    h.insertBefore(card, h.children[0]);
    h.insertBefore(sec, card);
  }

  function boot() {
    injectHubEntry();
    renderArena();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
