/* ============================================================
   ARENA-GAMES4.JS — مافيا · الحاكم الجلّاد (ألعاب اجتماعية جماعية)
   A.gameMafia   — توزيع الأدوار + منظم جولات الليل والنهار مع تصويت
   A.gameVerdict — محاكمة «الحاكم الجلّاد»: متهم + أدلة + قرار الحكم
   ============================================================ */
(function () {
  "use strict";
  var A = window.ARENA; if (!A) return;
  var shuffle = A.shuffle, EL = A.EL, esc = A.esc;

  /* ---------------- shared helpers ---------------- */
  function rolesFor(n) {
    // classical mafia setup by player count
    if (n <= 5) return { mafia: 1, doctor: 1, sheriff: 0, police: 1 };
    if (n === 6) return { mafia: 2, doctor: 1, sheriff: 0, police: 1 };
    if (n === 7) return { mafia: 2, doctor: 1, sheriff: 1, police: 1 };
    if (n === 8) return { mafia: 2, doctor: 1, sheriff: 1, police: 1 };
    return { mafia: 3, doctor: 1, sheriff: 1, police: 1 };
  }

  function roleChip(r) {
    return '<span class="mf-badge mf-' + r + '">' + MAFIA_ROLE[r].ic + " " + MAFIA_ROLE[r].t + "</span>";
  }

  var MAFIA_ROLE = {
    mafia: { ic: "🕶️", t: "مافيا", d: "اختر ضحية كل ليلة — أَخفِ دورك ولا تُكشف.", team: "مافيا", color: "#FF5470" },
    police: { ic: "🕵️", t: "شرطة", d: "تحقق من لاعب كل ليلة — تعرف إن كان مافيا أم لا.", team: "البلدة", color: "#4C8DFF" },
    sheriff: { ic: "⭐", t: "شريف", d: "تحقيق أعمق: يمكنك إقصاء مشتبه به مرة واحدة في اللعبة.", team: "البلدة", color: "#FFC94D" },
    doctor: { ic: "💉", t: "طبيب", d: "احمِ لاعبًا كل ليلة من ضربة المافيا.", team: "البلدة", color: "#00E5A0" },
    citizen: { ic: "🧑‍🌾", t: "مواطن", d: "أثبت براءتك في النقاش وصوّت بحكمة.", team: "البلدة", color: "#8DA2BC" }
  };

  /* ================= MAFIA ================= */
  A.gameMafia = function (root, api) {
    root.innerHTML = "";
    var state = {
      n: 8, phase: "setup", players: [], night: 0, log: [], wins: 0, losses: 0,
      mafiaLeft: 0, townLeft: 0, lastKill: null, lastSaved: null,
      score: 0, rounds: 0, alive: 0, done: false
    };

    var head = EL("div", "ar-stat-row"), stage = EL("div"), foot = EL("div", "ar-sub");
    root.appendChild(head); root.appendChild(stage); root.appendChild(foot);

    function stats() {
      head.innerHTML = '<span class="ar-chip hot">' + (state.phase === "day" ? "☀️" : state.phase === "night" ? "🌙" : "🎭") +
        ' <b>' + (state.phase === "setup" ? "التحضير" : state.phase === "day" ? "نهار" : "ليل") + "</b></span>" +
        '<span class="ar-chip danger">🕶️ مافيا <b>' + state.mafiaLeft + "</b></span>" +
        '<span class="ar-chip gold">🧑‍🌾 بلدة <b>' + state.townLeft + "</b></span>" +
        '<span class="ar-chip">💰 <b>' + state.score + "</b></span>";
    }

    function setup() {
      state.phase = "setup";
      stats();
      stage.innerHTML =
        '<div class="ar-q"><div class="q-top">لعبة المافيا — جماعية</div>' +
        '<div class="q-main" style="font-size:20px">كم عدد اللاعبين؟</div>' +
        '<div class="q-note">مرّر الهاتف بين اللاعبين — كل لاعب يرى دوره ثم يُخفيه</div></div>' +
        '<div class="ar-opts">' +
        [5, 6, 7, 8, 9, 10, 11, 12].map(function (n) {
          return '<button class="ar-opt" data-n="' + n + '" type="button">' + n + " لاعبين" + (n <= 5 ? " (الأصغر)" : n === 8 ? " (الأنسب)" : "") + "</button>";
        }).join("") + "</div>" +
        '<div class="ar-result" style="margin-top:14px;text-align:start">' +
        '<div class="r-title" style="font-size:15px">🎭 الأدوار</div>' +
        Object.keys(MAFIA_ROLE).map(function (k) {
          return '<div class="mf-role-row">' + roleChip(k) + "<small>" + esc(MAFIA_ROLE[k].d) + "</small></div>";
        }).join("") + "</div>";
      stage.querySelectorAll("[data-n]").forEach(function (b) {
        b.onclick = function () { deal(+b.dataset.n); };
      });
    }

    function deal(n) {
      var r = rolesFor(n), roles = [];
      for (var i = 0; i < r.mafia; i++) roles.push("mafia");
      if (r.doctor) roles.push("doctor");
      if (r.sheriff) roles.push("sheriff");
      if (r.police) roles.push("police");
      while (roles.length < n) roles.push("citizen");
      roles = shuffle(roles);
      state.n = n;
      state.players = roles.map(function (rl, i) {
        return { i: i, name: "اللاعب " + (i + 1), role: rl, alive: true, hint: "" };
      });
      state.mafiaLeft = r.mafia;
      state.townLeft = n - r.mafia;
      state.log = []; state.night = 0; state.score = 0; state.rounds = 0;
      state.lastKill = null; state.lastSaved = null;
      state.phase = "reveal";
      revealStep(0);
    }

    function revealStep(k) {
      stats();
      if (k >= state.players.length) return startNight();
      var p = state.players[k];
      stage.innerHTML =
        '<div class="ar-q"><div class="q-top">توزيع الأدوار · ' + (k + 1) + " / " + state.players.length + '</div>' +
        '<div class="q-main" style="font-size:19px">' + esc(p.name) + "</div>" +
        '<div class="q-note">مرّر الهاتف لهذا اللاعب فقط، ثم اضغط «اعرض دوري»</div></div>' +
        '<div id="mfCard"></div>' +
        '<div class="ar-opts one"><button class="ar-opt" id="mfShow" type="button">👁️ اعرض دوري</button></div>';
      var show = stage.querySelector("#mfShow");
      show.onclick = function () {
        var m = MAFIA_ROLE[p.role];
        stage.querySelector("#mfCard").innerHTML =
          '<div class="ar-result" style="border-color:' + m.color + '66">' +
          '<span class="r-emoji">' + m.ic + "</span>" +
          '<div class="r-title">' + m.t + "</div>" +
          '<div class="r-sub">فريقك: ' + m.team + " — " + esc(m.d) + "</div>" +
          (p.role === "mafia" && state.mafiaLeft > 1 ? '<div class="ar-reward">شريكك في المافيا: ' + esc(mafiaMates(p).join("، ")) + "</div>" : "") +
          "</div>";
        stage.querySelector(".ar-opts").innerHTML = '<button class="ar-opt" id="mfHide" type="button">🙈 إخفاء والتمرير للتالي</button>';
        stage.querySelector("#mfHide").onclick = function () { revealStep(k + 1); };
      };
    }

    function mafiaMates(me) {
      return state.players.filter(function (x) { return x.role === "mafia" && x !== me; }).map(function (x) { return x.name; });
    }
    function aliveList() { return state.players.filter(function (p) { return p.alive; }); }
    function aliveCount(role) { return aliveList().filter(function (p) { return p.role === role; }).length; }

    function logAdd(txt) { state.log.unshift(txt); if (state.log.length > 4) state.log.pop(); }
    function logHTML() {
      return state.log.length ? '<div class="mf-log">' + state.log.map(function (t) { return "<div>• " + esc(t) + "</div>"; }).join("") + "</div>" : "";
    }

    /* ---- NIGHT: each role picks a target, reveal result, move to day ---- */
    function startNight() {
      state.phase = "night"; state.night++;
      state.picks = {};
      nightStep(0);
    }

    var NIGHT_ORDER = ["mafia", "doctor", "police", "sheriff"];
    function nightStep(o) {
      if (o >= NIGHT_ORDER.length) return nightResult();
      var role = NIGHT_ORDER[o];
      if (!aliveCount(role)) return nightStep(o + 1);
      state.nightRole = role;
      state.nightWho = null;
      nightPick(role);
    }

    function nightPick(role) {
      stats();
      var m = MAFIA_ROLE[role];
      var who = aliveList();
      var isMafia = role === "mafia";
      stage.innerHTML =
        '<div class="ar-q" style="border-color:' + m.color + '55"><div class="q-top">🌙 الليلة ' + state.night + " · " + m.t + "</div>" +
        '<div class="q-main" style="font-size:18px">' + m.ic + " اختر " + (isMafia ? "ضحية" : role === "doctor" ? "لاعبًا تحميه" : "لاعبًا تحقق منه") + "</div>" +
        '<div class="q-note">' + esc(m.d) + "</div></div>" +
        '<div class="ar-opts">' + who.map(function (p) {
          return '<button class="ar-opt" data-p="' + p.i + '" type="button">' + esc(p.name) + "</button>";
        }).join("") + "</div>" + logHTML();
      stage.querySelectorAll("[data-p]").forEach(function (b) {
        b.onclick = function () {
          var p = state.players[+b.dataset.p];
          state.picks[role] = p.i;
          if (isMafia) return confirmNight();
          // informative roles show their result immediately
          if (role === "police") {
            b.classList.add("good");
            var res = p.role === "mafia" ? "🕶️ مافيا!" : "✅ بريء";
            b.innerHTML += '<small style="display:block;font-size:11px;opacity:.85">' + res + "</small>";
            A.toast("نتيجة التحقيق: " + res, p.role === "mafia" ? "bad" : "good");
            setTimeout(function () { nightStep(NIGHT_ORDER.indexOf(role) + 1); }, 700);
          } else {
            b.classList.add("good");
            setTimeout(function () { nightStep(NIGHT_ORDER.indexOf(role) + 1); }, 350);
          }
        };
      });
    }

    function confirmNight() {
      stage.innerHTML =
        '<div class="ar-q"><div class="q-top">🌙 ضربة المافيا</div>' +
        '<div class="q-main" style="font-size:19px">' + esc(state.players[state.picks.mafia].name) + "</div>" +
        '<div class="q-note">أكّد الضربة — ثم مرّر الهاتف لأدوار البلدة</div></div>' +
        '<div class="ar-opts one"><button class="ar-opt" id="mfConfirm" type="button">🔪 تأكيد الضربة</button>' +
        '<button class="ar-opt" id="mfCancel" type="button">↩️ تغيير</button></div>';
      stage.querySelector("#mfConfirm").onclick = function () { nightStep(1); };
      stage.querySelector("#mfCancel").onclick = function () { nightPick("mafia"); };
    }

    function nightResult() {
      stats();
      var kill = state.picks.mafia != null ? state.players[state.picks.mafia] : null;
      var saved = state.picks.doctor != null && kill && state.picks.doctor === kill.i;
      var lines = "";
      if (kill) {
        if (saved) { kill.hint = "أُنقذ"; lines = "💉 الطبيب أنقذ " + kill.name + " في اللحظة الأخيرة!"; state.lastSaved = kill.name; }
        else { kill.alive = false; kill.hint = "قُتل"; state.lastKill = kill.name; lines = "💀 سقط " + kill.name + " صريعًا — مافيا؟"; }
      }
      logAdd("🌙 ليلة " + state.night + ": " + (lines || "لا أحد"));
      recount();
      if (checkEnd()) return;
      stage.innerHTML =
        '<div class="ar-q"><div class="q-top">🌅 صباح الليلة ' + state.night + "</div>" +
        '<div class="q-main" style="font-size:19px">' + (lines || "مرّت الليلة بهدوء") + "</div>" +
        '<div class="q-note">' + state.townLeft + " من البلدة · " + state.mafiaLeft + " من المافيا · " + aliveList().length + " أحياء في اللعبة</div></div>" +
        logHTML() +
        '<div class="ar-opts one"><button class="ar-opt" id="mfDay" type="button">☀️ ابدأ النقاش والتصويت</button></div>';
      stage.querySelector("#mfDay").onclick = startDay;
    }

    function recount() {
      state.mafiaLeft = aliveList().filter(function (p) { return p.role === "mafia"; }).length;
      state.townLeft = aliveList().filter(function (p) { return p.role !== "mafia"; }).length;
    }

    function checkEnd() {
      recount();
      if (state.mafiaLeft <= 0) { end(true); return true; }
      if (state.mafiaLeft >= state.townLeft) { end(false); return true; }
      return false;
    }

    /* ---- DAY: discussion + vote ---- */
    function startDay() {
      state.phase = "day"; state.votes = {};
      stats();
      var who = aliveList();
      var voters = aliveList().length;
      stage.innerHTML =
        '<div class="ar-q"><div class="q-top">☀️ نهار اليوم ' + state.night + " — النقاش</div>" +
        '<div class="q-main" style="font-size:18px">مرّر الهاتف ليقول الجميع رأيه، ثم صوّتوا</div>' +
        '<div class="q-note">' + voters + " لاعب حي — اضغط على المتهم الذي يجب إقصاؤه</div></div>" +
        '<div class="ar-opts">' + who.map(function (p) {
          return '<button class="ar-opt" data-v="' + p.i + '" type="button">' + esc(p.name) + "</button>";
        }).join("") + "</div>" +
        logHTML() +
        '<div class="ar-opts one" style="margin-top:10px"><button class="ar-opt" id="mfSkip" type="button">🤷 لا إقصاء اليوم</button></div>';
      stage.querySelectorAll("[data-v]").forEach(function (b) {
        b.onclick = function () { vote(b); };
      });
      stage.querySelector("#mfSkip").onclick = function () { resolveVote(null); };
    }

    function vote(btn) {
      var p = state.players[+btn.dataset.v];
      btn.classList.add("bad");
      resolveVote(p);
    }

    function resolveVote(target) {
      recount();
      if (!target) {
        logAdd("🤷 صوّتت البلدة بعدم الإقصاء");
        return startNight();
      }
      target.alive = false;
      state.rounds++;
      logAdd("⚖️ أُقصي " + target.name + " — " + (target.role === "mafia" ? "كان مافيا! ✅" : "كان " + MAFIA_ROLE[target.role].t));
      // good vote = points, bad vote = nothing
      if (target.role === "mafia") { state.score += 25; A.toast("✅ أصبتم — هو مافيا", "good"); }
      else A.toast("❌ ليس مافيا — " + MAFIA_ROLE[target.role].t, "bad");
      if (checkEnd()) return;
      stage.innerHTML =
        '<div class="ar-result"><div class="r-title">' + esc(target.name) + "</div>" +
        '<div class="r-sub">دوره: ' + MAFIA_ROLE[target.role].ic + " " + MAFIA_ROLE[target.role].t + "</div></div>" +
        logHTML() +
        '<div class="ar-opts one" style="margin-top:12px"><button class="ar-opt" id="mfNextNight" type="button">🌙 ابدأ الليلة التالية</button></div>';
      stage.querySelector("#mfNextNight").onclick = startNight;
    }

    /* ---- END ---- */
    function end(townWon) {
      stats();
      var score = state.score + (townWon ? 60 : 0) + Math.max(0, 4 - state.rounds) * 10;
      var reveal = state.players.map(function (p) {
        return '<div class="lb-row' + (p.role === "mafia" ? " me" : "") + '"><span class="lb-rank">' + (p.alive ? "🟢" : "⚫") + "</span>" +
          '<span class="lb-name">' + MAFIA_ROLE[p.role].ic + " " + MAFIA_ROLE[p.role].t + "</span>" +
          '<span class="lb-score">' + esc(p.name) + "</span></div>";
      }).join("");
      stage.innerHTML =
        '<div class="ar-result ' + (townWon ? "win" : "lose") + '">' +
        '<span class="r-emoji">' + (townWon ? "🏆" : "🕶️") + "</span>" +
        '<div class="r-title">' + (townWon ? "فازت البلدة!" : "فازت المافيا!") + "</div>" +
        '<div class="r-sub">' + (townWon ? "أمسكتم بكل أفراد المافيا" : "أفلتت المافيا وأسيطرت على البلدة") + " · " + state.night + " ليلة</div>" +
        '<div class="ar-reward">+' + score + " XP · +" + Math.round(score / 2) + " 🪙</div></div>" +
        '<div class="sec" style="margin-top:14px"><b>🎭 كشف الأدوار</b><span class="ln"></span></div>' + reveal;
      api && api.done({ game: "mafia", score: score, won: townWon, perfect: townWon && state.rounds === 0, xp: score, coins: Math.round(score / 2), rounds: state.night });
    }

    setup();
  };

  /* ================= VERDICT — الحاكم الجلّاد ================= */
  var CASES = [
    {
      c: "عملاء مشبوه", t: "تقرير: عملاء يبيعون منتجات مقلدة", attr: "قوة الأدلة",
      evidences: [
        { e: "فيديوهان يوثقان عملية بيع مباشرة", w: 3 },
        { e: "شهادة جار (غير موثوقة)", w: 1 },
        { e: "تقرير مفتش رسمي موقّع", w: 2 },
        { e: "شكوى مجهولة المصدر", w: 1 }
      ],
      verdicts: [
        { o: "براءة", r: "لا قوة كافية في الأدلة", w: -1 },
        { o: "استدعاء وتعهد", r: "مناسب عندما تكون الأدلة جزئية", w: 2 },
        { o: "إحالة للمحاكمة", r: "الأقوى عند وجود أدلة موثقة متعددة", w: 3 },
        { o: "حبس 30 يومًا", r: "مبالغ فيه أمام أدلة غير مكتملة", w: -2 }
      ]
    },
    {
      c: "مخالفة سير", t: "سائق تجاوز الإشارة الحمراء وأصاب طفلًا", attr: "قوة الأدلة",
      evidences: [
        { e: "توقف الكاميرا على رقم اللوحة", w: 3 },
        { e: "تقرير طوارئ من المستشفى", w: 2 },
        { e: "الشاهد… صديق للسائق", w: 0 },
        { e: "فيديو من بوابة المدرسة", w: 2 }
      ],
      verdicts: [
        { o: "براءة", r: "الأدلة الموثقة تمنع البراءة", w: -3 },
        { o: "تعهد وسحب رخصة", r: "قرار متوازن مع إصابة طفل", w: 2 },
        { o: "حبس + إحالة للمحاكمة", r: "الأصح حال وجود إصابة", w: 3 },
        { o: "غرامة بسيطة", r: "خفيف جدًا أمام الإصابات", w: -1 }
      ]
    },
    {
      c: "سؤال مال عام", t: "موظف حكومي بسيارة يملكها أقاربه", attr: "قوة الأدلة",
      evidences: [
        { e: "كشف أرصدة رسمي يظهر مبالغ لا تتناسب مع الراتب", w: 3 },
        { e: "صور من مواقع التواصل", w: 1 },
        { e: "تصريح بفتح تحقيق مالي", w: 2 },
        { e: "تسريب غير موثّق", w: 0 }
      ],
      verdicts: [
        { o: "لا إجراء", r: "مخالف لوجود كشف أرصدة", w: -3 },
        { o: "تحقيق مالي رسمي", r: "الإجراء الأمثل عند وجود كشف", w: 3 },
        { o: "تجميد فوري دون تحقيق", r: "متسرع قبل ثبوت الاتهام", w: -1 },
        { o: "إحالة فورية للمحاكمة", r: "سابق لتقرير التحقيق", w: 0 }
      ]
    },
    {
      c: "تنازع الجيران", t: "جار يشتكي من ضجيج جاره كل ليلة", attr: "قوة الأدلة",
      evidences: [
        { e: "سجل قياس صوت لثلاث ليالٍ", w: 3 },
        { e: "شهادة جار آخر", w: 1 },
        { e: "محضر شرطة سابق", w: 2 },
        { e: "رسالة غاضبة فقط", w: 0 }
      ],
      verdicts: [
        { o: "إنذار رسمي + وساطة", r: "الأوفق لوجود قياس صوت", w: 3 },
        { o: "حبس", r: "أشد من اللازم", w: -2 },
        { o: "رفض الشكوى", r: "يخالف سجل القياس", w: -2 },
        { o: "غرامة أولية", r: "مقبول لكن الوساطة أفضل", w: 1 }
      ]
    },
    {
      c: "ملف العلامة", t: "شركة استخدمت اسم علامة مشهورة دون إذن", attr: "قوة الأدلة",
      evidences: [
        { e: "عقد رخصة منتهٍ منذ سنة", w: 3 },
        { e: "إعلان يظهر العلامة", w: 2 },
        { e: "قول مندوب مبيعات", w: 1 },
        { e: "بحث سوق يثبت الشهرة", w: 1 }
      ],
      verdicts: [
        { o: "منع الاستخدام + تعويض", r: "الجزاء المتناسب مع ملف موثق", w: 3 },
        { o: "إغلاق الشركة", r: "عقوبة جماعية مفرطة", w: -3 },
        { o: "تحذير شفهي", r: "خفيف أمام عقد منتهٍ", w: -2 },
        { o: "تجديد الرخصة بأثر رجعي", r: "لا يصحح الضرر", w: -1 }
      ]
    }
  ];

  A.gameVerdict = function (root, api) {
    root.innerHTML = "";
    var order = shuffle(CASES).slice(0, 4);
    var idx = 0, score = 0, perfect = true, state = { bestAnswer: null };

    var head = EL("div", "ar-stat-row"), stage = EL("div");
    root.appendChild(head); root.appendChild(stage);

    function stats() {
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + "</b></span>" +
        '<span class="ar-chip gold">⚖️ القضية <b>' + Math.min(idx + 1, order.length) + "/" + order.length + "</b></span>" +
        '<span class="ar-chip">🏛️ المحكمة العليا</span>';
    }

    function draw() {
      if (idx >= order.length) return end();
      stats();
      var cs = order[idx];
      var best = cs.verdicts.reduce(function (m, v) { return v.w > m.w ? v : m; }, cs.verdicts[0]);
      state.bestAnswer = best;
      stage.innerHTML =
        '<div class="ar-q" style="border-color:#FFC94D55">' +
        '<div class="q-top">🪑 الحاكم الجلّاد — القضية ' + (idx + 1) + "</div>" +
        '<div class="q-main" style="font-size:20px">' + esc(cs.c) + "</div>" +
        '<div class="q-note">' + esc(cs.t) + "</div></div>" +
        '<div class="sec" style="margin:6px 0 8px"><b>📋 الأدلة المقدمة</b><span class="ln"></span><span class="tag">' + esc(cs.attr) + "</span></div>" +
        '<div class="mf-ev">' + cs.evidences.map(function (ev) {
          return '<div class="mf-ev-row"><span class="mf-ev-w">' + "★".repeat(Math.max(0, ev.w)) + '<i>' + (ev.w ? "قوة " + ev.w : "لا وزن") + "</i></span><span>" + esc(ev.e) + "</span></div>";
        }).join("") + "</div>" +
        '<div class="sec" style="margin:14px 0 8px"><b>⚖️ قرار الحكم</b><span class="ln"></span></div>' +
        '<div class="ar-opts one">' + cs.verdicts.map(function (v, i) {
          return '<button class="ar-opt" data-vd="' + i + '" type="button">' + esc(v.o) + "</button>";
        }).join("") + "</div>";
      stage.querySelectorAll("[data-vd]").forEach(function (b) {
        b.onclick = function () { judge(cs, b, cs.verdicts[+b.dataset.vd]); };
      });
    }

    function judge(cs, btn, v) {
      var best = state.bestAnswer || v;
      stage.querySelectorAll("[data-vd]").forEach(function (x) { x.style.pointerEvents = "none"; });
      var ok = v.w >= best.w;
      if (v.w > 0) score += v.w * 10;
      if (!ok) perfect = false;
      btn.classList.add(ok ? "good" : "bad");
      A.toast(ok ? "⚖️ حكم عادل! +" + Math.max(0, v.w * 10) : "🪑 الحاكم غير راضٍ", ok ? "good" : "bad");
      var r = EL("div", "ar-result " + (ok ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">' + (ok ? "⚖️" : "🪑") + "</span>" +
        '<div class="r-title" style="font-size:18px">' + (ok ? "حكم صائب" : "الحكم الصحيح: " + esc(best.o)) + "</div>" +
        '<div class="r-sub">' + esc(best.r) + "</div>";
      stage.appendChild(r);
      stats();
      var nx = EL("div", "ar-actions");
      nx.innerHTML = '<button class="btn" id="mfNextCase" type="button">القضية التالية ←</button>';
      stage.appendChild(nx);
      stage.querySelector("#mfNextCase").onclick = function () { idx++; draw(); };
    }

    function end() {
      stage.innerHTML =
        '<div class="ar-result ' + (score >= 80 ? "win" : "lose") + '">' +
        '<span class="r-emoji">🏛️</span>' +
        '<div class="r-title">' + score + " نقطة</div>" +
        '<div class="r-sub">' + (perfect ? "حكم عادل في كل قضية — جدير بالجلّاد!" : "جيد — الأحكام تحتاج دقة أكبر") + "</div>" +
        '<div class="ar-reward">+' + score + " XP · +" + Math.round(score / 2) + " 🪙</div></div>";
      stats();
      api && api.done({ game: "verdict", score: score, won: score >= 80, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: order.length });
    }

    draw();
  };
})();
