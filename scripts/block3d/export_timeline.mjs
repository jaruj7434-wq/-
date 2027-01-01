// 効果音ミックス用に、タイムラインを JSON で書き出す：node export_timeline.mjs > timeline.json
import { SEGS, DUR, STORY, PORTAL, PIT, CRAFT, GOAL, FINAL, dangerAt } from './timeline.js';
const danger = []; for (let t = 0; t <= DUR; t += 0.5) danger.push([t, +dangerAt(t).toFixed(3)]);
console.log(JSON.stringify({ DUR, SEGS, STORY, PORTAL, PIT, CRAFT, GOAL, FINAL: { ...FINAL, fight: undefined }, danger }));
