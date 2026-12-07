  // ---------- 更新 ----------
  function angLerp(a, b, k) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; }
  let autoT = 0, warp = 0;
  // 自動操作で指がどう動いたかを画面に出す(撮影・テスト用。自動操作のときだけ)
  let touchFx = [];
  const tfx = (kind, x, y, dir) => touchFx.push({ kind, x, y, dir, t: 0 });
  function autoplay(dt) {   // 撮影・テスト用の自動操作
    if (state !== 'run') return;
    const e = cur;
    if (!e) { autoT += dt; if (autoT > 0.08) { autoT = 0; press(W / 2, 400); tfx('tap', W / 2, 400); } return; }
    const mashing = e.type === 'mash' || (e.type === 'plug' && e.go);
    if (mashing) { e.autoT = (e.autoT || 0) + dt; if (e.autoT > 0.08) { e.autoT = 0; press(W / 2, 400); tfx('tap', W / 2, 400); } }
    if (OBST[e.type] && e.s - s < (e.zone[0] + e.zone[1]) / 2 + 0.2) { const d = need(e); swipe(d); tfx('swipe', W / 2, 330, d); }
    if (e.type === 'throw') { const rg = throwRing(e); if (rg && rg.r <= THROW.R + 2) { press(W / 2, 330); tfx('tap', W / 2, 330); } }
    if (e.type === 'cable' && e.go) {   // 線に沿って指を動かす
      if (!e.on) { const p = cablePt(0); press(p.x, p.y); }
      else { const p = cablePt(Math.min(1, e.prog + 0.03)); cableMove(p.x + 4, p.y - 3); }
    }
    if (e.type === 'choice' && e.t > 1.2 && !e.pick && auto !== 'nochoice') { const k = auto === 'L' ? 'L' : 'R', b = CHOICE_BTN[k]; pick(k); tfx('tap', b.x + b.w / 2, b.y + b.h / 2); }
  }

  function update(rdt) {
    stateT += rdt;
    const t = performance.now() / 1000;
    if (auto) autoplay(rdt);
    for (const f of touchFx) f.t += rdt; touchFx = touchFx.filter(f => f.t < (f.kind === 'swipe' ? 0.9 : 0.35));
    if (popup) { popup.t += rdt; if (popup.t > 0.9) popup = null; }
    if (banner) { banner.t += rdt; if (banner.t > 1.8) banner = null; }
    if (sub) { sub.t += rdt; if (sub.t > sub.dur) sub = null; }
    if (toss) { toss.t += rdt; if (toss.t > 0.7) toss = null; }
    shake = Math.max(0, shake - rdt * 2.2);
    flash = Math.max(0, flash - rdt * 2.5);
    hypnoFlash = Math.max(0, hypnoFlash - rdt * 1.6);
    hypnoK += ((hypno && state === 'run' ? 1 : 0) - hypnoK) * Math.min(1, rdt * 3);
    warp = Math.max(0, warp - rdt * 2);
    let vTarget = 0;
    danger = 0;
    leap = null;

    if (state === 'title') { look = Math.PI; NU.mode = 'stand'; NU.s = -10.4; }
    if (state === 'kourin') updateKourin(rdt);
    if (state === 'intro') {
      look = Math.PI;
      NU.route = 'C'; NU.lat = 0; nurse.visible = true;
      // ① 予兆(0〜PRE_T秒):くすくす笑う声、子どもの声、明かりがちらつき、首をかしげる
      if (stateT < PRE_T) {
        NU.mode = stateT > 2.9 ? 'peek' : 'stand'; NU.s = -10.4;
        if (stateT > 0.25 && stateT - rdt <= 0.25) playBuf('giggle', { vol: 0.5, offset: 0, dur: 1.6 });
        if (stateT > 1.0 && stateT - rdt <= 1.0) say('……あそぼ？', 2.2, true);
        if (stateT > 1.9 && stateT - rdt <= 1.9) { if (!playBuf('doom', { vol: 1.1 })) sfx.swell(); }
        introFlick = stateT > 2.4;
      } else {
        // ② DANGER(PRE_T〜PRE_T+2.8秒):点滅と巨大な警報 → 走り出してくる
        const u = stateT - PRE_T, cyc = Math.floor(u / ALARM_T);
        if (!alarmReal && SND.alarm && u < 0.5 && playBuf('alarm', { vol: 1.2, offset: u, dur: 2.8 - u })) { alarmReal = true; playBuf('bigalarm', { vol: 1.5, offset: u }); shake = Math.max(shake, 0.5); }
        if (u < 2.6 && cyc !== alarmCyc) { alarmCyc = cyc; if (!alarmReal) sfx.alarm(cyc % 2 === 0); }
        if (u < 2.8) NU.mode = 'peek';
        else if (u < 3.55) {
          const k = (u - 2.8) / 0.75;
          NU.mode = 'lunge'; NU.s = -10.4 + k * k * 8.6; NU.jy = 0;
          shake = Math.max(shake, 0.4);
        } else { NU.mode = 'run'; NU.jy = 0; introFlick = false; setState('run'); look = 0; lookSpeed = 9; }
        if (u > 2.8 && u - rdt <= 2.8) { sfx.sting(); playBuf('giggle', { vol: 1.2, offset: 0.5, dur: 2.0, rate: 1.1 }); }
        if (u > 3.45 && u - rdt <= 3.45) { if (!playBuf('impact', { vol: 0.8 })) sfx.impact(); shake = 0.9; }
      }
    }
    if (state === 'run') {
      runTime += rdt;
      // 走る速さ:直近1.2秒のタップ回数で決まる
      if (!cur || cur.type === 'mash') tapClock += rdt;
      while (tapTimes.length && tapTimes[0] < tapClock - 1.2) tapTimes.shift();
      tapRate = tapTimes.length / Math.min(1.2, Math.max(0.4, tapClock));
      vTarget = Math.min(9.8, 4.6 + tapRate * 0.45) + (route ? 0.3 : 0);
      lookSpeed = 6;
      look = 0;
      if (!cur || (cur.type !== 'cable' && cur.type !== 'screen')) pitch += (0 - pitch) * Math.min(1, rdt * 6);
      extraY += (0 - extraY) * Math.min(1, rdt * 4);
      camRoll += (Math.sin(t * 2.3) * 0.07 * hypnoK - camRoll) * Math.min(1, rdt * 5);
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
          // 速く走って次の合図の位置に来たら、時間前でも終える(障害物を追い越さないように)
          const nx = evs.find(q => q.st === 'wait');
          if (e.t >= e.dur || (nx && s >= nx.s - (PRE[nx.type] || 0))) succeed(e);
        } else if (e.type === 'throw') {   // 振り返ると、飛びついてくる。ゲーム機を投げてそらす(2回)
          const T = e.t;
          vTarget = 2.2; danger = 0.85;
          look = Math.min(1, T / 0.3) * Math.PI; lookSpeed = 9;
          if (T > 0.1 && !e.said) { e.said = true; say('……飛びついてくる', 1.3); }
          if (T > THROW.t0 - 0.4 && !e.cued) { e.cued = true; if (!playBuf('giggle', { vol: 1.2, offset: 0.1, dur: 1.0, rate: 1.2 })) sfx.sting(); }
          const rg = throwRing(e);
          NU.route = 'C'; NU.lat = 0; NU.flip = false; NU.jy = 0; NU.mode = 'run';
          NU.s = s - 3.0 - (e.ring * 1.6) - (toss ? toss.t * 6 : 0);
          nurse.visible = !rg;
          if (rg) leap = { k: rg.u };   // 飛びついてくる姿(画面)
          if (rg && rg.u > 1) die(e, 'throw');
          else if (e.ring >= THROW.n && !toss) { say('……ゲームに、夢中', 1.6); NU.s = s - 9; chain(e); }
        } else if (e.type === 'hypno') {   // 目を見て、立ちすくむ。操作が逆になる説明(約3秒)
          vTarget = 0; v *= Math.exp(-rdt * 8); look = 0; danger = 0.5;
          if (e.t >= e.dur) { succeed(e); gauge = Math.max(gauge, 0.9); v = Math.max(v, 7.5); banner = { text: '逆に、動け', t: 0 }; }   // すぐ全速で走り出す
        } else if (e.type === 'choice') {
          vTarget = 1.6; nurse.visible = false;   // 迷っている間は足がゆるむ(スローではない)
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
        } else if (e.type === 'screen') {   // 家電売り場:画面が全部ついて、顔が映る → 吸い込まれる(罠)
          const T = e.t, at = x => T > x && T - rdt <= x;
          nurse.visible = false;
          vTarget = T < 1.2 ? 2.4 * (1 - T / 1.2) : 0;
          danger = Math.min(1, 0.3 + T * 0.18);
          if (at(0.3)) say('……画面が、全部ついた', 1.5);
          if (at(1.6)) { setScreenFace(true); if (!playBuf('glitch', { vol: 1.3 })) sfx.rewind(); shake = 0.5; flash = 0.3; hypnoFlash = 0.8; }
          if (T > 1.6) screenMat.emissiveIntensity = 0.9 + Math.random() * 0.8;
          if (at(2.2)) { say('……画面の中に、いる', 1.6); playBuf('giggle', { vol: 1.2, offset: 0.3, dur: 1.8 }); }
          if (at(3.3)) { if (!playBuf('suck', { vol: 1.4 })) sfx.rewind(); }
          if (T > 3.3) {   // 引きずり込まれる
            v = 0; warp = Math.min(1, (T - 3.3) * 1.5);
            s = Math.min(PATHS.L.total - 0.4, s + rdt * Math.min(16, (T - 3.3) * 22));
            shake = Math.max(shake, 0.35); danger = 1;
          }
          if (T > 4.4) die(e, 'screen');
        } else if (e.type === 'cable') {   // 床のケーブルを、指でたどる。後ろから、近づいてくる
          vTarget = 0; v = 0; look = 0; lookSpeed = 6;
          pitch += (-0.32 - pitch) * Math.min(1, rdt * 4);
          if (e.t > CABLE.wait) e.go = true;
          const k = Math.max(0, e.t - CABLE.wait) / CABLE.time;
          NU.mode = 'run'; NU.route = 'R'; NU.lat = 0; nurse.visible = true; NU.s = s - 15 + k * 13;
          danger = Math.min(1, 0.4 + k * 0.6);
          if (e.t > 0.15 && !e.said) { e.said = true; say('……コンセントに、つながってる', 1.6); }
          if (e.t > CABLE.wait + CABLE.time) die(e, 'cable');
        } else if (e.type === 'plug') {   // 限界の連打で、電源を抜く
          vTarget = 0; v = 0; look = 0; danger = 1;
          pitch += (0 - pitch) * Math.min(1, rdt * 5);
          if (e.t > 0.25) e.go = true;
          e.prog = Math.min(1, e.taps / PLUG.n);
          s = e.s0 + e.prog * (PLUG_S - e.s0);
          NU.mode = 'run'; NU.route = 'R'; NU.lat = 0; nurse.visible = true; NU.s = s - 4.6 + Math.min(1, e.t / PLUG.time) * 3.6 - e.prog * 1.5;
          if (e.prog >= 1) {
            succeed(e); setState('ending');
            if (!playBuf('powerdown', { vol: 1.4 })) sfx.swell();
            sfx.bang(); shake = 0.8; flash = 0.5;
          } else if (e.t > PLUG.time + 0.25) die(e, 'plug');
        }
      }
      // 走っている間はゲージが減り続ける。今までで一番速く減る
      if (state === 'run' && (!cur || cur.type === 'mash')) {
        const p = Math.min(1, s / PATHS.R.total);
        const dec = (0.45 + 0.6 * p) * (cur ? 1.15 : 1);
        if (runTime > 0.5) gauge -= rdt * dec;
        danger = Math.max(danger, 1 - gauge);
        const lvl = p > 0.75 ? 3 : p > 0.45 ? 2 : p > 0.18 ? 1 : 0;
        if (lvl > paceLvl) { paceLvl = lvl; banner = { text: ['', 'ペースが上がる', 'もっと速く', '全力で連打'][lvl], t: 0 }; }
        if (gauge <= 0) die(cur || { type: 'mash' });
      }
      // 追ってくる子ども(普段は背後の見えない位置)
      if (state === 'run' && (!cur || !NOCHASE.includes(cur.type))) {
        const gap = 2.0 + Math.max(0, gauge) * 6;
        NU.route = route || 'C'; NU.s = s - gap; NU.lat = 0; NU.mode = 'run'; NU.flip = false; nurse.visible = true;
      }
    }
    if (state === 'dead') {
      vTarget = 0; v = 0;
      if (stateT > 2.6) gameOver();   // 1回のミスで終わり
    }
    if (state === 'over') { nurse.visible = false; }
    if (state === 'ending') {   // 電源が切れた:明かりが消え、子どもが止まる
      const T = stateT, at = x => T > x && T - rdt <= x;
      lightsOut = Math.min(1, T / 1.0);
      NU.route = 'R'; NU.lat = 0; NU.mode = 'run'; NU.freeze = true; nurse.visible = true;
      NU.s = Math.min(NU.s, s - 1.3);
      look = T > 1.4 ? Math.PI : 0; lookSpeed = 3;
      if (at(1.8)) say('……止まった？', 1.8);
      if (at(3.0)) playBuf('giggle', { vol: 0.25, offset: 2.4, dur: 1.2, rate: 0.6 });   // 遠くで、のびた笑い声
      if (T > 6.4) finish();
    }

    // 移動
    const sdt = rdt * timeScale;
    v += (vTarget - v) * Math.min(1, rdt * 3);
    if (state === 'run') s += v * sdt;
    if (state === 'run' && path.total - 0.3 < s) s = path.total - 0.3;

    // 足音・心音
    if (state === 'run' && v > 1) {
      const prev = stepPhase; stepPhase += sdt * v * 0.62;
      if (Math.floor(prev) !== Math.floor(stepPhase)) sfx.step();
    }
    // 息づかい:ゲージが減るほど速く・大きく・苦しく
    breathT -= rdt;
    const panting = state === 'run' && v > 1.5;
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
    // 環境音:閉店後のモールの館内音(電源が切れたら止まる)
    const quiet = state === 'ending' || (cur && cur.type === 'screen' && cur.t > 1.6);
    if (amb && actx) { amb.g.gain.setTargetAtTime(0.16, actx.currentTime, 0.2); amb.hg.gain.setTargetAtTime(quiet ? 0 : 0.01, actx.currentTime, 0.3); }
    if (ambLoop) ambLoop.g.gain.setTargetAtTime(quiet ? 0 : state === 'title' ? 0.35 : 0.45, actx.currentTime, 0.3);

    // 障害物を越えるときのカメラの動き(指を動かした位置から始まる。早すぎると障害物の手前で終わってしまう)
    let ay = 0, alat = 0;
    for (const e of evs) {
      const a0 = e.st === 'ok' ? e.actS : e.st === 'fail' && e.early != null ? e.early : null;
      if (a0 == null || !OBST[e.type]) continue;
      const Ld = e.type === 'up' ? 4.6 : e.type === 'down' ? 5.4 : 6.2, u = (s - a0) / Ld;
      if (u > 0 && u < 1) {
        const k = Math.sin(Math.PI * u);
        if (e.type === 'up') ay += k * 0.95;
        if (e.type === 'down') ay -= k * 0.95;
        if (e.type === 'left' || e.type === 'right') alat += (e.type === 'left' ? -1 : 1) * k * 1.05;
      }
    }
    if (state !== 'ending') lat += (alat - lat) * Math.min(1, rdt * 8);
    camY = ay;

    // 子どもの位置(写真の子どもは、いつもこちらを向いている)
    if (nurse.visible) {
      const P = PATHS[NU.route] || PATHS.C;
      const p = rawPos(P, NU.s);
      nurse.position.set(p.x - p.dz * NU.lat, NU.flip ? NU.y : 0, p.z + p.dx * NU.lat);
      nurse.rotation.y = Math.atan2(camera.position.x - nurse.position.x, camera.position.z - nurse.position.z);
      nurse.userData.shadow.visible = !NU.flip && NU.jy < 0.05;
      poseNurse(rdt, t);
    }
    // 子どもの足音:近いほど大きく、いる方向(左右)から聞こえる
    const nRunning = nurse.visible && !NU.freeze && (NU.mode === 'run' || NU.mode === 'lunge' || NU.mode === 'walk') && (state === 'run' || state === 'intro');
    if (stepLoop) {
      let vol = 0, pan = 0;
      if (nRunning) {
        const dx = nurse.position.x - camera.position.x, dz = nurse.position.z - camera.position.z, d = Math.hypot(dx, dz) || 1;
        vol = Math.pow(Math.max(0, 1 - d / 18), 1.3) * (NU.mode === 'walk' ? 0.7 : 1.2);
        pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d * 0.8;
      }
      stepLoop.g.gain.setTargetAtTime(muted ? 0 : vol, actx.currentTime, 0.06);
      stepLoop.src.playbackRate.setTargetAtTime(NU.mode === 'lunge' ? 1.45 : 1.25, actx.currentTime, 0.1);   // 子どもの、小刻みな足音
      if (stepLoop.pn) stepLoop.pn.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), actx.currentTime, 0.05);
    } else if (nRunning) {
      const prevSt = NU.stepPh || 0;
      NU.stepPh = prevSt + rdt * (NU.mode === 'lunge' ? 7 : 5.2);
      if (Math.floor(prevSt) !== Math.floor(NU.stepPh)) sfx.step();
    }
    nurseLight.position.set(nurse.position.x, 1.5, nurse.position.z);
    nurseLight.intensity = nurse.visible && state !== 'over' ? (state === 'ending' ? 0.4 : 1.5) : 0;
    faceLight.intensity = 0;
  }

