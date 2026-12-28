// Node 实测：node test.js（零依赖）
const C = require('./chart.js');
let fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(name, JSON.stringify(got), ok ? 'OK' : 'FAIL want ' + JSON.stringify(want));
  if (!ok) fail++;
}
function ge(name, got, min) {
  const ok = got >= min;
  console.log(name, got, ok ? 'OK (>=' + min + ')' : 'FAIL < ' + min);
  if (!ok) fail++;
}

const chart = C.generateChart();
const holds = chart.filter(n => n.holdMs > 0);
console.log('bpm', C.BPM, 'beatMs', C.BEAT_MS.toFixed(2));
ge('noteCount', chart.length, 110);
ge('holdCount', holds.length, 15);
console.log('durationSec', (chart[chart.length - 1].timeMs / 1000).toFixed(1));
eq('lanesValid', chart.every(n => n.lane >= 0 && n.lane < 3), true);
eq('sortedByTime', chart.every((n, i) => i === 0 || n.timeMs >= chart[i - 1].timeMs), true);
eq('deterministic', JSON.stringify(C.generateChart()) === JSON.stringify(chart), true);
// 同轨不重叠：长按结束前同轨无下一音符
let overlap = false;
for (let lane = 0; lane < 3; lane++) {
  const ns = chart.filter(n => n.lane === lane);
  for (let i = 1; i < ns.length; i++) {
    if (ns[i].timeMs < ns[i - 1].timeMs + ns[i - 1].holdMs) overlap = true;
  }
}
eq('noLaneOverlap', overlap, false);

// 判定窗口边界
eq('judge(0)', C.judge(0), 'perfect');
eq('judge(50)', C.judge(50), 'perfect');
eq('judge(-51)', C.judge(-51), 'great');
eq('judge(100)', C.judge(100), 'great');
eq('judge(101)', C.judge(101), 'good');
eq('judge(150)', C.judge(150), 'good');
eq('judge(151)', C.judge(151), 'miss');
// 倍率与计分
eq('multiplier(0)', C.multiplier(0), 1);
eq('multiplier(10)', C.multiplier(10), 2);
eq('multiplier(99)', C.multiplier(99), 4);
eq('noteScore(perfect,10)', C.noteScore('perfect', 10), 600);
eq('noteScore(miss,30)', C.noteScore('miss', 30), 0);
// 血量
eq('applyHp(50,perfect)', C.applyHp(50, 'perfect'), 52);
eq('applyHp(3,miss)', C.applyHp(3, 'miss'), 0);
eq('applyHp(99,perfect)', C.applyHp(99, 'perfect'), 100);

console.log(fail === 0 ? 'ALL TESTS PASSED' : fail + ' TESTS FAILED');
process.exit(fail === 0 ? 0 : 1);
