import re, pathlib
SP = pathlib.Path(__file__).parent
SRC = pathlib.Path('/home/user/-/クロード作業場/src/stage2/index.html').read_text().split('\n')
OUT = pathlib.Path('/home/user/-/クロード作業場/src/stage4/index.html')
L = lambda a, b: '\n'.join(SRC[a - 1:b])   # 1始まり、両端を含む

def rep(text, old, new, count=1):
    assert text.count(old) >= 1, ('not found', old[:80])
    if count == 1: assert text.count(old) == 1, ('multiple', old[:80])
    return text.replace(old, new)

EN = r"""  const EN = {
    '逃げろ': 'RUN', '滑れ': 'SKI', '跳べ': 'JUMP', 'よけろ': 'DODGE', 'しゃがめ': 'DUCK', '回れ': 'SPIN', '走れ': 'SPRINT', 'どっちに逃げる': 'WHICH WAY?',
    '飛びかかってくる！': 'IT IS POUNCING!', '引き返せ': 'TURN BACK', 'トンネルへ、飛び込め': 'INTO THE TUNNEL', '光へ、走れ': 'RUN FOR THE LIGHT',
    '指を上へ': 'Swipe up', '指を下へ': 'Swipe down', '指を左へ': 'Swipe left', '指を右へ': 'Swipe right', '指で円を描け': 'Draw a circle',
    '追いつかれた。': 'It caught you.', 'つまずいた。': 'You tripped.', '丸太に頭を打った。': 'You hit your head on the log.', 'ぶつかった。': 'You crashed.', '早すぎた。': 'Too early.', '逆に動いた。': 'Wrong way.',
    '回りきれなかった。': 'You did not spin in time.', '飛びかかられた。': 'It pounced on you.', '挟まれた。': 'Trapped between them.', '雪崩に、のまれた。': 'The avalanche swallowed you.', '雪の壁が、破られた。': 'It broke through the snow.',
    '林のコースへ': 'Into the forest', 'リフトのコースへ': 'Along the lift',
    'ペースが上がる': 'PICK UP THE PACE', 'もっと速く': 'FASTER', '全力で連打': 'TAP FOR YOUR LIFE',
    '雪山': 'Snow Mountain', '― 第四夜 ―': '— Night Four —', '一度でもミスしたら、終わり。': 'One mistake, and it is over.',
    'タップでスタート': 'Tap to start', '音が出ます。イヤホン推奨': 'Sound on. Headphones recommended.', '吹雪の山頂': 'A blizzard. The summit.',
    '……何か、いる': '...something is there', '雪崩と雪男が、迫ってくる': 'An avalanche. And something white.', '指を動かして、回避しろ！': 'Move your finger. Survive.', '長押し・跳ぶ・しゃがむ・よける・円を描く': 'Hold · Jump · Duck · Dodge · Circle', '長押しで、加速': 'Hold to speed up', '加速中': 'SPEEDING', '加速': 'GO', '長押し': 'HOLD', 'スピード': 'Speed', '絶対に、離すな': 'DO NOT LET GO',
    'タップして、早く': 'Tap, fast', '距離': 'Distance', 'ペース': 'Pace', '今': 'NOW',
    '……横に、いる': '...it is right beside me', '……熊！？': '...a bear!?', '……雪崩だ': '...avalanche', '……来る': '...here it comes', '……埋まった': '...buried', '……光だ': '...light',
    'タップ！': 'TAP!', '2回タップでかわせ': 'Tap twice to dodge', '限界まで、連打': 'Tap like your life depends on it', '出口': 'Exit',
    '行きたい方のボタンを押せ': 'Pick a way', '← 林のコース': '← Forest', 'リフトのコース →': 'Lift course →',
    'あと少しで、逃げ切れた……': 'You were so close...', '左は、罠だった。': 'The left was a trap.', '到達': 'Reached', '最高到達を更新': 'New best distance',
    'ミスは1回まで。もう一度、最初から。': 'One mistake ends it. Start over.', '画面をタップで、すぐにもう一度': 'Tap the screen to try again',
    '……抜けた': '...out', '雪崩を、くぐり抜けた。': 'You made it through the avalanche.', '雪山から、逃げ切った。': 'You escaped the Snow Mountain.', 'クリアタイム': 'Clear time', 'ベストタイム更新': 'New best time', '次は、もっと速く。': 'Next time, faster.',
    'もう一度 逃げる': 'Run again', '▶ 広告を見て、ここから再開': '▶ Watch an ad to continue', '広告を読み込めませんでした。あとでもう一度': 'No ad available right now. Try again later.', 'ここから再開': 'CONTINUE', 'X でシェア': 'Share on X', 'コピー': 'Copy', '▶ 動画で見る': '▶ Watch on YouTube', 'コピーしました': 'Copied', 'コピーできませんでした': 'Could not copy',
  };"""

