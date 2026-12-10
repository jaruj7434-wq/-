"""全セリフの音声(AivisSpeech のキャッシュ)を調べる: 不自然に長い間・音割れ・早口/遅すぎ・語尾切れを表示する。
使い方: python3 -m src.episodes.oseba_ichioku.audio_check(エンジンを 127.0.0.1:10101 で起動しておく)
"""
import sys, json, hashlib, wave, numpy as np, urllib.request, urllib.parse
sys.argv=['x','--aivis']
from src.stickman import voice
from src.episodes.oseba_ichioku import yomi_check as Y, episode
calls=Y.calls
voice.aivis_voice=Y._rec
from src.episodes.oseba_ichioku.cast import AIVIS
from src.stickman.yomi import tts_text
voice.AIVIS_CAST=AIVIS
words=[tuple(l.split("\t")) for l in (episode.ROOT/"prompts/oseba_ichioku/yomi_words.tsv").read_text().splitlines() if l.strip() and not l.startswith("#")]
voice.AIVIS_YOMI=lambda t: tts_text(t,words)
episode.build()
for spk,emo,text,send,style in calls:
    conf=AIVIS[spk]
    params={k:v for k,v in conf.items() if k not in ("style","emotion","gain")}
    params.update(conf.get("emotion_params",{}).get(emo,{})); params.pop("emotion_params",None)
    key=hashlib.sha1(f"aivis|{send}|{style}|{sorted(params.items())}".encode()).hexdigest()[:16]
    p=voice.CACHE/f"aivis_{key}.wav"
    with wave.open(str(p)) as w:
        sr=w.getframerate(); x=np.frombuffer(w.readframes(w.getnframes()),dtype=np.int16).astype(float)/32767
    win=int(sr*0.02); e=np.array([np.sqrt(np.mean(x[i:i+win]**2)) for i in range(0,len(x)-win,win)])
    db=20*np.log10(e+1e-9); act=np.where(db>-40)[0]
    if len(act)==0: print("SILENT",text); continue
    s,t_=act[0],act[-1]; seg=db[s:t_+1]
    # 内部の無音の最長
    run=mx=0
    for v in seg:
        run=run+1 if v<=-40 else 0; mx=max(mx,run)
    gap=mx*0.02; dur=(t_-s)*0.02
    clip=np.mean(np.abs(x)>0.99)
    q=json.load(urllib.request.urlopen(urllib.request.Request(voice.AIVIS_URL+"/audio_query?"+urllib.parse.urlencode({"text":send,"speaker":style}),method="POST")))
    mor=sum(1 for ph in q["accent_phrases"] for m in ph["moras"] if m["vowel"]!="pau")
    rate=mor/max(dur,0.1)*q.get("speedScale",1)
    flag=[]
    if gap>0.9: flag.append(f"長い間{gap:.2f}s")
    if clip>0.001: flag.append("音割れ")
    if rate>11.5: flag.append("早口")
    if rate<5.0 and mor>4: flag.append("遅い")
    if db[t_]>-20: flag.append("語尾切れ?")
    print(f"{'!! '+' '.join(flag) if flag else '   ok'} [{spk}/{emo}] {dur:.2f}s {rate:.1f}mora/s gap{gap:.2f} {text}")
