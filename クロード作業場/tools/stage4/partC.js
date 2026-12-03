
  // ---------- 遊びの流れ(イベント) ----------
  // s = コース上の距離(m)。障害物は s の位置にあり、手前 PRE m で合図が出る
  // 第四夜は ★3:長押しで加速するスキー。速いぶん、障害物の間隔と帯は広め
  const Z1 = [6.0, 1.8], Z2 = [5.6, 1.9], Z3 = [5.2, 2.0], ZS = [11, 1.3];   // 速いぶん、帯(m)も広い
  const POUNCE = { n: 2, dur: 1.0, R0: 120, R: 34, band: [20, 50], t0: 1.5, gap: 0.55 };   // 飛びかかり:縮む輪が金色の輪に重なった瞬間にタップ
  const LIGHT_N = 20, LIGHT_T = 3.6;
  const EVENTS = {
    C: [
      { type: 'mash', s: 0.2, dur: 3.0, title: '滑れ', glance: true },
      { type: 'up', s: 19.6, title: '跳べ', zone: Z1 },
      { type: 'left', s: 30.8, title: 'よけろ', zone: Z1 },
      { type: 'right', s: 42, title: 'よけろ', zone: Z1 },
      { type: 'down', s: 53.2, title: 'しゃがめ', zone: Z1 },
      { type: 'up', s: 64.4, title: '跳べ', zone: Z1 },
      { type: 'spin', s: 81.2, title: '回れ', zone: ZS },
      { type: 'left', s: 95.2, title: 'よけろ', zone: Z2 },
      { type: 'down', s: 106.4, title: 'しゃがめ', zone: Z2 },
      { type: 'pounce', s: 114.8, title: '飛びかかってくる！' },
      { type: 'mash', s: 140, dur: 1.4, title: '滑れ', glance: true },
      { type: 'right', s: 156.8, title: 'よけろ', zone: Z2 },
      { type: 'up', s: 168, title: '跳べ', zone: Z2 },
      { type: 'left', s: 179.2, title: 'よけろ', zone: Z2 },
      { type: 'down', s: 190.4, title: 'しゃがめ', zone: Z2 },
      { type: 'right', s: 201.6, title: 'よけろ', zone: Z2 },
      { type: 'up', s: 212.8, title: '跳べ', zone: Z2 },
      { type: 'choice', s: 221.2, title: 'どっちに逃げる' },
    ],
    L: [   // 林のコース:熊 → 引き返すと、雪男。挟まれる(罠)
      { type: 'mash', s: 253.4, dur: 1.6, title: '滑れ' },
      { type: 'bear', s: 274.4, title: '引き返せ' },
    ],
    R: [   // リフトのコース:障害物 → ジャンプ台 → 雪崩 → トンネル
      { type: 'right', s: 266, title: 'よけろ', zone: Z3 },
      { type: 'up', s: 277.2, title: '跳べ', zone: Z3 },
      { type: 'spin', s: 292.6, title: '回れ', zone: ZS },
      { type: 'left', s: 306.6, title: 'よけろ', zone: Z3 },
      { type: 'down', s: 317.8, title: 'しゃがめ', zone: Z3 },
      { type: 'up', s: 329, title: '跳べ', zone: Z3 },
      { type: 'right', s: 340.2, title: 'よけろ', zone: Z3 },
      { type: 'left', s: 351.4, title: 'よけろ', zone: Z3 },
      { type: 'down', s: 362.6, title: 'しゃがめ', zone: Z3 },
      { type: 'up', s: 373.8, title: '跳べ', zone: Z3 },
      { type: 'rush', s: 382.2, title: 'トンネルへ、飛び込め' },
      { type: 'tunnel', s: TUN0 + 2.5, title: '' },
      { type: 'light', s: TUN0 + 2.5, title: '光へ、走れ' },
    ],
  };
  for (const r of ['C', 'L', 'R']) for (const e of EVENTS[r]) if (['up', 'down', 'left', 'right', 'spin'].includes(e.type)) placeObstacle(r, e);
  const OBST = { up: 1, down: 1, left: 1, right: 1, spin: 1 };
  const need = e => e.type;   // 求める指の動き
  const PRE = { up: 12, down: 12, left: 12, right: 12, spin: 16 };   // 合図が出る距離(m)。スローにはしない
  const HINT = { up: '指を上へ', down: '指を下へ', left: '指を左へ', right: '指を右へ', spin: '指で円を描け' };
  const DEATH_MSG = {
    mash: '追いつかれた。', up: 'つまずいた。', down: '丸太に頭を打った。', left: 'ぶつかった。', right: 'ぶつかった。', early: '早すぎた。', wrong: '逆に動いた。',
    spin: '回りきれなかった。', pounce: '飛びかかられた。', bear: '挟まれた。', aval: '雪崩に、のまれた。', light: '雪の壁が、破られた。',
  };
  const NOCHASE = ['pounce', 'bear', 'choice', 'rush', 'tunnel', 'light'];
  const MASHY = t => t === 'mash' || t === 'rush';

  let state = 'title', stateT = 0;
  let s = 0, v = 0, timeScale = 1, route = null, path = PATHS.C;
  let evs = [], cur = null;
  let yaw = Math.PI, look = Math.PI, lookSpeed = 6, lat = 0, camY = 0, shake = 0, camRoll = 0, spinYaw = 0;
  let pts = 0, deaths = 0, runTime = 0;
  let popup = null, banner = null, sub = null, deadEv = null, deadWhy = null, flash = 0, leap = null;
  const PRE_T = 3.6;
  let tunDark = 0, tunFlick = false;
  let extraY = 0;
  let paceLvl = 0, breathT = 0, pitch = 0, alarmCyc = -1, alarmReal = false;
  const ALARM_T = 0.42;   // 警告の点滅・警告音の間隔(秒)
  let stepPhase = 0, beatT = 0, danger = 0, gauge = 1, result = null, auto = false, newBest = false;
  const inp = { key: false };
  const ptrs = new Map();   // 触れている指(複数):id → { x0, y0, x, y, swiped }
  // 字幕(心の声)。voice=誰かの声なら『』で出す
  function say(text, dur = 2.0, voice = false) { sub = { text, t: 0, dur, voice }; }

  function resetRun() {
    s = 0; v = 0; timeScale = 1; route = null; path = PATHS.C;
    evs = EVENTS.C.map(e => ({ ...e, st: 'wait' })); cur = null;
    gauge = 1; paceLvl = 0; pitch = 0; revived = false; alarmCyc = -1; alarmReal = false;
    lat = 0; camY = 0; camRoll = 0; spinYaw = 0; pts = 0; deaths = 0; runTime = 0; extraY = 0;
    popup = null; banner = null; sub = null; result = null; newBest = false; leap = null; tunDark = 0; tunFlick = false;
    NU.mode = 'stand'; NU.s = -14; NU.lat = 0; NU.route = 'C'; NU.jy = 0; NU.flip = false; NU.y = 0; nurse.visible = true;
    AV.on = true; AV.s = -55; AV.route = 'C';
    bear3d.visible = false; setBury(0);
  }
  function setState(st) {
    state = st; stateT = 0; resultUi.hidden = st !== 'result' && st !== 'over';
    if (st === 'intro' || st === 'run') cg.start(); else if (st === 'dead' || st === 'over' || st === 'result' || st === 'title') cg.stop();
    reviveBtn.hidden = !(st === 'over' && canRevive());
    ytBtn.hidden = !(YT_URL && PLATFORM === 'web' && (st === 'over' || st === 'result'));
    placeUi();
  }

  function succeed(e) {
    e.st = 'ok'; cur = null; timeScale = 1;
    if (OBST[e.type]) { sfx.whoosh(); e.actS = s; }
  }
  // 間を空けずに、次の場面へつなげる
  function chain(e) { succeed(e); const n = evs.find(q => q.st === 'wait'); if (n) startEvent(n); }
  function die(e, why) {
    if (state !== 'run') return;
    deadEv = e; deadWhy = why || e.why || e.type; deaths++;
    cur = null; timeScale = 1;
    setState('dead');
    // うなり声 + 衝撃音(読めなければ合成音)
    if (!(playBuf(deadWhy === 'bear' ? 'bear' : 'roar', { vol: 1.5 }) && playBuf('impact', { vol: 1.1 }))) { sfx.impact(); sfx.scream(); }
    shake = 1; flash = 1;
  }
