// わかりやすいお手本人形（ピクトグラム風）
// ・手前の手足＝濃い色、奥の手足＝うすい色 → どちらの足を上げているか一目でわかる
// ・太い胴体／足先／手／顔の向き（目）／床の線と影／壁（空気いす）
import { joints } from './coach.js';

const HR = 0.12;
export function drawPerson(ctx, pose, gx, gy, sc, { ink = '#111', far = 'rgba(17,17,17,0.38)', ground = true, outline = null } = {}) {
  const J = joints(pose), pts = [J.pl, J.sc, J.head, ...J.ln, ...J.lf, ...J.an, ...J.af];
  const minY = Math.min(...pts.map((q) => q.y));
  const cx = pose.front ? 0 : (J.pl.x + J.sc.x + J.ln[2].x + J.lf[2].x) / 4;
  const lift = Math.max(0, pose.lift || 0), sh = pose.shift || 0;
  const X = (q) => gx + (q.x - cx + sh) * sc, Y = (q) => gy - (q.y - minY + lift) * sc;
  const L = (w) => w * sc;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  // 床・影・壁
  if (ground) {
    const xs = pts.map((q) => X(q)), x0 = Math.min(...xs) - L(0.12), x1 = Math.max(...xs) + L(0.12);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; const k = 1 - Math.min(0.6, lift * 1.4);
    ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, gy + L(0.02), (x1 - x0) / 2 * k, L(0.05), 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = L(0.035); ctx.beginPath(); ctx.moveTo(x0 - L(0.1), gy + L(0.06)); ctx.lineTo(x1 + L(0.1), gy + L(0.06)); ctx.stroke();
  }
  if (pose.wall) { ctx.fillStyle = far; ctx.fillRect(X(J.pl) - L(0.24), Y(J.head) - L(0.25), L(0.07), gy - Y(J.head) + L(0.3)); }

  const limb = (a, w0, w1, col) => { // 太さが先に向かって細くなる手足
    ctx.strokeStyle = col; ctx.lineWidth = L(w0); ctx.beginPath(); ctx.moveTo(X(a[0]), Y(a[0])); ctx.lineTo(X(a[1]), Y(a[1])); ctx.stroke();
    ctx.lineWidth = L(w1); ctx.beginPath(); ctx.moveTo(X(a[1]), Y(a[1])); ctx.lineTo(X(a[2]), Y(a[2])); ctx.stroke();
  };
  const foot = (a, col, side = 1) => { // すねに直角、前向きの足先
    const dx = a[2].x - a[1].x, dy = a[2].y - a[1].y, n = Math.hypot(dx, dy) || 1;
    let fx = -dy / n, fy = dx / n; // すね方向を90°回転
    if (J.front) { fx = side * 0.6; fy = 0; } else if (fx < 0) { fx = -fx; fy = -fy; }
    ctx.strokeStyle = col; ctx.lineWidth = L(0.1); ctx.beginPath(); ctx.moveTo(X(a[2]), Y(a[2]));
    ctx.lineTo(X({ x: a[2].x + fx * 0.15, y: a[2].y + fy * 0.15 }), Y({ x: a[2].x + fx * 0.15, y: a[2].y + fy * 0.15 })); ctx.stroke();
  };
  const hand = (a, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(a[2]), Y(a[2]), L(0.065), 0, Math.PI * 2); ctx.fill(); };
  const torso = (col) => {
    ctx.strokeStyle = col; ctx.lineWidth = L(0.24); ctx.beginPath(); ctx.moveTo(X(J.pl), Y(J.pl)); ctx.lineTo(X(J.sc), Y(J.sc)); ctx.stroke();
    if (J.front) { ctx.lineWidth = L(0.2); ctx.beginPath(); ctx.moveTo(X(J.an[0]), Y(J.an[0])); ctx.lineTo(X(J.af[0]), Y(J.af[0])); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(J.ln[0]), Y(J.ln[0])); ctx.lineTo(X(J.lf[0]), Y(J.lf[0])); ctx.stroke(); }
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(J.head), Y(J.head), L(HR), 0, Math.PI * 2); ctx.fill();
  };
  const body = (near, farC, pass) => {
    if (J.front) { // 正面：両側とも同じ濃さ
      for (const k of ['ln', 'lf']) { limb(J[k], 0.17, 0.14, near); foot(J[k], near, J[k][0].x >= 0 ? 1 : -1); }
      torso(near);
      for (const k of ['an', 'af']) { limb(J[k], 0.12, 0.1, near); hand(J[k], near); }
      return;
    }
    limb(J.af, 0.12, 0.1, farC); hand(J.af, farC); limb(J.lf, 0.17, 0.14, farC); foot(J.lf, farC);
    torso(near);
    limb(J.ln, 0.17, 0.14, near); foot(J.ln, near); limb(J.an, 0.12, 0.1, near); hand(J.an, near);
    if (!pass) { // 顔の向き（目）
      const dx = J.head.x - J.sc.x, dy = J.head.y - J.sc.y, n = Math.hypot(dx, dy) || 1;
      const ex = J.head.x + (dy / n) * 0.055 + (dx / n) * 0.02, ey = J.head.y - (dx / n) * 0.055 + (dy / n) * 0.02;
      ctx.fillStyle = outline || '#ffd21f'; ctx.beginPath(); ctx.arc(X({ x: ex, y: ey }), Y({ x: ex, y: ey }), L(0.028), 0, Math.PI * 2); ctx.fill();
    }
  };
  body(ink, far, false);
  ctx.restore();
}

// 動きの方向を示す太い矢印
export function bigArrow(ctx, x, y, dx, dy, len, fill = '#e8262b', edge = '#111') {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(dy, dx));
  const L = len; ctx.fillStyle = fill; ctx.strokeStyle = edge; ctx.lineWidth = L * 0.09; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(L, 0); ctx.lineTo(L * 0.15, -L * 0.62); ctx.lineTo(L * 0.15, -L * 0.26); ctx.lineTo(-L, -L * 0.26); ctx.lineTo(-L, L * 0.26); ctx.lineTo(L * 0.15, L * 0.26); ctx.lineTo(L * 0.15, L * 0.62); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
}
