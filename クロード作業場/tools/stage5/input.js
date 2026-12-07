  function startEvent(e) {
    cur = e; e.st = 'active'; e.t = 0;
    if (e.type === 'choice') { e.pick = null; e.tick = 3; sfx.tick(); }
    if (e.type === 'throw') { e.ring = 0; e.ringT = THROW.t0; e.said = false; e.cued = false; }
    if (e.type === 'hypno') {   // 虹色の目を見てしまった:ここから操作が逆になる
      hypno = true; hypnoFlash = 1; shake = 0.6;
      if (!playBuf('glitch', { vol: 1.2 })) sfx.rewind();
      playBuf('giggle', { vol: 0.8, offset: 0.4, dur: 1.4 });
      return;   // 3秒ほど立ち止まって、逆になることを説明する(update で終える)
    }
    if (e.type === 'unhypno') { hypno = false; flash = 0.3; sfx.good(); banner = { text: '元に戻った', t: 0 }; succeed(e); return; }
    if (e.type === 'screen') { e.stage = 0; }
    if (e.type === 'cable') { e.prog = 0; e.on = false; e.go = false; e.ptr = null; }
    if (e.type === 'plug') { e.taps = 0; e.go = false; e.prog = 0; e.s0 = s; }
  }

  // ゲームを投げる:縮む輪
  function throwRing(e) {
    if (!e || e.type !== 'throw' || e.ring >= THROW.n || e.t < e.ringT) return null;
    const u = (e.t - e.ringT) / e.dur;
    return { u, r: THROW.R0 * (1 - u) };
  }
  function throwTap() {
    const e = cur, rg = throwRing(e);
    if (!rg) return;
    if (rg.r >= THROW.band[0] && rg.r <= THROW.band[1]) {
      sfx.good(); sfx.whoosh(); shake = 0.5; flash = 0.2;
      popup = { text: 'PERFECT', t: 0, color: C.gold };
      toss = { t: 0 }; leap = null;
      playBuf('giggle', { vol: 0.9, offset: 2.0, dur: 1.2, rate: 1.15 });
      e.ring++; e.ringT = e.t + THROW.gap + 0.35;
    } else die(e, 'throw');
  }

  // ケーブルの線(画面上)。u=0 が手もと、u=1 がコンセント
  function cablePt(u) { return { x: W / 2 + Math.sin(u * Math.PI * 3.2 + 0.4) * 112 * (1 - u * 0.35), y: 560 - u * 400 }; }
  function cableMove(x, y) {
    const e = cur;
    if (!e || e.type !== 'cable' || !e.go) return;
    if (!e.on) {   // 手もと(線のはじまり)に指を置く
      const p0 = cablePt(0);
      if (Math.hypot(x - p0.x, y - p0.y) < CABLE.tol * 1.6) { e.on = true; sfx.tick(); }
      return;
    }
    // 今いるところから少し先までで、指にいちばん近い点をさがす
    let bu = e.prog, bd = 1e9;
    for (let u = Math.max(0, e.prog - 0.04); u <= Math.min(1, e.prog + 0.09); u += 0.004) { const p = cablePt(u), d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; bu = u; } }
    if (bd > CABLE.tol) { die(e, 'cable'); return; }
    if (bu > e.prog) e.prog = bu;
    if (e.prog >= 0.985) { sfx.good(); flash = 0.25; chain(e); }
  }

  // 入力(タップ・スワイプ・なぞる。指は何本でも)
  function press(x, y) {
    audio();
    if (state === 'title') { resetRun(); setState('kourin'); return; }   // 解禁演出「ドパガキ降臨」から始まる
    if (state === 'kourin') { if (stateT > 1.2) { confetti = []; setState('intro'); } return; }
    if (state === 'over' && stateT > 1.2 && y < 540 && reviveBtn.hidden) { resetRun(); setState('intro'); return; }
    if (state === 'run' && (!cur || cur.type === 'mash')) { gauge = Math.min(1, gauge + TAP_ADD); sfx.tap(); tapTimes.push(tapClock); }   // 走っている間はいつも連打(速く叩くほど速く走る)
    if (state !== 'run' || !cur) return;
    if (cur.type === 'choice' && !cur.pick && cur.t > 0.1) { if (inBtn(CHOICE_BTN.L, x, y)) pick('L'); else if (inBtn(CHOICE_BTN.R, x, y)) pick('R'); }
    if (cur.type === 'throw') throwTap();
    if (cur.type === 'plug' && cur.go) { cur.taps++; sfx.tap(); }
    if (cur.type === 'cable') cableMove(x, y);
  }
  const holding = () => ptrs.size > 0 || inp.key;
  function release() {
    if (holding()) return;
    if (state === 'run' && cur && cur.type === 'cable' && cur.on) die(cur, 'cable');   // なぞっている途中で指を離した
  }
  function swipe(dir) {
    if (state !== 'run' || !cur) return;
    if (cur.type === 'choice') { if (!cur.pick && cur.t > 0.15 && (dir === 'left' || dir === 'right')) pick(dir === 'left' ? 'L' : 'R'); return; }
    if (!OBST[cur.type]) return;
    // 障害物までの距離が「今」の帯に入っているときだけ成功。早すぎ・逆方向は失敗
    const d = cur.s - s, [far] = cur.zone;
    if (dir !== need(cur)) { cur.st = 'fail'; cur.why = cur.rev ? 'hypno' : 'wrong'; cur = null; }
    else if (d > far) { cur.st = 'fail'; cur.why = 'early'; cur.early = s; cur = null; sfx.whoosh(); }
    else succeed(cur);
  }
  // 分かれ道のボタン(画面上の位置)
  const CHOICE_BTN = { L: { x: 16, y: 262, w: 150, h: 72 }, R: { x: W - 166, y: 262, w: 150, h: 72 } };
  const inBtn = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  function pick(k) { cur.pick = k; cur.pickT = cur.t; sfx.good(); }
  const toLocal = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    const [x, y] = toLocal(e);
    ptrs.set(e.pointerId, { x0: x, y0: y, x, y, swiped: false });
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    press(x, y);
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const [x, y] = toLocal(e); p.x = x; p.y = y;
    if (cur && cur.type === 'cable') { cableMove(x, y); return; }   // なぞっている間は、スワイプにしない
    const dx = x - p.x0, dy = y - p.y0;
    if (!p.swiped && Math.hypot(dx, dy) > 34) {
      p.swiped = true;
      swipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    }
  });
  const up = e => { if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); release(); };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  addEventListener('keydown', e => {
    const k = e.key;
    if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); audio(); swipe(k.slice(5).toLowerCase()); }
    if ((k === ' ' || k === 'Enter') && !e.repeat) { e.preventDefault(); inp.key = true; press(W / 2, 400); }
  });
  addEventListener('keyup', e => {
    if (e.key === ' ' || e.key === 'Enter') { inp.key = false; release(); }
  });
  soundBtn.addEventListener('click', () => { audio(); setMute(!muted); });
  setMute(muted);

