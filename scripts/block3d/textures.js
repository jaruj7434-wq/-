// ブロックの模様（16×16 のドット絵、すべて手続きで描く・オリジナルの色）
import * as THREE from 'three';
import { rng } from './lib.js';

export const TS = 16, COLS = 16;
export const TILE = {};
const NAMES = ['grass_top', 'grass_side', 'dirt', 'stone', 'cobble', 'sand', 'gravel', 'log_side', 'log_top', 'planks', 'leaves', 'water', 'lava', 'magma', 'glass', 'brick_w',
  'brick_r', 'ore_cy', 'ore_au', 'rail', 'torch', 'lamp', 'door_lo', 'door_hi', 'roof', 'path_top', 'deep', 'clay_o', 'clay_r', 'flower', 'tallgrass', 'hay_top',
  'hay_side', 'path_side', 'obsidian', 'mossy', 'ladder', 'iron', 'wool', 'zskin', 'zface', 'zshirt', 'zpants', 'zarm', 'zfeet', 'boat', 'sun', 'moon',
  'leaves_dark', 'log_dark', 'planks_dark', 'basalt', 'crate', 'fence', 'lantern', 'flower_y', 'glow',
  'snow_top', 'snow_side', 'ice', 'sstone_top', 'sstone_side', 'cactus_side', 'cactus_top', 'tnt_side', 'tnt_top', 'portal', 'nrack', 'nbrick', 'glowrock', 'spruce_log', 'spruce_leaves', 'bookshelf',
  'bow', 'sword', 'pickaxe', 'arrow', 'parm', 'psleeve', 'crack1', 'crack2', 'crack3', 'sstone_carved', 'deadbush', 'fire', 'craft_top', 'craft_side', 'ore_fe', 'pick_wood', 'smoke'];
NAMES.forEach((n, i) => { TILE[n] = i; });
export const ROWS = Math.ceil(NAMES.length / COLS);