parts_txt = [(SP / f'part{k}.js').read_text() for k in 'BCDEFG']
chars = sorted(set(c for c in ''.join(parts_txt) + EN if ord(c) > 0x2fff))
FONT = ''.join(chars) + 'SURVIVEDDEADWARNINGDANGERPERFECTNICE0123456789%'

A = L(1, 88)
A = rep(A, '<title>逃げろ 大岩</title>', '<title>逃げろ 雪山</title>')
A = rep(A, '/* 霧の杉並木を、転がる大岩から一人称で逃げる。', '/* 吹雪の雪山を、雪崩と雪男から一人称で滑って逃げる。')
A = rep(A, 'aria-label="逃げろ 大岩 ゲーム画面"', 'aria-label="逃げろ 雪山 ゲーム画面"')
A = A.replace('<video id="cut" muted playsinline preload="none" hidden></video>\n', '')
A += '\n\n  // ---------- ことば(日本語 / 英語)。日本語の文をそのまま鍵にして英語を引く ----------\n' + L(90, 92) + '\n' + EN + '\n'
B1 = L(121, 237)
B1 = rep(B1, "document.title = LANG === 'ja' ? '逃げろ 大岩' : 'NIGERO: The Boulder';", "document.title = LANG === 'ja' ? '逃げろ 雪山' : 'NIGERO: Snow Mountain';")
B1 = rep(B1, "let best = store.get('tousou-boulder-best', null);", "let best = store.get('tousou-snow-best', null);")
B1, n = re.subn(r"document\.fonts\.load\('800 20px \"Shippori Mincho B1\"', '[^']*'\);", "document.fonts.load('800 20px \"Shippori Mincho B1\"', '" + FONT + "');", B1)
assert n == 1
B1 = rep(B1, "  let stepLoop = null, ambLoop = null;", "  let stepLoop = null, ambLoop = null, skiLoop = null, avalLoop = null;")
B1 = rep(B1, "  const SND_NAMES = ['doom', 'bigalarm', 'alarm', 'rumble', 'forest', 'creak', 'snap', 'slam', 'crash', 'breath', 'breath2', 'impact'];",
         "  const SND_NAMES = ['doom', 'bigalarm', 'alarm', 'breath', 'breath2', 'impact', 'wind', 'ski', 'avalanche', 'roar', 'bear', 'leap', 'land', 'bury', 'lift'];")
B2 = r"""  const RAW = {};
  for (const n of SND_NAMES) RAW[n] = fetch('snd/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject()).catch(() => null);
  // ずっと回しておき、大きさだけ変える音
  const LOOPS = { wind: 'amb', ski: 'ski', avalanche: 'aval' };
  function loadSounds() {
    for (const n of SND_NAMES) {
      RAW[n].then(b => b ? new Promise((ok, ng) => actx.decodeAudioData(b, ok, ng)) : Promise.reject()).then(buf => {
        SND[n] = buf;
        if (LOOPS[n]) {
          const src = actx.createBufferSource(), g = actx.createGain(); src.buffer = buf; src.loop = true; g.gain.value = 0;
          src.connect(g).connect(master);
          src.start();
          const o = { src, g };
          if (n === 'wind') ambLoop = o; else if (n === 'ski') skiLoop = o; else avalLoop = o;
        }
      }).catch(() => {});
    }
  }"""
B3 = L(253, 352)
CG = L(867, 911)
BTN = L(1316, 1330)
HELP = L(1381, 1441)

pt = dict(zip('BCDEFG', parts_txt))
parts = [A, B1, B2, B3, pt['B'], pt['C'], CG, pt['D'], pt['E'], BTN, pt['F'], HELP, pt['G']]
html = '\n'.join(parts)
OUT.write_text(html)
print('lines', html.count('\n'))
