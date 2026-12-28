// 《深海声呐节拍》参考成品：Canvas 三轨环形判定 + WebAudio 合成声呐音色。
// 谱面/判定/计分逻辑在 chart.js（与 Node 测试共用）。零依赖、无外部音频/图片。
(function () {
  'use strict';
  var C = window.SonarChart;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = canvas.width, H = canvas.height;
  var JUDGE_Y = H - 90;          // 判定环圆心 y
  var APPROACH_MS = 1600;        // 音符从出现到判定环的时间
  var LANE_X = [W * 0.24, W * 0.5, W * 0.76];
  var LANE_COLORS = ['#39d5ff', '#7affc4', '#ffd97a'];
  var KEYS = ['d', 'f', 'j'];

  var chart = C.generateChart();
  var state = null;   // {startCtxTime, notes:[{...status}], score, combo, maxCombo, hp, counts, pausedAt, raf}
  var audio = null;   // {ctx, master}
  var pressed = [false, false, false];

  var el = {};
  ['score', 'combo', 'mult', 'hpfill', 'judge', 'startBtn', 'pauseBtn', 'restartBtn', 'result', 'resultText']
    .forEach(function (id) { el[id] = document.getElementById(id); });

  function ensureAudio() {
    if (audio) return audio;
    var AC = window.AudioContext || window.webkitAudioContext;
    var actx = new AC();
    var master = actx.createGain(); master.gain.value = 0.5; master.connect(actx.destination);
    audio = { ctx: actx, master: master };
    return audio;
  }

  // 声呐脉冲：正弦基频 + 泛音，指数衰减；低频拍点垫底
  function ping(freq, at, dur, gainVal, type) {
    var o = audio.ctx.createOscillator(), g = audio.ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gainVal, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(audio.master);
    o.start(at); o.stop(at + dur + 0.05);
  }

  function scheduleAudio(startAt) {
    var laneFreq = [523.25, 659.25, 783.99]; // C5 E5 G5
    chart.forEach(function (n) {
      var t = startAt + n.timeMs / 1000;
      ping(laneFreq[n.lane], t, n.holdMs > 0 ? n.holdMs / 1000 + 0.4 : 0.55, 0.22);
      ping(laneFreq[n.lane] * 2, t, 0.3, 0.05);
    });
    var totalBeats = 84;
    for (var b = 0; b < totalBeats; b++) {
      ping(b % 4 === 0 ? 65.41 : 98.0, startAt + b * C.BEAT_MS / 1000, 0.35, 0.16, 'triangle');
    }
  }

  function reset() {
    state = {
      notes: chart.map(function (n) {
        return { timeMs: n.timeMs, lane: n.lane, holdMs: n.holdMs, status: 'pending', headResult: null };
      }),
      score: 0, combo: 0, maxCombo: 0, hp: 100,
      counts: { perfect: 0, great: 0, good: 0, miss: 0 },
      startCtxTime: 0, pausedAt: 0, running: false, finished: false, raf: 0
    };
    el.result.hidden = true;
    setJudge('', '');
    syncHud();
  }

  function nowMs() {
    if (!state || !state.startCtxTime) return -99999;
    var t = state.pausedAt || audio.ctx.currentTime;
    return (t - state.startCtxTime) * 1000;
  }

  function start() {
    ensureAudio();
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    reset();
    state.startCtxTime = audio.ctx.currentTime + 0.15;
    state.running = true;
    scheduleAudio(state.startCtxTime);
    el.startBtn.disabled = true; el.pauseBtn.disabled = false; el.restartBtn.disabled = false;
    el.pauseBtn.textContent = '暂停';
    loop();
  }

  function togglePause() {
    if (!state || state.finished) return;
    if (state.pausedAt) {
      var shift = audio.ctx.currentTime - state.pausedAt;
      state.startCtxTime += shift; state.pausedAt = 0;
      audio.ctx.resume(); el.pauseBtn.textContent = '暂停'; loop();
    } else {
      state.pausedAt = audio.ctx.currentTime;
      audio.ctx.suspend(); el.pauseBtn.textContent = '继续';
      cancelAnimationFrame(state.raf); draw();
    }
  }

  function setJudge(text, cls) { el.judge.textContent = text; el.judge.className = cls; }
  function syncHud() {
    el.score.textContent = state.score;
    el.combo.textContent = state.combo;
    el.mult.textContent = '×' + C.multiplier(state.combo);
    el.hpfill.style.width = state.hp + '%';
  }

  function settle(note, result) {
    note.status = 'done';
    state.counts[result] += 1;
    if (result === 'miss') state.combo = 0;
    else { state.combo += 1; state.maxCombo = Math.max(state.maxCombo, state.combo); }
    state.score += C.noteScore(result, state.combo);
    state.hp = C.applyHp(state.hp, result);
    setJudge(result.toUpperCase(), result);
    syncHud();
    if (state.hp <= 0) finish(false);
  }

  function press(lane) {
    if (!state || !state.running || state.pausedAt || state.finished) return;
    var t = nowMs();
    var best = null, bestAbs = Infinity;
    state.notes.forEach(function (n) {
      if (n.lane !== lane || n.status !== 'pending') return;
      var d = Math.abs(t - n.timeMs);
      if (d < bestAbs) { bestAbs = d; best = n; }
    });
    if (!best || bestAbs > C.WINDOWS.good) return;
    var result = C.judge(t - best.timeMs);
    if (best.holdMs > 0) { best.status = 'holding'; best.headResult = result; setJudge('HOLD', 'great'); }
    else settle(best, result);
  }

  function release(lane) {
    if (!state || state.finished) return;
    var t = nowMs();
    state.notes.forEach(function (n) {
      if (n.lane !== lane || n.status !== 'holding') return;
      // 长按：松手早于尾部 150ms 判 miss，否则按头部判定结算
      if (t < n.timeMs + n.holdMs - C.WINDOWS.good) settle(n, 'miss');
      else settle(n, n.headResult || 'good');
    });
  }

  function update() {
    var t = nowMs();
    var allDone = true;
    state.notes.forEach(function (n) {
      if (n.status === 'pending' && t > n.timeMs + C.WINDOWS.good) settle(n, 'miss');
      if (n.status === 'holding' && t >= n.timeMs + n.holdMs) settle(n, n.headResult || 'good');
      if (n.status !== 'done') allDone = false;
    });
    if (allDone && !state.finished) finish(true);
  }

  function finish(cleared) {
    if (state.finished) return;
    state.finished = true; state.running = false;
    cancelAnimationFrame(state.raf);
    el.pauseBtn.disabled = true; el.startBtn.disabled = false;
    var c = state.counts;
    el.resultText.textContent =
      (cleared ? '通关！' : '血量耗尽，未通关。') +
      ' 分数 ' + state.score + '，最大连击 ' + state.maxCombo +
      '，Perfect ' + c.perfect + ' / Great ' + c.great + ' / Good ' + c.good + ' / Miss ' + c.miss +
      '（共 ' + chart.length + ' 音符）。';
    el.result.hidden = false;
    draw();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    // 声呐扩散环背景
    var t = state ? nowMs() : 0;
    for (var i = 0; i < 3; i++) {
      var r = ((t / 14 + i * 90) % 270);
      ctx.beginPath();
      ctx.arc(W / 2, JUDGE_Y, 40 + r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(80,200,255,' + Math.max(0, 0.16 - r / 1800) + ')';
      ctx.lineWidth = 2; ctx.stroke();
    }
    // 轨道
    LANE_X.forEach(function (x, lane) {
      ctx.strokeStyle = pressed[lane] ? LANE_COLORS[lane] : 'rgba(120,190,225,.35)';
      ctx.lineWidth = pressed[lane] ? 3 : 1.5;
      ctx.beginPath(); ctx.moveTo(x, 24); ctx.lineTo(x, JUDGE_Y); ctx.stroke();
      // 环形判定区
      ctx.beginPath(); ctx.arc(x, JUDGE_Y, 30, 0, Math.PI * 2);
      ctx.strokeStyle = LANE_COLORS[lane]; ctx.lineWidth = pressed[lane] ? 5 : 3; ctx.stroke();
      ctx.fillStyle = '#dff3ff'; ctx.font = 'bold 15px system-ui';
      ctx.textAlign = 'center'; ctx.fillText(KEYS[lane].toUpperCase(), x, JUDGE_Y + 54);
    });
    if (!state) return;
    // 音符（长按为滑条）
    state.notes.forEach(function (n) {
      if (n.status === 'done') return;
      var dt = n.timeMs - t;
      if (dt > APPROACH_MS || dt < -(n.holdMs + 200)) return;
      var y = JUDGE_Y - (dt / APPROACH_MS) * (JUDGE_Y - 30);
      var x = LANE_X[n.lane];
      if (n.holdMs > 0) {
        var tailY = JUDGE_Y - ((dt + n.holdMs) / APPROACH_MS) * (JUDGE_Y - 30);
        ctx.strokeStyle = LANE_COLORS[n.lane]; ctx.lineWidth = 14; ctx.lineCap = 'round';
        ctx.globalAlpha = n.status === 'holding' ? 0.95 : 0.55;
        ctx.beginPath(); ctx.moveTo(x, Math.max(16, tailY)); ctx.lineTo(x, Math.min(JUDGE_Y, y)); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.beginPath(); ctx.arc(x, Math.min(y, JUDGE_Y), 17, 0, Math.PI * 2);
      ctx.fillStyle = LANE_COLORS[n.lane]; ctx.fill();
      ctx.beginPath(); ctx.arc(x, Math.min(y, JUDGE_Y), 8, 0, Math.PI * 2);
      ctx.fillStyle = '#04263a'; ctx.fill();
    });
    // 连击大字（不遮挡判定区：画在上部）
    if (state.combo >= 5) {
      ctx.fillStyle = 'rgba(255,233,122,.95)'; ctx.font = 'bold 30px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(state.combo + ' 连击', W / 2, 52);
    }
    if (state.pausedAt) {
      ctx.fillStyle = 'rgba(223,243,255,.9)'; ctx.font = 'bold 26px system-ui'; ctx.textAlign = 'center';
      ctx.fillText('已暂停', W / 2, H / 2);
    }
  }

  function loop() {
    if (!state || state.pausedAt || state.finished) return;
    update(); draw();
    if (!state.finished) state.raf = requestAnimationFrame(loop);
  }

  el.startBtn.addEventListener('click', start);
  el.restartBtn.addEventListener('click', start);
  el.pauseBtn.addEventListener('click', togglePause);

  window.addEventListener('keydown', function (e) {
    var lane = KEYS.indexOf(e.key.toLowerCase());
    if (lane < 0 || e.repeat) return;
    pressed[lane] = true; press(lane); if (state && !state.running) draw();
  });
  window.addEventListener('keyup', function (e) {
    var lane = KEYS.indexOf(e.key.toLowerCase());
    if (lane < 0) return;
    pressed[lane] = false; release(lane);
  });
  function laneFromEvent(e) {
    var rect = canvas.getBoundingClientRect();
    var x = (e.clientX - rect.left) / rect.width * W;
    var best = 0, bd = Infinity;
    LANE_X.forEach(function (lx, i) { var d = Math.abs(x - lx); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  canvas.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    var lane = laneFromEvent(e); pressed[lane] = true; press(lane);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) {
    canvas.addEventListener(ev, function (e) {
      var lane = laneFromEvent(e); pressed[lane] = false; release(lane);
    });
  });

  reset(); draw();
})();
