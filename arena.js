/* ============================================================
   ARENA.JS — competitive engine for the football games hub
   Data source: data.js  (global P = [{ n:[names], h:"POS · Country", c:[clubs] }])
   Exposes: window.ARENA
   ============================================================ */
(function () {
  "use strict";

  /* ---------- normalise data.js ---------- */
  var RAW = (typeof P !== "undefined" && P) ? P : (window.P || []);
  function mainName(p) { return (p.n && p.n[0]) || "لاعب"; }
  function parseH(p) {
    var s = String(p.h || "");
    var parts = s.split("·").map(function (x) { return x.trim(); });
    return { pos: parts[0] || "", country: parts[1] || "" };
  }
  function clubsOf(p) { return (p.c || []).slice(); }

  /* data.js stores Arabic position words: مهاجم / جناح / لاعب وسط / مدافع / حارس مرمى */
  var GROUP_OF = {
    "حارس مرمى": "حارس", "حارس": "حارس",
    "مدافع": "مدافع", "ظهير": "مدافع",
    "لاعب وسط": "وسط", "وسط": "وسط", "صانع ألعاب": "وسط",
    "جناح": "مهاجم", "مهاجم": "مهاجم"
  };
  function groupOf(pos) {
    if (!pos) return "";
    if (GROUP_OF[pos]) return GROUP_OF[pos];
    if (pos.indexOf("حارس") >= 0) return "حارس";
    if (pos.indexOf("مدافع") >= 0) return "مدافع";
    if (pos.indexOf("وسط") >= 0) return "وسط";
    if (pos.indexOf("مهاجم") >= 0 || pos.indexOf("جناح") >= 0) return "مهاجم";
    return "";
  }

  var PL = RAW.map(function (p) {
    var h = parseH(p);
    return {
      raw: p,
      name: mainName(p),
      aliases: p.n || [],
      pos: h.pos,
      country: h.country,
      clubs: clubsOf(p),
      group: groupOf(h.pos)
    };
  }).filter(function (p) { return p.name && p.name !== "لاعب"; });

  /* games read p.pos as a short code (GK/CB/ST…); data.js stores Arabic words */
  var CODE_OF = {
    "حارس مرمى": "GK", "حارس": "GK", "مدافع": "CB", "ظهير أيسر": "LB", "ظهير أيمن": "RB",
    "لاعب وسط": "CM", "وسط": "CM", "صانع ألعاب": "AM", "جناح أيسر": "LW", "جناح أيمن": "RW",
    "جناح": "LW", "مهاجم": "ST"
  };
  function codeOf(pos) {
    if (!pos) return "";
    if (CODE_OF[pos]) return CODE_OF[pos];
    if (pos.indexOf("حارس") >= 0) return "GK";
    if (pos.indexOf("مدافع") >= 0) return "CB";
    if (pos.indexOf("ظهير") >= 0) return "LB";
    if (pos.indexOf("وسط") >= 0) return "CM";
    if (pos.indexOf("مهاجم") >= 0) return "ST";
    if (pos.indexOf("جناح") >= 0) return "LW";
    return "";
  }
  PL.forEach(function (p) {
    p.posAr = p.pos;
    p.pos = codeOf(p.pos) || "";
  });

  var CLUBMAP = {};
  PL.forEach(function (p) { p.clubs.forEach(function (c) { (CLUBMAP[c] = CLUBMAP[c] || []).push(p); }); });
  var CLUBS = Object.keys(CLUBMAP).map(function (c) { return { name: c, n: CLUBMAP[c].length }; });

  var COUNTRYMAP = {};
  PL.forEach(function (p) { if (p.country) { (COUNTRYMAP[p.country] = COUNTRYMAP[p.country] || []).push(p); } });
  var COUNTRIES = Object.keys(COUNTRYMAP).map(function (c) { return { name: c, n: COUNTRYMAP[c].length }; });

  function rnd(n) { return Math.floor(Math.random() * n); }
  function pick(a) { return a[rnd(a.length)]; }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = rnd(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function uniq(a) { return Array.from(new Set(a)); }
  /* reverse of codeOf — games call posAr(p.pos) expecting an Arabic word */
  var AR_OF_CODE = { GK: "حارس مرمى", CB: "مدافع", LB: "ظهير أيسر", RB: "ظهير أيمن", CM: "وسط", AM: "صانع ألعاب", LW: "جناح أيسر", RW: "جناح أيمن", ST: "مهاجم" };
  function posAr(pos) { return AR_OF_CODE[pos] || pos || "لاعب"; }

  // pools used by games
  var POOL = PL.filter(function (p) { return p.pos && p.clubs.length >= 1; });
  var POOL_POS = PL.filter(function (p) { return p.pos && p.group; });
  var NAMED = POOL.filter(function (p) { return p.clubs.length >= 1; });

  /* ---------- helpers the game modules are written against ----------
     arena-games*.js expect a tagged schema (CAT / byType / playersWithTag /
     posPool). data.js here is {n, h:"POS · COUNTRY", c:[clubs]}, so build the
     tag tables from it instead of leaving the games reading undefined. */
  var CAT = {}, BYTYPE = [null, [], [], []];
  function addCat(id, label, type) {
    if (!id || CAT[id]) return;
    CAT[id] = { id: id, label: label, type: type };
    BYTYPE[type].push(CAT[id]);
  }
  PL.forEach(function (p) {
    addCat("c:" + p.country.replace(/\s+/g, "_"), p.country, 1);
    p.clubs.forEach(function (c) { addCat("c:" + c.replace(/\s+/g, "_"), c, 2); });
  });

  function tagsOf(p) {
    var out = ["c:" + String(p.country || "").replace(/\s+/g, "_")];
    (p.clubs || []).forEach(function (c) { out.push("c:" + c.replace(/\s+/g, "_")); });
    return out.filter(function (t) { return !!CAT[t]; });
  }
  PL.forEach(function (p) { p.tags = tagsOf(p); });

  /* ---------- persistence ---------- */
  var KEY = "arena_v1";
  function today() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function def() {
    return {
      xp: 0, coins: 0, lvl: 1, streak: 0, bestStreak: 0, plays: 0, wins: 0, perfect: 0,
      best: {}, unlocked: {}, todayPlays: 0, day: today(), history: []
    };
  }
  var ST;
  try { ST = JSON.parse(localStorage.getItem(KEY)) || def(); } catch (e) { ST = def(); }
  if (!ST || typeof ST.xp !== "number") ST = def();
  if (ST.day !== today()) { ST.day = today(); ST.todayPlays = 0; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(ST)); } catch (e) { } }

  /* ---------- level curve ---------- */
  var THRESH = [0];
  (function () { var v = 0, step = 60, i = 1; while (i < 40) { v += Math.round(step); THRESH.push(v); step *= 1.5; i++; } })();
  function levelFor(xp) { var lv = 1; for (var i = 0; i < THRESH.length; i++) if (xp >= THRESH[i]) lv = i + 1; return lv; }
  function lvStart(lv) { return THRESH[lv - 1] || 0; }
  function lvEnd(lv) { return THRESH[lv] != null ? THRESH[lv] : THRESH[THRESH.length - 1]; }
  function lvProgress() { var s = lvStart(ST.lvl), e = lvEnd(ST.lvl); if (ST.lvl >= THRESH.length) return 100; return Math.max(0, Math.min(100, ((ST.xp - s) / (e - s || 1)) * 100)); }

  var PERKS = { 2: "🔥 سلاسل الفوز تُفعَّل", 3: "🎟️ بطاقة الحظ اليومية", 4: "⚡ وضع الوقت الحاد", 5: "🏆 الجوائز الكبرى", 7: "👑 شارة المتفوق", 10: "💎 وسام الأسطورة" };

  /* ---------- achievements ---------- */
  var ACH = [
    { id: "first", ic: "🎉", t: "البداية", d: "العب أول جولة", p: 20 },
    { id: "ten", ic: "🔟", t: "عشرة", d: "العب 10 جولات", p: 60 },
    { id: "winner", ic: "🏅", t: "أول فوز", d: "افز بجولة", p: 30 },
    { id: "streak3", ic: "🔥", t: "مشتعل", d: "ثلاثة انتصارات متتالية", p: 80 },
    { id: "streak5", ic: "🌟", t: "لا يُقهر", d: "خمسة انتصارات متتالية", p: 150 },
    { id: "perfect", ic: "💯", t: "دقة مطلقة", d: "بدون أي خطأ في جولة", p: 60 },
    { id: "perfect3", ic: "🎯", t: "قنّاص", d: "ثلاث جولات مثالية", p: 120 },
    { id: "scholar", ic: "📚", t: "الموسوعة", d: "اجمع 500 نقطة خبرة", p: 50 },
    { id: "veteran", ic: "⭐", t: "محترف", d: "اجمع 1500 نقطة خبرة", p: 100 },
    { id: "legend", ic: "👑", t: "أسطورة", d: "اجمع 4000 نقطة خبرة", p: 300 },
    { id: "sharpshooter", ic: "🏹", t: "قنّاص الجوائز", d: "افز 5 مرات إجمالًا", p: 80 },
    { id: "daredevil", ic: "😱", t: "مغامر", d: "أكمل جولة الجوكر", p: 60 },
    { id: "lucky", ic: "🍀", t: "محظوظ", d: "افز في الروليت الوردي", p: 80 },
    { id: "nightowl", ic: "🦉", t: "بومة الليل", d: "العب بين منتصف الليل والفجر", p: 40 }
  ];

  var ARENA = window.ARENA = {};
  ARENA.PL = PL; ARENA.CLUBS = CLUBS; ARENA.COUNTRIES = COUNTRIES;
  ARENA.CLUBMAP = CLUBMAP; ARENA.countryMap = COUNTRYMAP;
  ARENA.pick = pick; ARENA.shuffle = shuffle; ARENA.rnd = rnd; ARENA.uniq = uniq;
  ARENA.posAr = posAr; ARENA.pool = POOL; ARENA.poolPos = POOL_POS;

  /* ---------- bridge to the tagged schema the game modules expect ---------- */
  ARENA.CAT = CAT;
  ARENA.byType = BYTYPE;
  ARENA.posPool = POOL_POS.length ? POOL_POS : NAMED;
  ARENA.namedPlayers = NAMED;
  ARENA.tagsOf = tagsOf;
  ARENA.playersWithTag = function (id) {
    var c = CAT[id];
    if (!c) return [];
    return PL.filter(c.type === 1
      ? function (p) { return p.country === c.label; }
      : function (p) { return p.clubs.indexOf(c.label) >= 0; });
  };
  ARENA.state = function () { return ST; };
  ARENA.levelFor = levelFor; ARENA.lvProgress = lvProgress; ARENA.thresholds = THRESH;

  /* ---------- rewards ---------- */
  ARENA.reward = function (o) {
    o = o || {};
    var xp = o.xp || 0, coins = o.coins || 0, won = !!o.won, perfect = !!o.perfect;
    var beforeLvl = ST.lvl;
    ST.xp += xp; ST.coins += coins; ST.plays++;
    if (won) { ST.wins++; ST.streak++; ST.bestStreak = Math.max(ST.bestStreak, ST.streak); }
    else { ST.streak = 0; }
    if (perfect) ST.perfect++;
    ST.todayPlays++;
    ST.lvl = levelFor(ST.xp);
    ST.history.push({ g: o.game || "?", xp: xp, won: won, at: Date.now() });
    if (ST.history.length > 60) ST.history.shift();

    var got = [];
    ACH.forEach(function (a) {
      if (ST.unlocked[a.id]) return;
      var yes = false;
      switch (a.id) {
        case "first": yes = ST.plays >= 1; break;
        case "ten": yes = ST.plays >= 10; break;
        case "winner": yes = ST.wins >= 1; break;
        case "streak3": yes = ST.bestStreak >= 3; break;
        case "streak5": yes = ST.bestStreak >= 5; break;
        case "perfect": yes = ST.perfect >= 1; break;
        case "perfect3": yes = ST.perfect >= 3; break;
        case "scholar": yes = ST.xp >= 500; break;
        case "veteran": yes = ST.xp >= 1500; break;
        case "legend": yes = ST.xp >= 4000; break;
        case "sharpshooter": yes = ST.wins >= 5; break;
        case "daredevil": yes = !!o.daredevil; break;
        case "lucky": yes = !!o.lucky; break;
        case "nightowl": { var h = new Date().getHours(); yes = h >= 0 && h < 5; break; }
      }
      if (yes) { ST.unlocked[a.id] = Date.now(); ST.coins += Math.round(a.p / 2); got.push(a); }
    });
    save();
    if (got.length) got.forEach(function (a) { ARENA.toast("🏆 إنجاز: " + a.t + " +" + Math.round(a.p / 2) + "🪙", "good"); });
    if (ST.lvl > beforeLvl) ARENA.levelUp(ST.lvl, PERKS[ST.lvl]);
    return { xp: xp, coins: coins, lvl: ST.lvl, leveledUp: ST.lvl > beforeLvl, unlocked: got, streak: ST.streak };
  };

  ARENA.setBest = function (id, score) { if (!ST.best[id] || score > ST.best[id]) { ST.best[id] = score; save(); return true; } return false; };
  ARENA.best = function (id) { return ST.best[id] || 0; };
  ARENA.achievements = ACH;
  ARENA.unlocked = function () { return ST.unlocked; };

  /* ---------- UI helpers ---------- */
  ARENA.toast = function (msg, kind) {
    var t = document.createElement("div");
    t.className = "ar-toast " + (kind || "");
    t.textContent = msg;
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add("on"); });
    setTimeout(function () { t.classList.remove("on"); setTimeout(function () { t.remove(); }, 300); }, 2100);
  };
  ARENA.confetti = function () {
    var c = document.createElement("div"); c.className = "confetti";
    var colors = ["#00e5a0", "#FFC94D", "#4C8DFF", "#ff5470", "#ff9f1c", "#a78bfa"];
    for (var i = 0; i < 46; i++) {
      var p = document.createElement("i");
      p.style.left = rnd(100) + "%"; p.style.background = pick(colors);
      p.style.animationDuration = (1.4 + Math.random() * 1.4) + "s";
      p.style.animationDelay = (Math.random() * 0.4) + "s";
      p.style.width = (6 + rnd(7)) + "px"; p.style.height = (9 + rnd(10)) + "px";
      c.appendChild(p);
    }
    document.body.appendChild(c); setTimeout(function () { c.remove(); }, 3200);
  };
  ARENA.levelUp = function (lvl, perk) {
    var m = document.createElement("div"); m.className = "lvup-modal";
    m.innerHTML = '<div class="lvup-card"><div class="ring"><span>🏆</span></div>' +
      '<h3>مستوى ' + lvl + '!</h3><p>أحسنت! واصل التقدم لتحصد المزيد.</p>' +
      (perk ? '<div class="perk">' + perk + '</div>' : '') + '<button class="btn" type="button">متابعة</button></div>';
    document.body.appendChild(m);
    requestAnimationFrame(function () { m.classList.add("on"); });
    function close() { m.classList.remove("on"); setTimeout(function () { m.remove(); }, 300); }
    m.querySelector("button").onclick = close;
    m.addEventListener("click", function (e) { if (e.target === m) close(); });
    ARENA.confetti();
  };

  /* ---------- games metadata ---------- */
  ARENA.GAMES = [
    { id: "arena_ladder", ic: "🥇", t: "سلّم التصنيف", d: "أسماء لاعبين لعبوا لنادٍ معيّن — اختر الصحيح واصعد", room: "arena" },
    { id: "arena_duel", ic: "⚔️", t: "مبارزة السيرة", d: "لاعبان — من لعب لأندية أكثر؟ اختر بسرعة", room: "arena" },
    { id: "arena_survive", ic: "💀", t: "البقاء للأصعب", d: "أين يلعب هذا النجم؟ خطأ واحد قد ينهيك", room: "arena" },
    { id: "arena_blitz", ic: "⚡", t: "برق 60", d: "60 ثانية — خمّن المركز بأقصى سرعة", room: "arena" },
    { id: "arena_odds", ic: "🎲", t: "الأكثر احتمالًا", d: "أي نادٍ لعب له لاعبون أكثر?", room: "arena" },
    { id: "arena_joker", ic: "🤡", t: "الجوكر", d: "لعبة الحبار — تحرّك فقط في الضوء الأخضر", room: "squid" },
    { id: "arena_marbles", ic: "🔮", t: "الروليت الوردي", d: "اختر من يبقى ومن يُقصى — قواعد الحبار", room: "squid" },
    { id: "arena_tug", ic: "🪢", t: "شد الحبل", d: "اسحب الفريق ضد الخصم بإجابات صحيحة", room: "squid" },
    { id: "arena_code", ic: "🟥", t: "لعبة المحقق", d: "اكتشف العنصر المختلف بسرعة البرق", room: "squid" },
    { id: "arena_sabaho", ic: "🎙️", t: "صباحو تحدي", d: "اشرح الكلمة لشريكك دون كلمات ممنوعة", room: "party" },
    { id: "arena_taboo", ic: "🚫", t: "الممنوعات", d: "وصف اللاعب بدون ذكر أنديته ومركزه", room: "party" },
    { id: "arena_who", ic: "🤔", t: "من هو؟", d: "خمّن اللاعب من ناديه ومنتخبه ومركزه", room: "party" },
    { id: "arena_mbappe", ic: "🐢", t: "مبابي جيمز", d: "اضغط الرمز الصحيح بأسرع وقت — سرعة مبابي", room: "party" },
    { id: "arena_penalty", ic: "🥅", t: "ضربة الجزاء", d: "اختر الاتجاه — تجاوز الحارس وسجّل", room: "party" },
    { id: "arena_lineup", ic: "🧩", t: "خمّن التشكيلة", d: "حدد مجموعة مركز اللاعب: حارس/مدافع/وسط/مهاجم", room: "party" },
    { id: "arena_quiz", ic: "📚", t: "كتاب الصدارة", d: "أسئلة متنوعة تزداد صعوبتها تدريجيًا", room: "party" },
    { id: "arena_mafia", ic: "🕶️", t: "مافيا", d: "لعبة اجتماعية: أدوار · ليل · نهار · تصويت — لـ5 إلى 12 لاعبًا", room: "party" },
    { id: "arena_verdict", ic: "⚖️", t: "الحاكم الجلّاد", d: "محاكمة: اقرأ الأدلة واحكم بيدك — عدل أم جلّاد؟", room: "party" }
  ];

  /* ---------- shared helpers for games ---------- */
  ARENA.facts = function (p) {
    return { clubs: p.clubs, country: p.country, pos: posAr(p.pos), group: p.group };
  };
  ARENA.esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };
  ARENA.EL = function (t, c, h) { var e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };

  window.ARENA = ARENA;
})();
