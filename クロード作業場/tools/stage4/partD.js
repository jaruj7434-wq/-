  // 広告を見て1回だけ、つかまった少し手前から再開できる(左の罠・トンネルから先は対象外)
  function canRevive() { return !!(CG.adsOk && CG.sdk && !revived && result && result.over && deadEv && !['bear', 'tunnel', 'light'].includes(deadEv.type)); }
  function revive() {
    const e = deadEv, idx = evs.indexOf(e);
    let cp = s - 3;
    if (idx >= 0) {
      cp = e.type === 'mash' ? s - 2 : e.s - (PRE[e.type] || 0) - 4;
      for (let i = 0; i < idx; i++) if (evs[i].st === 'ok' && evs[i].type !== 'choice' && !MASHY(evs[i].type)) cp = Math.max(cp, evs[i].s + 5);
      for (let i = idx; i < evs.length; i++) { const q = evs[i]; q.st = 'wait'; delete q.early; delete q.actS; delete q.why; }
    }
    s = Math.max(0, Math.min(cp, s)); v = 4; gauge = 1; tapTimes.length = 0; tapClock = 0;
    cur = null; lat = 0; look = 0; pitch = 0; result = null; extraY = 0; camRoll = 0; spinYaw = 0; leap = null;
    NU.mode = 'run'; NU.route = route || 'C'; NU.flip = false; NU.jy = 0; nurse.visible = true;
    banner = { text: 'ここから再開', t: 0 };
    setState('run');
  }

  function startEvent(e) {
    cur = e; e.st = 'active'; e.t = 0;
    if (e.type === 'choice') { e.pick = null; e.tick = 3; sfx.tick(); }
    if (e.type === 'pounce') { e.ring = 0; e.ringT = POUNCE.t0; e.done = 0; e.said = false; e.roared = false; e.side = -1; }
    if (e.type === 'bear') { e.bs = s + 19; e.turn = false; bear3d.visible = true; }
    if (e.type === 'rush') { AV.on = true; AV.route = route || 'R'; AV.s = s - 19; playBuf('avalanche', { vol: 1.2 }); shake = 0.6; }
    if (e.type === 'tunnel') { e.buried = false; }
    if (e.type === 'light') { e.taps = 0; e.go = false; e.s0 = s; e.prog = 0; }
  }

  // 入力(タップ・スワイプ・円を描く。指は何本でも)
  function press(x, y) {
    audio();
    if (state === 'title') { resetRun(); setState('intro'); return; }
    if (state === 'over' && stateT > 1.2 && y < 540 && reviveBtn.hidden) { resetRun(); setState('intro'); return; }
    if (state === 'run' && (!cur || MASHY(cur.type))) { gauge = Math.min(1, gauge + TAP_ADD); sfx.tap(); tapTimes.push(tapClock); }   // 滑っている間はいつも連打(速く叩くほど速く滑る)
    if (state !== 'run' || !cur) return;
    if (cur.type === 'choice' && !cur.pick && cur.t > 0.1) { if (inBtn(CHOICE_BTN.L, x, y)) pick('L'); else if (inBtn(CHOICE_BTN.R, x, y)) pick('R'); }
    if (cur.type === 'light' && cur.go) { cur.taps++; sfx.tap(); }
    if (cur.type === 'pounce') pounceTap();
  }
  // 飛びかかり:縮む輪の大きさ
  function pounceRing(e) {
    if (!e || e.type !== 'pounce' || e.ring >= POUNCE.n || e.t < e.ringT) return null;
    const u = (e.t - e.ringT) / POUNCE.dur;
    return { u, r: POUNCE.R0 * (1 - u) };
  }
  function pounceTap() {
    const e = cur, rg = pounceRing(e);
    if (!rg) return;
    if (rg.r >= POUNCE.band[0] && rg.r <= POUNCE.band[1]) {
      sfx.good(); sfx.whoosh(); shake = 0.6; flash = 0.25;
      popup = { text: 'PERFECT', t: 0, color: C.gold };
      leap = { t: 0, dir: e.side };   // 雪男が頭の上を飛び越える
      if (!playBuf('leap', { vol: 1.2 })) sfx.whoosh();
      e.side = -e.side; e.ring++; e.ringT = e.t + POUNCE.gap + 0.35;
    } else die(e, 'pounce');
  }
  const holding = () => ptrs.size > 0 || inp.key;
  function release() {}
  function swipe(dir) {
    if (state !== 'run' || !cur) return;
    if (cur.type === 'choice') { if (!cur.pick && cur.t > 0.15 && (dir === 'left' || dir === 'right')) pick(dir === 'left' ? 'L' : 'R'); return; }
    if (cur.type === 'bear') { if (cur.t > 0.9 && !cur.turn) { cur.turn = true; cur.turnT = cur.t; sfx.whoosh(); } return; }
    if (cur.type === 'spin') return;   // 回るときは、円を描く
    if (!OBST[cur.type]) return;
    // 障害物までの距離が「今」の帯に入っているときだけ成功。早すぎ・逆方向は失敗
    const d = cur.s - s, [far] = cur.zone;
    if (dir !== need(cur)) { cur.st = 'fail'; cur.why = 'wrong'; cur = null; }
    else if (d > far) { cur.st = 'fail'; cur.why = 'early'; cur.early = s; cur = null; sfx.whoosh(); }
    else succeed(cur);
  }
  // 指で円を描いた(ジャンプ台で回る)
  function spinGesture() {
    if (state !== 'run' || !cur || cur.type !== 'spin') return;
    const d = cur.s - s, [far] = cur.zone;
    if (d > far) { cur.st = 'fail'; cur.why = 'early'; cur.early = s; cur = null; sfx.whoosh(); }
    else { succeed(cur); sfx.good(); popup = { text: 'NICE', t: 0, color: C.gold }; }
  }
  // 分かれ道のボタン(画面上の位置)
  const CHOICE_BTN = { L: { x: 16, y: 262, w: 150, h: 72 }, R: { x: W - 166, y: 262, w: 150, h: 72 } };
  const inBtn = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  function pick(k) { cur.pick = k; cur.pickT = cur.t; sfx.good(); }
  const toLocal = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / scale, (e.clientY - r.top) / scale]; };
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    const [x, y] = toLocal(e);
    ptrs.set(e.pointerId, { x0: x, y0: y, x, y, swiped: false, lx: x, ly: y, pa: null, turn: 0 });
    try { cv.setPointerCapture(e.pointerId); } catch (er) {}
    press(x, y);
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const [x, y] = toLocal(e); p.x = x; p.y = y;
    // 円を描いているか:指の進む向きが、ぐるりと回った量を足していく
    const mx = x - p.lx, my = y - p.ly;
    if (Math.hypot(mx, my) > 7) {
      const a = Math.atan2(my, mx);
      if (p.pa != null) { let d = a - p.pa; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; p.turn += d; }
      p.pa = a; p.lx = x; p.ly = y;
      if (Math.abs(p.turn) > 4.4 && cur && cur.type === 'spin') { p.turn = 0; spinGesture(); }
    }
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
    if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') {
      e.preventDefault(); audio();
      if (cur && cur.type === 'spin') spinGesture(); else swipe(k.slice(5).toLowerCase());
    }
    if ((k === 'r' || k === 'R') && !e.repeat) spinGesture();
    if ((k === ' ' || k === 'Enter') && !e.repeat) { e.preventDefault(); inp.key = true; press(W / 2, 400); }
  });
  addEventListener('keyup', e => {
    if (e.key === ' ' || e.key === 'Enter') { inp.key = false; release(); }
  });
  soundBtn.addEventListener('click', () => { audio(); setMute(!muted); });
  setMute(muted);

  // ---------- 更新 ----------
  function angLerp(a, b, k) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
  let autoT = 0;
  function autoplay(dt) {   // 撮影・テスト用の自動操作
    if (state !== 'run') return;
    const e = cur;
    if (!e) { autoT += dt; if (autoT > 0.08) { autoT = 0; press(W / 2, 400); } return; }
    const mashing = MASHY(e.type) || (e.type === 'light' && e.go);
    if (mashing) { e.autoT = (e.autoT || 0) + dt; if (e.autoT > 0.08) { e.autoT = 0; press(W / 2, 400); } }
    if (OBST[e.type] && e.s - s < (e.zone[0] + e.zone[1]) / 2 + 0.2) { if (e.type === 'spin') spinGesture(); else swipe(need(e)); }
    if (e.type === 'pounce') { const rg = pounceRing(e); if (rg && rg.r <= POUNCE.R + 2) press(W / 2, 330); }
    if (e.type === 'choice' && e.t > 1.2 && !e.pick && auto !== 'nochoice') pick(auto === 'L' ? 'L' : 'R');
  }

  function update(rdt) {
    stateT += rdt;
    const t = performance.now() / 1000;
    if (auto) autoplay(rdt);
    if (popup) { popup.t += rdt; if (popup.t > 0.9) popup = null; }
    if (banner) { banner.t += rdt; if (banner.t > 1.8) banner = null; }
    if (sub) { sub.t += rdt; if (sub.t > sub.dur) sub = null; }
    if (leap) { leap.t += rdt; if (leap.t > 0.75) leap = null; }
    shake = Math.max(0, shake - rdt * 2.2);
    flash = Math.max(0, flash - rdt * 2.5);
    let vTarget = 0;
    danger = 0;
    tunFlick = false;

    if (state === 'title') { look = Math.PI; NU.mode = 'stand'; NU.s = -14; NU.lat = 0; NU.route = 'C'; nurse.visible = true; AV.on = true; AV.s = -55 + Math.sin(t * 0.3) * 2; }
    if (state === 'intro') {
      look = Math.PI;
      NU.route = 'C'; NU.lat = 0; nurse.visible = true; AV.on = true;
      // ① 予兆(0〜PRE_T秒):吹雪、遠くの地鳴り、白い影
      if (stateT < PRE_T) {
        NU.mode = 'stand'; NU.s = -14; AV.s = -55 + stateT * 2;
        if (stateT > 0.3 && stateT - rdt <= 0.3) playBuf('avalanche', { vol: 0.5, rate: 0.85 });
        if (stateT > 1.2 && stateT - rdt <= 1.2) say('……何か、いる', 2.0);
        if (stateT > 1.9 && stateT - rdt <= 1.9) { if (!playBuf('doom', { vol: 1.1 })) sfx.swell(); }
      } else {
        // ② DANGER(PRE_T〜PRE_T+2.8秒):点滅と巨大な警報 → 雪男が飛びかかってくる
        const u = stateT - PRE_T, cyc = Math.floor(u / ALARM_T);
        AV.s = -48 + u * 6;
        if (!alarmReal && SND.alarm && u < 0.5 && playBuf('alarm', { vol: 1.2, offset: u, dur: 2.8 - u })) { alarmReal = true; playBuf('bigalarm', { vol: 1.5, offset: u }); shake = Math.max(shake, 0.5); }
        if (u < 2.6 && cyc !== alarmCyc) { alarmCyc = cyc; if (!alarmReal) sfx.alarm(cyc % 2 === 0); }
        if (u < 2.8) NU.mode = 'stand';
        else if (u < 3.55) {
          const k = (u - 2.8) / 0.75;
          NU.mode = 'lunge'; NU.s = -14 + k * k * 9.5; NU.jy = Math.max(0, Math.sin(Math.PI * Math.min(1, k * 1.6))) * 1.2;
          shake = Math.max(shake, 0.4);
        } else { NU.mode = 'run'; NU.jy = 0; setState('run'); look = 0; lookSpeed = 9; }
        if (u > 2.8 && u - rdt <= 2.8) { sfx.sting(); playBuf('roar', { vol: 1.4 }); }
        if (u > 3.45 && u - rdt <= 3.45) { if (!playBuf('impact', { vol: 0.8 })) sfx.impact(); shake = 0.9; }
      }
    }
    if (state === 'run') {
      runTime += rdt;
      // 滑る速さ:直近1.2秒のタップ回数で決まる
      if (!cur || MASHY(cur.type)) tapClock += rdt;
      while (tapTimes.length && tapTimes[0] < tapClock - 1.2) tapTimes.shift();
      tapRate = tapTimes.length / Math.min(1.2, Math.max(0.4, tapClock));
      vTarget = Math.min(11, 5.5 + tapRate * 0.55) + (route ? 0.3 : 0);
      lookSpeed = 6;
      look = 0;
      pitch += (-0.05 - pitch) * Math.min(1, rdt * 6);   // 下り坂を見下ろす
      extraY += (0 - extraY) * Math.min(1, rdt * 4); camRoll += (0 - camRoll) * Math.min(1, rdt * 5);
      AV.on = !!(cur && (cur.type === 'rush' || (cur.type === 'tunnel' && cur.t < 2.3)));
      // 合図の開始
      if (!cur && state === 'run') {
        const e = evs.find(q => q.st === 'wait');
        if (e && s >= e.s - (PRE[e.type] || 0)) startEvent(e);
      }
      for (const e of evs) if (e.st === 'fail' && s >= e.s - 0.9) { die(e); break; }
      const e = cur;
      if (state === 'run' && e) {
        e.t += rdt;
        if (OBST[e.type]) {
          danger = Math.max(danger, 0.6);
          if (e.s - s < e.zone[1]) { e.st = 'fail'; e.why = e.type; cur = null; }
        } else if (e.type === 'mash') {
          vTarget += 0.3;
          if (e.glance) look = e.t > 0.7 && e.t < 1.5 ? Math.PI : 0;
          // 速く滑って次の合図の位置に来たら、時間前でも終える(障害物を追い越さないように)
          const nx = evs.find(q => q.st === 'wait');
          if (e.t >= e.dur || (nx && s >= nx.s - (PRE[nx.type] || 0))) succeed(e);
        } else if (e.type === 'pounce') {   // ……横に、いる。2回、飛びかかってくる
          const T = e.t;
          vTarget = 4.2; danger = 0.85;
          if (T > 0.1 && !e.said) { e.said = true; say('……横に、いる', 1.6); }
          if (T > POUNCE.t0 - 0.45 && !e.roared) { e.roared = true; if (!playBuf('roar', { vol: 1.2 })) sfx.sting(); }
          look = (T < 1.0 ? Math.min(1, T / 0.35) * 0.75 : 0.3) * (e.side < 0 ? 1 : -1);
          lookSpeed = 7;
          nurse.visible = !leap; NU.route = 'C'; NU.mode = 'run'; NU.flip = false; NU.jy = 0;
          NU.s = s + 2.6; NU.lat = e.side * (2.9 - Math.min(0.7, Math.max(0, T - e.ringT + 0.3)));
          const rg = pounceRing(e);
          if (rg && rg.u > 1) die(e, 'pounce');
          else if (e.ring >= POUNCE.n && !leap) { nurse.visible = false; chain(e); }
        } else if (e.type === 'choice') {
          vTarget = 3.0; nurse.visible = false;   // 迷っている間は足がゆるむ(スローではない)
          const tickNow = Math.max(1, 3 - Math.floor(e.t));
          if (tickNow !== e.tick && e.t < 3) { e.tick = tickNow; sfx.tick(); }
          if ((e.pick && e.t > e.pickT + 0.5) || e.t >= 3) {
            route = e.pick || (Math.random() < 0.5 ? 'L' : 'R');
            path = PATHS[route];
            evs.push(...EVENTS[route].map(q => ({ ...q, st: 'wait' })));
            banner = { text: ROUTE_NAME[route], t: 0 };
            succeed(e);
            NU.s = s - 9;
          }
        } else if (e.type === 'bear') {   // 林の中:熊。引き返すと、すぐ後ろに雪男(罠)
          const T = e.t;
          vTarget = 0; v *= Math.exp(-rdt * 2.6); danger = 1;
          BEAR.s = Math.max(s + 2.2, e.bs - T * 7);
          if (T > 0.15 && !e.said) { e.said = true; say('……熊！？', 1.4); if (!playBuf('bear', { vol: 1.4 })) sfx.sting(); shake = 0.5; }
          if (!e.turn && T > 1.9) { e.turn = true; e.turnT = T; }
          if (e.turn) {
            const k = T - e.turnT;
            look = Math.PI; lookSpeed = 8;
            nurse.visible = true; NU.route = 'L'; NU.lat = 0; NU.s = s - 2.6 + Math.min(1, k * 2) * 0.9; NU.mode = k < 0.35 ? 'stand' : 'lunge';
            if (k > 0.25 && !e.roar) { e.roar = true; playBuf('roar', { vol: 1.5 }); shake = 0.9; }
            if (k > 0.85) die(e, 'bear');
          } else nurse.visible = false;
        } else if (e.type === 'rush') {   // 雪崩:トンネルまで全力で滑る
          vTarget += 0.3;
          AV.s += rdt * 8.2;
          const gap = s - AV.s;
          danger = Math.max(danger, Math.min(1, Math.max(0, 1 - (gap - 1.5) / 14)));
          look = e.t > 0.6 && e.t < 1.3 ? Math.PI : 0;
          nurse.visible = false;
          if (e.t > 0.15 && !e.said) { e.said = true; say('……雪崩だ', 1.4); }
          if (gap < 1.3) die(e, 'aval');
          else if (s >= TUN0 + 0.8) chain(e);
        } else if (e.type === 'tunnel') {   // トンネルの中で振り返る:入口に雪男 → 雪で埋まる → 光だ
          const T = e.t;
          vTarget = 0; v *= Math.exp(-rdt * 2.4);
          AV.s = Math.min(AV.s + rdt * 8.2, TUN0 - 5);
          look = T > 0.5 && T < 4.2 ? Math.PI : 0; lookSpeed = 5;
          danger = T < 2.0 ? 0.9 : T < 4.2 ? 0.5 : 0.3;
          if (T < 2.25) { nurse.visible = T > 0.4; NU.route = 'R'; NU.lat = 0; NU.s = TUN0 - 2 + Math.min(1.6, Math.max(0, T - 0.6)) * 1.1; NU.mode = T < 1.1 ? 'stand' : 'walk'; }
          else nurse.visible = false;
          const at = x => T > x && T - rdt <= x;
          if (at(0.7)) say('……来る', 1.2);
          if (at(1.0)) playBuf('roar', { vol: 1.3 });
          if (T > 2.0) setBury(Math.min(1, (T - 2.0) / 0.3));
          if (at(2.0)) { if (!playBuf('bury', { vol: 1.5 })) sfx.impact(); shake = 1; flash = 0.5; }
          tunFlick = T > 2.0 && T < 4.4;
          if (at(2.9)) say('……埋まった', 1.4);
          if (at(4.5)) say('……光だ', 1.4);
          if (T >= 5.3) chain(e);
        } else if (e.type === 'light') {   // 最後:光へ向かって、限界の連打
          danger = 0.8; look = 0; lookSpeed = 7;
          if (e.t > 0.25) e.go = true;
          e.prog = Math.min(1, e.taps / LIGHT_N);
          s = e.s0 + e.prog * (TUN1 - 3 - e.s0);
          if (e.t > 1.4 && !e.crack) { e.crack = true; playBuf('roar', { vol: 0.7, rate: 0.85 }); shake = 0.6; }
          if (Math.random() < rdt * 3) shake = Math.max(shake, 0.15);   // 背後で雪の壁がきしむ
          if (e.prog >= 1) { succeed(e); setState('ending'); sfx.good(); }
          else if (e.t > LIGHT_T + 0.25) die(e, 'light');
        }
      }
      // 滑っている間はゲージが減り続ける
      if (state === 'run' && (!cur || MASHY(cur.type))) {
        const p = Math.min(1, s / PATHS.R.total);
        const dec = (0.3 + 0.35 * p) * (cur ? 1.1 : 1);
        if (runTime > 0.5) gauge -= rdt * dec;
        danger = Math.max(danger, 1 - gauge);
        const lvl = p > 0.78 ? 3 : p > 0.5 ? 2 : p > 0.2 ? 1 : 0;
        if (lvl > paceLvl) { paceLvl = lvl; banner = { text: ['', 'ペースが上がる', 'もっと速く', '全力で連打'][lvl], t: 0 }; }
        if (gauge <= 0) die(cur || { type: 'mash' });
      }
      // 追ってくる雪男(普段は背後の見えない位置)
      if (state === 'run' && (!cur || !NOCHASE.includes(cur.type))) {
        const gap = 2.4 + Math.max(0, gauge) * 6;
        NU.route = route || 'C'; NU.s = s - gap; NU.lat = 0; NU.mode = 'run'; NU.flip = false; nurse.visible = true;
      }
    }
    if (state === 'dead') {
      vTarget = 0; v = 0;
      if (stateT > 2.6) gameOver();   // 1回のミスで終わり
    }
    if (state === 'over') { nurse.visible = false; }
    if (state === 'ending') {   // トンネルを抜けた:白い光の中へ
      const T = stateT;
      look = 0; lookSpeed = 6; nurse.visible = false; AV.on = false;
      s = Math.min(TUN1 + 2, s + rdt * 6);
      if (T > 6.4) finish();
    }
    bear3d.visible = !!(cur && cur.type === 'bear') || (state === 'dead' && deadWhy === 'bear');

    // 移動
    const sdt = rdt * timeScale;
    v += (vTarget - v) * Math.min(1, rdt * 3);
    if (state === 'run') s += v * sdt;
    if (state === 'run' && path.total - 0.3 < s) s = path.total - 0.3;
    if (state === 'run') stepPhase += sdt * v * 0.35;
    // 息づかい:ゲージが減るほど速く・大きく・苦しく
    breathT -= rdt;
    const panting = state === 'run' && (v > 1.5 || (cur && cur.type === 'light'));
    const endPant = state === 'ending' && stateT < 3.6;
    if ((panting || endPant) && breathT <= 0) {
      const k = endPant ? Math.max(0, 0.75 - stateT * 0.2) : Math.min(1, Math.max(0, (1 - gauge) * 1.25, danger * 0.8));
      const len = realBreath(k);
      if (!len) breath(k);
      breathT = Math.max(len * 0.95, (0.66 - k * 0.36) * (0.92 + Math.random() * 0.16)) + (endPant ? stateT * 0.12 : 0);
    }
    beatT -= rdt;
    const bpm = 64 + danger * 90;
    if (beatT <= 0 && (state === 'run' || state === 'intro')) { beatT = 60 / bpm; sfx.beat(0.5 + danger * 0.7); }
    // 環境音:外は吹雪、トンネルの中は静か。滑る音は速さで変わる
    const inside = inTunnel(camera.position.x, camera.position.z);
    const buried = cur && (cur.type === 'light' || (cur.type === 'tunnel' && cur.t > 2.1));
    if (amb && actx) { amb.g.gain.setTargetAtTime(inside ? 0.05 : 0.16, actx.currentTime, 0.2); amb.hg.gain.setTargetAtTime(0, actx.currentTime, 0.3); }
    if (ambLoop) ambLoop.g.gain.setTargetAtTime(inside ? 0.05 : state === 'title' ? 0.35 : 0.5, actx.currentTime, 0.3);
    if (skiLoop) {
      const on = state === 'run' && v > 1 && !inside;
      skiLoop.g.gain.setTargetAtTime(on ? 0.12 + Math.min(1, v / 11) * 0.35 : 0, actx.currentTime, 0.08);
      skiLoop.src.playbackRate.setTargetAtTime(0.8 + Math.min(1, v / 11) * 0.4, actx.currentTime, 0.1);
    }
    if (avalLoop) {
      const d = s - AV.s, vol = AV.on && !buried ? (state === 'title' || state === 'intro' ? 0.25 : Math.min(1, Math.max(0.15, 1 - d / 40))) : 0;
      avalLoop.g.gain.setTargetAtTime(muted ? 0 : vol, actx.currentTime, 0.15);
    }

    // 障害物を越えるときのカメラの動き(指を動かした位置から始まる。早すぎると障害物の手前で終わってしまう)
    let ay = 0, alat = 0, sy = 0;
    const span = Math.max(1, v / 7);
    for (const e of evs) {
      const a0 = e.st === 'ok' ? e.actS : e.st === 'fail' && e.early != null ? e.early : null;
      if (a0 == null || !OBST[e.type]) continue;
      const L = (e.type === 'up' ? 4.6 : e.type === 'down' ? 5.4 : e.type === 'spin' ? 8.5 : 6.2) * span, u = (s - a0) / L;
      if (u > 0 && u < 1) {
        const k = Math.sin(Math.PI * u);
        if (e.type === 'up') ay += k * 0.95;
        if (e.type === 'down') ay -= k * 0.85;
        if (e.type === 'left' || e.type === 'right') alat += (e.type === 'left' ? -1 : 1) * k * 1.05;
        if (e.type === 'spin' && e.st === 'ok') { ay += k * 1.7; sy = Math.PI * 2 * (u * u * (3 - 2 * u)); if (u > 0.88 && !e.landed) { e.landed = true; playBuf('land', { vol: 1.1 }); shake = Math.max(shake, 0.35); } }
      }
    }
    if (state !== 'ending' && !(cur && cur.type === 'bear')) lat += (alat - lat) * Math.min(1, rdt * 8);
    camY = ay; spinYaw = sy;

    // 雪男の位置(写真の雪男は、いつもこちらを向いている)
    if (nurse.visible) {
      const P = PATHS[NU.route] || PATHS.C;
      const p = rawPos(P, NU.s);
      nurse.position.set(p.x - p.dz * NU.lat, 0, p.z + p.dx * NU.lat);
      nurse.rotation.y = Math.atan2(camera.position.x - nurse.position.x, camera.position.z - nurse.position.z);
      nurse.userData.shadow.visible = NU.jy < 0.05;
      poseNurse(rdt, t);
    }
    // 熊の位置
    if (bear3d.visible) {
      const p = rawPos(PATHS.L, BEAR.s);
      bear3d.position.set(p.x + p.dz * 0.2, 1.2 + Math.abs(Math.sin(t * 9)) * 0.12, p.z);
      bear3d.rotation.y = Math.atan2(camera.position.x - bear3d.position.x, camera.position.z - bear3d.position.z);
    }
    // 雪男の足音:近いほど聞こえる
    const nRunning = nurse.visible && (NU.mode === 'run' || NU.mode === 'lunge' || NU.mode === 'walk') && (state === 'run' || state === 'intro');
    if (nRunning) {
      const prevSt = NU.stepPh || 0;
      NU.stepPh = prevSt + rdt * (NU.mode === 'walk' ? 1.8 : NU.mode === 'lunge' ? 5 : 3.4);
      const d = Math.hypot(nurse.position.x - camera.position.x, nurse.position.z - camera.position.z);
      if (Math.floor(prevSt) !== Math.floor(NU.stepPh) && d < 12) sfx.step();
    }
  }
