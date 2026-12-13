/* ============================================================
   ARENA-GAMES.JS — ladder, duel, survive, blitz, odds
   Uses window.ARENA (data.js schema)
   ============================================================ */
(function () {
  "use strict";
  var A = window.ARENA; if (!A) return;
  var pick = A.pick, shuffle = A.shuffle, rnd = A.rnd, EL = A.EL, esc = A.esc, posAr = A.posAr;
  var POOL = A.pool, POOL_POS = A.poolPos, CLUBS = A.CLUBS, CLUBMAP = A.CLUBMAP;

  /* 1) LADDER */
  A.gameLadder = function (root, api) {
    var lives = 3, score = 0, round = 0, wrong = 0, perfect = true;
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), bar = EL("div", "ar-bar", "<i></i>"), q = EL("div", "ar-q"), opts = EL("div", "ar-opts");
    root.appendChild(head); root.appendChild(bar); root.appendChild(q); root.appendChild(opts);
    var bigClubs = CLUBS.filter(function (c) { return c.n >= 3; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 80);
    function setup() {
      var club = pick(bigClubs);
      var members = CLUBMAP[club.name];
      var answer = pick(members);
      var decoys = [];
      var others = shuffle(POOL.filter(function (p) { return p.clubs.indexOf(club.name) < 0; }));
      for (var i = 0; i < others.length && decoys.length < 3; i++) {
        if (others[i].name !== answer.name && decoys.indexOf(others[i].name) < 0) decoys.push(others[i].name);
      }
      round++;
      q.innerHTML = '<div class="q-top">الجولة ' + round + '</div><div class="q-main">من لعب لـ <span class="hl">' + esc(club.name) + '</span>؟</div><div class="q-note">اختر اسمًا صحيحًا</div>';
      renderStats();
      opts.innerHTML = "";
      shuffle(decoys.concat([answer.name])).forEach(function (nm) {
        var b = EL("button", "ar-opt", esc(nm));
        b.onclick = function () {
          opts.querySelectorAll(".ar-opt").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (nm === answer.name) { b.classList.add("good"); score += 25; A.toast("✅ +25", "good"); setTimeout(setup, 520); }
          else { b.classList.add("bad"); lives--; wrong++; perfect = false; renderStats(); A.toast("❌ " + (lives > 0 ? lives + " محاولات" : "انتهت"), "bad"); if (lives <= 0) return end(false); setTimeout(setup, 650); }
        };
        opts.appendChild(b);
      });
    }
    function renderStats() {
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip gold">❤️ <b>' + lives + '</b></span><span class="ar-chip">الجولة <b>' + round + '</b></span>';
      bar.querySelector("i").style.width = Math.min(100, (score / 300) * 100) + "%";
    }
    function end(won) {
      opts.innerHTML = "";
      var r = EL("div", "ar-result " + (won ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">' + (won ? "📈" : "💀") + '</span><div class="r-title">' + (won ? "أكملت السلّم!" : "سقطت") + '</div><div class="r-sub">' + round + ' جولة · ' + score + ' نقطة</div>';
      root.appendChild(r);
      A.setBest("arena_ladder", score);
      api && api.done({ game: "ladder", score: score, won: won, perfect: perfect && wrong === 0, xp: score, coins: Math.round(score / 2), rounds: round });
    }
    setup();
  };

  /* 2) DUEL */
  A.gameDuel = function (root, api) {
    var score = 0, streak = 0, round = 0, perfect = true, maxRounds = 10;
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), stage = EL("div");
    root.appendChild(head); root.appendChild(stage);
    function step() {
      if (round >= maxRounds) return end();
      round++;
      var a = pick(POOL), b = pick(POOL), guard = 0;
      while ((a === b || a.clubs.length === b.clubs.length) && guard++ < 80) b = pick(POOL);
      if (a.clubs.length === b.clubs.length) return step();
      var win = a.clubs.length > b.clubs.length ? a : b;
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip gold">🔥 <b>' + streak + '</b></span><span class="ar-chip">الجولة <b>' + round + '/' + maxRounds + '</b></span>';
      stage.innerHTML = '<div class="ar-q"><div class="q-top">من لعب لأندية أكثر؟</div></div><div class="ar-vs">' +
        '<div class="ar-side" data-a><div class="nm">' + esc(a.name) + '</div><div class="sub2">' + esc(posAr(a.pos)) + '</div><div class="sub2" style="margin-top:6px">' + esc(a.country) + '</div></div>' +
        '<div class="ar-vs-mid">VS</div>' +
        '<div class="ar-side" data-b><div class="nm">' + esc(b.name) + '</div><div class="sub2">' + esc(posAr(b.pos)) + '</div><div class="sub2" style="margin-top:6px">' + esc(b.country) + '</div></div></div>';
      stage.querySelectorAll(".ar-side").forEach(function (el) {
        el.onclick = function () {
          var chosen = el.hasAttribute("data-a") ? a : b;
          stage.querySelectorAll(".ar-side").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (chosen === win) { el.style.borderColor = "var(--ac)"; score += 12 + streak * 2; streak++; A.toast("✅ +" + (12 + (streak - 1) * 2), "good"); }
          else { el.style.borderColor = "var(--rd)"; streak = 0; perfect = false; A.toast("❌ " + win.name + " (" + win.clubs.length + " نادٍ)", "bad"); }
          setTimeout(step, 800);
        };
      });
    }
    function end() {
      stage.innerHTML = "";
      var r = EL("div", "ar-result " + (perfect ? "win" : ""));
      r.innerHTML = '<span class="r-emoji">' + (perfect ? "🏆" : "⚔️") + '</span><div class="r-title">' + score + ' نقطة</div><div class="r-sub">' + (perfect ? "أداء مثالي!" : round + " مبارزات") + '</div>';
      root.appendChild(r);
      A.setBest("arena_duel", score);
      api && api.done({ game: "duel", score: score, won: perfect || score > 70, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: round });
    }
    step();
  };

  /* 3) SURVIVE */
  A.gameSurvive = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), q = EL("div", "ar-q"), opts = EL("div", "ar-opts");
    root.appendChild(head); root.appendChild(q); root.appendChild(opts);
    var score = 0, qi = 0, lives = 3, perfect = true;
    var withCountry = POOL.filter(function (p) { return p.country; });
    var countries = A.COUNTRIES.filter(function (c) { return c.n >= 2; });
    function step() {
      if (qi >= 20) return end(true);
      qi++;
      var ans = pick(withCountry);
      var correct = ans.country;
      var wrong = shuffle(countries.map(function (c) { return c.name; }).filter(function (c) { return c !== correct; })).slice(0, 3);
      if (wrong.length < 3) return step();
      head.innerHTML = '<span class="ar-chip danger">❤️ <b>' + lives + '</b></span><span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip">سؤال <b>' + qi + '</b></span>';
      q.innerHTML = '<div class="q-top">سؤال ' + qi + '</div><div class="q-main">' + esc(ans.name) + '<br><span style="font-size:15px;color:var(--mu)">' + esc(ans.clubs[0] || "") + ' — لأي منتخب يلعب؟</span></div>';
      opts.innerHTML = "";
      shuffle(wrong.concat([correct])).forEach(function (c) {
        var b = EL("button", "ar-opt", esc(c));
        b.onclick = function () {
          opts.querySelectorAll(".ar-opt").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (c === correct) { b.classList.add("good"); score += 10 + qi; A.toast("✅ +" + (10 + qi), "good"); if (qi % 4 === 0) { lives++; A.toast("🎉 حياة إضافية", "good"); } setTimeout(step, 420); }
          else { b.classList.add("bad"); lives--; perfect = false; A.toast("❌ الصحيح: " + correct, "bad"); if (lives <= 0) return setTimeout(function () { end(false); }, 500); setTimeout(step, 620); }
        };
        opts.appendChild(b);
      });
    }
    function end(won) {
      opts.innerHTML = "";
      var r = EL("div", "ar-result " + (won ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">' + (won ? "💀" : "😵") + '</span><div class="r-title">' + (won ? "نجوت حتى النهاية!" : "انتهت — " + qi + " سؤال") + '</div><div class="r-sub">' + score + ' نقطة</div>';
      root.appendChild(r);
      A.setBest("arena_survive", score);
      api && api.done({ game: "survive", score: score, won: won, perfect: won && perfect, xp: score, coins: Math.round(score / 2), rounds: qi });
    }
    step();
  };

  /* 4) BLITZ */
  A.gameBlitz = function (root, api) {
    root.innerHTML = "";
    var timerEl = EL("div", "ar-timer"), head = EL("div", "ar-stat-row"), q = EL("div", "ar-q"), opts = EL("div", "ar-opts");
    root.appendChild(timerEl); root.appendChild(head); root.appendChild(q); root.appendChild(opts);
    var score = 0, qcount = 0, perfect = true, seconds = 60, over = false;
    var bar = EL("i"); bar.style.width = "100%"; var tb = EL("span", "tb"); tb.appendChild(bar);
    var tn = EL("span", "tnum", String(seconds)); timerEl.appendChild(tn); timerEl.appendChild(tb);
    var left = seconds;
    (function tick() {
      if (over) return;
      left -= 0.1;
      bar.style.width = Math.max(0, (left / seconds) * 100) + "%";
      timerEl.classList.toggle("warn", left <= 10);
      tn.textContent = Math.max(0, Math.ceil(left));
      if (left <= 0) { over = true; end(); return; }
      setTimeout(tick, 100);
    })();
    function step() {
      if (over) return;
      qcount++;
      var ans = pick(POOL_POS);
      var wrong = shuffle(Array.from(new Set(POOL_POS.filter(function (p) { return p.pos !== ans.pos; }).map(function (p) { return posAr(p.pos); })))).slice(0, 3);
      if (wrong.length < 3) return step();
      q.innerHTML = '<div class="q-top">سؤال ' + qcount + '</div><div class="q-main">' + esc(ans.name) + '<br><span style="font-size:14px;color:var(--mu)">' + esc(ans.clubs[0] || ans.country || "") + '</span></div>';
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span>';
      opts.innerHTML = "";
      shuffle(wrong.concat([posAr(ans.pos)])).forEach(function (o) {
        var b = EL("button", "ar-opt", esc(o));
        b.onclick = function () {
          if (o === posAr(ans.pos)) { b.classList.add("good"); score += 10; A.toast("+10", "good"); setTimeout(step, 150); }
          else { b.classList.add("bad"); perfect = false; score = Math.max(0, score - 5); A.toast("−5", "bad"); setTimeout(step, 200); }
        };
        opts.appendChild(b);
      });
    }
    function end() {
      over = true; opts.innerHTML = ""; q.innerHTML = "";
      var r = EL("div", "ar-result " + (score >= 100 ? "win" : ""));
      r.innerHTML = '<span class="r-emoji">⚡</span><div class="r-title">' + score + ' نقطة!</div><div class="r-sub">' + qcount + ' إجابة في 60 ثانية</div>';
      root.appendChild(r);
      A.setBest("arena_blitz", score);
      api && api.done({ game: "blitz", score: score, won: score >= 80, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: qcount });
    }
    step();
  };

  /* 5) ODDS */
  A.gameOdds = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), q = EL("div", "ar-q"), opts = EL("div", "ar-opts one");
    root.appendChild(head); root.appendChild(q); root.appendChild(opts);
    var score = 0, round = 0, perfect = true, maxRounds = 8;
    var pool = CLUBS.filter(function (c) { return c.n >= 1; });
    function step() {
      if (round >= maxRounds) return end();
      round++;
      var a = pick(pool), b = pick(pool), guard = 0;
      while ((a.name === b.name || a.n === b.n) && guard++ < 60) b = pick(pool);
      if (a.n === b.n) return step();
      var win = a.n > b.n ? a.name : b.name;
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip">الجولة <b>' + round + '/' + maxRounds + '</b></span>';
      q.innerHTML = '<div class="q-top">أي نادٍ لعب له لاعبون أكثر؟</div><div class="q-main" style="font-size:14px;color:var(--mu)">من قاعدة اللاعبين</div>';
      opts.innerHTML = "";
      shuffle([a.name, b.name]).forEach(function (nm) {
        var btn = EL("button", "ar-opt", esc(nm));
        btn.onclick = function () {
          opts.querySelectorAll(".ar-opt").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (nm === win) { btn.classList.add("good"); score += 15; A.toast("✅ صحيح", "good"); }
          else { btn.classList.add("bad"); perfect = false; A.toast("❌ " + win + " هو الأكثر", "bad"); }
          setTimeout(step, 780);
        };
        opts.appendChild(btn);
      });
    }
    function end() {
      opts.innerHTML = "";
      var r = EL("div", "ar-result " + (score >= 90 ? "win" : ""));
      r.innerHTML = '<span class="r-emoji">🎲</span><div class="r-title">' + score + ' / ' + (maxRounds * 15) + '</div><div class="r-sub">' + (perfect ? "دقة مطلقة!" : "أحسنت") + '</div>';
      root.appendChild(r);
      A.setBest("arena_odds", score);
      api && api.done({ game: "odds", score: score, won: score >= 90, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: maxRounds });
    }
    step();
  };
})();
