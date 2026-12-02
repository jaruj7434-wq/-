import fs from 'node:fs';
import { cameraState, speedAt, segAt, stageAt, T_CLIFF, T_FALL, T_SPLASH1, T_SPLASH2, STOMPS, seg1, segsOf } from './player.js';
import { SEGS, GAPS } from './timeline.js';
import { lin } from './lib.js';
import { CUES, CARDS } from './ui.js';
const rows = [];
for (let i = 0; i <= 388 * 20; i++) { const t = i / 20, c = cameraState(t); rows.push([+speedAt(t).toFixed(2), segAt(t).type, +c.look.toFixed(2), +lin(GAPS[stageAt(t)], t).toFixed(1), +c.y.toFixed(2)]); }
const bp = seg1('burpee'), pu = seg1('pushup');
fs.writeFileSync(process.argv[2], JSON.stringify({ rows, SEGS, CUES: CUES.map((c) => [c.t0, c.danger ? 'warn' : c.kind]), CARDS, T_CLIFF, T_FALL, T_SPLASH1, T_SPLASH2, STOMPS,
  burpee: [...Array(bp.reps).keys()].map((k) => bp.t0 + k * bp.period - 0.2 + 0.85),
  pushup: [...Array(pu.reps).keys()].map((k) => pu.t0 + k * pu.period + 0.3 + 0.55) }));
