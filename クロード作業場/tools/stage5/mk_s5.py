# 第五夜「深夜モール」を組み立てる:第三夜の共通部分(画面・音・SDK・ループ)+ 第五夜の部品(tools/stage5/*.js)
import os
R = '/home/user/-/クロード作業場/'
D = R + 'tools/stage5/'
src = open(R + 'src/stage3/index.html', encoding='utf-8').read().split('\n')
L = lambda a, b: '\n'.join(src[a - 1:b])   # 第三夜の a〜b 行目(1始まり、両端を含む)
part = lambda n: open(D + n, encoding='utf-8').read().rstrip('\n')

def rep(t, old, new, count=1):
    assert t.count(old) >= 1, old[:80]
    return t.replace(old, new) if count == 0 else t.replace(old, new, count)

# ---- 1〜352行目:画面・ことば・音 ----
head = L(1, 352)
head = rep(head, '<title>逃げろ 深夜コンビニ</title>', '<title>逃げろ 深夜モール</title>')
head = rep(head, 'aria-label="逃げろ 深夜コンビニ ゲーム画面"', 'aria-label="逃げろ 深夜モール ゲーム画面"')
head = rep(head, '/* 深夜のコンビニから、笑う店員に追われて一人称で逃げる。', '/* 閉店後のショッピングモールで、虹色の目の子どもに追われて一人称で逃げる(解禁ステージ)。')
head = rep(head, "document.title = LANG === 'ja' ? '逃げろ 深夜コンビニ' : 'NIGERO: Midnight Konbini';", "document.title = LANG === 'ja' ? '逃げろ 深夜モール' : 'NIGERO: Midnight Mall';")
EN_ADD = """
    '深夜モール': 'Midnight Mall', '― 第五夜 ―': '— Night Five —', '解禁ステージ。いちばん、むずかしい。': 'Unlocked stage. The hardest one.', '深夜3時、閉店後のモール': '3 a.m. The mall is closed.',
    '……あそぼ？': '...wanna play?', 'あの子の目を、見るな': 'Do not look into its eyes.', '跳ぶ・しゃがむ・よける・連打・投げる・なぞる': 'Jump · Duck · Dodge · Tap · Throw · Trace',
    'ゲームを、投げろ': 'THROW THE GAME', '……飛びついてくる': '...it is going to jump', '……ゲームに、夢中': '...it is hooked on the game', '重なった瞬間に、タップ': 'Tap when the rings meet', 'タップ！': 'TAP!',
    '目を、見るな': 'DO NOT LOOK', '……操作が、逆になる': '...controls are reversed', '元に戻った': 'BACK TO NORMAL', '逆': 'REV', '操作が逆': 'Reversed', '逆に、動け': 'Move the OPPOSITE way', '目を、見てしまった': 'YOU LOOKED INTO ITS EYES', '解禁': 'UNLOCKED', '全ステージ制覇': 'ALL CLEAR', '第五夜': 'NIGHT 5', '超激熱': 'MAX HEAT', 'ドパガキ': 'DOPAGAKI', '降臨': 'HAS COME', 'タップで、逃げろ': 'Tap to run', 'タップでスキップ': 'Tap to skip', '……また、目を見てしまった': '...you looked again', 'ここから、操作が逆になる': 'From here, controls are REVERSED', '「跳べ」': '"JUMP"', '「しゃがめ」': '"DUCK"', '「よけろ」': '"DODGE"', '「曲がれ」': '"TURN"', '指を下へ ↓': 'swipe DOWN ↓', '指を上へ ↑': 'swipe UP ↑', '矢印と反対へ ⇄': 'opposite of the arrow ⇄', 'いつも通り': 'as usual', '× この、逆へ': '× the OPPOSITE of this',
    'モールの奥へ、走れ': 'DEEPER INTO THE MALL', '家電売り場へ': 'To the electronics', '服屋の奥へ': 'Through the clothes shop', '← 家電売り場': '← Electronics', '服屋の奥 →': 'Clothes shop →',
    '……画面が、全部ついた': '...every screen turned on', '……画面の中に、いる': '...it is inside the screens', '左は、罠だった。': 'Left was a trap.',
    'ケーブルを、たどれ': 'FOLLOW THE CABLE', '指を離さずに、線をなぞれ': 'Trace the line. Do not lift your finger.', 'ここに指を置いて': 'Put your finger here', '……コンセントに、つながってる': '...it leads to the outlet',
    '電源を、抜け': 'PULL THE PLUG', '電源': 'Power', '……止まった？': '...did it stop?', '電源が切れて、動かなくなった。': 'The power died. So did it.',
    '深夜モールから、逃げ切った。': 'You escaped the Midnight Mall.', '全五夜、制覇。': 'All five nights. Cleared.', '……あの子は、まだ、あそびたがっている。': '...it still wants to play.',
    '目を、見てしまった。': 'You looked into its eyes.', '飛びつかれた。': 'It jumped on you.', '画面に、吸い込まれた。': 'You were pulled into the screen.', 'ケーブルを、見失った。': 'You lost the cable.', '電源が、抜けなかった。': 'You could not pull the plug.', '壁に激突した。': 'You slammed into the wall.',
  };"""
