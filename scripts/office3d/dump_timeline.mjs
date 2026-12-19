// 効果音ミックス用：タイムライン情報を JSON に書き出す
import fs from 'node:fs';
import { SEGS, repTimes, hitTimes, breakAt, STORY, SLIP, ELEV, TAXI } from './timeline.js';
import { CUES } from './ui.js';
import { LOOKS } from './player.js';
const segs = SEGS.map((s) => ({ ...s, reps_t: repTimes(s), hits: s.reps && s.hit != null ? hitTimes(s) : [], brk: s.reps && s.hit != null ? breakAt(s) : null }));
fs.writeFileSync(process.argv[2], JSON.stringify({ SEGS: segs, CUES: CUES.map((c) => ({ t0: c.t0, t1: c.t1, kind: c.kind, big: c.big, line: c.line || '' })), STORY, SLIP, ELEV, TAXI, LOOKS }));
