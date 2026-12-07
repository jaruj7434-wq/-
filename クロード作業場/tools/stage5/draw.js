  // 点数はなし。逃げ切った時間(速いほど上)と、どこまで行けたか(%)だけを記録する
  const BEST_KEY = 'tousou-mall-best';
  function finish() {
    const time = runTime;
    result = { time };
    newBest = !best || !best.time || time < best.time;
    best = { time: newBest ? time : best.time, prog: 100 };
    store.set(BEST_KEY, best);
    const text = LANG === 'ja' ? `「逃げろ」第五夜 深夜モールから逃げ切った。\nタイム ${time.toFixed(1)}秒\n${SHARE_TAG} #ゆびさき工房\n${GAME_URL || location.href}` : `I escaped the Midnight Mall in ${time.toFixed(1)}s. #NIGERO\n${GAME_URL || location.href}`;
    shareBtn.href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text);
    copyBtn.dataset.text = text;
    setState('result');
    midgameAd();
  }
  function gameOver() {
    const prog = Math.min(99, Math.round(s / (route ? PATHS[route].total : PATHS.R.total) * 100));
    const fin = deadWhy === 'plug' || deadWhy === 'cable';
    result = { over: true, prog, why: DEATH_MSG[deadWhy] || '', fin, trap: deadWhy === 'screen' };
    newBest = !best || (!best.time && prog > (best.prog || 0));
    if (newBest) { best = { prog }; store.set(BEST_KEY, best); }
    const text = fin ? `「逃げろ」第五夜 深夜モール…最後の最後で、つかまった。\n${SHARE_TAG} #ゆびさき工房\n${GAME_URL || location.href}` : `「逃げろ」第五夜 深夜モール…${prog}%地点で、つかまった。\n${SHARE_TAG} #ゆびさき工房\n${GAME_URL || location.href}`;
    shareBtn.href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text);
    copyBtn.dataset.text = text;
    setState('over');
    if (!canRevive()) midgameAd();   // 「広告で再開」と途中広告は同じ場面で重ねない
  }

  againBtn.addEventListener('click', () => { if (adBusy) return; audio(); resetRun(); setState('intro'); });
  reviveBtn.addEventListener('click', async () => {
    if (adBusy || !canRevive()) return;
    audio(); adBusy = true; reviveBtn.disabled = againBtn.disabled = true;
    const ok = await cg.ad('rewarded');
    adBusy = false; reviveBtn.disabled = againBtn.disabled = false;
    if (ok) { revived = true; revive(); } else { reviveBtn.hidden = true; toast('広告を読み込めませんでした。あとでもう一度'); }
  });
  copyBtn.addEventListener('click', () => {
    const text = copyBtn.dataset.text || '';
    const ok = () => toast('コピーしました');
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, () => toast('コピーできませんでした'));
  });
  let toastTimer = 0;
  function toast(m) { toastEl.textContent = L(m); toastEl.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 1600); }
  // ---------- 3D 描画 ----------
  const pool = [];
  for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xdbe6ff, 0, 10, 2); scene.add(l); pool.push(l); }
  function render3D(t, dt) {
    const p = pathPos(path, s);
    const hy = yawOf(p.dx, p.dz);
    // 角を曲がる合図にまだ成功していなければ、まっすぐ前を向いたまま(勝手には曲がらない)
    const pendingTurn = evs.find(e => e.type === 'turn' && e.st !== 'ok' && e.s > s - 0.5 && e.s - s < 6);
    const lookAhead = rawPos(path, s + 2.6);
    const tyaw = state === 'run' && !pendingTurn ? yawOf(lookAhead.x - p.x, lookAhead.z - p.z) : state === 'run' ? yawOf(rawPos(path, s - 0.01).dx, rawPos(path, s - 0.01).dz) : hy;
    yaw = angLerp(yaw, tyaw + look, 1 - Math.exp(-dt * lookSpeed * 1.4));
    const run = state === 'run' && v > 1;
    const bob = run ? Math.sin(stepPhase * Math.PI) * 0.045 : 0;
    const sway = run ? Math.sin(stepPhase * Math.PI * 0.5) * 0.03 : 0;
    const rx = -p.dz, rz = p.dx;
    const sh = shake * shake * 0.08;
    camera.position.set(p.x + rx * (lat + sway) + (Math.random() - 0.5) * sh, 1.6 + camY + bob + extraY + (Math.random() - 0.5) * sh, p.z + rz * (lat + sway) + (Math.random() - 0.5) * sh);
    camera.rotation.set((run ? -0.02 + bob * 0.3 : 0) + pitch, yaw, (run ? sway * 0.6 : 0) + camRoll, 'YXZ');
    // 速いほど視界が広がる。目を見たときはぐにゃりとゆがみ、画面に吸い込まれるときは一気に広がる
    const fov = 72 + (run ? Math.max(0, v - 6) * 1.8 : 0) + hypnoK * Math.sin(t * 3.1) * 5 + warp * 40;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * (warp > 0 ? 10 : 4)); camera.updateProjectionMatrix(); }
    nearLight.position.set(camera.position.x, 2.2, camera.position.z);
    renderer.toneMappingExposure = 1.15 * (1 - 0.8 * lightsOut);
    // 近くの明かりに、本物の光を置く(数は固定)
    for (const L of lamps) {
      if (!L.ready) { L.mesh.getWorldPosition(L.pos); L.ready = true; }
      L.d = L.kind === 'off' ? 1e9 : L.pos.distanceToSquared(camera.position);
      const fl = L.kind === 'flick' || introFlick || hypnoK > 0.5;
      if (fl) {
        const n = Math.sin(t * 13 + L.seed) + Math.sin(t * 31.7 + L.seed * 2.3) + Math.sin(t * 3.1 + L.seed);
        L.mul = n > 1.2 ? 0.06 : n > 0.9 ? 0.5 : 1;
      } else L.mul = 1;
      L.mul *= 1 - lightsOut;
      if (L.mat.emissiveIntensity != null && L.mat !== M.lampOn) L.mat.emissiveIntensity = 2.4 * L.mul;
    }
    M.lampOn.emissiveIntensity = 2.4 * (1 - lightsOut);
    const near = lamps.filter(L => L.kind !== 'off').sort((a, b) => a.d - b.d).slice(0, pool.length);
    pool.forEach((l, i) => {
      const L = near[i];
      if (!L) { l.intensity = 0; return; }
      l.position.set(L.pos.x, L.pos.y - 0.25, L.pos.z);
      l.color.setHex(L.color); l.distance = L.dist;
      l.intensity = L.power * L.mul;
    });
    renderer.render(scene, camera);
  }

  // ---------- 2D(文字と合図) ----------

  const grain = document.createElement('canvas'); grain.width = grain.height = 128;
  { const g = grain.getContext('2d'), d = g.createImageData(128, 128); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }
  function text(str, x, y, size, color, o = {}) {
    str = L(str);
    if (PLATFORM === 'crazygames' && size < 13) size = Math.min(13, size * 1.2);
    ctx.save();
    ctx.globalAlpha = o.a == null ? 1 : Math.max(0, Math.min(1, o.a));
    ctx.font = `${o.w || 800} ${size}px ${FS}`;
    ctx.textAlign = o.align || 'center'; ctx.textBaseline = 'middle';
    if ('letterSpacing' in ctx) ctx.letterSpacing = (o.ls || 0) + 'px';
    if (o.glow) { ctx.shadowColor = o.glow; ctx.shadowBlur = size * 0.6; }
    else { ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 1; }
    ctx.fillStyle = color;
    ctx.fillText(str, x + (o.ls && (o.align || 'center') === 'center' ? o.ls / 2 : 0), y);
    ctx.restore();
  }
  function heading(str, a = 1, y = 92, size = 28, color = C.ink) {
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.red; ctx.fillRect(W / 2 - 22, y - 32, 44, 1.5); ctx.restore();
    text(str, W / 2, y, size, color, { a, ls: 2 });
  }
  function vignette(strength, red) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, red ? `rgba(120,0,0,${strength})` : `rgba(0,0,0,${strength})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function stripes(y, move = 0) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, y, W, 16); ctx.clip();
    ctx.fillStyle = '#b8231d'; ctx.fillRect(0, y, W, 16);
    ctx.fillStyle = '#1a0606';
    for (let x = -48 + ((move * 60) % 24 + 24) % 24; x < W + 20; x += 24) { ctx.beginPath(); ctx.moveTo(x, y + 16); ctx.lineTo(x + 12, y + 16); ctx.lineTo(x + 24, y); ctx.lineTo(x + 12, y); ctx.fill(); }
    ctx.restore();
  }
  function ring(x, y, r, a, color, lw = 2, from = -Math.PI / 2, to = Math.PI * 1.5) {
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, r, from, to); ctx.stroke(); ctx.restore();
  }
  function tapIcon(x, y, t, a = 1) {
    const p = (t * 2.2) % 1;
    ring(x, y, 26, a * 0.9, C.ink, 1.5);
    ring(x, y, 26 + p * 14, a * (1 - p), C.ink, 1.5);
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    text('TAP', x, y + 38, 9, C.ink, { a: a * 0.7, w: 600, ls: 3 });
  }
  function slideIcon(dir, t, a, label) {   // 指の動きの見本(電球のような指先が線に沿って動く)
    const vert = dir === 'up' || dir === 'down', sign = dir === 'up' || dir === 'left' ? -1 : 1;
    const cx = vert ? 300 : W / 2, cy = vert ? 400 : 445, len = 70;
    const p = (t * 1.4) % 1, e = p < 0.7 ? p / 0.7 : 1;
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = C.ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); vert ? (ctx.moveTo(cx, cy - len / 2), ctx.lineTo(cx, cy + len / 2)) : (ctx.moveTo(cx - len, cy), ctx.lineTo(cx + len, cy)); ctx.stroke();
    const ax = vert ? cx : cx + sign * len, ay = vert ? cy + sign * len / 2 : cy;
    ctx.beginPath(); vert ? (ctx.moveTo(ax - 6, ay - sign * 8), ctx.lineTo(ax, ay), ctx.lineTo(ax + 6, ay - sign * 8)) : (ctx.moveTo(ax - sign * 8, ay - 6), ctx.lineTo(ax, ay), ctx.lineTo(ax - sign * 8, ay + 6)); ctx.stroke();
    const fx = vert ? cx : cx - sign * len * 0.6 + sign * len * 1.6 * e, fy = vert ? cy - sign * len * 0.4 + sign * len * 0.9 * e : cy;
    const g = ctx.createRadialGradient(fx, fy, 1, fx, fy, 16); g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.5, 'rgba(255,236,180,0.85)'); g.addColorStop(1, 'rgba(255,220,150,0)');
    ctx.globalAlpha = a * (p < 0.85 ? 1 : (1 - p) / 0.15); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fx, fy, 16, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    text(label || HINT[dir], vert ? cx : cx, vert ? cy - len / 2 - 16 : cy - 22, 12, label ? '#ff9ae8' : C.gold, { a: label ? Math.min(1, a * 1.8) : a, w: label ? 800 : 600 });
  }
  function timerBar(frac, y = 116) {
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(W / 2 - 60, y, 120, 2);
    ctx.fillStyle = C.red; ctx.fillRect(W / 2 - 60, y, 120 * Math.max(0, 1 - frac), 2);
  }
  // 字幕:子どもの声は『』、心の声はそのまま
  function drawSub() {
    if (!sub) return;
    const a = Math.min(1, sub.t * 4, (sub.dur - sub.t) * 3);
    if (sub.voice) {
      const s2 = LANG === 'ja' ? '『' + L(sub.text) + '』' : '“' + L(sub.text) + '”';
      const jx = Math.random() < 0.15 ? (Math.random() - 0.5) * 4 : 0;
      ctx.save(); ctx.globalAlpha = a * 0.5; ctx.fillStyle = '#000'; ctx.fillRect(0, 186, W, 40); ctx.restore();
      text(s2, W / 2 + jx, 206, 20, '#f4e6ff', { a, ls: 3, glow: 'rgba(220,60,220,0.6)' });
    } else text(sub.text, W / 2, 206, 18, '#d9d4cc', { a, ls: 5 });
  }
  // 虹色のうず(目を見てしまったとき)
  function drawTouchFx() {   // 自動操作の指(撮影用)
    for (const f of touchFx) {
      if (f.kind === 'tap') { const u = f.t / 0.35; ring(f.x, f.y, 10 + u * 26, (1 - u) * 0.8, '#7fe3ff', 3); continue; }
      const u = Math.min(1, f.t / 0.35), a = f.t < 0.6 ? 1 : (0.9 - f.t) / 0.3;
      const dx = f.dir === 'left' ? -1 : f.dir === 'right' ? 1 : 0, dy = f.dir === 'up' ? -1 : f.dir === 'down' ? 1 : 0;
      const x0 = f.x - dx * 60, y0 = f.y - dy * 60, x1 = x0 + dx * 120 * u, y1 = y0 + dy * 120 * u;
      ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = '#7fe3ff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.shadowColor = 'rgba(127,227,255,0.9)'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x1 - dx * 16 - dy * 12, y1 - dy * 16 - dx * 12); ctx.lineTo(x1, y1); ctx.lineTo(x1 - dx * 16 + dy * 12, y1 - dy * 16 + dx * 12); ctx.stroke();
      ctx.fillStyle = '#e9fbff'; ctx.beginPath(); ctx.arc(x1, y1, 11, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      const lab = { up: '指を上へ ↑', down: '指を下へ ↓', left: '← 指を左へ', right: '指を右へ →' }[f.dir];
      text(lab, W / 2, f.y + (dy ? 92 : 44), 16, '#7fe3ff', { a, w: 800, glow: 'rgba(0,0,0,0.9)' });
    }
  }
  function revBadge(x, y, r, a, t) {   // 「逆」マーク(操作が逆の間ずっと出る)
    if (a <= 0) return;
    const pul = 1 + Math.sin(t * 8) * 0.06;
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(60,0,50,0.75)'; ctx.strokeStyle = '#ff6ad8'; ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.shadowColor = 'rgba(255,80,220,0.9)'; ctx.shadowBlur = Math.min(14, r * 0.4);
    ctx.beginPath(); ctx.arc(x, y, r * pul, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    text('逆', x, y + r * 0.04, r * 1.15, '#ff9ae8', { a, w: 800 });
  }
  function hypnoOverlay(t, k) {
    if (k < 0.02) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const cx = W / 2 + Math.sin(t * 1.3) * 30, cy = H * 0.42 + Math.cos(t * 1.1) * 20;
    for (let i = 0; i < 9; i++) {
      const r = ((i * 52 + t * 90) % 470);
      ctx.globalAlpha = k * 0.16 * (1 - r / 470);
      ctx.strokeStyle = `hsl(${(i * 47 + t * 120) % 360},100%,60%)`; ctx.lineWidth = 16;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    // 左右の端が、にじんでゆれる
    ctx.save(); ctx.globalAlpha = k * 0.25; ctx.fillStyle = `hsl(${(t * 140) % 360},90%,50%)`; ctx.fillRect(0, 0, 10, H); ctx.fillStyle = `hsl(${(t * 140 + 180) % 360},90%,50%)`; ctx.fillRect(W - 10, 0, 10, H); ctx.restore();
  }
  // 飛びついてくる子ども(輪が縮むほど大きくなる)と、投げたゲーム機
  function drawLeap() {
    if (leap && leapImg.complete && leapImg.naturalWidth) {
      const k = Math.min(1.1, leap.k), w = 150 + k * k * 420, h = w * leapImg.naturalHeight / leapImg.naturalWidth;
      const x = W / 2 - w / 2 + Math.sin(k * 9) * 6, y = 330 - h * 0.45 - (1 - k) * 40;
      ctx.save(); ctx.globalAlpha = Math.min(1, k * 4 + 0.3); ctx.drawImage(leapImg, x, y, w, h); ctx.restore();
    }
    if (toss && consoleImg.complete && consoleImg.naturalWidth) {
      const k = toss.t / 0.7, w = 130 * (1 - k * 0.75), h = w * consoleImg.naturalHeight / consoleImg.naturalWidth;
      const x = W / 2 - w / 2 + Math.sin(k * 3) * 40, y = 600 - k * 330 - Math.sin(Math.PI * k) * 80 - h / 2;
      ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(k * 9); ctx.globalAlpha = Math.min(1, (1 - k) * 5); ctx.drawImage(consoleImg, -w / 2, -h / 2, w, h); ctx.restore();
    }
  }
  // 電源が切れた後:暗やみの中で、止まった子どもの目だけが、うっすら光る
  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    if (state === 'kourin') { drawKourin(stateT, t); return; }
    // フィルム粒子
    ctx.save(); ctx.globalAlpha = 0.07; ctx.globalCompositeOperation = 'overlay';
    const ox = Math.random() * 128, oy = Math.random() * 128;
    for (let y = -oy; y < H; y += 128) for (let x = -ox; x < W; x += 128) ctx.drawImage(grain, x, y);
    ctx.restore();
    hypnoOverlay(t, Math.max(hypnoK, hypnoFlash));
    if (hypnoFlash > 0.3 && faceImg.complete && faceImg.naturalWidth) {   // 一瞬、目が画面いっぱいに
      ctx.save(); ctx.globalAlpha = (hypnoFlash - 0.3) * 0.55; const sz = H * 1.2; ctx.drawImage(faceImg, W / 2 - sz / 2 + (Math.random() - 0.5) * 10, H * 0.4 - sz / 2, sz, sz); ctx.restore();
    }
    if (state === 'run') drawLeap();
    vignette(0.72);
    if (danger > 0.05) {
      const pulse = 0.5 + 0.5 * Math.sin(t * (4 + danger * 8));
      vignette(Math.min(0.75, danger * (0.35 + pulse * 0.35)), true);
    }
    if (warp > 0) { ctx.fillStyle = `rgba(255,255,255,${warp * 0.5})`; ctx.fillRect(0, 0, W, H); }
    if (flash > 0) { ctx.fillStyle = `rgba(255,255,255,${flash * 0.35})`; ctx.fillRect(0, 0, W, H); }

    if (state === 'title') {
      const g = ctx.createLinearGradient(0, H * 0.45, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.85)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // タイトル「逃げろ」:大きな赤文字。ときどきネオンのようにちらつく
      const fl = Math.sin(t * 17) + Math.sin(t * 5.3) > 1.6 ? 0.35 : 1;
      const jx = fl < 1 ? (Math.random() - 0.5) * 6 : 0;
      text('逃げろ', W / 2 + jx, 165, 96, '#e02a22', { ls: 6, a: fl, glow: 'rgba(224,42,34,0.75)' });
      text('逃げろ', W / 2 + jx, 165, 96, '#e02a22', { ls: 6, a: fl * 0.9 });
      ctx.fillStyle = C.red; ctx.fillRect(W / 2 - 30, 232, 60, 1.5);
      text('深夜モール', W / 2, 262, 22, C.ink, { ls: 8 });
      text('― 第五夜 ―', W / 2, 292, 12, C.ink, { w: 600, a: 0.75, ls: 4 });
      text('解禁ステージ。いちばん、むずかしい。', W / 2, 340, 13, '#ff6ad8', { w: 600, ls: 2, a: 0.95 });
      text('一度でもミスしたら、終わり。', W / 2, 364, 12, C.red, { w: 600, ls: 3, a: 0.85 });
      text('タップでスタート', W / 2, 500, 17, C.ink, { a: 0.55 + Math.sin(t * 3) * 0.4, ls: 3 });
      text('音が出ます。イヤホン推奨', W / 2, 532, 11, C.ink, { w: 600, a: 0.6 });
      if (best) text(best.time ? (LANG === 'ja' ? 'ベストタイム ' + best.time.toFixed(1) + '秒' : 'Best time ' + best.time.toFixed(1) + 's') : (LANG === 'ja' ? '最高到達 ' : 'Best: ') + best.prog + '%', W / 2, 560, 11, C.gold, { w: 600, a: 0.8 });
      return;
    }
    if (state === 'intro' && stateT < PRE_T) {   // 予兆:深夜3時、閉店後のモール
      const k = Math.min(1, stateT / PRE_T);
      ctx.fillStyle = `rgba(0,0,0,${0.1 + k * 0.3})`; ctx.fillRect(0, 0, W, H);
      const a1 = Math.min(1, Math.max(0, stateT * 1.5)) * Math.min(1, Math.max(0, (PRE_T - 0.15 - stateT) * 3));
      text('深夜3時、閉店後のモール', W / 2, 120, 15, '#d9d4cc', { a: a1 * 0.85, ls: 5, w: 600 });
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
      text('あの子の目を、見るな', W / 2, 186, 14, C.ink, { a: a * Math.min(1, ut * 2), w: 600, ls: 2 });
      text('指を動かして、回避しろ！', W / 2, 342, 19, C.gold, { a: a * Math.min(1, Math.max(0, ut - 0.5) * 3) });
      text('跳ぶ・しゃがむ・よける・連打・投げる・なぞる', W / 2, 372, 11, C.ink, { a: a * Math.min(1, Math.max(0, ut - 0.8) * 3) * 0.8, w: 600, ls: 1 });
      return;
    }
    if (state === 'run' || state === 'intro') drawEvent(t);
    if (state === 'run' && (!cur || cur.type === 'mash')) {   // 走っている間:いつも連打
      const g = Math.max(0, gauge), low = g < 0.3;
      text('タップして、早く', W / 2, 440, 15, low ? C.red : C.ink, { w: 600, ls: 4 });
      tapIcon(W / 2, 498, t * (1 + paceLvl * 0.6), 1);
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(70, 590, W - 140, 4);
      ctx.fillStyle = low ? C.red : C.ink; ctx.fillRect(70, 590, (W - 140) * g, 4);
      text('距離', 70, 577, 10, C.ink, { w: 600, align: 'left', a: 0.7 });
      text(L('ペース') + ' ' + '▮'.repeat(paceLvl + 1) + '▯'.repeat(3 - paceLvl), W - 70, 577, 10, paceLvl >= 2 ? C.red : C.ink, { w: 600, align: 'right', a: 0.8 });
    }
    if (state === 'run' && hypnoK > 0.3) {   // 操作が逆になっている印
      const a = Math.min(1, (hypnoK - 0.3) * 2);
      revBadge(W - 36, 70, 24, a, t);
    }
    if (popup) {
      const a = popup.t < 0.6 ? 1 : (0.9 - popup.t) / 0.3, yy = 300 - popup.t * 18;
      text(popup.text, W / 2, yy, 22, popup.color, { a, ls: 3 });
    }
    if (banner) { const a = Math.min(1, banner.t * 4, (1.8 - banner.t) * 3); heading(banner.text, a, 160, 22); }
    if (state === 'run' || state === 'ending') drawSub();
    if (auto && touchFx.length) drawTouchFx();
    if (state === 'run' && runTime > 0.5) text(LANG === 'ja' ? runTime.toFixed(1) + '秒   時速 ' + Math.round(v * 3.6) + 'km' : runTime.toFixed(1) + 's   ' + Math.round(v * 3.6) + ' km/h', 18, 22, 11, C.ink, { w: 600, a: 0.6, align: 'left' });

    if (state === 'dead') {
      if (stateT < 1.25) faceScare(stateT, 1);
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
      if (result.trap) text('左は、罠だった。', W / 2, 220, 12, '#ff6ad8', { w: 600, a: 0.9, ls: 2 });
      text('到達', W / 2, 262, 12, C.ink, { w: 600, a: 0.7 });
      text(result.prog + '%', W / 2, 310, 56, C.ink);
      if (newBest) text('最高到達を更新', W / 2, 388, 11, C.gold, { w: 600 });
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(70, 356, W - 140, 3);
      ctx.fillStyle = C.red; ctx.fillRect(70, 356, (W - 140) * result.prog / 100, 3);
      text('ミスは1回まで。もう一度、最初から。', W / 2, reviveBtn.hidden ? 470 : 420, 12, C.ink, { w: 600, a: 0.75 });
      if (stateT > 1.2 && reviveBtn.hidden) text('画面をタップで、すぐにもう一度', W / 2, 500, 11, C.gold, { w: 600, a: 0.5 + Math.sin(t * 3) * 0.35 });
    }
    if (state === 'ending') {   // 電源が落ちて、真っ暗に
      const T = stateT;
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.55, T * 0.5)})`; ctx.fillRect(0, 0, W, H);
      if (T > 0.1 && T < 0.5) { ctx.fillStyle = `rgba(255,255,255,${(0.5 - T) * 0.6})`; ctx.fillRect(0, 0, W, H); }
      if (T > 3.4) {
        ctx.fillStyle = `rgba(0,0,0,${Math.min(0.88, (T - 3.4) * 1.2)})`; ctx.fillRect(0, 0, W, H);
        text('SURVIVED', W / 2, 280, 40, C.green, { a: Math.min(1, Math.max(0, T - 3.6) * 2), ls: 8, glow: 'rgba(116,224,168,0.7)' });
        text('電源が切れて、動かなくなった。', W / 2, 322, 14, C.ink, { a: Math.min(1, Math.max(0, T - 3.9) * 2) * 0.9, w: 600, ls: 2 });
      }
    }
    if (state === 'result' && result) {
      ctx.fillStyle = 'rgba(0,0,0,0.9)'; ctx.fillRect(0, 0, W, H);
      text('SURVIVED', W / 2, 130, 34, C.green, { ls: 6, glow: 'rgba(116,224,168,0.7)' });
      text('深夜モールから、逃げ切った。', W / 2, 168, 12, C.ink, { w: 600, a: 0.8, ls: 2 });
      text('クリアタイム', W / 2, 250, 12, C.ink, { w: 600, a: 0.7 });
      text(result.time.toFixed(1) + (LANG === 'ja' ? '秒' : 's'), W / 2, 300, 48, C.ink, { ls: 2 });
      text(newBest ? 'ベストタイム更新' : (LANG === 'ja' ? 'ベスト ' + best.time.toFixed(1) + '秒' : 'Best ' + best.time.toFixed(1) + 's'), W / 2, 346, 12, newBest ? C.gold : C.ink, { w: 600, a: 0.85 });
      text('全五夜、制覇。', W / 2, 420, 15, '#ff6ad8', { w: 800, a: 0.95, ls: 4, glow: 'rgba(255,80,220,0.6)' });
      text('……あの子は、まだ、あそびたがっている。', W / 2, 470, 12, C.gold, { w: 600, a: 0.85, ls: 1 });
    }
  }

  // 実写の顔が画面いっぱいに迫る(つかまったとき)
  function faceScare(T, strength) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    if (faceImg.complete && faceImg.naturalWidth) {
      const z = 1.05 + Math.min(1, T * 3) * 0.35 + T * 0.1;
      const sz = H * z, jx = (Math.random() - 0.5) * 14 * strength, jy = (Math.random() - 0.5) * 14 * strength;
      const x = W / 2 - sz / 2 + jx, y = H * 0.42 - sz / 2 + jy;
      ctx.drawImage(faceImg, x, y, sz, sz);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 * strength;   // 色ずれ
      ctx.drawImage(faceImg, x + 8, y, sz, sz); ctx.restore();
      ctx.fillStyle = `rgba(110,0,90,${0.16 + Math.random() * 0.12})`; ctx.fillRect(0, 0, W, H);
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
    if (OBST[e.type]) {
      const rv = e.rev;
      text(e.title, W / 2, 520, e.type === 'turn' ? 40 : 48, e.type === 'turn' ? C.gold : rv ? '#ff9ae8' : C.ink, { a: a * (0.85 + Math.sin(t * 10) * 0.15), ls: 4, glow: rv ? 'rgba(255,80,220,0.8)' : null });
      // 障害物までの距離:白い点が金色の帯に入った瞬間に指を動かす
      const d = e.s - s, [far, near] = e.zone, X = dd => W / 2 - 100 + (1 - dd / PRE[e.type]) * 200, by = 560;
      const inZone = d <= far && d >= near;
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(W / 2 - 100, by, 200, 3);
      ctx.fillStyle = inZone ? C.gold : 'rgba(242,193,78,0.45)'; ctx.fillRect(X(far), by - 3, X(near) - X(far), 9);
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(X(Math.max(0, d)), by + 1.5, inZone ? 6 : 4.5, 0, Math.PI * 2); ctx.fill();
      if (inZone) text('今', W / 2, by + 26, 12, C.gold, { w: 800 });
      if (rv) { revBadge(W / 2 - 122, 518, 21, a, t); }   // 目を見た間は、ふだんの向きを薄く出す
      else slideIcon(need(e), t, a);
    }
    if (e.type === 'throw') {   // 縮む輪が、金色の輪に重なった瞬間にタップ
      const T = e.t, cx = W / 2, cy = 330;
      if (T > THROW.t0 - 0.6) heading(e.title, Math.min(1, (T - THROW.t0 + 0.6) * 4), 92, 28, C.gold);
      const dots = Array.from({ length: THROW.n }, (_, i) => i < e.ring ? '●' : '○').join(' ');
      text(dots, W / 2, 128, 12, C.gold, { w: 600, a: 0.8, ls: 2 });
      const rg = throwRing(e);
      if (rg) {
        const inBand = rg.r >= THROW.band[0] && rg.r <= THROW.band[1];
        ring(cx, cy, THROW.R, inBand ? 1 : 0.7, C.gold, inBand ? 7 : 4);
        ring(cx, cy, Math.max(1, rg.r), 1, inBand ? '#fff6d8' : C.red, 3);
        text(inBand ? 'タップ！' : '重なった瞬間に、タップ', cx, cy + 112, inBand ? 18 : 13, inBand ? C.gold : C.ink, { w: 700, ls: 2 });
      } else if (e.ring < THROW.n && T > THROW.t0 - 0.6) text('重なった瞬間に、タップ', cx, cy + 112, 13, C.ink, { w: 700, ls: 2, a: 0.8 });
    }
    if (e.type === 'cable' && e.t > 0.2) {   // 画面の線を、指でなぞる
      heading(e.title, Math.min(1, (e.t - 0.2) * 4), 92, 28, C.gold);
      ctx.save(); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H); ctx.restore();
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const pathLine = (u0, u1) => { ctx.beginPath(); for (let u = u0; u <= u1 + 1e-6; u += 0.01) { const p = cablePt(Math.min(u, u1)); u === u0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y); } ctx.stroke(); };
      ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = CABLE.tol * 2; pathLine(0, 1);   // なぞってよい幅
      ctx.strokeStyle = '#0b0b0e'; ctx.lineWidth = 9; pathLine(0, 1);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; pathLine(0, 1);
      if (e.prog > 0) { ctx.strokeStyle = C.gold; ctx.lineWidth = 7; ctx.shadowColor = C.gold; ctx.shadowBlur = 14; pathLine(0, e.prog); }
      ctx.restore();
      const p0 = cablePt(0), p1 = cablePt(1), pc = cablePt(e.prog);
      text('⚡', p1.x, p1.y - 4, 26, C.gold, { glow: 'rgba(242,193,78,0.9)' });
      if (!e.on) {
        const pul = 0.5 + 0.5 * Math.sin(t * 8);
        ring(p0.x, p0.y, 22 + pul * 8, 0.9, C.gold, 3);
        text(e.go ? 'ここに指を置いて' : '……', p0.x, p0.y + 40, 12, C.gold, { w: 700 });
      } else { ctx.save(); ctx.fillStyle = '#fff6d8'; ctx.shadowColor = C.gold; ctx.shadowBlur = 16; ctx.beginPath(); ctx.arc(pc.x, pc.y, 11, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      text('指を離さずに、線をなぞれ', W / 2, 128, 12, C.ink, { w: 600, a: 0.85, ls: 2 });
      if (e.go) { const left = Math.max(0, CABLE.wait + CABLE.time - e.t); text(left.toFixed(1), W - 40, 140, 20, left < 1 ? C.red : C.ink, { w: 600 }); }
    }
    if (e.type === 'hypno') {   // 操作が逆になる説明(シンプルに:マーク+ひとこと)
      const k = Math.min(1, e.t * 3), out = Math.min(1, (e.dur - e.t) * 4), al = k * out;
      ctx.save(); ctx.globalAlpha = 0.6 * al; ctx.fillStyle = '#0a0410'; ctx.fillRect(0, 0, W, H); ctx.restore();
      heading(e.title, al, 130, e.title.length > 10 ? 21 : 26, '#ff9ae8');
      const pop = Math.min(1, Math.max(0, (e.t - 0.25) * 5));
      revBadge(W / 2, 270, 62 * (0.6 + 0.4 * pop), al * pop, t);
      const a2 = al * Math.min(1, Math.max(0, (e.t - 0.6) * 4));
      text('このマークの間は', W / 2, 372, 17, C.ink, { a: a2, w: 700, ls: 2 });
      text('逆に、動け', W / 2, 420, 40, '#ff9ae8', { a: a2, ls: 4, glow: 'rgba(255,80,220,0.8)' });
      timerBar(e.t / e.dur, 500);
    }
    if (e.type === 'plug' && e.t > 0) {
      const left = Math.max(0, PLUG.time + 0.25 - e.t);
      mashUi(e.title, '限界まで、連打', e.prog || 0, '電源', t, C.red);
      text(left.toFixed(1), W / 2, 150, 22, left < 1 ? C.red : C.ink, { w: 600 });
    }
    if (e.type === 'choice') {
      heading(e.title, a);
      text('行きたい方のボタンを押せ', W / 2, 118, 11, C.ink, { a: a * 0.8, w: 600, ls: 2 });
      for (const [k, b, label] of [['L', CHOICE_BTN.L, '← 家電売り場'], ['R', CHOICE_BTN.R, '服屋の奥 →']]) {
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

