/* ============================================================
   ARENA-GAMES2.JS — squid-style: joker, marbles, tug, code
   ============================================================ */
(function () {
  "use strict";
  var A = window.ARENA; if (!A) return;
  var pick = A.pick, shuffle = A.shuffle, rnd = A.rnd, EL = A.EL, esc = A.esc, posAr = A.posAr;
  var POOL = A.pool, POOL_POS = A.poolPos;

  /* JOKER — red light / green light */
  A.gameJoker = function (root, api) {
    root.innerHTML = "";
    var stageEl = EL("div", "squid-stage");
    var sky = EL("div", "squid-sky green", '<span class="sun"></span><span class="doll">🧸</span>');
    var state = EL("div", "squid-state green", "🟢 أخضر — تقدّم");
    var pad = EL("div", "squid-pad");
    stageEl.appendChild(sky); stageEl.appendChild(state); stageEl.appendChild(pad);
    var head = EL("div", "ar-stat-row");
    root.appendChild(head); root.appendChild(stageEl);

    var alive = true, green = true, score = 0, steps = 0, timers = [];
    function renderStats() {
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip gold">👣 خطوات <b>' + steps + '</b></span><span class="ar-chip">الهدف <b>12</b></span>';
    }
    function setGreen(g) {
      if (!alive) return;
      green = g;
      state.className = "squid-state " + (g ? "green" : "red");
      state.textContent = g ? "🟢 أخضر — اضغط تقدّم!" : "🔴 أحمر — توقف! لا تضغط";
      sky.className = "squid-sky " + (g ? "green" : "red");
      pad.innerHTML = "";
      var b = EL("button", g ? "" : "stop", g ? "⏩ تقدّم خطوة" : "⛔ لا تضغط");
      b.onclick = function () {
        if (!alive) return;
        if (g) { score += 12; steps++; renderStats(); if (steps >= 12) return win(); }
        else { A.toast("💀 تحركت في الأحمر!", "bad"); alive = false; end(false); }
      };
      pad.appendChild(b);
    }
    function loop() {
      if (!alive) return;
      var g = Math.random() < 0.6;
      setGreen(g);
      var dur = g ? (900 + rnd(1200)) : (750 + rnd(1000));
      timers.push(setTimeout(loop, dur));
    }
    function cleanup() { alive = false; timers.forEach(clearTimeout); }
    function win() { cleanup(); end(true); }
    function end(won) {
      cleanup();
      pad.innerHTML = "";
      var r = EL("div", "ar-result " + (won ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">' + (won ? "🏆" : "💀") + '</span><div class="r-title">' + (won ? "نجوت من لعبة الحبار!" : "تم إقصاؤك") + '</div><div class="r-sub">' + steps + ' خطوة · ' + score + ' نقطة</div>';
      root.appendChild(r);
      A.setBest("arena_joker", score);
      api && api.done({ game: "joker", score: score, won: won, perfect: won, xp: score, coins: Math.round(score / 2), rounds: steps, daredevil: won });
    }
    renderStats();
    setGreen(true);
    loop();
    // safety: quit when leaving
    root.__cleanup = cleanup;
  };

  /* MARBLES — pink roulette */
  A.gameMarbles = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), q = EL("div", "ar-q"), grid = EL("div", "ar-marbles");
    root.appendChild(head); root.appendChild(q); root.appendChild(grid);
    var round = 0, score = 0, lives = 2, perfect = true;
    var names = POOL.map(function (p) { return p.name; });
    var emo = ["😀", "😎", "😱", "😴", "🤔", "😡", "🤩", "🥺", "😬", "😈", "🤠", "🙃", "😺", "🦊"];
    function step() {
      round++;
      var six = shuffle(uniqNames()).slice(0, 6);
      var safeSet = shuffle(six.slice()).slice(0, 3);
      var target = pick(safeSet);
      q.innerHTML = '<div class="q-top">الروليت الوردي — الجولة ' + round + '</div><div class="q-main">' + esc(target) + '</div><div class="q-note">اختر اللاعب الذي يبقى</div>';
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip danger">❤️ <b>' + lives + '</b></span><span class="ar-chip">الجولة <b>' + round + '</b></span>';
      grid.innerHTML = "";
      six.forEach(function (nm, i) {
        var safe = safeSet.indexOf(nm) >= 0;
        var m = EL("div", "ar-marble", '<span>' + emo[i % emo.length] + '</span><span class="mv">' + esc(nm) + '</span>');
        m.onclick = function () {
          grid.querySelectorAll(".ar-marble").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (safe) {
            m.classList.add("picked"); score += 20; A.toast("🔮 " + nm + " نجا! +20", "good");
            if (round >= 5) return setTimeout(function () { end(true); }, 650);
            setTimeout(step, 750);
          } else {
            m.classList.add("dead"); lives--; perfect = false; A.toast("💥 " + nm + " أُقصي", "bad");
            if (lives <= 0) return setTimeout(function () { end(false); }, 650);
            setTimeout(step, 850);
          }
        };
        grid.appendChild(m);
      });
    }
    function uniqNames() { return Array.from(new Set(names)); }
    function end(won) {
      grid.innerHTML = "";
      var r = EL("div", "ar-result " + (won ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">' + (won ? "🔮" : "💥") + '</span><div class="r-title">' + (won ? "نجوت من الروليت!" : "انتهت اللعبة") + '</div><div class="r-sub">' + score + ' نقطة</div>';
      root.appendChild(r);
      A.setBest("arena_marbles", score);
      api && api.done({ game: "marbles", score: score, won: won, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: round, lucky: won });
    }
    step();
  };

  /* TUG OF WAR */
  A.gameTug = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), rope = EL("div", "ar-bar", "<i></i>"), q = EL("div", "ar-q"), opts = EL("div", "ar-opts");
    root.appendChild(head); root.appendChild(rope); root.appendChild(q); root.appendChild(opts);
    var you = 0, foe = 0, round = 0, perfect = true;
    function render() {
      head.innerHTML = '<span class="ar-chip hot">🟢 أنت <b>' + you + '</b></span><span class="ar-chip danger">🔴 الخصم <b>' + foe + '</b></span>';
      rope.querySelector("i").style.width = Math.min(100, Math.max(0, 50 + (you - foe) * 10)) + "%";
    }
    function step() {
      round++;
      var ans = pick(POOL_POS);
      var wrong = shuffle(Array.from(new Set(POOL_POS.filter(function (p) { return p.pos !== ans.pos; }).map(function (p) { return posAr(p.pos); })))).slice(0, 3);
      if (wrong.length < 3) return step();
      q.innerHTML = '<div class="q-top">الجولة ' + round + '</div><div class="q-main">' + esc(ans.name) + '<br><span style="font-size:15px;color:var(--mu)">' + esc(ans.clubs[0] || "") + '</span></div>';
      opts.innerHTML = "";
      shuffle(wrong.concat([posAr(ans.pos)])).forEach(function (o) {
        var b = EL("button", "ar-opt", esc(o));
        b.onclick = function () {
          opts.querySelectorAll(".ar-opt").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (o === posAr(ans.pos)) { b.classList.add("good"); you++; A.toast("💪 سحبت لصالحك", "good"); }
          else { b.classList.add("bad"); foe++; perfect = false; A.toast("😬 سحب الخصم", "bad"); }
          render();
          if (you >= 7) return setTimeout(function () { end(true); }, 600);
          if (foe >= 7) return setTimeout(function () { end(false); }, 600);
          setTimeout(step, 850);
        };
        opts.appendChild(b);
      });
    }
    function end(won) {
      opts.innerHTML = "";
      var score = you * 20;
      var r = EL("div", "ar-result " + (won ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">' + (won ? "💪" : "😞") + '</span><div class="r-title">' + (won ? "فزت بشد الحبل!" : "خسرت شد الحبل") + '</div><div class="r-sub">' + you + ' — ' + foe + '</div>';
      root.appendChild(r);
      A.setBest("arena_tug", you);
      api && api.done({ game: "tug", score: score, won: won, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: round });
    }
    render(); step();
  };

  /* CODE / detective — spot the odd tile */
  A.gameCode = function (root, api) {
    root.innerHTML = "";
    var head = EL("div", "ar-stat-row"), q = EL("div", "ar-q"), grid = EL("div", "ar-marbles");
    root.appendChild(head); root.appendChild(q); root.appendChild(grid);
    var score = 0, round = 0, lives = 3, perfect = true;
    function step() {
      round++;
      var icons = ["🔴", "🔵", "🟢", "🟡", "🟣", "🟠", "⚫", "⚪"];
      var a = pick(icons), b = pick(icons.filter(function (i) { return i !== a; }));
      var arr = []; for (var i = 0; i < 6; i++) arr.push(a); arr.push(b); arr = shuffle(arr);
      q.innerHTML = '<div class="q-top">لعبة المحقق — الجولة ' + round + '</div><div class="q-main">أين المربع المختلف؟</div>';
      head.innerHTML = '<span class="ar-chip hot">💰 <b>' + score + '</b></span><span class="ar-chip danger">❤️ <b>' + lives + '</b></span>';
      grid.innerHTML = "";
      arr.forEach(function (ic) {
        var t = EL("div", "ar-marble", '<span>' + ic + '</span>');
        t.onclick = function () {
          grid.querySelectorAll(".ar-marble").forEach(function (x) { x.style.pointerEvents = "none"; });
          if (ic === b) { t.classList.add("picked"); score += 12; A.toast("✅ +12", "good"); }
          else { t.classList.add("dead"); lives--; perfect = false; A.toast("❌ ابحث جيدًا", "bad"); }
          if (lives <= 0) return setTimeout(function () { end(false); }, 500);
          if (round >= 12) return setTimeout(function () { end(true); }, 500);
          setTimeout(step, 600);
        };
        grid.appendChild(t);
      });
    }
    function end(won) {
      grid.innerHTML = "";
      var r = EL("div", "ar-result " + (won ? "win" : "lose"));
      r.innerHTML = '<span class="r-emoji">' + (won ? "🕵️" : "❌") + '</span><div class="r-title">' + (won ? "محقق محترف!" : "انتهت") + '</div><div class="r-sub">' + score + ' نقطة · ' + round + ' جولة</div>';
      root.appendChild(r);
      A.setBest("arena_code", score);
      api && api.done({ game: "code", score: score, won: won, perfect: perfect, xp: score, coins: Math.round(score / 2), rounds: round });
    }
    step();
  };
})();
