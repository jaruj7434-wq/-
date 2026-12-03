  // 字幕:誰かの声は『』、心の声はそのまま
  function drawSub() {
    if (!sub) return;
    const a = Math.min(1, sub.t * 4, (sub.dur - sub.t) * 3);
    if (sub.voice) {
      const s2 = LANG === 'ja' ? '『' + L(sub.text) + '』' : '“' + L(sub.text) + '”';
      const jx = Math.random() < 0.15 ? (Math.random() - 0.5) * 4 : 0;
      ctx.save(); ctx.globalAlpha = a * 0.5; ctx.fillStyle = '#000'; ctx.fillRect(0, 186, W, 40); ctx.restore();
      text(s2, W / 2 + jx, 206, 20, '#efe6d0', { a, ls: 3, glow: 'rgba(200,40,30,0.55)' });
    } else text(sub.text, W / 2, 206, 18, '#d9d4cc', { a, ls: 5 });
  }
  function skiOverlay(t) {   // スキー板の先(画面の下)
    const sw = Math.sin(stepPhase * Math.PI * 0.5), yy = H + 6 - camY * 40 + Math.abs(Math.sin(stepPhase * Math.PI)) * 3;
    ctx.save(); ctx.translate(lat * 16 + sw * 6, 0);
    for (const sx of [-1, 1]) {
      const bx = W / 2 + sx * 58, tx = W / 2 + sx * 30;
      const g = ctx.createLinearGradient(0, yy - 140, 0, yy);
      g.addColorStop(0, '#d8352b'); g.addColorStop(1, '#7c1410');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(bx - 22, yy); ctx.lineTo(tx - 10, yy - 128); ctx.quadraticCurveTo(tx, yy - 146, tx + 10, yy - 128); ctx.lineTo(bx + 22, yy); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(bx - 2 + (tx - bx) * 0.2, yy - 40, 4, 40);
    }
    ctx.restore();
  }
  // 雪男が頭の上を飛び越える(飛びかかりをかわしたとき)
  function drawLeap() {
    if (!leap || !leapImg.complete || !leapImg.naturalWidth) return;
    const k = leap.t / 0.75, w = 420 * (1 + Math.sin(Math.PI * k) * 0.5), h = w * leapImg.naturalHeight / leapImg.naturalWidth;
    const x = W / 2 + leap.dir * (-1 + 2 * k) * 300 - w / 2, y = 260 - Math.sin(Math.PI * k) * 230 - h / 2;
    ctx.save(); ctx.globalAlpha = Math.min(1, (1 - k) * 4);
    if (leap.dir > 0) { ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(leapImg, 0, 0, w, h); } else ctx.drawImage(leapImg, x, y, w, h);
    ctx.restore();
  }
  // 円を描く見本(指先の光が円の上を回る)
  function spinIcon(cx, cy, t, a, hot) {
    ctx.save(); ctx.globalAlpha = a;
    ctx.strokeStyle = hot ? C.gold : 'rgba(255,255,255,0.85)'; ctx.lineWidth = 6; ctx.shadowColor = hot ? 'rgba(242,193,78,0.9)' : 'rgba(0,0,0,0.7)'; ctx.shadowBlur = hot ? 18 : 8;
    ctx.beginPath(); ctx.arc(cx, cy, 40, -Math.PI / 2 + 0.35, Math.PI * 1.5 - 0.1); ctx.stroke();
    const ea = Math.PI * 1.5 - 0.1, ex = cx + Math.cos(ea) * 40, ey = cy + Math.sin(ea) * 40;
    ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.moveTo(ex + 10, ey); ctx.lineTo(ex - 6, ey - 10); ctx.lineTo(ex - 6, ey + 10); ctx.closePath(); ctx.fill();
    const fa = -Math.PI / 2 + (t * 2.2 % 1) * Math.PI * 2, fx = cx + Math.cos(fa) * 40, fy = cy + Math.sin(fa) * 40;
    const g = ctx.createRadialGradient(fx, fy, 1, fx, fy, 15); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.shadowBlur = 0; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, 15, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    // フィルム粒子
    ctx.save(); ctx.globalAlpha = 0.07; ctx.globalCompositeOperation = 'overlay';
    const ox = Math.random() * 128, oy = Math.random() * 128;
    for (let y = -oy; y < H; y += 128) for (let x = -ox; x < W; x += 128) ctx.drawImage(grain, x, y);
    ctx.restore();
    if (state === 'run' && !(cur && (cur.type === 'tunnel' || cur.type === 'light'))) skiOverlay(t);
    drawLeap();
    vignette(0.72);
    if (danger > 0.05) {
      const pulse = 0.5 + 0.5 * Math.sin(t * (4 + danger * 8));
      vignette(Math.min(0.75, danger * (0.35 + pulse * 0.35)), true);
    }
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.35})`; ctx.fillRect(0, 0, W, H); }

    if (state === 'title') {
      const g = ctx.createLinearGradient(0, H * 0.45, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.85)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // タイトル「逃げろ」:大きな赤文字。ときどき蛍光灯のようにちらつく
      const fl = Math.sin(t * 17) + Math.sin(t * 5.3) > 1.6 ? 0.35 : 1;
      const jx = fl < 1 ? (Math.random() - 0.5) * 6 : 0;
      text('逃げろ', W / 2 + jx, 165, 96, '#e02a22', { ls: 6, a: fl, glow: 'rgba(224,42,34,0.75)' });
      text('逃げろ', W / 2 + jx, 165, 96, '#e02a22', { ls: 6, a: fl * 0.9 });
      ctx.fillStyle = C.red; ctx.fillRect(W / 2 - 30, 232, 60, 1.5);
      text('雪山', W / 2, 262, 22, C.ink, { ls: 8 });
      text('― 第四夜 ―', W / 2, 292, 12, C.ink, { w: 600, a: 0.75, ls: 4 });
      text('一度でもミスしたら、終わり。', W / 2, 340, 13, C.red, { w: 600, ls: 3, a: 0.9 });
      text('タップでスタート', W / 2, 500, 17, C.ink, { a: 0.55 + Math.sin(t * 3) * 0.4, ls: 3 });
      text('音が出ます。イヤホン推奨', W / 2, 532, 11, C.ink, { w: 600, a: 0.6 });
      if (best) text(best.time ? (LANG === 'ja' ? 'ベストタイム ' + best.time.toFixed(1) + '秒' : 'Best time ' + best.time.toFixed(1) + 's') : (LANG === 'ja' ? '最高到達 ' : 'Best: ') + best.prog + '%', W / 2, 560, 11, C.gold, { w: 600, a: 0.8 });
      return;
    }
    if (state === 'intro' && stateT < PRE_T) {   // 予兆:吹雪の山頂
      const k = Math.min(1, stateT / PRE_T);
      ctx.fillStyle = `rgba(0,0,0,${0.1 + k * 0.3})`; ctx.fillRect(0, 0, W, H);
      const a1 = Math.min(1, Math.max(0, stateT * 1.5)) * Math.min(1, Math.max(0, (PRE_T - 0.15 - stateT) * 3));
      text('吹雪の山頂', W / 2, 120, 15, '#d9d4cc', { a: a1 * 0.85, ls: 6, w: 600 });
      drawSub();
      return;
    }
    if (state === 'intro' && stateT < PRE_T + 2.8) {
      const ut = stateT - PRE_T;
      const a = Math.min(1, ut * 4) * (ut > 2.55 ? (2.8 - ut) * 4 : 1);
      // 警告灯のように点滅(警告音と同じ間隔)
      const on = (ut % ALARM_T) < ALARM_T * 0.6;
      if (on) { ctx.fillStyle = `rgba(190,0,0,${0.3 * a})`; ctx.fillRect(0, 0, W, H); }
      ctx.save(); ctx.globalAlpha = a * (on ? 1 : 0.35);
      ctx.strokeStyle = on ? 'rgba(255,40,30,0.95)' : 'rgba(120,20,16,0.8)'; ctx.lineWidth = on ? 18 : 12; ctx.shadowColor = '#ff2a1f'; ctx.shadowBlur = on ? 40 : 10; ctx.strokeRect(0, 0, W, H);
      ctx.restore();
      ctx.save(); ctx.globalAlpha = a * (on ? 1 : 0.55); stripes(70, ut); stripes(424, -ut); ctx.restore();
      text('▲  WARNING  ▲', W / 2, 118, 10, on ? '#ffd2cc' : C.ink, { a: a * (on ? 1 : 0.5), w: 600, ls: 4 });
      text('DANGER', W / 2, 150, on ? 48 : 44, on ? '#ff3b2f' : '#6a1410', { a, ls: 6, glow: on ? 'rgba(255,40,30,1)' : null });
      if (on) text('DANGER', W / 2, 150, 48, '#ff3b2f', { a: a * 0.8, ls: 6, glow: 'rgba(255,90,60,0.9)' });
      text('雪崩と雪男が、迫ってくる', W / 2, 186, 14, C.ink, { a: a * Math.min(1, ut * 2), w: 600, ls: 2 });
      text('指を動かして、回避しろ！', W / 2, 342, 19, C.gold, { a: a * Math.min(1, Math.max(0, ut - 0.5) * 3) });
      text('長押し・跳ぶ・しゃがむ・よける・円を描く', W / 2, 372, 11, C.ink, { a: a * Math.min(1, Math.max(0, ut - 0.8) * 3) * 0.8, w: 600, ls: 1 });
      return;
    }
    if (state === 'run' || state === 'intro') drawEvent(t);
    if (state === 'run' && (!cur || MASHY(cur.type))) {   // 滑っている間:いつも連打
      const g = Math.max(0, gauge), low = g < 0.3;
      const held = holding();
      text(held ? '加速中' : '長押しで、加速', W / 2, 440, 15, held ? C.gold : low ? C.red : C.ink, { w: 600, ls: 4 });
      ring(W / 2, 498, 32, held ? 1 : 0.6 + Math.sin(t * 6) * 0.3, held ? C.gold : C.ink, held ? 5 : 2);
      ctx.fillStyle = held ? C.gold : 'rgba(241,239,233,0.85)'; ctx.beginPath(); ctx.arc(W / 2, 498, held ? 21 : 18 + Math.sin(t * 6) * 2, 0, Math.PI * 2); ctx.fill();
      text(held ? '加速' : '長押し', W / 2, 499, 11, '#111', { w: 800 });
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(70, 590, W - 140, 4);
      ctx.fillStyle = low ? C.red : C.ink; ctx.fillRect(70, 590, (W - 140) * g, 4);
      text('スピード', 70, 577, 10, C.ink, { w: 600, align: 'left', a: 0.7 });
      text(L('ペース') + ' ' + '▮'.repeat(paceLvl + 1) + '▯'.repeat(3 - paceLvl), W - 70, 577, 10, paceLvl >= 2 ? C.red : C.ink, { w: 600, align: 'right', a: 0.8 });
    }
    if (popup) {
      const a = popup.t < 0.6 ? 1 : (0.9 - popup.t) / 0.3, yy = 300 - popup.t * 18;
      text(popup.text, W / 2, yy, 22, popup.color, { a, ls: 3 });
    }
    if (banner) { const a = Math.min(1, banner.t * 4, (1.8 - banner.t) * 3); heading(banner.text, a, 160, 22); }
    if (state === 'run' || state === 'ending') drawSub();
    if (state === 'run' && runTime > 0.5) text(LANG === 'ja' ? runTime.toFixed(1) + '秒   時速 ' + Math.round(v * 3.6) + 'km' : runTime.toFixed(1) + 's   ' + Math.round(v * 3.6) + ' km/h', 18, 22, 11, C.ink, { w: 600, a: 0.6, align: 'left' });

    if (state === 'dead') {
      if (stateT < 1.25) faceScare(stateT, 1, deadWhy === 'bear' ? bearImg : faceImg);
      else {
        const a = Math.min(1, (stateT - 1.25) * 4);
        ctx.fillStyle = `rgba(0,0,0,${0.94 * a})`; ctx.fillRect(0, 0, W, H);
        text('DEAD', W / 2, 300, 50, C.red, { a, ls: 12, glow: 'rgba(216,49,44,0.6)' });
        text(DEATH_MSG[deadWhy] || '', W / 2, 342, 13, C.ink, { a: a * 0.85, w: 600, ls: 2 });
      }
    }
    if (state === 'over' && result) {
      ctx.fillStyle = 'rgba(0,0,0,0.94)'; ctx.fillRect(0, 0, W, H);
      text('GAME OVER', W / 2, 150, 34, C.red, { ls: 6, glow: 'rgba(216,49,44,0.6)' });
      text(result.why, W / 2, 190, 13, C.ink, { w: 600, a: 0.8, ls: 2 });
      if (result.fin) text('あと少しで、逃げ切れた……', W / 2, 220, 12, C.gold, { w: 600, a: 0.85, ls: 2 });
      if (result.trap) text('左は、罠だった。', W / 2, 220, 13, C.gold, { w: 600, a: 0.9, ls: 3 });
      text('到達', W / 2, 262, 12, C.ink, { w: 600, a: 0.7 });
      text(result.prog + '%', W / 2, 310, 56, C.ink);
      if (newBest) text('最高到達を更新', W / 2, 388, 11, C.gold, { w: 600 });
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(70, 356, W - 140, 3);
      ctx.fillStyle = C.red; ctx.fillRect(70, 356, (W - 140) * result.prog / 100, 3);
      text('ミスは1回まで。もう一度、最初から。', W / 2, reviveBtn.hidden ? 470 : 420, 12, C.ink, { w: 600, a: 0.75 });
      if (stateT > 1.2 && reviveBtn.hidden) text('画面をタップで、すぐにもう一度', W / 2, 500, 11, C.gold, { w: 600, a: 0.5 + Math.sin(t * 3) * 0.35 });
    }
    if (state === 'ending') {   // トンネルの出口、白い光の中へ
      const T = stateT;
      if (T > 0.3) { ctx.fillStyle = `rgba(245,248,255,${Math.min(0.95, (T - 0.3) * 0.5)})`; ctx.fillRect(0, 0, W, H); }
      if (T > 1.2 && T < 3.6) heading('……抜けた', Math.min(1, (T - 1.2) * 3, (3.6 - T) * 3), 110, 22, '#1b1f27');
      if (T > 3.4) {
        ctx.fillStyle = `rgba(0,0,0,${Math.min(0.88, (T - 3.4) * 1.2)})`; ctx.fillRect(0, 0, W, H);
        text('SURVIVED', W / 2, 280, 40, C.green, { a: Math.min(1, Math.max(0, T - 3.6) * 2), ls: 8, glow: 'rgba(116,224,168,0.7)' });
        text('雪崩を、くぐり抜けた。', W / 2, 322, 14, C.ink, { a: Math.min(1, Math.max(0, T - 3.9) * 2) * 0.9, w: 600, ls: 3 });
      }
    }
    if (state === 'result' && result) {
      ctx.fillStyle = 'rgba(0,0,0,0.9)'; ctx.fillRect(0, 0, W, H);
      text('SURVIVED', W / 2, 130, 34, C.green, { ls: 6, glow: 'rgba(116,224,168,0.7)' });
      text('雪山から、逃げ切った。', W / 2, 168, 12, C.ink, { w: 600, a: 0.8, ls: 2 });
      text('クリアタイム', W / 2, 250, 12, C.ink, { w: 600, a: 0.7 });
      text(result.time.toFixed(1) + (LANG === 'ja' ? '秒' : 's'), W / 2, 300, 48, C.ink, { ls: 2 });
      text(newBest ? 'ベストタイム更新' : (LANG === 'ja' ? 'ベスト ' + best.time.toFixed(1) + '秒' : 'Best ' + best.time.toFixed(1) + 's'), W / 2, 346, 12, newBest ? C.gold : C.ink, { w: 600, a: 0.85 });
      text(LANG === 'ja' ? 'ルート:リフトのコース' : 'Route: The lift course', W / 2, 420, 12, C.ink, { w: 600, a: 0.7 });
      text('次は、もっと速く。', W / 2, 470, 13, C.gold, { w: 600, a: 0.85, ls: 2 });
    }
  }

  // 実写の顔が画面いっぱいに迫る(つかまったとき)
  function faceScare(T, strength, img = faceImg) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    if (img.complete && img.naturalWidth) {
      const z = 1.05 + Math.min(1, T * 3) * 0.35 + T * 0.1;
      const sz = H * z, jx = (Math.random() - 0.5) * 14 * strength, jy = (Math.random() - 0.5) * 14 * strength;
      const x = W / 2 - sz / 2 + jx, y = H * 0.42 - sz / 2 + jy;
      ctx.drawImage(img, x, y, sz, sz);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 * strength;   // 色ずれ
      ctx.drawImage(img, x + 8, y, sz, sz); ctx.restore();
      ctx.fillStyle = `rgba(120,0,0,${0.18 + Math.random() * 0.12})`; ctx.fillRect(0, 0, W, H);
      if (Math.random() < 0.25) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(0, Math.random() * H, W, 10 + Math.random() * 40); }
    } else { ctx.fillStyle = `rgba(160,0,0,${0.3 + Math.random() * 0.2})`; ctx.fillRect(0, 0, W, H); }
    if (T < 0.1) { ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(0, 0, W, H); }
  }
  function mashUi(title, sub2, prog, label, t, color = C.gold) {
    heading(title, 1, 92, 30, color);
    text(sub2, W / 2, 440, 15, C.ink, { w: 600, ls: 3 });
    tapIcon(W / 2, 498, t * 1.6, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(70, 590, W - 140, 4);
    ctx.fillStyle = color; ctx.fillRect(70, 590, (W - 140) * prog, 4);
    text(L(label) + ' ' + Math.round(prog * 100) + '%', 70, 577, 10, C.ink, { w: 600, align: 'left', a: 0.85 });
  }

  function drawEvent(t) {
    const e = cur;
    if (!e) return;
    const a = Math.min(1, e.t * 5);
    if (e.type === 'mash') heading(e.title, a);
    if (e.type === 'rush') {
      const gap = s - AV.s;
      heading(e.title, a, 92, 28, C.red);
      text(LANG === 'ja' ? '雪崩まで ' + Math.max(0, gap).toFixed(0) + 'm' : 'Avalanche ' + Math.max(0, gap).toFixed(0) + 'm', W / 2, 130, 12, gap < 6 ? C.red : C.ink, { w: 700, a: 0.9 });
    }
    if (OBST[e.type]) {
      const sp = e.type === 'spin';
      text(e.title, W / 2, 520, sp ? 52 : 48, sp ? C.gold : C.ink, { a: a * (0.85 + Math.sin(t * 10) * 0.15), ls: 4 });
      // 障害物までの距離:白い点が金色の帯に入った瞬間に指を動かす
      const d = e.s - s, [far, near] = e.zone, X = dd => W / 2 - 100 + (1 - dd / PRE[e.type]) * 200, by = 560;
      const inZone = d <= far && d >= near;
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(W / 2 - 100, by, 200, 3);
      ctx.fillStyle = inZone ? C.gold : 'rgba(242,193,78,0.45)'; ctx.fillRect(X(far), by - 3, X(near) - X(far), 9);
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(X(Math.max(0, d)), by + 1.5, inZone ? 6 : 4.5, 0, Math.PI * 2); ctx.fill();
      if (inZone) text('今', W / 2, by + 26, 12, C.gold, { w: 800 });
      if (sp) { spinIcon(W / 2, 400, t, a, inZone); text(HINT.spin, W / 2, 462, 13, inZone ? C.gold : C.ink, { a, w: 700 }); }
      else slideIcon(need(e), t, a);
    }
    if (e.type === 'pounce') {   // 縮む輪が、金色の輪に重なった瞬間にタップ
      const T = e.t, cx = W / 2, cy = 330;
      if (T > POUNCE.t0 - 0.5) heading(e.title, Math.min(1, (T - POUNCE.t0 + 0.5) * 4), 92, 28, C.red);
      const dots = Array.from({ length: POUNCE.n }, (_, i) => i < e.ring ? '●' : '○').join(' ');
      text(dots, W / 2, 128, 12, C.gold, { w: 600, a: 0.8, ls: 2 });
      const rg = pounceRing(e);
      if (rg) {
        const inBand = rg.r >= POUNCE.band[0] && rg.r <= POUNCE.band[1];
        ring(cx, cy, POUNCE.R, inBand ? 1 : 0.7, C.gold, inBand ? 7 : 4);
        ring(cx, cy, Math.max(1, rg.r), 1, inBand ? '#fff6d8' : C.red, 3);
        text(inBand ? 'タップ！' : '2回タップでかわせ', cx, cy + 92, inBand ? 18 : 13, inBand ? C.gold : C.ink, { w: 700, ls: 2 });
        tapIcon(cx, cy, t * 2, 0.6);
      } else if (e.ring < POUNCE.n && T > POUNCE.t0 - 0.5) text('2回タップでかわせ', cx, cy + 92, 13, C.ink, { w: 700, ls: 2, a: 0.8 });
    }
    if (e.type === 'bear') {
      if (e.t > 0.9 && !e.turn) {
        heading(e.title, Math.min(1, (e.t - 0.9) * 5), 92, 32, C.red);
        slideIcon('down', t * 1.4, 1);
      }
    }
    if (e.type === 'light' && e.t > 0) {
      const left = Math.max(0, LIGHT_T + 0.25 - e.t);
      mashUi(e.title, '限界まで、連打', e.prog || 0, '出口', t, C.gold);
      text(left.toFixed(1), W / 2, 150, 22, left < 1 ? C.red : C.ink, { w: 600 });
    }
    if (e.type === 'tunnel' && e.t > 2.0 && e.t < 2.35) { ctx.fillStyle = `rgba(0,0,0,${0.85 * Math.sin(Math.PI * (e.t - 2.0) / 0.35)})`; ctx.fillRect(0, 0, W, H); }
    if (e.type === 'choice') {
      heading(e.title, a);
      text('行きたい方のボタンを押せ', W / 2, 118, 11, C.ink, { a: a * 0.8, w: 600, ls: 2 });
      for (const [k, b, label] of [['L', CHOICE_BTN.L, '← 林のコース'], ['R', CHOICE_BTN.R, 'リフトのコース →']]) {
        const on = e.pick === k, dim = e.pick && !on;
        ctx.save(); ctx.globalAlpha = a * (dim ? 0.3 : 1);
        ctx.fillStyle = on ? 'rgba(242,193,78,0.9)' : 'rgba(0,0,0,0.55)';
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(b.x, b.y, b.w, b.h, 8) : ctx.rect(b.x, b.y, b.w, b.h); ctx.fill();
        ctx.strokeStyle = on ? C.gold : 'rgba(241,239,233,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
        ctx.restore();
        text(label, b.x + b.w / 2, b.y + b.h / 2, 15, on ? '#111' : C.ink, { a: a * (dim ? 0.3 : 1) });
      }
      const n = Math.max(1, 3 - Math.floor(e.t)), fr = e.t % 1;
      ring(W / 2, 400, 40, a * 0.5, C.ink, 1.5);
      ring(W / 2, 400, 40, a, C.red, 2.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - fr));
      text(String(n), W / 2, 402, 42, C.ink, { a, w: 600 });
    }
  }

  let last = performance.now();
  let manualMode = false, manualT = 0;   // 動画の書き出し用:時間を自分で進める
  function frame(now) {
    if (manualMode) { requestAnimationFrame(frame); return; }
    const dt = Math.min((now - last) / 1000, 1 / 20);
    last = now;
    update(dt);
    render3D(now / 1000, dt);
    draw(now / 1000);
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { ptrs.clear(); inp.key = false; } });
  // テスト・撮影用(URL に ?capture を付けたときだけ)
  if (/[?&]capture\b/.test(location.search)) {
    window.__capture = {
      state: () => state,
      info: () => ({ why: deadWhy, snd: Object.keys(SND).join(','), state, stateT: +stateT.toFixed(2), curT: cur ? +cur.t.toFixed(2) : null, s: +s.toFixed(2), route, cur: cur && cur.type, ring: cur && cur.type === 'pounce' ? cur.ring : null, deaths, runTime: +runTime.toFixed(2), gauge: +gauge.toFixed(2), result, evs: evs.map(e => e.type + ':' + e.st).join(' ') }),
      start(autoMode) { audio(); resetRun(); setState('intro'); auto = autoMode || false; },
      auto(m) { auto = m; },
      manual(on) { manualMode = on; manualT = performance.now() / 1000; },
      step(dt) { manualT += dt; update(dt); render3D(manualT, dt); draw(manualT); },
      // テスト用:時間を早送りして、条件を満たしたところで止める
      until(src, max = 6000, dt = 1 / 30) {
        manualMode = true; const f = new Function('i', 'return (' + src + ')');
        for (let k = 0; k < max; k++) {
          manualT += dt; update(dt);
          if (k % 3 === 0) render3D(manualT, dt * 3);
          if (f(this.info())) break;
        }
        render3D(manualT, dt); draw(manualT);
        return this.info();
      },
      frames(w, h, n, dt, ns) {
        manualMode = true; if (ns != null) { NU.s = ns; NU.mode = 'stand'; }
        renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
        const out = [];
        for (let i = 0; i < n; i++) { manualT += dt; update(dt); render3D(manualT, dt); out.push(gl.toDataURL('image/jpeg', 0.9)); }
        camera.aspect = W / H; camera.updateProjectionMatrix(); resize(); manualMode = false;
        return out;
      },
      // カバー画像用:好きな大きさで3D画面だけを描いて画像にする(店員の距離 ns)
      shot(w, h, ns) {
        if (ns != null) { NU.s = ns; NU.mode = 'stand'; }
        update(0.016); render3D(performance.now() / 1000, 0.5);
        renderer.setPixelRatio(1); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
        render3D(performance.now() / 1000, 0.5);
        const url = gl.toDataURL('image/jpeg', 0.92);
        camera.aspect = W / H; camera.updateProjectionMatrix(); resize();
        return url;
      },
      skip(toS) { s = toS; for (const e of evs) if (e.s < toS - 0.5 && e.st === 'wait') e.st = 'ok'; },
    };
  }
  setLang(LANG); setMute(muted);
  if (YT_URL) ytBtn.href = YT_URL;
  if (PLATFORM === 'crazygames') { shareBtn.hidden = true; copyBtn.hidden = true; }
  cgInit();
  resetRun();
  revived = false;
  setState('title');
  resize();
  requestAnimationFrame(frame);
})();
</script>
