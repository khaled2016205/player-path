/* ============================================================
   HOME MERGE — كل الألعاب داخل الشاشة الرئيسية (بدون شاشات منفصلة)
   - الشبكة الرئيسية #hgAll تعرض: ألعاب الساحة + ألعاب كرة القدم +
     التشكيلات + الألعاب الجماعية، مع فلترة بالشرائح.
   - لعب الساحة يتم داخل #homeArena (بدون الخروج من الرئيسية).
   - بروفايل الساحة ولوحة الشرف داخل #homeProfile.
   ============================================================ */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var nativeCardsCache = null;
  function cacheNative() {
    nativeCardsCache = {};
    ["football", "squad", "party", "action"].forEach(function (k) {
      nativeCardsCache[k] = nativeCards(k);
    });
  }
  function A() { return window.ARENA; }
  // موقع «العبها» (LAABHA) — لعبة المسابقات الجماعية أونلاين (الرابط يُحدَّث تلقائياً من _keep_alive.cjs)
  var LAABHA_URL = "https://image-endorsed-guaranteed-meetings.trycloudflare.com";

  /* ترتيب جديد للرئيسية: الأقسام من الأكثر شعبية إلى الأقل — أولًا ألعاب 3D
     (لأنها الأبرز الآن) ثم كرة القدم ثم التشكيلات ثم الجماعية ثم الساحة ثم مافيا */
  var CHIPS = [
    { k: "all", t: "الكل" },
    { k: "games3d", t: "🎮 ألعاب 3D" },
    { k: "football", t: "⚽ كرة القدم" },
    { k: "squad", t: "🌟 التشكيلات" },
    { k: "party", t: "🎉 جماعية" },
    { k: "arena", t: "🔥 الساحة" }
  ];
  var CHIPS_ALL = CHIPS.concat([{ k: "mafia", t: "🕶️ مافيا وقتل" }]);
  var SECTIONS = [
    { k: "games3d", t: "🎮 ألعاب ثلاثية الأبعاد", tag: "9 ألعاب WebGL", icon: false },
    { k: "football", t: "⚽ كرة القدم", tag: "تخمين", icon: true },
    { k: "squad", t: "🌟 التشكيلات", tag: "", icon: true },
    { k: "party", t: "🎉 ألعاب جماعية", tag: "للتجمعات", icon: true },
    { k: "arena", t: "🔥 ساحة التنافس", tag: "نقاط ومستويات", icon: false },
    { k: "mafia", t: "🕶️ مافيا والحاكم الجلّاد", tag: "اجتماعية", icon: true }
  ];
  // بطاقات قسم «ألعاب 3D»: اسم + وصف + وسيلة الفتح (رابط صفحة أو فتح مباشر عبر ?g=)
  var GAMES3D_CARDS = [
    { id: "shooter3d", ico: "🔫", t: "نيون سترايك 3D", d: "ساحة رماية ثلاثية الأبعاد · أمواج أعداء", href: "shooter3d.html", tag: "رماية" },
    { id: "brick3d", ico: "🧱", t: "نيون بريكر 3D", d: "كسّر جدار الطوب المضيء · 3 أرواح لكل مستوى", href: "brick3d.html", tag: "كسر" },
    { id: "arcade3d", ico: "🕹️", t: "أركيد 3D", d: "9 ألعاب مصغّرة ثلاثية الأبعاد في صفحة واحدة", href: "games3d.html", tag: "أركيد" },
    { id: "memory", ico: "🃏", t: "الذاكرة 3D", d: "اقلب بطاقتين ثلاثيتي الأبعاد وطابق الأزواج", href: "games3d.html?g=memory", tag: "ذاكرة" },
    { id: "react", ico: "⚡", t: "سرعة البديهة 3D", d: "اضغط القرص فور تحوّل حلقته للأخضر", href: "games3d.html?g=react", tag: "سرعة" },
    { id: "wheel", ico: "🎡", t: "عجلة التحديات 3D", d: "عجلة دوّارة ثلاثية الأبعاد تختار تحدّيك", href: "games3d.html?g=wheel", tag: "عجلة" },
    { id: "goal", ico: "⚽", t: "فرصة الهدف 3D", d: "سدد الكرة نحو المرمى وتجاوز الحارس", href: "games3d.html?g=goal", tag: "تسديد" },
    { id: "penalty", ico: "🥅", t: "ركلات الجزاء 3D", d: "5 ركلات ضد حارس متحرك — سكّن الكرة", href: "games3d.html?g=penalty", tag: "جزاء" },
    { id: "whack", ico: "🔨", t: "ضرب الخلد 3D", d: "اضرب الخُلد الخارج من الحفر قبل أن يهرب", href: "games3d.html?g=whack", tag: "سريعة" },
    { id: "star", ico: "🌟", t: "صائد النجم 3D", d: "اجمع النجوم الذهبية وتجنب القنابل", href: "games3d.html?g=star", tag: "جمع" },
    { id: "bounce", ico: "🏓", t: "حارس الملعب 3D", d: "حرّك اللوح بالفأرة لأصداد الكرة", href: "games3d.html?g=bounce", tag: "صدّ" },
    { id: "tictac", ico: "🧩", t: "تيك تاك تو 3D", d: "لوحة 4×4×4 ثلاثية الأبعاد ضد الكمبيوتر", href: "games3d.html?g=tictac", tag: "ذكاء" }
  ];
  var SOCIAL = { arena_mafia: 1, arena_verdict: 1 };
  var HUB_GAMES = { path: 1, pos: 1, story: 1, mg: 1, h2h: 1, heat: 1, ult: 1, draft: 1, memory: 1, react: 1, wheel: 1, movies: 1, players: 1, hzgames: 1, shooter3d: 1, brick3d: 1, arcade3d: 1 };
  var PILLS = ["arena_ladder", "arena_duel", "arena_joker", "arena_sabaho", "arena_mbappe", "arena_mafia", "arena_verdict"];
  if (!window.ARENA) return;

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); }
  function tag(t) { return t ? '<span class="tag">' + t + "</span>" : ""; }
  function pad(n) { return n < 10 ? "0" + n : "" + n; }

  /* ---------------- build static shell ---------------- */
  function build() {
    var hub = $("hub");
    if (!hub) return false;
    var old = $("hgAll");
    if (old) return true; // already built

    // hide legacy categories (they are re-rendered into #hgAll)
    hub.querySelectorAll(".hcat").forEach(function (c) { c.style.display = "none"; });

    var filter = $("hfilter");
    if (filter && !filter.__hg) {
      filter.__hg = true;
      filter.innerHTML = CHIPS_ALL.map(function (c, i) {
        return '<button class="hchip' + (i === 0 ? " on" : "") + '" data-cat="' + c.k + '" type="button">' + c.t + "</button>";
      }).join("");
      filter.addEventListener("click", function (e) {
        var c = e.target.closest && e.target.closest(".hchip");
        if (!c || !filter.contains(c)) return;
        e.preventDefault();
        e.stopPropagation();
        applyFilter(c.getAttribute("data-cat"));
      }, true);
    }

    var wrap = document.createElement("div");
    wrap.id = "hgAll";
    wrap.className = "hg-all";

    SECTIONS.forEach(function (sec) {
      var s = document.createElement("div");
      s.className = "hg-sec";
      s.setAttribute("data-cat", sec.k);
      s.innerHTML = '<div class="sec"><span class="ln"></span><b>' + sec.t + '</b>' + tag(sec.tag) + "</div>" +
        '<div class="hgrid" data-grid="' + sec.k + '"></div>';
      wrap.appendChild(s);
    });

    var arenaBox = document.createElement("div");
    arenaBox.id = "homeArena";
    arenaBox.className = "hg-arena gscr";

    var profBox = document.createElement("div");
    profBox.id = "homeProfile";
    profBox.className = "hg-arena gscr";

    var anchor = hub.querySelector(".hcat");
    if (anchor) hub.insertBefore(wrap, anchor);
    else hub.appendChild(wrap);
    hub.appendChild(arenaBox);
    hub.appendChild(profBox);
    return true;
  }

  /* ---------------- arena cards into the main grid ---------------- */
  function cardHTML(g) {
    var A_ = A();
    var best = A_.best(g.id);
    return '<button class="hcard hg-arena-card" data-arena-game="' + g.id + '" type="button">' +
      '<span class="ico">' + g.ic + "</span><b>" + esc(g.t) + "</b><small>" + esc(g.d) + "</small>" +
      (best ? '<small class="hg-best">🏅 أفضل نتيجة: ' + best + "</small>" : "") + "</button>";
  }

  function nativeCards(secKey) {
    var hub = $("hub");
    var cat = hub && hub.querySelector('.hcat[data-cat="' + secKey + '"]');
    if (!cat) return [];
    return Array.prototype.filter.call(cat.querySelectorAll("[data-game]"), function (b) { return HUB_GAMES[b.dataset.game]; });
  }

  function renderGrids() {
    if (!nativeCardsCache) cacheNative();
    var A_ = A();
    if (A_ && A_.GAMES) {
      function fillGrid(key, list) {
        var el = document.querySelector('#hgAll [data-grid="' + key + '"]');
        if (el) el.innerHTML = list.map(cardHTML).join("");
      }
      var comp = A_.GAMES.filter(function (g) { return g.room === "arena" || g.room === "squid"; });
      var social = A_.GAMES.filter(function (g) { return SOCIAL[g.id]; });
      var partyArena = A_.GAMES.filter(function (g) { return g.room === "party" && !SOCIAL[g.id]; });
      fillGrid("arena", comp);
      fillGrid("mafia", social);

      var party = document.querySelector('#hgAll [data-grid="party"]');
      if (party && !party.querySelector(".hg-toast") && partyArena.length) {
        var d = document.createElement("div");
        d.className = "hg-toast";
        d.innerHTML = '<span class="hg-toast-t">🔥 ألعاب تنافسية سريعة</span>' + partyArena.map(function (g) {
          return '<button class="hg-pill" data-arena-game="' + g.id + '" type="button">' + g.ic + " " + esc(g.t) + "</button>";
        }).join("");
        party.appendChild(d);
      }
      var strip = $("hgStrip");
      if (strip) {
        strip.innerHTML = PILLS.map(function (id) {
          var g = A_.GAMES.filter(function (x) { return x.id === id; })[0];
          if (!g) return "";
          return '<button class="dpill" data-arena-game="' + g.id + '" type="button">' + g.ic + " " + esc(g.t) + "</button>";
        }).join("");
      }
    }
    ["football", "squad", "party"].forEach(function (secKey) {
      var grid = document.querySelector('#hgAll [data-grid="' + secKey + '"]');
      if (!grid) return;
      var keep = grid.querySelector(".hg-toast");
      grid.innerHTML = "";
      (nativeCardsCache[secKey] || []).forEach(function (b) {
        b.setAttribute("data-cat", secKey);
        if (!b.dataset.kw) {
          b.setAttribute("data-kw", secKey + " " + b.dataset.game + " " + b.textContent.replace(/\s+/g, " "));
        }
        grid.appendChild(b);
      });
      if (keep) grid.appendChild(keep);
    });
    /* قسم «ألعاب 3D»: نبنيه مباشرة من GAMES3D_CARDS (رابط مباشر لكل لعبة) */
    var g3 = document.querySelector('#hgAll [data-grid="games3d"]');
    if (g3) {
      g3.innerHTML = GAMES3D_CARDS.map(function (c) {
        return '<a class="hcard hg-g3d" href="' + c.href + '" data-game="' + c.id + '">' +
          '<span class="ico">' + c.ico + '</span><b>' + esc(c.t) + '</b><small>' + esc(c.d) + '</small>' +
          '<span class="hg-tag">' + esc(c.tag) + '</span></a>';
      }).join("");
    }
  }

  /* ---------------- routable screens: native + arena inline ---------------- */
  function byId(id) { return document.getElementById(id); }
  function nextGscr(of) {
    if (!of) return null;
    var n = of.nextElementSibling;
    while (n) {
      if (n.classList && n.classList.contains("gscr")) return n;
      n = n.nextElementSibling;
    }
    return null;
  }
  function allGscr() {
    var out = [];
    document.querySelectorAll(".gscr").forEach(function (s) {
      if (s.id === "homeArena" || s.id === "homeProfile") return;
      out.push(s);
    });
    return out;
  }
  function setInline(which) {
    // which: "main" | "arena" | "profile" — داخل الشاشة الرئيسية فقط
    var hub = byId("hub"), ar = byId("homeArena"), pr = byId("homeProfile");
    if (!hub) return;
    hub.classList.toggle("hg-arena-open", which !== "main");
    // الرئيسية تبقى ظاهرة دائمًا: الساحة والملف أبناء لها، فإخفاؤها يخفي كل شيء
    hub.classList.add("on");
    if (ar) ar.classList.toggle("on", which === "arena");
    if (pr) pr.classList.toggle("on", which === "profile");
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { }
  }
  function showScreen(id) {
    if (!byId("hub") || window.__hgRendering) return;
    // شاشات الساحة القديمة صارت داخل الرئيسية: نعرضها في مكانها بدون الخروج من الرئيسية
    if (id === "arena") { openArena(); return; }
    if (id === "arenaGame") { setInline("arena"); return; }
    if (id === "arenaProfile") { renderProfile(); return; }
    var target = byId(id) || byId("hub");
    allGscr().forEach(function (g) { g.classList.toggle("on", g === target); });
    if (target === byId("hub")) setInline("main");
    try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { }
  }

  /* ---------------- arena hub (inline, seamless) ---------------- */
  function fmtDay() { var d = new Date(); return pad(d.getDate()) + "/" + pad(d.getMonth() + 1); }
  function levelBar(xp) {
    var lv = 1, need = 60, start = 0, step = 60;
    while (xp >= start + need) { start += need; lv++; step *= 1.5; need = Math.round(step); }
    var prog = Math.max(0, Math.min(100, ((xp - start) / (need || 1)) * 100));
    return { lv: lv, prog: prog.toFixed(1), need: Math.max(0, need - (xp - start)) };
  }
  function chipRow() {
    var A_ = A(), s = A_.state(), n = A_.GAMES.length;
    var lb = levelBar(s.xp);
    return '<div class="ar-stat-row">' +
      '<span class="ar-chip hot">💰 <b>' + s.coins + "</b> عملة</span>" +
      '<span class="ar-chip gold">⭐ المستوى <b>' + lb.lv + "</b></span>" +
      '<span class="ar-chip">🔥 سلسلة <b>' + s.streak + "</b></span>" +
      '<span class="ar-chip">🎮 جولات <b>' + s.plays + "</b></span>" +
      '<span class="ar-chip">🕹️ ألعاب <b>' + n + "</b></span>" +
      "</div>" +
      '<div class="ar-bar"><i><i style="width:' + lb.prog + '%"></i></i></div>' +
      '<p class="ar-sub" style="margin-top:-10px">' + lb.need + " XP للمستوى التالي · 🗓️ تحدي اليوم " + fmtDay() + "</p>";
  }
  function stripHTML() { return '<div class="duel-strip" id="hgStrip"></div>'; }

  function leaderboardHTML() {
    var A_ = A();
    var me = (window.ME && window.ME.n) || "أنت";
    var sh = 0, seed = new Date().toDateString();
    for (var i = 0; i < seed.length; i++) sh = ((sh * 31) + seed.charCodeAt(i)) & 0xffffffff;
    function rand() { sh = (sh * 1664525 + 1013904223) & 0x7fffffff; return sh / 0x7fffffff; }
    var bots = [
      { n: "أبو المواهب", e: "😎" }, { n: "كابتن ماجد", e: "⚽" }, { n: "برو سكاوت", e: "🔎" },
      { n: "قنّاص المسار", e: "🎯" }, { n: "صقر الملاعب", e: "🦅" }, { n: "ليو الصغير", e: "🐐" }
    ].map(function (b) { return { n: b.n, e: b.e, sc: Math.round(120 + rand() * 900) }; });
    bots.push({ n: me, e: "⭐", sc: A_.state().xp, me: true });
    bots.sort(function (a, b) { return b.sc - a.sc; });
    return bots.map(function (b, i) {
      return '<div class="lb-row' + (b.me ? " me" : "") + '"><span class="lb-rank">' + (i + 1) + "</span>" +
        '<span class="lb-name">' + b.e + " " + esc(b.n) + (b.me ? ' <small style="display:inline;color:var(--ac)">(أنت)</small>' : "") + "</span>" +
        '<span class="lb-score">' + b.sc + "</span></div>";
    }).join("");
  }

  function openArena() {
    window.__hgRendering = true;
    try { openArenaInner(); } finally { window.__hgRendering = false; setInline("arena"); }
  }
  function openArenaInner() {
    var box = $("homeArena");
    if (!box) return;
    var A_ = A();
    if (!A_) { box.innerHTML = "<p class='ar-sub'>تعذر تحميل ألعاب الساحة — أعد تحميل الصفحة.</p>"; return; }
    A_.lastScreen = "arena";
    box.innerHTML =
      '<div class="hg-back"><button class="pill" data-hg-home data-nav="hub" type="button">← الرئيسية</button>' +
      '<a class="pill hg-laabha" href="' + LAABHA_URL + '" target="_blank" rel="noopener noreferrer">🎉 العبها</a>' +
      '<span class="hg-crumb">🏟️ ساحة التنافس</span></div>' +
      '<div class="sec" style="margin:6px 0 12px"><span class="hg-days">🗓️ ' + fmtDay() + '</span><span class="ln"></span></div>' +
      chipRow() + stripHTML() +
      '<div class="ar-stat-row" style="margin-top:10px">' +
      '<a class="dpill hg-laabha" href="' + LAABHA_URL + '" target="_blank" rel="noopener noreferrer" style="text-decoration:none">🎉 العبها — مسابقة فرق أونلاين</a>' +
      '</div>' +
      '<div class="sec"><button class="pill hg-mini" data-open-profile type="button">👤 ملفي</button><span class="ln"></span><b>📊 لوحة الشرف</b></div>' +
      '<div id="hgLeader">' + leaderboardHTML() + "</div>";
    renderGrids();
    box.querySelector("[data-hg-home]").onclick = function () { showScreen("hub"); };
    box.querySelector("[data-open-profile]").onclick = function () { renderProfile(); };
    setInline("arena");
  }

  function renderGameInto(mount, id) {
    var A_ = A(), meta = A_.GAMES.filter(function (g) { return g.id === id; })[0];
    var FN = A_.GAME_FN && A_.GAME_FN[id];
    var fn = FN && A_[FN];
    if (!meta || typeof fn !== "function") { A_.toast("اللعبة غير متوفرة", "bad"); return; }
    A_.lastScreen = "game";
    var box = $("homeArena");
    box.innerHTML =
      '<div class="hg-back"><button class="pill" id="hgQuit" data-nav="arena" type="button">← الساحة</button>' +
      '<span class="hg-crumb">' + meta.ic + " " + esc(meta.t) + "</span></div>" +
      '<p class="ar-sub">' + esc(meta.d) + "</p>" +
      '<div id="arGameMount"></div>';
    $("hgQuit").onclick = openArena;
    setInline("arena");

    mount = $("arGameMount");
    var finished = false;
    function done(res) {
      if (finished) return;
      finished = true;
      res = res || {};
      var out = A_.reward({ game: res.game, xp: res.xp, coins: res.coins, won: res.won, perfect: res.perfect, daredevil: res.daredevil });
      if (res.score != null) A_.setBest(id, res.score);
      var r = document.createElement("div");
      r.className = "ar-result " + (res.won ? "win" : "lose");
      r.innerHTML = (res.won
        ? '<span class="r-emoji">🏆</span><div class="r-title">فوز رائع!</div>'
        : '<span class="r-emoji">💪</span><div class="r-title">جولة جيّدة</div>') +
        '<div class="r-sub">+' + out.xp + " XP · +" + out.coins + " 🪙" + (out.streak > 1 ? " · 🔥 سلسلة " + out.streak : "") + "</div>" +
        '<div class="ar-actions"><button class="btn" data-again type="button">🔁 العب مجددًا</button>' +
        '<button class="btn o" data-arena type="button">🏟️ الساحة</button></div>';
      mount.innerHTML = "";
      mount.appendChild(r);
      if (res.won) A_.confetti();
      r.querySelector("[data-again]").onclick = function () { renderGameInto(mount, id); };
      r.querySelector("[data-arena]").onclick = openArena;
    }
    fn(mount, { done: done });
  }

  function startArenaGame(id) { renderGameInto(null, id); }

  function renderProfile() {
    window.__hgRendering = true;
    try { renderProfileInner(); } finally { window.__hgRendering = false; setInline("profile"); }
  }
  function renderProfileInner() {
    var A_ = A(), box = $("homeProfile");
    if (!A_ || !box) return;
    var s = A_.state(), unlocked = A_.unlocked();
    var name = (window.ME && window.ME.n) || "لاعب";
    var av = (window.obAv && window.ME) ? window.obAv(window.ME.n) : name.charAt(0);
    var lv = levelBar(s.xp).lv;
    var achieved = A_.achievements.filter(function (a) { return unlocked[a.id]; }).length;
    var bests = A_.GAMES.map(function (g) { return { g: g, b: A_.best(g.id) }; }).filter(function (x) { return x.b > 0; })
      .sort(function (a, b) { return b.b - a.b; });

    box.innerHTML =
      '<div class="hg-back"><button class="pill" id="hgProfBack" data-nav="arena" type="button">← الساحة</button><span class="hg-crumb">👤 ملفي</span></div>' +
      '<div class="ar-avatar">' + esc(av) + "</div>" +
      '<h3 style="text-align:center;margin:0 0 2px">' + esc(name) + "</h3>" +
      '<p class="ar-sub" style="text-align:center;margin:2px 0 14px">المستوى ' + lv + " · " + s.xp + " XP</p>" +
      chipRow() +
      '<div class="ar-mode-grid ar-mode-grid-2">' +
      '<div class="mode-card" style="cursor:default"><span class="me">🎯</span><div class="mt">' + s.wins + '</div><div class="md">الانتصارات</div></div>' +
      '<div class="mode-card" style="cursor:default"><span class="me">💯</span><div class="mt">' + s.perfect + '</div><div class="md">جولات مثالية</div></div>' +
      '<div class="mode-card" style="cursor:default"><span class="me">🔥</span><div class="mt">' + (s.bestStreak || 0) + '</div><div class="md">أطول سلسلة</div></div>' +
      '<div class="mode-card" style="cursor:default"><span class="me">🏆</span><div class="mt">' + achieved + "/" + A_.achievements.length + '</div><div class="md">إنجازات</div></div>' +
      "</div>" +
      '<div class="sec"><b>🏆 خزانة الجوائز</b><span class="ln"></span></div>' +
      '<div class="trophy-grid">' + A_.achievements.map(function (a) {
        var on = !!unlocked[a.id];
        return '<div class="trophy ' + (on ? "unlocked" : "locked") + '"><span class="ic">' + (on ? a.ic : "🔒") + "</span>" +
          '<div class="tt">' + esc(a.t) + '</div><div class="td">' + esc(a.d) + "</div></div>";
      }).join("") + "</div>" +
      '<div class="sec"><b>📈 أفضل نتائجي</b><span class="ln"></span></div>' +
      (bests.length ? bests.map(function (x) {
        return '<div class="lb-row"><span class="lb-rank">' + x.g.ic + '</span><span class="lb-name">' + esc(x.g.t) + '</span><span class="lb-score">' + x.b + "</span></div>";
      }).join("") : '<p class="ar-sub">لم تلعب بعد — ابدأ من الساحة!</p>') +
      '<div class="ar-actions"><button class="btn" id="hgProfPlay" type="button">🎮 العب الآن</button></div>';
    $("hgProfBack").onclick = openArena;
    $("hgProfPlay").onclick = openArena;
    showScreen("homeProfile");
  }

  /* ---------------- filters + clicks ---------------- */
  function isInlineOpen() {
    var hub = $("hub");
    return !!(hub && hub.classList.contains("hg-arena-open"));
  }
  function applyFilter(cat) {
    var hub = $("hub");
    if (!hub) return;
    cat = cat || "all";
    hub.querySelectorAll("#hfilter .hchip").forEach(function (c) { c.classList.toggle("on", c.getAttribute("data-cat") === cat); });
    hub.querySelectorAll("#hgAll .hg-sec").forEach(function (s) { s.style.display = (cat === "all" || s.getAttribute("data-cat") === cat) ? "" : "none"; });
    var banner = $("harenaBanner");
    if (banner) banner.style.display = (cat === "all") ? "" : "none";
    // «الساحة» تُفتح داخل الرئيسية نفسها، وأي تبويب آخر يعود للشبكة
    if (cat === "arena") { openArena(); return; }
    setInline("main");
    showScreen("hub");
  }

  function bind() {
    var hub = $("hub");
    if (!hub) return;
    // the app binds openGame to every [data-game] card inline (before we move them here);
    // clear that bound handler on our copies so a missing key can never call openGame("undefined")
    hub.querySelectorAll('#hgAll [data-game]').forEach(function (b) {
      if (b.classList.contains("hg-g3d")) return; // روابط مباشرة — تنتقل طبيعيًا
      b.onclick = function () {
        var k = b.getAttribute("data-game");
        if (k && k !== "undefined" && typeof window.openGame === "function") window.openGame(k);
      };
    });
    var banner = hub.querySelector('[data-open-arena]');
    if (banner) {
      banner.id = banner.id || "harenaBanner";
      banner.onclick = function () { openArena(); };
    }
    if (!hub.__hgBound) {
      hub.__hgBound = true;
      hub.addEventListener("click", function (e) {
        var a = e.target.closest && e.target.closest("[data-arena-game]");
        if (a && hub.contains(a)) {
          e.preventDefault();
          e.stopPropagation();
          startArenaGame(a.getAttribute("data-arena-game"));
          return;
        }
        var t = e.target.closest && e.target.closest("[data-game]");
        if (t && hub.contains(t)) {
          // بطاقات قسم «ألعاب 3D» روابط مباشرة (games3d.html?g=...) — ندع المتصفح ينتقل طبيعيًا
          if (t.classList.contains("hg-g3d")) return;
          var k = t.getAttribute("data-game");
          e.stopPropagation();
          if (!k || k === "undefined") { e.preventDefault(); return; }
          e.preventDefault();
          if (typeof window.openGame === "function") window.openGame(k);
        }
      }, true);
    }
  }

  /* ---------------- patch arena-ui screen routing ---------------- */
  function patchArenaUI() {
    var A_ = A();
    if (!A_ || A_.__homePatched) return;
    A_.__homePatched = true;
    A_.go = function (id) {
      showScreen(id === "game" ? "arenaGame" : id);
    };
    A_.startGame = function (id) { startArenaGame(id); };
    A_.openArena = openArena;
    A_.openProfile = renderProfile;
  }

  function publish() {
    var A_ = A();
    var FN = {};
    if (A_ && A_.GAMES) {
      A_.GAMES.forEach(function (g) {
        var cand = ["game" + g.id.replace("arena_", "").replace(/(^|_)([a-z])/g, function (m, a, b) { return b.toUpperCase(); })];
        for (var i = 0; i < cand.length; i++) { if (typeof A_[cand[i]] === "function") { FN[g.id] = cand[i]; break; } }
      });
    }
    if (A_) A_.GAME_FN = FN;
  }

  /* ---------------- watch DOM (aria/legacy re-render) ---------------- */
  function greet() {
    var hi = $("hubHi");
    if (!hi || !window.ME) return;
    hi.textContent = "أهلاً " + ME.n + "! كل الألعاب هنا في الرئيسية — ساحة التنافس والألعاب العادية معًا، ونقاطك تُجمع من الجميع.";
  }

  function refresh() {
    try {
      greet();
      if (window.__hgRefreshing) return;
      window.__hgRefreshing = true;
      build();
      publish();
      patchArenaUI();
      wrapReward();
      bind();
      renderGrids();
    } catch (e) {
      if (window.console && console.warn) console.warn("[home-merge]", e && e.message);
    } finally {
      window.__hgRefreshing = false;
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", refresh);
  else refresh();
  setTimeout(refresh, 60);
  setTimeout(refresh, 600);
  if (window.MutationObserver) {
    var mo = new MutationObserver(function () {
      if (!document.getElementById("hgAll") && document.getElementById("hub")) setTimeout(refresh, 30);
    });
    mo.observe(document.body, { childList: true, subtree: false });
  }
  // re-render grids whenever the player's stats change (rewards/level ups)
  window.addEventListener("pageshow", function () { setTimeout(refresh, 50); });

  function wrapReward() {
    var A_ = A();
    if (!A_ || A_.__rewardWrapped) return;
    A_.__rewardWrapped = true;
    var origReward = A_.reward;
    A_.reward = function (o) {
      var out = origReward.apply(this, arguments);
      try {
        var box = $("homeArena");
        if (box && box.classList.contains("on") && origReward && out) refreshChips();
      } catch (e) { }
      return out;
    };
  }
  function refreshChips() {
    var box = $("homeArena");
    if (!box) return;
    var row = box.querySelector(".ar-stat-row");
    var bar = box.querySelector(".ar-bar");
    if (!row || !A()) return;
    var tmp = document.createElement("div");
    tmp.innerHTML = chipRow();
    var newRow = tmp.querySelector(".ar-stat-row"), newBar = tmp.querySelector(".ar-bar");
    if (newRow) row.replaceWith(newRow);
    if (newBar && bar) bar.replaceWith(newBar);
    var lb = tmp.querySelector(".ar-sub");
    var oldSub = box.querySelector(".ar-sub");
    if (lb && oldSub) oldSub.replaceWith(lb);
  }

  /* public hooks used by index.html */
  window.HOME_MERGE = { openArena: openArena, start: startArenaGame, profile: renderProfile, filter: applyFilter, refresh: refresh };
})();
