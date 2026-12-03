  // 点数はなし。逃げ切った時間(速いほど上)と、どこまで行けたか(%)だけを記録する
  function finish() {
    const time = runTime;
    result = { time };
    newBest = !best || !best.time || time < best.time;
    best = { time: newBest ? time : best.time, prog: 100 };
    store.set('tousou-snow-best', best);
    const text = LANG === 'ja' ? `「逃げろ」第四夜 雪山から逃げ切った。\nタイム ${time.toFixed(1)}秒\n${SHARE_TAG} #ゆびさき工房\n${GAME_URL || location.href}` : `I escaped the Snow Mountain in ${time.toFixed(1)}s. #NIGERO\n${GAME_URL || location.href}`;
    shareBtn.href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text);
    copyBtn.dataset.text = text;
    setState('result');
    midgameAd();
  }
  function gameOver() {
    const prog = Math.min(99, Math.round(s / (route ? PATHS[route].total : PATHS.R.total) * 100));
    const fin = deadWhy === 'light', trap = deadWhy === 'bear';
    result = { over: true, prog, why: DEATH_MSG[deadWhy] || '', fin, trap };
    newBest = !best || (!best.time && prog > (best.prog || 0));
    if (newBest) { best = { prog }; store.set('tousou-snow-best', best); }
    const text = fin ? `「逃げろ」第四夜 雪山…光の手前で、つかまった。\n${SHARE_TAG} #ゆびさき工房\n${GAME_URL || location.href}` : `「逃げろ」第四夜 雪山…${prog}%地点で、つかまった。\n${SHARE_TAG} #ゆびさき工房\n${GAME_URL || location.href}`;
    shareBtn.href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(text);
    copyBtn.dataset.text = text;
    setState('over');
    if (!canRevive()) midgameAd();   // 「広告で再開」と途中広告は同じ場面で重ねない
  }
