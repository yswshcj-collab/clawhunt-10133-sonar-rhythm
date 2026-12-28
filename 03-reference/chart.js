// 《深海声呐节拍》谱面与判定逻辑（浏览器与 Node 测试共用，零依赖）
// 全部原创：谱面由固定种子确定性生成，音色由 WebAudio 合成，无第三方素材。
(function (global) {
  'use strict';
  var BPM = 112;
  var BEAT_MS = 60000 / BPM;
  var LANES = 3;
  var WINDOWS = { perfect: 50, great: 100, good: 150 }; // ms，判定窗口
  var SCORES = { perfect: 300, great: 200, good: 100, miss: 0 };

  // mulberry32 确定性伪随机，保证每次生成同一张谱面
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 生成谱面：64 拍主体，每拍 1-2 个音符；每 7 个音符左右出现一个长按（持续 1-2 拍）。
  // 返回 [{timeMs, lane, holdMs}]，按时间升序；同轨音符间隔 >= 0.5 拍，长按期间同轨无新音符。
  function generateChart(seed) {
    var rand = rng(seed == null ? 20261228 : seed);
    var notes = [];
    var laneFreeAt = [0, 0, 0]; // 每轨下一次可放音符的拍数
    var count = 0;
    for (var beat = 4; beat < 80; beat += 0.5) {
      var density = beat < 12 ? 0.7 : beat < 64 ? 0.96 : 0.8; // 引入-高潮-收尾
      if (rand() > density) continue;
      var lane = Math.floor(rand() * LANES);
      if (laneFreeAt[lane] > beat) continue;
      count += 1;
      var isHold = count % 7 === 0;
      var holdBeats = isHold ? (rand() < 0.5 ? 1 : 2) : 0;
      notes.push({
        timeMs: Math.round(beat * BEAT_MS),
        lane: lane,
        holdMs: Math.round(holdBeats * BEAT_MS)
      });
      laneFreeAt[lane] = beat + holdBeats + 0.5;
    }
    return notes;
  }

  // 判定：dtMs = 按下时刻 - 音符时刻（可正可负）
  function judge(dtMs) {
    var a = Math.abs(dtMs);
    if (a <= WINDOWS.perfect) return 'perfect';
    if (a <= WINDOWS.great) return 'great';
    if (a <= WINDOWS.good) return 'good';
    return 'miss';
  }

  // 连击倍率：每 10 连击 +1 倍，上限 4 倍
  function multiplier(combo) {
    return Math.min(4, 1 + Math.floor(combo / 10));
  }

  function noteScore(result, combo) {
    return (SCORES[result] || 0) * multiplier(combo);
  }

  // 血量变化：命中回血、漏音扣血，钳制在 0-100
  function applyHp(hp, result) {
    var delta = result === 'perfect' ? 2 : result === 'great' ? 1 : result === 'good' ? 0 : -6;
    return Math.max(0, Math.min(100, hp + delta));
  }

  var api = {
    BPM: BPM, BEAT_MS: BEAT_MS, LANES: LANES,
    WINDOWS: WINDOWS, SCORES: SCORES,
    generateChart: generateChart, judge: judge,
    multiplier: multiplier, noteScore: noteScore, applyHp: applyHp
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.SonarChart = api;
})(typeof window !== 'undefined' ? window : globalThis);
