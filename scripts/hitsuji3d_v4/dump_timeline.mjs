// 効果音ミックス用：タイムライン情報を JSON に書き出す（巨大ひつじから逃げろ v1）
import fs from 'node:fs';
import { SEGS, repTimes, STORY, LINES, DUR, GOAL, TM } from './timeline.js';
import { CUES } from './ui.js';
import { LOOKS, SNOW_FLY, gapAt as meterAt, SB_LAST } from './player.js';
const segs = SEGS.map((s) => ({ ...s, reps_t: repTimes(s) }));
const TMK = []; for (let t = 0; t <= 480; t += 0.5) TMK.push([t, TM(t)]);
const meter = []; for (let t = 0; t <= DUR; t += 0.25) meter.push([t, meterAt(t)]);
fs.writeFileSync(process.argv[2], JSON.stringify({ SEGS: segs, CUES: CUES.map((c) => ({ t0: c.t0, t1: c.t1, kind: c.kind, big: c.big })), STORY, GOAL, LINES, LOOKS, SNOW_FLY, METER: meter, TMK, DUR, SB_LAST }));
console.log('ok', segs.length);
