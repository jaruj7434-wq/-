  // ---------- 解禁演出「ドパガキ降臨」(タイトル → この演出 → DANGER) ----------
  // 虹色の後光・金の巨大文字・カットイン・紙吹雪。タップで飛ばせる(1.2秒後から)
  const KOURIN_T = 7.2;
  let confetti = [];
  function burst(n, x, y, sp) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random());
      confetti.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, r: Math.random() * 6, vr: (Math.random() - 0.5) * 12, w: 4 + Math.random() * 6, h: 8 + Math.random() * 8, c: `hsl(${Math.floor(Math.random() * 360)},100%,${55 + Math.random() * 15}%)`, life: 2.5 + Math.random() });
    }
  }
  // 金の文字(上から下へ金色のグラデーション、太いふち、外側に光)
  function goldText(str, x, y, size, o = {}) {
    str = L(str);
    ctx.save();
    ctx.translate(x, y); if (o.rot) ctx.rotate(o.rot); if (o.sc) ctx.scale(o.sc, o.sc);
    ctx.globalAlpha = o.a == null ? 1 : Math.max(0, Math.min(1, o.a));
    ctx.font = `800 ${size}px ${FS}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (o.ls || 0) + 'px';
    const g = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    if (o.rainbow) { for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(i * 55 + o.rainbow * 200) % 360},100%,62%)`); }
    else { g.addColorStop(0, '#fffbe0'); g.addColorStop(0.35, '#ffd84a'); g.addColorStop(0.55, '#c88a10'); g.addColorStop(0.75, '#ffe680'); g.addColorStop(1, '#b06a00'); }
    ctx.lineJoin = 'round';
    ctx.shadowColor = o.glow || 'rgba(255,200,60,0.95)'; ctx.shadowBlur = size * 0.5;
    ctx.strokeStyle = o.edge || '#3a0a00'; ctx.lineWidth = size * 0.16; ctx.strokeText(str, 0, 0);
    ctx.shadowBlur = 0; ctx.strokeStyle = '#fff6c8'; ctx.lineWidth = size * 0.04; ctx.strokeText(str, 0, 0);
    ctx.fillStyle = g; ctx.fillText(str, 0, 0);
    ctx.restore();
  }
  // 中心から回る虹色の後光
  function rays(cx, cy, t, a, n = 24) {
    ctx.save(); ctx.globalAlpha = a; ctx.translate(cx, cy); ctx.rotate(t * 0.9);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = `hsl(${(i * 360 / n + t * 160) % 360},100%,${i % 2 ? 50 : 62}%)`;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 900, (i / n) * Math.PI * 2, ((i + 0.5) / n) * Math.PI * 2); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // 集中線(スピード感)
  function speedLines(cx, cy, a, col = '#fff') {
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = col;
    for (let i = 0; i < 70; i++) {
      const ang = Math.random() * Math.PI * 2, r0 = 120 + Math.random() * 120;
      ctx.lineWidth = 1 + Math.random() * 3;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0); ctx.lineTo(cx + Math.cos(ang) * 700, cy + Math.sin(ang) * 700); ctx.stroke();
    }
    ctx.restore();
  }
  // 文字がたたきつけられる動き:大きく → ちょうどの大きさで、少し跳ね返る
  const slam = (T, t0, d = 0.22) => { const u = (T - t0) / d; return u < 0 ? null : u < 1 ? 3.2 - 2.2 * u * u : 1 + Math.sin(Math.min(1, u - 1) * Math.PI * 3) * 0.06 * Math.max(0, 1.6 - u); };
  function drawKourin(T, t) {
    const sk = shake * shake * 14, jx = (Math.random() - 0.5) * sk, jy = (Math.random() - 0.5) * sk;
    ctx.save(); ctx.translate(jx, jy);
    ctx.fillStyle = '#000'; ctx.fillRect(-20, -20, W + 40, H + 40);
    if (T < 0.9) {   // ① 暗転 → 画面が乱れて、虹色の線が走る
      for (let i = 0; i < 14; i++) { if (Math.random() < 0.5) continue; ctx.fillStyle = `hsla(${Math.random() * 360},100%,60%,${0.2 + T * 0.6})`; ctx.fillRect(0, Math.random() * H, W, 2 + Math.random() * 10); }
      text('……', W / 2, H / 2, 30, '#fff', { a: 0.6 + Math.random() * 0.4 });
    } else if (T < 3.0) {   // ② 解禁:後光と金の文字
      rays(W / 2, H * 0.42, t, Math.min(1, (T - 0.9) * 4) * 0.85);
      const g = ctx.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.42, 420); g.addColorStop(0, 'rgba(255,255,255,0.65)'); g.addColorStop(0.4, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.7)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const s1 = slam(T, 0.95); if (s1) goldText('STAGE UNLOCK', W / 2, 150, 30, { sc: s1, ls: 3 });
      const s2 = slam(T, 1.25, 0.25); if (s2) goldText('解禁', W / 2, 280, 120, { sc: s2, rot: -0.06 });
      const s3 = slam(T, 1.8); if (s3) goldText('― 第五夜 ―', W / 2, 400, 34, { sc: s3, ls: 6 });
      if (T > 2.1) goldText('全ステージ制覇、おめでとう', W / 2, 452, 17, { a: Math.min(1, (T - 2.1) * 4), ls: 2, glow: 'rgba(255,255,255,0.8)' });
    } else if (T < 3.6) {   // ③ 警告:赤い画面に「超激熱」
      const on = Math.floor(T * 12) % 2 === 0;
      ctx.fillStyle = on ? '#c4000c' : '#3a0004'; ctx.fillRect(0, 0, W, H);
      stripes(120, T * 3); stripes(H - 136, -T * 3);
      const s = slam(T, 3.02, 0.16); if (s) goldText('超激熱', W / 2, H / 2, 86, { sc: s, rot: 0.05, edge: '#000', glow: 'rgba(255,40,30,1)' });
    } else {   // ④ カットイン:虹の目の顔 → 「ドパガキ」「降臨」
      rays(W / 2, H * 0.4, t * 1.6, 0.9, 30);
      speedLines(W / 2, H * 0.4, 0.55);
      if (faceImg.complete && faceImg.naturalWidth) {
        const u = Math.min(1, (T - 3.6) / 0.3), ez = 1 - Math.pow(1 - u, 3);
        const sz = H * (0.9 + (T - 3.6) * 0.06), x = W / 2 - sz / 2 + (1 - ez) * W * 1.2, y = H * 0.38 - sz / 2;
        ctx.save(); ctx.beginPath(); ctx.moveTo(0, 60); ctx.lineTo(W, 20); ctx.lineTo(W, 470); ctx.lineTo(0, 510); ctx.closePath(); ctx.clip();
        ctx.drawImage(faceImg, x, y, sz, sz);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + 0.2 * Math.sin(t * 20); ctx.drawImage(faceImg, x + 6, y, sz, sz);
        ctx.restore();
        ctx.save(); ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 5; ctx.shadowColor = '#ffd84a'; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.moveTo(0, 60); ctx.lineTo(W, 20); ctx.moveTo(W, 470); ctx.lineTo(0, 510); ctx.stroke(); ctx.restore();
      }
      const s1 = slam(T, 4.15, 0.2); if (s1) goldText('ドパガキ', W / 2, 560, 50, { sc: s1, ls: 2, rainbow: t });
      const s2 = slam(T, 4.75, 0.24); if (s2) goldText('降臨', W / 2, 300, 150, { sc: s2, rot: -0.08, glow: 'rgba(255,80,220,1)' });
      if (T > 5.6) goldText('タップで、逃げろ', W / 2, 610, 14, { a: 0.5 + Math.sin(t * 6) * 0.4, glow: 'rgba(0,0,0,0)' });
    }
    // 紙吹雪
    for (const c of confetti) { ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.r); ctx.globalAlpha = Math.min(1, c.life); ctx.fillStyle = c.c; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); ctx.restore(); }
    // 白い閃光
    for (const f of [0.9, 1.25, 3.0, 3.6, 4.75]) if (T > f && T < f + 0.18) { ctx.fillStyle = `rgba(255,255,255,${(f + 0.18 - T) / 0.18 * 0.9})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
    if (T > KOURIN_T - 0.5) { ctx.fillStyle = `rgba(255,255,255,${(T - KOURIN_T + 0.5) / 0.5})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
    ctx.restore();
    if (T > 1.2 && T < KOURIN_T - 0.6) text('タップでスキップ', W - 12, H - 14, 10, '#fff', { w: 600, a: 0.45, align: 'right' });
  }
  // 演出の音(実録の音+合成のファンファーレ)
  function kourinSfx(T, rdt) {
    const at = x => T > x && T - rdt <= x;
    if (at(0.05)) { if (!playBuf('glitch', { vol: 1.0, dur: 0.9 })) sfx.rewind(); osc('sawtooth', 90, 0.85, 0.08, 1600); }
    if (at(0.9)) { if (!playBuf('impact', { vol: 1.0 })) sfx.impact(); noise(0.6, 0.5, 6000, 'highpass'); }
    if (at(1.25)) { osc('sine', 50, 0.8, 0.9, 30); [523, 659, 784, 1047].forEach((f, i) => osc('square', f, 0.5, 0.06, null, i * 0.07)); }
    if (at(1.8)) [784, 988, 1175, 1568].forEach((f, i) => { osc('square', f, 0.35, 0.05, null, i * 0.06); osc('triangle', f / 2, 0.5, 0.06, null, i * 0.06); });
    if (at(2.2)) [1047, 1319, 1568, 2093].forEach((f, i) => osc('sine', f, 0.9, 0.05, null, i * 0.05));
    if (at(3.0)) { if (!playBuf('bigalarm', { vol: 1.2, dur: 0.6 })) sfx.alarm(true); osc('sawtooth', 220, 0.6, 0.1, 110); }
    if (at(3.6)) { osc('sawtooth', 200, 0.5, 0.12, 2400); noise(0.5, 0.6, 800, 'bandpass', 0, 5000, 1); }
    if (at(4.15)) { if (!playBuf('impact', { vol: 1.1 })) sfx.impact(); playBuf('giggle', { vol: 1.4, offset: 0.1, dur: 2.4, rate: 1.05 }); }
    if (at(4.75)) { osc('sine', 45, 1.2, 1.0, 28); noise(0.8, 0.9, 2400, 'lowpass', 0, 200); [262, 330, 392, 523, 659, 784].forEach((f, i) => osc('sawtooth', f, 1.4, 0.035, f * 1.002, i * 0.02)); }
  }
  function updateKourin(rdt) {
    const T = stateT;
    look = Math.PI; NU.mode = 'stand'; NU.s = -10.4; nurse.visible = true;
    kourinSfx(T, rdt);
    if ([0.9, 1.25, 3.0, 4.15, 4.75].some(x => T > x && T - rdt <= x)) shake = Math.max(shake, 0.9);
    if (T > 1.25 && T - rdt <= 1.25) burst(70, W / 2, 280, 380);
    if (T > 4.75 && T - rdt <= 4.75) { burst(90, W / 2, 300, 460); burst(30, 30, 640, 300); burst(30, W - 30, 640, 300); }
    for (const c of confetti) { c.vy += 520 * rdt; c.vx *= 0.99; c.x += c.vx * rdt; c.y += c.vy * rdt; c.r += c.vr * rdt; c.life -= rdt; }
    confetti = confetti.filter(c => c.life > 0 && c.y < H + 40);
    if (T > KOURIN_T) { confetti = []; setState('intro'); }
  }

