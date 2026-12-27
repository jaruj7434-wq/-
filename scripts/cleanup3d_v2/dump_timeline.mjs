// 効果音ミックス用：タイムライン情報を JSON に書き出す（大掃除から逃げろ v2）
// 扉・階段・窓などを通る時刻は、カメラの通り道から求める
import fs from 'node:fs';
import { SEGS, repTimes, STORY, LINES, meterAt, DUR, HOME, GOMI } from './timeline.js';
import { CUES } from './ui.js';
import { cameraState, dCam, dOf, FL2, GND, A1, A2 } from './player.js';
const segs = SEGS.map((s) => ({ ...s, reps_t: repTimes(s) }));
const meter = []; for (let t = 0; t <= DUR; t += 0.25) meter.push([t, meterAt(t)]);
// 道のり d を通る時刻
const tOfD = (d) => { for (let t = 27; t < DUR; t += 0.05) if (dCam(t) >= d) return +t.toFixed(2); return null; };
// 点 (x,z,y) のそばを通るすべての時刻（1 回の通過につき 1 つ）
function passes(x, z, y, r = 0.5) { const out = []; let inside = false;
  for (let t = 27.5; t < 446; t += 0.05) { const c = cameraState(t), e = Math.hypot(c.x - x, c.z - z) < r && Math.abs(c.y - 1.6 - y) < 0.8;
    if (e && !inside) out.push(+t.toFixed(2)); inside = e; } return out; }
const EV = {
  door: [...passes(A1[0], A1[1], 0, 0.3), ...passes(A2[0], A2[1], 0, 0.3), ...passes(2.6, -4.3, FL2, 0.3)].sort((a, b) => a - b),   // 開き戸
  fusuma: passes(4.85, -4.3, FL2), sash: [...passes(5.1, 0, 0, 0.6), ...passes(6.05, 0, FL2, 0.6), ...passes(2.27, 0, FL2, 0.45)].sort((a, b) => a - b),
  stairsUp: passes(7.8, -1.3, 0.2, 0.3).filter((t) => t < 200), stairsDown: passes(7.8, -4.0, FL2 - 0.3, 0.3).filter((t) => t > 250),
  gate: [...passes(6.6, -9.9, GND, 0.6)], front: [HOME.door - 0.6],
};
fs.writeFileSync(process.argv[2], JSON.stringify({ SEGS: segs, CUES: CUES.map((c) => ({ t0: c.t0, t1: c.t1, kind: c.kind, big: c.big })), STORY, HOME, GOMI, LINES, EV, METER: meter }));
console.log(JSON.stringify(EV));
