/* ============================================================
   ARENA-GAMES3.JS — party: sabaho, taboo, who, mbappe, penalty,
                     lineup, quiz
   ============================================================ */
(function () {
  "use strict";
  var A = window.ARENA; if (!A) return;
  var pick = A.pick, shuffle = A.shuffle, rnd = A.rnd, EL = A.EL, esc = A.esc, posAr = A.posAr;
  var POOL = A.pool, POOL_POS = A.poolPos;

  function playerPool() {
    // prefer players with at least 2 clubs for richer hints
    var rich = POOL.filter(function (p) { return p.clubs.length >= 2; });
    return rich.length > 10 ? rich : POOL;
  }
  function nameList(players) { return Array.from(new Set(players.map(function (p) { return p.name; }))); }

  /* SABAHO — describe without forbidden words */
  A.gameSabaho = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), q = EL("div", "ar-q"), opts = EL("div", "ar-opts one");
    root.appendChild(head); root.appendChild(q); root.appendChild(opts);
    var rounds = 0, score = 0, maxRounds = 6;
    var WORDS = [
      { w: "الكرة الذهبية", ban: ["ميسي", "رونالدو", "جائزة"] },
      { w: "ديربي", ban: ["ريال", "برشلونة", "مباراة"] },
      { w: "هدف عالمي", ban: ["شبكة", "ركلة", "تسديد"] },
      { w: "الحارس", ban: ["قفازات", "مرمى", "يد"] },
      { w: "مونديال", ban: ["كأس", "منتخب", "أرجنتين"] },
      { w: "ركلة جزاء", ban: ["حكم", "شبكة", "مرمى"] },
      { w: "بطاقة حمراء", ban: ["طرد", "حكم", "إنذار"] },
      { w: "كرة القدم", ban: ["ملعب", "لاعبون", "حكم"] }
    ];
    function step() {
      if (rounds >= maxRounds) return end();
      var W = pick(WORDS); rounds++;
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip">الجولة <b>' + rounds + '/' + maxRounds + '</b></span>';
      q.innerHTML = '<div class="q-top">اشرح الكلمة لشريكك — بدون هذه الكلمات</div>' +
        '<div class="ar-word-card primary"><div class="lbl">الكلمة</div><div class="w">' + esc(W.w) + '</div></div>' +
        '<div class="ar-forbid">' + W.ban.map(function (b) { return '<span>' + esc(b) + '</span>'; }).join("") + '</div>';
      opts.innerHTML = "";
      var ok = EL("button", "ar-opt", "✅ خمّنها!");
      var no = EL("button", "ar-opt", "⏭️ تخطّي");
      ok.onclick = function () { score += 15; A.toast("🎙️ +15", "good"); setTimeout(step, 380); };
      no.onclick = function () { A.toast("تخطيت", "bad"); setTimeout(step, 380); };
      opts.appendChild(ok); opts.appendChild(no);
    }
    function end() {
      opts.innerHTML = "";
      var r = EL("div", "ar-result win");
      r.innerHTML = '<span class="r-emoji">🎙️</span><div class="r-title">' + score + ' نقطة</div><div class="r-sub">صباحو تحدي — ' + rounds + ' جولات</div>';
      root.appendChild(r);
      A.setBest("arena_sabaho", score);
      api && api.done({ game: "sabaho", score: score, won: score >= 60, perfect: false, xp: score, coins: Math.round(score / 2), rounds: rounds });
    }
    step();
  };

  /* TABOO */
  A.gameTaboo = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), q = EL("div", "ar-q"), opts = EL("div", "ar-opts one");
    root.appendChild(head); root.appendChild(q); root.appendChild(opts);
    var rounds = 0, score = 0, maxRounds = 6;
    function step() {
      if (rounds >= maxRounds) return end();
      rounds++;
      var p = pick(playerPool());
      var banned = shuffle(p.clubs.concat([posAr(p.pos), p.country]).filter(Boolean)).slice(0, 3);
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip">الجولة <b>' + rounds + '/' + maxRounds + '</b></span>';
      q.innerHTML = '<div class="q-top">صف اللاعب بدون كلمات ممنوعة</div>' +
        '<div class="ar-word-card primary"><div class="lbl">اللاعب</div><div class="w">' + esc(p.name) + '</div></div>' +
        '<div class="ar-forbid">' + banned.map(function (b) { return '<span>' + esc(b) + '</span>'; }).join("") + '</div>';
      opts.innerHTML = "";
      var ok = EL("button", "ar-opt", "✅ خمّنه شريكك");
      var no = EL("button", "ar-opt", "⏭️ تخطّي");
      ok.onclick = function () { score += 18; A.toast("🚫 +18", "good"); setTimeout(step, 380); };
      no.onclick = function () { A.toast("تخطيت", "bad"); setTimeout(step, 380); };
      opts.appendChild(ok); opts.appendChild(no);
    }
    function end() {
      opts.innerHTML = "";
      var r = EL("div", "ar-result win");
      r.innerHTML = '<span class="r-emoji">🚫</span><div class="r-title">' + score + ' نقطة</div>';
      root.appendChild(r);
      A.setBest("arena_taboo", score);
      api && api.done({ game: "taboo", score: score, won: score >= 60, perfect: false, xp: score, coins: Math.round(score / 2), rounds: rounds });
    }
    step();
  };

  /* WHO */
  A.gameWho = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), q = EL("div", "ar-q"), opts = EL("div", "ar-opts");
    root.appendChild(head); root.appendChild(q); root.appendChild(opts);
    var score = 0, round = 0, perfect = true, lives = 3, all = nameList(playerPool());
    function step() {
      var ans = pick(playerPool());
      var decoys = shuffle(all.filter(function (n) { return n !== ans.name; })).slice(0, 3);
      round++;
      q.innerHTML = '<div class="q-top">من هو؟ — الجولة ' + round + '</div>' +
        '<div class="q-main" style="font-size:18px">' + esc(ans.clubs[0] || "لاعب") + '<br><span style="font-size:15px;color:var(--mu)">' + esc(ans.country) + ' · ' + esc(posAr(ans.pos)) + '</span></div>';
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip danger">❤️ <b>' + lives + '</b></span>';
      opts.innerHTML = "";
      shuffle(decoys.concat([ans.name])).forEach(function (nm) {
        var b = EL("button", "ar-opt", esc(nm));
        b.onclick = function () {
          opts.querySelectorAll(".ar-opt").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (nm === ans.name) { b.classList.add("good"); score += 20; A.toast("✅ +20", "good"); }
          else { b.classList.add("bad"); lives--; perfect = false; A.toast("❌ الصحيح: " + ans.name, "bad"); }
          if (lives <= 0) return setTimeout(function () { end(false); }, 700);
          if (round >= 8) return setTimeout(function () { end(true); }, 700);
          setTimeout(step, 800);
        };
        opts.appendChild(b);
      });
    }
    function end(won) {
      opts.innerHTML = "";
      var r = EL("div", "ar-result " + (won ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">' + (won ? "🕵️" : "❌") + '</span><div class="r-title">' + score + ' نقطة</div><div class="r-sub">' + round + ' جولات</div>';
      root.appendChild(r);
      A.setBest("arena_who", score);
      api && api.done({ game: "who", score: score, won: won, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: round });
    }
    step();
  };

  /* MBAPPE — reflex tap */
  A.gameMbappe = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), stage = EL("div", "ar-q"), grid = EL("div", "ar-marbles");
    root.appendChild(head); root.appendChild(stage); root.appendChild(grid);
    var score = 0, round = 0, maxRounds = 10, perfect = true, timeoutId = null;
    var faces = ["🐢", "⚽", "🥅", "👟", "🏆", "🧤", "🥇", "🎽", "🚀", "🔥", "⚡", "💫"];
    function step() {
      if (round >= maxRounds) return end();
      round++;
      var target = pick(faces);
      var arr = [];
      for (var i = 0; i < 7; i++) arr.push(pick(faces.filter(function (f) { return f !== target; })));
      arr.push(target); arr = shuffle(arr);
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip">الجولة <b>' + round + '/' + maxRounds + '</b></span>';
      stage.innerHTML = '<div class="q-top">مبابي جيمز — اضغط الرمز الصحيح!</div><div class="q-main" style="font-size:44px">' + target + '</div>';
      grid.innerHTML = "";
      arr.forEach(function (ic) {
        var t = EL("div", "ar-marble", '<span>' + ic + '</span>');
        t.onclick = function () {
          clearTimeout(timeoutId);
          grid.querySelectorAll(".ar-marble").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (ic === target) { t.classList.add("picked"); score += 15; A.toast("⚡ +15", "good"); }
          else { t.classList.add("dead"); perfect = false; A.toast("❌ ضغطة خاطئة", "bad"); }
          setTimeout(step, 420);
        };
        grid.appendChild(t);
      });
      timeoutId = setTimeout(function () { perfect = false; A.toast("⏰ انتهى الوقت", "bad"); setTimeout(step, 280); }, 1700);
    }
    function end() {
      clearTimeout(timeoutId);
      grid.innerHTML = ""; stage.innerHTML = "";
      var r = EL("div", "ar-result " + (perfect ? "win" : ""));
      r.innerHTML = '<span class="r-emoji">🐢</span><div class="r-title">' + score + ' نقطة</div><div class="r-sub">' + (perfect ? "ردود فعل مبابي!" : "أحسنت") + '</div>';
      root.appendChild(r);
      A.setBest("arena_mbappe", score);
      api && api.done({ game: "mbappe", score: score, won: perfect || score >= 100, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: maxRounds });
    }
    step();
  };

  /* PENALTY */
  A.gamePenalty = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), goal = EL("div", "ar-q"), zone = EL("div", "ar-opts");
    root.appendChild(head); root.appendChild(goal); root.appendChild(zone);
    var shots = 0, goals = 0, perfect = true;
    var ZONES = ["↖️ أعلى يسار", "⬆️ أعلى وسط", "↗️ أعلى يمين", "↙️ أسفل يسار", "⬇️ أسفل وسط", "↘️ أسفل يمين"];
    function step() {
      if (shots >= 6) return end();
      shots++;
      head.innerHTML = '<span class="ar-chip hot">⚽ أهداف <b>' + goals + '</b></span><span class="ar-chip">الضربة <b>' + shots + '/6</b></span>';
      goal.innerHTML = '<div class="q-top">ضربة الجزاء</div><div class="q-main" style="font-size:46px">🥅</div><div class="q-note">اختر الاتجاه — الحارس يتحرك عشوائيًا</div>';
      zone.innerHTML = "";
      ZONES.forEach(function (z) {
        var b = EL("button", "ar-opt", z);
        b.onclick = function () {
          zone.querySelectorAll(".ar-opt").forEach(function (x) { x.style.pointerEvents = "none"; });
          var saveZone = rnd(ZONES.length);
          var myZone = ZONES.indexOf(z);
          var scored = saveZone !== myZone || Math.random() < 0.35;
          if (scored) { b.classList.add("good"); goals++; A.toast("⚽ هدف!", "good"); }
          else { b.classList.add("bad"); perfect = false; A.toast("🧤 تصدّى الحارس", "bad"); }
          setTimeout(step, 780);
        };
        zone.appendChild(b);
      });
    }
    function end() {
      zone.innerHTML = "";
      var score = goals * 20;
      var r = EL("div", "ar-result " + (goals >= 4 ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">' + (goals >= 4 ? "🥅" : "😞") + '</span><div class="r-title">' + goals + ' / 6 أهداف</div>';
      root.appendChild(r);
      A.setBest("arena_penalty", goals);
      api && api.done({ game: "penalty", score: score, won: goals >= 4, perfect: goals === 6, xp: score, coins: Math.round(score / 2), rounds: 6 });
    }
    step();
  };

  /* LINEUP — group of position */
  A.gameLineup = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), q = EL("div", "ar-q"), opts = EL("div", "ar-opts");
    root.appendChild(head); root.appendChild(q); root.appendChild(opts);
    var score = 0, round = 0, lives = 3, perfect = true;
    var GROUPS = ["حارس", "مدافع", "وسط", "مهاجم"];
    function step() {
      var p = pick(POOL_POS);
      if (!p.group) return step();
      round++;
      q.innerHTML = '<div class="q-top">خمّن التشكيلة — الجولة ' + round + '</div><div class="q-main">' + esc(p.name) + '<br><span style="font-size:15px;color:var(--mu)">' + esc(p.clubs[0] || "") + '</span></div><div class="q-note">ما مركزه العام؟</div>';
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip danger">❤️ <b>' + lives + '</b></span>';
      opts.innerHTML = "";
      shuffle(GROUPS).forEach(function (g) {
        var b = EL("button", "ar-opt", esc(g));
        b.onclick = function () {
          opts.querySelectorAll(".ar-opt").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (g === p.group) { b.classList.add("good"); score += 15; A.toast("✅ +15", "good"); }
          else { b.classList.add("bad"); lives--; perfect = false; A.toast("❌ هو " + p.group + " (" + posAr(p.pos) + ")", "bad"); }
          if (lives <= 0) return setTimeout(function () { end(false); }, 750);
          if (round >= 10) return setTimeout(function () { end(true); }, 750);
          setTimeout(step, 750);
        };
        opts.appendChild(b);
      });
    }
    function end(won) {
      opts.innerHTML = "";
      var r = EL("div", "ar-result " + (won ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">🧩</span><div class="r-title">' + score + ' نقطة</div><div class="r-sub">' + round + ' جولات</div>';
      root.appendChild(r);
      A.setBest("arena_lineup", score);
      api && api.done({ game: "lineup", score: score, won: won, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: round });
    }
    step();
  };

  /* QUIZ */
  A.gameQuiz = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), q = EL("div", "ar-q"), opts = EL("div", "ar-opts");
    root.appendChild(head); root.appendChild(q); root.appendChild(opts);
    var score = 0, round = 0, lives = 3, perfect = true, maxRounds = 12;
    var clubPool = A.CLUBS.filter(function (c) { return c.n >= 1; });
    function build() {
      var type = rnd(3);
      if (type === 0) {
        var p = pick(POOL.filter(function (p) { return p.country; }));
        var others = shuffle(A.COUNTRIES.map(function (c) { return c.name; }).filter(function (c) { return c !== p.country; })).slice(0, 3);
        if (others.length < 3) return build();
        return { q: "لأي منتخب يلعب " + p.name + "؟", correct: p.country, opts: shuffle(others.concat([p.country])), note: posAr(p.pos) };
      } else if (type === 1) {
        var a = pick(clubPool), b = pick(clubPool);
        if (a.name === b.name || a.n === b.n) return build();
        return { q: "أي نادٍ لعب له لاعبون أكثر؟", correct: a.n > b.n ? a.name : b.name, opts: shuffle([a.name, b.name]), note: "إحصائية تاريخية" };
      } else {
        var p2 = pick(POOL_POS);
        var wrong = shuffle(Array.from(new Set(POOL_POS.filter(function (x) { return x.pos !== p2.pos; }).map(function (x) { return posAr(x.pos); })))).slice(0, 3);
        if (wrong.length < 3) return build();
        return { q: "ما مركز " + p2.name + "؟", correct: posAr(p2.pos), opts: shuffle(wrong.concat([posAr(p2.pos)])), note: p2.clubs[0] || "" };
      }
    }
    function step() {
      if (round >= maxRounds) return end(true);
      round++;
      var Q = build();
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip danger">❤️ <b>' + lives + '</b></span><span class="ar-chip">سؤال <b>' + round + '</b></span>';
      q.innerHTML = '<div class="q-top">كتاب الصدارة — سؤال ' + round + '</div><div class="q-main" style="font-size:19px">' + esc(Q.q) + '</div>' + (Q.note ? '<div class="q-note">' + esc(Q.note) + '</div>' : '');
      opts.innerHTML = "";
      Q.opts.forEach(function (o) {
        var b = EL("button", "ar-opt", esc(o));
        b.onclick = function () {
          opts.querySelectorAll(".ar-opt").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (o === Q.correct) { b.classList.add("good"); score += 15 + round * 2; A.toast("✅ +" + (15 + round * 2), "good"); }
          else { b.classList.add("bad"); lives--; perfect = false; A.toast("❌ الصحيح: " + Q.correct, "bad"); }
          if (lives <= 0) return setTimeout(function () { end(false); }, 800);
          setTimeout(step, 800);
        };
        opts.appendChild(b);
      });
    }
    function end(won) {
      opts.innerHTML = "";
      var r = EL("div", "ar-result " + (won ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">📚</span><div class="r-title">' + score + ' نقطة</div><div class="r-sub">' + round + ' أسئلة</div>';
      root.appendChild(r);
      A.setBest("arena_quiz", score);
      api && api.done({ game: "quiz", score: score, won: won, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: round });
    }
    step();
  };
})();
