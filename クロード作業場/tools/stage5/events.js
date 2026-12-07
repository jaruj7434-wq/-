  // ---------- 遊びの流れ(イベント) ----------
  // s = コース上の距離(m)。障害物は s の位置にあり、手前 PRE m で合図が出る
  // 第五夜は解禁ステージ:帯がいちばんせまく、障害物が 4.5m おきに続く。「目」を見ると操作が逆になる
  const Z1 = [3.4, 1.7], Z2 = [3.2, 1.75], Z3 = [3.0, 1.8], TZ = [4.2, 1.1];
  // ゲームを投げる:縮む輪が金色の輪に重なった瞬間にタップ(2回)。2回目の投げはもっと速い
  const THROW = { n: 2, R0: 120, R: 34, band: [20, 50], t0: 1.3, gap: 0.5 };
  // ケーブルをたどる:画面の線を、指でなぞる(離したら・外れたら終わり)
  const CABLE = { time: 3.6, tol: 34, wait: 0.7 };
  const PLUG = { n: 34, time: 3.6 };
  const EVENTS = {
    C: [
      { type: 'mash', s: 0.2, dur: 3.0, title: '逃げろ', glance: true },
      { type: 'up', s: 13, title: '跳べ', zone: Z1 },
      { type: 'left', s: 17.5, title: 'よけろ', zone: Z1 },
      { type: 'down', s: 22, title: 'しゃがめ', zone: Z1 },
      { type: 'right', s: 26.5, title: 'よけろ', zone: Z1 },
      { type: 'up', s: 31, title: '跳べ', zone: Z2 },
      { type: 'down', s: 35.5, title: 'しゃがめ', zone: Z2 },
      { type: 'left', s: 40, title: 'よけろ', zone: Z2 },
      { type: 'up', s: 44.5, title: '跳べ', zone: Z2 },
      { type: 'right', s: 49, title: 'よけろ', zone: Z2 },
      { type: 'down', s: 53.5, title: 'しゃがめ', zone: Z2 },
      { type: 'left', s: 58, title: 'よけろ', zone: Z2 },
      { type: 'turn', dir: 'right', s: 70, title: '右へ曲がれ', zone: TZ },
      { type: 'throw', s: 74, title: 'ゲームを、投げろ', dur: 0.85 },
      { type: 'mash', s: 74.5, dur: 1.0, title: '走れ' },
      { type: 'hypno', s: 84.5, title: '目を、見てしまった', dur: 3.0, first: true },
      { type: 'down', s: 91, title: 'しゃがめ', zone: Z2 },
      { type: 'left', s: 95.5, title: 'よけろ', zone: Z2 },
      { type: 'up', s: 100, title: '跳べ', zone: Z2 },
      { type: 'right', s: 104.5, title: 'よけろ', zone: Z2 },
      { type: 'unhypno', s: 106, title: '' },
      { type: 'turn', dir: 'left', s: 115, title: '左へ曲がれ', zone: TZ },
      { type: 'right', s: 122, title: 'よけろ', zone: Z3 },
      { type: 'down', s: 126.5, title: 'しゃがめ', zone: Z3 },
      { type: 'up', s: 131, title: '跳べ', zone: Z3 },
      { type: 'left', s: 135.5, title: 'よけろ', zone: Z3 },
      { type: 'throw', s: 140, title: 'ゲームを、投げろ', dur: 0.7 },
      { type: 'mash', s: 140.5, dur: 1.0, title: '走れ' },
      { type: 'up', s: 156, title: '跳べ', zone: Z3 },
      { type: 'right', s: 160.5, title: 'よけろ', zone: Z3 },
      { type: 'down', s: 165, title: 'しゃがめ', zone: Z3 },
      { type: 'hypno', s: 167.5, title: '……また、目を見てしまった', dur: 3.0 },
      { type: 'left', s: 173, title: 'よけろ', zone: Z3 },
      { type: 'up', s: 177.5, title: '跳べ', zone: Z3 },
      { type: 'right', s: 182, title: 'よけろ', zone: Z3 },
      { type: 'unhypno', s: 184, title: '' },
      { type: 'mash', s: 184.5, dur: 1.0, title: 'モールの奥へ、走れ', glance: true },
      { type: 'down', s: 191.5, title: 'しゃがめ', zone: Z3 },
      { type: 'choice', s: 196, title: 'どっちに逃げる' },
    ],
    L: [   // 家電売り場:画面が、全部こっちを見る(罠)
      { type: 'screen', s: SCREEN_S, title: '' },
    ],
    R: [   // 服屋の奥 → 裏通路 → ケーブルをたどって、電源を抜く
      { type: 'mash', s: 205.5, dur: 1.0, title: '走れ' },
      { type: 'turn', dir: 'left', s: 218, title: '左へ曲がれ', zone: TZ },
      { type: 'up', s: 223.5, title: '跳べ', zone: Z3 },
      { type: 'down', s: 228, title: 'しゃがめ', zone: Z3 },
      { type: 'cable', s: CABLE_S, title: 'ケーブルを、たどれ' },
      { type: 'plug', s: CABLE_S, title: '電源を、抜け' },
    ],
  };
  // 「目を、見るな」から「unhypno」までの障害物は、操作が逆になる
  for (const r of ['C', 'L', 'R']) { let rv = false; for (const e of EVENTS[r]) { if (e.type === 'hypno') rv = true; if (e.type === 'unhypno') rv = false; if (rv && ['up', 'down', 'left', 'right'].includes(e.type)) e.rev = true; } }
  for (const r of ['C', 'L', 'R']) for (const e of EVENTS[r]) if (['up', 'down', 'left', 'right'].includes(e.type)) placeObstacle(r, e);
  const OBST = { up: 1, down: 1, left: 1, right: 1, turn: 1 };
  const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
  const need = e => e.type === 'turn' ? e.dir : e.rev ? OPP[e.type] : e.type;   // 求める指の向き
  const PRE = { up: 8, down: 8, left: 8, right: 8, turn: 8 };   // 合図が出る距離(m)。スローにはしない
  const HINT = { up: '指を上へ', down: '指を下へ', left: '指を左へ', right: '指を右へ' };
  const DEATH_MSG = {
    mash: '追いつかれた。', up: 'つまずいた。', down: '頭を打った。', left: 'ぶつかった。', right: 'ぶつかった。', early: '早すぎた。', wrong: '逆に動いた。', turn: '壁に激突した。',
    hypno: '目を、見てしまった。', throw: '飛びつかれた。', screen: '画面に、吸い込まれた。', cable: 'ケーブルを、見失った。', plug: '電源が、抜けなかった。',
  };
  const NOCHASE = ['throw', 'screen', 'cable', 'plug', 'choice'];

  let state = 'title', stateT = 0;
  let s = 0, v = 0, timeScale = 1, route = null, path = PATHS.C;
  let evs = [], cur = null;
  let yaw = Math.PI, look = Math.PI, lookSpeed = 6, lat = 0, camY = 0, shake = 0, camRoll = 0;
  let pts = 0, deaths = 0, runTime = 0;
  let popup = null, banner = null, sub = null, deadEv = null, deadWhy = null, flash = 0, leap = null, toss = null;
  let hypno = false, hypnoK = 0, hypnoFlash = 0, lightsOut = 0;
  const TAP_ADD = 0.1;
  const PRE_T = 3.6;
  let riding = false, introFlick = false;
  const tapTimes = [];
  let tapRate = 0, tapClock = 0;
  let extraY = 0;
  let paceLvl = 0, breathT = 0, pitch = 0, alarmCyc = -1, alarmReal = false;
  const ALARM_T = 0.42;   // 警告の点滅・警告音の間隔(秒)
  let stepPhase = 0, beatT = 0, danger = 0, gauge = 1, result = null, auto = false, newBest = false;
  const inp = { key: false };
  const ptrs = new Map();   // 触れている指(複数):id → { x0, y0, x, y, swiped }
  // 字幕(子どもの声・心の声)。text, t, dur, voice=子どもの声なら『』で出す
  function say(text, dur = 2.0, voice = false) { sub = { text, t: 0, dur, voice }; }

  function resetRun() {
    s = 0; v = 0; timeScale = 1; route = null; path = PATHS.C;
    evs = EVENTS.C.map(e => ({ ...e, st: 'wait' })); cur = null;
    gauge = 1; paceLvl = 0; pitch = 0; revived = false; tapTimes.length = 0; tapRate = 0; tapClock = 0; alarmCyc = -1; alarmReal = false;
    lat = 0; camY = 0; camRoll = 0; pts = 0; deaths = 0; runTime = 0; extraY = 0;
    popup = null; banner = null; sub = null; result = null; newBest = false; riding = false; introFlick = false; leap = null; toss = null;
    hypno = false; hypnoK = 0; hypnoFlash = 0; lightsOut = 0;
    NU.mode = 'stand'; NU.s = -10.4; NU.lat = 0; NU.route = 'C'; NU.jy = 0; NU.flip = false; NU.y = 0; NU.freeze = false; nurse.visible = true;
    setScreenFace(false);
  }
  // 家電売り場の壁の画面:ふつうの映像 ⇔ 顔
  let screenOrig = null;
  function setScreenFace(on) {
    let m = null;
    if (on && faceTex && screenMat.map !== faceTex) { screenOrig = screenMat.map; m = faceTex; }
    if (!on && screenMat.map === faceTex && screenOrig) m = screenOrig;
    if (m) { screenMat.map = m; screenMat.emissiveMap = m; screenMat.needsUpdate = true; }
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
    cur = null; timeScale = 1; riding = false;
    setState('dead');
    // 笑い声 + 衝撃音(読めなければ合成音)
    if (!(playBuf('giggle', { vol: 1.5, offset: 0.2, dur: 2.4, rate: 1.0 }) && playBuf('impact', { vol: 1.1 }))) { sfx.impact(); sfx.scream(); }
    shake = 1; flash = 1;
  }