const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
function painter(ctx, ox, oy, seed) {
  const R = rng(seed);
  const px = (x, y, c, a = 1) => { ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`; ctx.fillRect(ox + x, oy + y, 1, 1); };
  const pick = (pal, w) => pal[Math.min(pal.length - 1, Math.floor(w * pal.length))];
  return { R, px, pick, fill: (pal, bias = 0) => { for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) px(x, y, hex(pick(pal, Math.min(0.999, Math.max(0, R() * 0.9 + bias))))); } };
}
const P = {
  grass: [0x4f8a2b, 0x5c9a33, 0x6aa83c, 0x73b244, 0x5a9531],
  dirt: [0x6b4a2f, 0x7a5636, 0x87623e, 0x5e4029, 0x936d45],
  stone: [0x6f7072, 0x7b7c7e, 0x878889, 0x66676a, 0x919293],
  cobble: [0x58595b, 0x6d6e70, 0x828385, 0x9a9b9d, 0x4a4b4d],
  sand: [0xd8c890, 0xe2d39c, 0xcdbd84, 0xeadca8],
  gravel: [0x7a716c, 0x8f8580, 0x5f5854, 0xa39a94, 0x6c6460],
  bark: [0x5b4126, 0x4b3520, 0x6a4c2d, 0x3f2c1a],
  wood: [0xa3804b, 0xb08c55, 0x96743f, 0xbd9a60],
  leaves: [0x2f6b1e, 0x3a7c25, 0x28591a, 0x46892c],
  water: [0x34609a, 0x3a6aa6, 0x2e5890, 0x4676b0],
  lava: [0xff6a00, 0xff8c1a, 0xffb02e, 0xe64a00, 0xffd34d],
  magma: [0x5a1e0e, 0x7a2a10, 0x3d150a],
  brickw: [0xe8e4dc, 0xd9d4ca, 0xf2efe8],
  brickr: [0xb3342a, 0xc23d31, 0xa02c23],
  deep: [0x3b3c42, 0x45464c, 0x33343a, 0x4f5056],
  clayo: [0xc0703a, 0xb86735, 0xc97a42],
  clayr: [0x9a4a35, 0x8e432f, 0xa5523b],
  roof: [0x5a3c2a, 0x4c3222, 0x67462f],
};
function brick(ctx, ox, oy, pal, mortar, seed) { const { R, px, pick } = painter(ctx, ox, oy, seed);
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const row = y >> 2, off = (row & 1) * 4; const m = (y & 3) === 3 || ((x + off) & 7) === 7; px(x, y, m ? hex(mortar) : hex(pick(pal, R()))); } }

function drawTile(ctx, name, ox, oy, i) {
  const S = 1000 + i * 77, D = painter(ctx, ox, oy, S), { R, px, pick, fill } = D;
  switch (name) {
    case 'grass_top': fill(P.grass); break;
    case 'grass_side': fill(P.dirt); for (let x = 0; x < TS; x++) { const h = 3 + (R() < 0.5 ? 1 : 0) + (R() < 0.25 ? 1 : 0); for (let y = 0; y < h; y++) px(x, y, hex(pick(P.grass, R()))); } break;
    case 'dirt': fill(P.dirt); break;
    case 'path_top': fill([0x947548, 0x8a6b40, 0x9e7f50, 0x7f6139]); break;
    case 'path_side': fill(P.dirt); for (let x = 0; x < TS; x++) px(x, 0, hex(pick([0x947548, 0x8a6b40], R()))); break;
    case 'stone': fill(P.stone); for (let k = 0; k < 6; k++) { const x = R() * 14 | 0, y = R() * 15 | 0; px(x, y, hex(0x5c5d60)); px(x + 1, y, hex(0x5c5d60)); } break;
    case 'deep': fill(P.deep); for (let y = 0; y < TS; y += 4) for (let x = 0; x < TS; x++) if (R() < 0.3) px(x, y, hex(0x2c2d32)); break;
    case 'cobble': case 'mossy': { fill(P.cobble); for (let k = 0; k < 9; k++) { const cx = R() * 16 | 0, cy = R() * 16 | 0; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (x * x + y * y < 5) px((cx + x) & 15, (cy + y) & 15, hex(pick([0x828385, 0x929395, 0x77787a], R()))); }
      for (let k = 0; k < 30; k++) px(R() * 16 | 0, R() * 16 | 0, hex(0x3f4042)); if (name === 'mossy') for (let k = 0; k < 60; k++) px(R() * 16 | 0, R() * 16 | 0, hex(pick([0x4c7a2a, 0x5a8a30, 0x3e6a22], R()))); break; }
    case 'sand': fill(P.sand); break;
    case 'gravel': fill(P.gravel); break;
    case 'log_side': case 'log_dark': { const pal = name === 'log_dark' ? [0x3a2a1a, 0x2e2114, 0x45321f] : P.bark; for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) px(x, y, hex(pick(pal, (x % 4 === 0 ? 0.8 : 0) * 0.5 + R() * 0.6))); break; }
    case 'log_top': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); px(x, y, d > 6.5 ? hex(pick(P.bark, R())) : hex((Math.floor(d) & 1) ? 0x9a7a48 : 0xb08f58)); } break;
    case 'planks': case 'planks_dark': case 'roof': { const pal = name === 'planks' ? P.wood : name === 'roof' ? P.roof : [0x6e4f30, 0x7a5a38, 0x634628];
      for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const edge = (y & 3) === 3, seam = (x + ((y >> 2) & 1) * 8) % 16 === 0; px(x, y, edge || seam ? hex(pal[0] - 0x181008 > 0 ? pal[0] - 0x181008 : pal[0]) : hex(pick(pal, R()))); } break; }
    case 'leaves': case 'leaves_dark': { const pal = name === 'leaves' ? P.leaves : [0x23521a, 0x1d4515, 0x2c5f20]; ctx.clearRect(ox, oy, TS, TS); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) if (R() < 0.82) px(x, y, hex(pick(pal, R()))); break; }
    case 'water': fill(P.water); break;
    case 'lava': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const v = 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(y * 0.7) * 2) * Math.cos(y * 0.6); px(x, y, hex(pick(P.lava, Math.min(0.999, v * 0.8 + R() * 0.25)))); } break;
    case 'magma': fill(P.magma); for (let k = 0; k < 4; k++) { let x = R() * 16 | 0, y = R() * 16 | 0; for (let n = 0; n < 9; n++) { px(x & 15, y & 15, hex(pick([0xff7a10, 0xffa030, 0xe85a00], R()))); if (R() < 0.5) x++; else y++; } } break;
    case 'glass': ctx.clearRect(ox, oy, TS, TS); for (let i2 = 0; i2 < TS; i2++) { px(i2, 0, hex(0xdfeef2)); px(i2, 15, hex(0xdfeef2)); px(0, i2, hex(0xdfeef2)); px(15, i2, hex(0xdfeef2)); } px(4, 3, hex(0xffffff), 0.8); px(5, 4, hex(0xffffff), 0.8); px(10, 9, hex(0xffffff), 0.6); break;
    case 'brick_w': brick(ctx, ox, oy, P.brickw, 0xb9b3a8, S); break;
    case 'brick_r': brick(ctx, ox, oy, P.brickr, 0x7c2019, S); break;
    case 'ore_cy': case 'ore_au': case 'ore_fe': { fill(P.stone); const pal = name === 'ore_cy' ? [0x52e6e0, 0x8ff5f0, 0x2fbdb8] : name === 'ore_fe' ? [0xd8a684, 0xecc2a2, 0xa87a5a] : [0xf4c430, 0xffdf6b, 0xd9a521]; for (let k = 0; k < 5; k++) { const x = 1 + (R() * 13 | 0), y = 1 + (R() * 13 | 0); px(x, y, hex(pal[0])); px(x + 1, y, hex(pal[1])); px(x, y + 1, hex(pal[2])); } break; }
    case 'rail': ctx.clearRect(ox, oy, TS, TS); for (let y = 1; y < TS; y += 4) for (let x = 1; x < 15; x++) { px(x, y, hex(0x6b4a2f)); px(x, y + 1, hex(0x5a3d25)); } for (let y = 0; y < TS; y++) { px(3, y, hex(0x9a9ea3)); px(12, y, hex(0x9a9ea3)); px(4, y, hex(0x6f7378)); px(11, y, hex(0x6f7378)); } break;
    case 'torch': ctx.clearRect(ox, oy, TS, TS); for (let y = 6; y < 16; y++) { px(7, y, hex(0x7a5636)); px(8, y, hex(0x5e4029)); } px(7, 5, hex(0xffd34d)); px(8, 5, hex(0xffb02e)); px(7, 4, hex(0xfff0a0)); px(8, 4, hex(0xffd34d)); px(7, 3, hex(0xffb02e)); break;
    case 'lamp': case 'glow': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const e = x === 0 || y === 0 || x === 15 || y === 15; px(x, y, e ? hex(0x6a4a20) : hex(pick([0xffe08a, 0xffd060, 0xfff0b8, 0xffc850], R()))); } break;
    case 'door_lo': case 'door_hi': { for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) px(x, y, hex(pick(P.wood, R()))); for (let y = 0; y < TS; y++) { px(0, y, hex(0x6b4a2f)); px(15, y, hex(0x6b4a2f)); }
      if (name === 'door_hi') { for (let y = 3; y < 10; y++) for (let x = 3; x < 13; x++) px(x, y, (x === 7 || x === 8 || y === 6) ? hex(0x6b4a2f) : hex(0x9fd3e0)); } else { px(12, 2, hex(0x3a3a3a)); px(12, 3, hex(0x3a3a3a)); for (let x = 2; x < 14; x++) px(x, 8, hex(0x6b4a2f)); } break; }
    case 'clay_o': fill(P.clayo); break;
    case 'clay_r': fill(P.clayr); break;
    case 'flower': case 'flower_y': ctx.clearRect(ox, oy, TS, TS); for (let y = 8; y < 16; y++) px(7, y, hex(0x3a7c25)); px(6, 11, hex(0x3a7c25)); px(8, 12, hex(0x3a7c25)); { const c = name === 'flower' ? [0xd8343a, 0xf05a5e] : [0xf2d03a, 0xfff07a]; for (const [x, y] of [[7, 5], [6, 6], [8, 6], [7, 7], [6, 4], [8, 4]]) px(x, y, hex(c[(x + y) & 1])); px(7, 6, hex(0xffe066)); } break;
    case 'tallgrass': ctx.clearRect(ox, oy, TS, TS); for (let k = 0; k < 7; k++) { const x = 1 + (R() * 14 | 0), h = 5 + (R() * 9 | 0); for (let y = 16 - h; y < 16; y++) px(x, y, hex(pick(P.grass, R()))); } break;
    case 'hay_top': fill([0xc9a83a, 0xd6b648, 0xb8962c]); break;
    case 'hay_side': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) px(x, y, (y === 3 || y === 12) ? hex(0x8a5a2a) : hex(pick([0xc9a83a, 0xd6b648, 0xb8962c], R()))); break;
    case 'obsidian': fill([0x1a1226, 0x24183a, 0x120c1c, 0x2e1f4a]); break;
    case 'basalt': fill([0x2a2a30, 0x34343a, 0x222228]); break;
    case 'ladder': ctx.clearRect(ox, oy, TS, TS); for (let y = 0; y < TS; y++) { px(2, y, hex(0x8a6b40)); px(13, y, hex(0x8a6b40)); px(3, y, hex(0x6b4a2f)); px(12, y, hex(0x6b4a2f)); } for (let y = 2; y < TS; y += 4) for (let x = 3; x < 13; x++) { px(x, y, hex(0x9e7f50)); px(x, y + 1, hex(0x6b4a2f)); } break;
    case 'iron': fill([0xc8cbd0, 0xd8dbe0, 0xb8bbc0]); for (let i2 = 0; i2 < TS; i2++) { px(i2, 0, hex(0x9a9da2)); px(0, i2, hex(0x9a9da2)); } break;
    case 'wool': fill([0xe8e8e8, 0xf2f2f2, 0xdcdcdc]); break;
    case 'boat': fill(P.wood); break;
    case 'crate': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const e = x < 2 || y < 2 || x > 13 || y > 13 || x === y || x === 15 - y; px(x, y, e ? hex(0x6b4a2f) : hex(pick(P.wood, R()))); } break;
    case 'fence': fill(P.wood); break;
    case 'lantern': fill([0x2e2e30, 0x3a3a3c]); for (let y = 4; y < 13; y++) for (let x = 4; x < 12; x++) px(x, y, hex(pick([0xffe08a, 0xffc850], R()))); break;
    // ゾンビ（オリジナルの配色：灰色がかった緑の肌・すり切れた赤茶のシャツ・こげ茶のズボン）
    case 'zskin': fill([0x6f8a62, 0x7a9670, 0x637d57, 0x86a27a]); for (let k = 0; k < 10; k++) px(R() * 16 | 0, R() * 16 | 0, hex(0x4f6645)); break;
    case 'zface': { fill([0x6f8a62, 0x7a9670, 0x637d57]); for (const [x, y] of [[3, 6], [4, 6], [3, 7], [4, 7], [11, 6], [12, 6], [11, 7], [12, 7]]) px(x, y, hex(0x111111)); px(4, 6, hex(0xd43a2a)); px(11, 6, hex(0xd43a2a));
      for (let x = 5; x < 11; x++) px(x, 12, hex(0x2a2a20)); px(6, 13, hex(0x2a2a20)); px(9, 13, hex(0x2a2a20)); for (let y = 2; y < 4; y++) for (let x = 2; x < 14; x++) if (R() < 0.4) px(x, y, hex(0x4f6645)); px(8, 9, hex(0x4f6645)); px(7, 9, hex(0x4f6645)); break; }
    case 'zshirt': fill([0x7a3328, 0x8a3c30, 0x6a2b22, 0x944434]); for (let k = 0; k < 14; k++) px(R() * 16 | 0, R() * 16 | 0, hex(pick([0x6f8a62, 0x4a1e18], R()))); break;
    case 'zpants': fill([0x3d3226, 0x46392c, 0x342a20]); for (let k = 0; k < 6; k++) px(R() * 16 | 0, R() * 16 | 0, hex(0x6f8a62)); break;
    case 'zarm': fill([0x6f8a62, 0x7a9670, 0x637d57]); for (let y = 0; y < 5; y++) for (let x = 0; x < TS; x++) px(x, y, hex(pick([0x7a3328, 0x6a2b22], R()))); break;
    case 'zfeet': fill([0x2a2420, 0x332b26]); break;
    case 'sun': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) px(x, y, hex(pick([0xfff6c8, 0xffef9a, 0xffe36a], R() * 0.6 + (Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) > 5.5 ? 0.4 : 0)))); break;
    case 'moon': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) px(x, y, hex(pick([0xe8ecf4, 0xd4d9e4, 0xc0c6d4], R() * 0.7 + ((x - 10) ** 2 + (y - 6) ** 2 < 6 || (x - 4) ** 2 + (y - 11) ** 2 < 4 ? 0.5 : 0)))); break;
    case 'snow_top': fill([0xf2f6fa, 0xe6eef6, 0xfafcff, 0xdde7f0]); break;
    case 'snow_side': fill(P.dirt); for (let x = 0; x < TS; x++) { const h = 3 + (R() < 0.5 ? 1 : 0) + (R() < 0.3 ? 1 : 0); for (let y = 0; y < h; y++) px(x, y, hex(pick([0xf2f6fa, 0xe6eef6, 0xdde7f0], R()))); } break;
    case 'ice': fill([0x9cc8f0, 0xa8d2f6, 0x8ebee8, 0xb8dcfa]); for (let k = 0; k < 5; k++) { let x = R() * 16 | 0, y = R() * 16 | 0; for (let n = 0; n < 6; n++) { px(x & 15, y & 15, hex(0xe0f2ff)); x++; if (R() < 0.5) y++; } } break;
    case 'sstone_top': fill([0xe0cc90, 0xd8c486, 0xe8d49c]); break;
    case 'sstone_side': case 'sstone_carved': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) px(x, y, (y === 4 || y === 11) ? hex(0xb8a468) : hex(pick([0xe0cc90, 0xd8c486, 0xe8d49c, 0xcfba7c], R())));
      if (name === 'sstone_carved') for (const [x, y] of [[7, 6], [8, 6], [6, 7], [9, 7], [6, 8], [9, 8], [7, 9], [8, 9], [5, 7], [10, 7]]) px(x, y, hex(0x9a8450)); break;
    case 'cactus_side': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) px(x, y, (x === 1 || x === 14) ? hex(0x1f5a1a) : hex(pick([0x3a8a2a, 0x2f7a22, 0x46992f], R()))); for (let y = 1; y < 16; y += 4) { px(0, y, hex(0xe8e0a0)); px(15, y + 2 & 15, hex(0xe8e0a0)); px(6, y + 1 & 15, hex(0x1f5a1a)); } break;
    case 'cactus_top': fill([0x46992f, 0x3a8a2a]); for (let i2 = 0; i2 < TS; i2++) { px(i2, 0, hex(0x1f5a1a)); px(i2, 15, hex(0x1f5a1a)); px(0, i2, hex(0x1f5a1a)); px(15, i2, hex(0x1f5a1a)); } break;
    case 'tnt_side': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const band = y >= 5 && y <= 10; px(x, y, band ? hex(pick([0xf0ece0, 0xe4dfd0], R())) : hex(pick([0xc8281e, 0xd8342a, 0xb02018], R()))); }
      for (let y = 6; y <= 9; y++) for (const x of [3, 7, 11]) px(x, y, hex(0x3a3a3a)); break;
    case 'tnt_top': fill([0xc8281e, 0xd8342a]); for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) px(x, y, hex(0x2a2a2a)); px(7, 5, hex(0xcccccc)); break;
    case 'portal': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const v = 0.5 + 0.5 * Math.sin(x * 0.8 + y * 0.5 + Math.sin(y * 1.3 + x * 0.4) * 2.2); px(x, y, hex(pick([0x0a5a5a, 0x1a9a8a, 0x3ad8c0, 0x8af8e8], Math.min(0.999, v * 0.85 + R() * 0.2))), 0.85); } break;
    case 'nrack': fill([0x6a2424, 0x7a2c2a, 0x5a1c1e, 0x8a3432, 0x4e1818]); break;
    case 'nbrick': brick(ctx, ox, oy, [0x3a1a20, 0x44202a, 0x301418], 0x1c0c10, S); break;
    case 'glowrock': fill([0xffd870, 0xffc850, 0xe8a830, 0xfff0a0, 0xc88a20]); break;
    case 'spruce_log': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) px(x, y, hex(pick([0x3a2818, 0x4a3420, 0x2e2012], (x % 3 === 0 ? 0.4 : 0) + R() * 0.6))); break;
    case 'spruce_leaves': ctx.clearRect(ox, oy, TS, TS); for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) if (R() < 0.85) px(x, y, hex(pick([0x2a4a2e, 0x1f3c24, 0x35583a, 0x446a48], R()))); break;
    case 'bookshelf': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const shelf = y === 0 || y === 7 || y === 8 || y === 15; px(x, y, shelf ? hex(pick(P.wood, R())) : hex([0x8a2a2a, 0x2a4a8a, 0x3a7a3a, 0x8a7a2a, 0x5a3a7a][(x >> 1) % 5])); } break;
    case 'bow': ctx.clearRect(ox, oy, TS, TS); for (let k = 0; k < 14; k++) { const a = -1.15 + k * 0.165, x = Math.round(4 + Math.cos(a) * 9), y = Math.round(8 + Math.sin(a) * 7); px(x, y, hex(0x8a5a2a)); px(x - 1, y, hex(0x6a4420)); }
      for (let y = 2; y < 15; y++) px(4, y, hex(0xdddddd)); break;
    case 'sword': ctx.clearRect(ox, oy, TS, TS); for (let k = 0; k < 10; k++) { px(5 + k, 10 - k, hex(0xd8e2ea)); px(5 + k, 11 - k, hex(0x9aa6b0)); px(6 + k, 10 - k, hex(0xf2f6fa)); }
      px(3, 11, hex(0x6a4420)); px(4, 12, hex(0x6a4420)); px(2, 13, hex(0x5a3a1a)); px(3, 13, hex(0x5a3a1a)); for (let k = -2; k <= 2; k++) px(5 + k, 11 + k, hex(0x3a3a3a)); break;
    case 'craft_top': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) { const edge = x < 2 || y < 2 || x > 13 || y > 13; px(x, y, hex(edge ? pick([0x6a4a2a, 0x5a3e22], R()) : pick([0xb08850, 0xa07a44, 0xbc9458], R()))); }
      for (let k = 4; k <= 11; k++) { px(k, 5, hex(0x4a3420)); px(k, 10, hex(0x4a3420)); } for (let k = 5; k <= 10; k++) { px(4, k, hex(0x4a3420)); px(11, k, hex(0x4a3420)); } break;
    case 'craft_side': for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) px(x, y, y < 3 ? hex(pick([0x6a4a2a, 0x5a3e22], R())) : hex(pick(P.wood, R())));
      for (let k = 0; k < 7; k++) px(3, 5 + k, hex(0x3a2a18)); px(2, 5, hex(0x9aa4ac)); px(3, 5, hex(0x9aa4ac)); px(4, 5, hex(0x9aa4ac)); px(2, 6, hex(0x9aa4ac)); px(4, 6, hex(0x9aa4ac));
      for (let k = 0; k < 7; k++) { px(9 + (k >> 1), 5 + k, hex(0xb8c0c8)); px(10 + (k >> 1), 5 + k, hex(0x8a949c)); } px(8, 4, hex(0x5a3a1e)); px(9, 4, hex(0x5a3a1e)); break;
    case 'smoke': fill([0xe8e8e8, 0xd0d0d0, 0xf4f4f4, 0xbcbcbc]); break;
    case 'pick_wood': case 'pickaxe': ctx.clearRect(ox, oy, TS, TS); for (let k = 0; k < 11; k++) { px(3 + k, 13 - k, hex(0x7a5232)); px(4 + k, 13 - k, hex(0x5a3a1e)); }
      for (let k = -5; k <= 5; k++) { const x = 11 + k, y = 4 + k; px(x, y - Math.round(Math.abs(k) * 0.5), hex(name === 'pick_wood' ? 0xb88a50 : 0xa8b4be)); px(x, y + 1 - Math.round(Math.abs(k) * 0.5), hex(name === 'pick_wood' ? 0x8a6232 : 0x7a8690)); } break;
    case 'arrow': ctx.clearRect(ox, oy, TS, TS); for (let k = 0; k < 12; k++) px(2 + k, 13 - k, hex(0x8a6a40)); px(13, 2, hex(0xcccccc)); px(14, 1, hex(0xcccccc)); px(12, 2, hex(0xaaaaaa)); px(13, 3, hex(0xaaaaaa)); px(2, 13, hex(0xeeeeee)); px(1, 13, hex(0xeeeeee)); px(2, 14, hex(0xeeeeee)); break;
    // 自分の腕（オリジナル：肌色 ＋ オレンジのパーカーのそで）
    case 'parm': fill([0xe0ac84, 0xd8a27a, 0xe8b690]); break;
    case 'psleeve': fill([0xe8842a, 0xf09434, 0xd87420, 0xf8a444]); break;
    case 'crack1': case 'crack2': case 'crack3': { ctx.clearRect(ox, oy, TS, TS); const n = name === 'crack1' ? 2 : name === 'crack2' ? 5 : 9; const R2 = rng(999);
      for (let k = 0; k < n; k++) { let x = 8, y = 8, dx = R2() < 0.5 ? 1 : -1, dy = R2() < 0.5 ? 1 : -1; for (let m = 0; m < 4 + n; m++) { px(x & 15, y & 15, hex(0x111111), 0.75); if (R2() < 0.5) x += dx; else y += dy; } } break; }
    case 'deadbush': ctx.clearRect(ox, oy, TS, TS); for (let k = 0; k < 6; k++) { let x = 7, y = 15; const dx = k % 2 ? 1 : -1; for (let m = 0; m < 7; m++) { px(x, y, hex(0x7a5a30)); y--; if (m % 2) x += dx; } } break;
    case 'fire': ctx.clearRect(ox, oy, TS, TS); for (let x = 0; x < TS; x++) { const h = 6 + (R() * 9 | 0); for (let y = 16 - h; y < 16; y++) px(x, y, hex(y > 16 - h * 0.4 ? 0xffd040 : y > 16 - h * 0.75 ? 0xff8a20 : 0xe04a10)); } break;
    default: fill(P.stone);
  }
}
export function makeAtlas() {
  const c = document.createElement('canvas'); c.width = COLS * TS; c.height = ROWS * TS;
  const ctx = c.getContext('2d');
  NAMES.forEach((n, i) => drawTile(ctx, n, (i % COLS) * TS, Math.floor(i / COLS) * TS, i));
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.anisotropy = 8;
  return { tex: t, canvas: c };
}
// タイルの UV（少し内側にして、となりの模様がにじまないように）
export function tileUV(i) { const W = COLS * TS, H = ROWS * TS, e = 0.02; const x0 = (i % COLS) * TS, y0 = Math.floor(i / COLS) * TS; return [(x0 + e) / W, 1 - (y0 + TS - e) / H, (x0 + TS - e) / W, 1 - (y0 + e) / H]; }
