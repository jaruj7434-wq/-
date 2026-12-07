  // ---------- 解禁演出「ドパガキ降臨」(タイトル → この演出 → DANGER) ----------
  // 虹色の後光・金の巨大文字・カットイン・紙吹雪。タップで飛ばせる(1.2秒後から)
  const KOURIN_T = 7.2;
  const FK = '"Dela Gothic One", ' + FS;   // 演出だけ、極太の見出し書体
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
    ctx.font = `400 ${size}px ${FK}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (o.ls || 0) + 'px';
    const g = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
    if (o.rainbow) { for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(i * 55 + o.rainbow * 200) % 360},100%,62%)`); }
    else { g.addColorStop(0, '#fffbe0'); g.addColorStop(0.35, '#ffd84a'); g.addColorStop(0.55, '#c88a10'); g.addColorStop(0.75, '#ffe680'); g.addColorStop(1, '#b06a00'); }
    ctx.lineJoin = 'round';
    ctx.shadowColor = o.glow || 'rgba(255,200,60,0.95)'; ctx.shadowBlur = size * 0.5;
    ctx.strokeStyle = o.edge || '#3a0a00'; ctx.lineWidth = size * (size < 40 ? 0.1 : 0.16); ctx.strokeText(str, 0, 0);
    ctx.shadowBlur = 0; if (size >= 40) { ctx.strokeStyle = '#fff6c8'; ctx.lineWidth = size * 0.04; ctx.strokeText(str, 0, 0); }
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
      const s1 = slam(T, 0.95); if (s1) goldText('STAGE UNLOCK', W / 2, 140, 29, { sc: s1, ls: 0 });
      const s2 = slam(T, 1.25, 0.25); if (s2) goldText('解禁', W / 2, 280, 150, { sc: s2, rot: -0.06 });
      const s3 = slam(T, 1.8); if (s3) goldText('第五夜', W / 2, 410, 60, { sc: s3, ls: 6 });
      if (T > 2.1) goldText('全ステージ制覇', W / 2, 478, 32, { a: Math.min(1, (T - 2.1) * 4), ls: 2, glow: 'rgba(255,255,255,0.8)' });
    } else if (T < 3.6) {   // ③ 警告:赤い画面に「超激熱」
      const on = Math.floor(T * 12) % 2 === 0;
      ctx.fillStyle = on ? '#c4000c' : '#3a0004'; ctx.fillRect(0, 0, W, H);
      stripes(120, T * 3); stripes(H - 136, -T * 3);
      const s = slam(T, 3.02, 0.16); if (s) goldText('超激熱', W / 2, H / 2, 112, { sc: s, rot: 0.05, edge: '#000', glow: 'rgba(255,40,30,1)' });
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
      const s1 = slam(T, 4.15, 0.2); if (s1) goldText('ドパガキ', W / 2, 565, 84, { sc: s1, ls: 0, rainbow: t, glow: 'rgba(255,60,200,1)' });
      const s2 = slam(T, 4.75, 0.24); if (s2) goldText('降臨', W / 2, 300, 170, { sc: s2, rot: -0.08, glow: 'rgba(255,80,220,1)' });
      if (T > 5.6) goldText('タップで、逃げろ', W / 2, 622, 16, { a: 0.5 + Math.sin(t * 6) * 0.4, glow: 'rgba(0,0,0,0)' });
    }
    // 紙吹雪
    for (const c of confetti) { ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.r); ctx.globalAlpha = Math.min(1, c.life); ctx.fillStyle = c.c; ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h); ctx.restore(); }
    // 白い閃光
    for (const f of [0.9, 1.25, 3.0, 3.6, 4.75]) if (T > f && T < f + 0.18) { ctx.fillStyle = `rgba(255,255,255,${(f + 0.18 - T) / 0.18 * 0.9})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
    if (T > KOURIN_T - 0.5) { ctx.fillStyle = `rgba(255,255,255,${(T - KOURIN_T + 0.5) / 0.5})`; ctx.fillRect(-20, -20, W + 40, H + 40); }
    ctx.restore();
    if (T > 1.2 && T < KOURIN_T - 0.6) text('タップでスキップ', W - 12, H - 14, 10, '#fff', { w: 600, a: 0.45, align: 'right' });
  }
  // 演出の音:ゆがませた重低音・金属音・ノイズのうねり(かわいくならないよう、高い電子音は使わない)
  let distCurve = null;
  function dist(k = 6) {
    if (!distCurve) { const n = 1024; distCurve = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; distCurve[i] = Math.tanh(x * k); } }
    const ws = actx.createWaveShaper(); ws.curve = distCurve; ws.oversample = '2x'; return ws;
  }
  // ゆがんだ和音(低い音を、少しずつずらして重ねる)
  function heavy(freqs, dur, v, bend = 1, delay = 0, cut = 2200) {
    if (!actx) return;
    const t = actx.currentTime + delay, ws = dist(), lp = actx.createBiquadFilter(), g = actx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.setValueAtTime(v, t + dur * 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    ws.connect(lp).connect(g).connect(master);
    for (const f of freqs) for (const d of [1, 1.012, 0.988]) {
      const o = actx.createOscillator(), og = actx.createGain(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * d, t); if (bend !== 1) o.frequency.exponentialRampToValueAtTime(f * d * bend, t + dur);
      og.gain.value = 0.45; o.connect(og).connect(ws); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  // ドォン:沈みこむ重低音+破裂音
  function boom(v = 1, delay = 0) {
    if (!actx) return;
    const t = actx.currentTime + delay, o = actx.createOscillator(), g = actx.createGain(), ws = dist();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(26, t + 1.0);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
    o.connect(ws).connect(g).connect(master); o.start(t); o.stop(t + 1.6);
    noise(1.0, 0.95 * v, 2400, 'lowpass', delay, 80); noise(0.3, 0.7 * v, 4000, 'highpass', delay);
  }
  // ガキィン:鉄をたたいたような、耳ざわりな金属音
  function clang(v = 1, delay = 0) {
    [233, 587, 1123, 1667, 2389, 3301].forEach((f, i) => osc('square', f, 1.4 - i * 0.15, 0.07 * v, f * 0.985, delay));
    noise(0.5, 0.6 * v, 3000, 'bandpass', delay, 1200, 3);
  }
  // ゴォォ:だんだん上がっていくノイズのうねり
  function riser(dur, v = 1, delay = 0) {
    noise(dur, 0.7 * v, 250, 'bandpass', delay, 7000, 2);
    heavy([45, 47], dur, 0.35 * v, 6, delay, 3000);
  }
  function kourinSfx(T, rdt) {
    const at = x => T > x && T - rdt <= x;
    if (at(0.05)) { playBuf('glitch', { vol: 1.2, dur: 0.9, rate: 0.8 }); riser(0.85, 1); }
    if (at(0.9)) { boom(1.0); clang(0.8); playBuf('impact', { vol: 1.2 }); }
    if (at(1.25)) { boom(1.3); heavy([41.2, 61.7, 82.4], 1.7, 0.6); playBuf('doom', { vol: 1.2, dur: 1.8 }); }   // 解禁
    if (at(1.8)) { boom(0.7); heavy([55, 82.4], 0.7, 0.4, 0.8); clang(0.5); }
    if (at(2.3)) { riser(0.7, 0.8); }
    if (at(3.0)) { boom(1.2); playBuf('bigalarm', { vol: 1.5, dur: 0.6 }); heavy([110, 116.5], 0.6, 0.5, 0.5); }   // 超激熱(わざとずらした不協和音)
    if (at(3.6)) { riser(0.5, 1.2); noise(0.5, 0.8, 600, 'bandpass', 0, 6000, 1); }
    if (at(4.15)) { boom(1.2); clang(0.7); playBuf('impact', { vol: 1.3 }); playBuf('giggle', { vol: 1.5, offset: 0.1, dur: 2.4, rate: 0.85 }); }   // ドパガキ(笑い声を低く)
    if (at(4.75)) { boom(1.5); boom(1.0, 0.18); heavy([36.7, 55, 73.4, 77.8], 2.3, 0.65, 0.9); clang(0.9); playBuf('doom', { vol: 1.3 }); }   // 降臨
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