head = rep(head, "'コピーしました': 'Copied', 'コピーできませんでした': 'Could not copy',\n  };", "'コピーしました': 'Copied', 'コピーできませんでした': 'Could not copy'," + EN_ADD)
head = rep(head, "'800 20px \"Shippori Mincho B1\"', '第三夜深夜コンビニ", "'800 20px \"Shippori Mincho B1\"', '第五夜モール家電売り場服屋奥罠画面吸い込ゲーム投夢中逆元戻見降臨超激熱ドパガキおめでとうスキップ矢印反対向また操作ケーブルたどなぞ線指離電源抜止解禁制覇全あそぼ子飛びつ")
head = rep(head, "store.get('tousou-konbini-best', null)", "store.get('tousou-mall-best', null)")
head = rep(head, "const SND_NAMES = ['doom', 'bigalarm', 'alarm', 'breath', 'breath2', 'impact', 'chime', 'steps', 'pedal', 'cat', 'knock', 'lock', 'laugh', 'street', 'vent', 'store'];",
           "const SND_NAMES = ['doom', 'bigalarm', 'alarm', 'breath', 'breath2', 'impact', 'steps', 'giggle', 'glitch', 'powerdown', 'suck', 'mall'];")
head = rep(head, "const LOOPS = { steps: 'step', street: 'amb', store: 'store', pedal: 'pedal' };", "const LOOPS = { steps: 'step', mall: 'amb' };")
head = rep(head, "if (n === 'steps') stepLoop = o; else if (n === 'street') ambLoop = o; else if (n === 'store') storeLoop = o; else pedalLoop = o;", "if (n === 'steps') stepLoop = o; else ambLoop = o;")
head = rep(head, "// 森には蛍光灯の音はない", "// 館内の照明のジー音(大きさは update で決める)")

head = rep(head, 'family=Shippori+Mincho+B1:wght@600;800&display=swap">', 'family=Shippori+Mincho+B1:wght@600;800&family=Dela+Gothic+One&display=swap">')
head = rep(head, "    document.fonts.load('600 14px", "    document.fonts.load('400 40px \"Dela Gothic One\"', 'STAGEUNLOCK解禁第五夜全ステージ制覇超激熱ドパガキ降臨タップで、逃げろスキップ');\n    document.fonts.load('600 14px")

# ---- CrazyGames SDK と「広告で再開」(第三夜 1028〜1092行目) ----
cg = L(1028, 1092)
cg = rep(cg, "!['final', 'lock', 'grab', 'toilet', 'hide'].includes(deadEv.type)", "!['screen', 'cable', 'plug'].includes(deadEv.type)")
cg = rep(cg, """    // 自転車の区間で倒れたら、自転車に乗ったまま再開
    const bikeEv = evs.find(q => q.type === 'bike'), catEv = evs.find(q => q.type === 'cat');
    riding = !!(bikeEv && bikeEv.st === 'ok' && catEv && catEv.st !== 'ok');""", """    // 「目を、見るな」の途中で倒れたら、逆のまま再開
    hypno = false; for (const q of evs) { if (q.st !== 'ok') continue; if (q.type === 'hypno') hypno = true; if (q.type === 'unhypno') hypno = false; }
    leap = null; toss = null; warp = 0;""")

# ---- ループと、テスト用のつまみ(第三夜 1956行目〜最後) ----
tail = L(1956, len(src))
tail = rep(tail, "step: cur && cur.type === 'final' ? cur.i : null, riding,", "prog: cur && (cur.type === 'cable' || cur.type === 'plug') ? +(cur.prog || 0).toFixed(2) : null, ring: cur && cur.type === 'throw' ? cur.ring : null, hypno,")
tail = rep(tail, "      start(autoMode) {", "      kourin() { audio(); resetRun(); setState('kourin'); },\n      start(autoMode) {")
tail = rep(tail, "      hp: () => (cur && cur.type === 'hide' ? cur.hp || 0 : -1),\n", "")
tail = rep(tail, "if (e.type === 'bike') { riding = true; bike3d.visible = false; }", "if (e.type === 'hypno') hypno = true; if (e.type === 'unhypno') hypno = false;")

out = '\n'.join([head, part('env.js'), part('events.js'), cg, part('input.js'), part('update.js'), part('draw.js'), part('kourin.js'), tail])
os.makedirs(R + 'src/stage5', exist_ok=True)
open(R + 'src/stage5/index.html', 'w', encoding='utf-8').write(out)
print('ok', len(out.split('\n')), 'lines')
