import subprocess, re, numpy as np
from scipy import signal
sr=48000
def sh(c):
    r=subprocess.run(c,shell=True,capture_output=True,text=True); return r.stdout+r.stderr
def meas(p):
    t=sh(f'ffmpeg -nostats -i {p} -af ebur128=peak=true -f null - 2>&1')
    return (float(re.findall(r"I:\s+(-?[\d.]+) LUFS",t)[-1]),float(re.findall(r"LRA:\s+(-?[\d.]+) LU",t)[-1]),float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS",t)[-1]))
sos=signal.butter(4,[300,3000],btype='band',fs=sr,output='sos')
def load(p): return np.fromfile(p,dtype=np.float32).reshape(-1,2)
def gr(pre,post):
    # limiter gain reduction in 20ms windows, vocal-band-weighted
    d=min(len(pre),len(post)); a=signal.sosfilt(sos,pre[:d].mean(1)); b=signal.sosfilt(sos,post[:d].mean(1))
    k=int(sr*.02); n=d//k*k
    ra=np.sqrt((a[:n].reshape(-1,k)**2).mean(1)); rb=np.sqrt((b[:n].reshape(-1,k)**2).mean(1)); ok=ra>3e-2
    g=20*np.log10(rb[ok]/ra[ok]); return g
variants={
 "L_a":("anull","alimiter=limit=0.891:attack=10:release=200:asc=1:level=disabled"),
 "L_b":("anull","alimiter=limit=0.95:attack=8:release=120:asc=1:level=disabled,alimiter=limit=0.891:attack=3:release=40:level=disabled"),
 "L_c":("acompressor=threshold=0.2:ratio=1.5:attack=30:release=300:knee=8:makeup=1","alimiter=limit=0.891:attack=10:release=200:asc=1:level=disabled"),
}
tgt=-10.0
for name,(comp,lim) in variants.items():
    g=6.5
    for i in range(8):
        sh(f'ffmpeg -y -v error -i mst2/stage.wav -af "{comp},volume={g}dB,{lim}" -c:a pcm_s24le b10/{name}.wav')
        I,R,P=meas(f'b10/{name}.wav')
        if abs(tgt-I)<0.1: break
        g+=(tgt-I)
    sh(f'ffmpeg -y -v error -i mst2/stage.wav -af "{comp},volume={g}dB" -f f32le -ac 2 -ar 48000 b10/pre.f32')
    sh(f'ffmpeg -y -v error -i b10/{name}.wav -f f32le -ac 2 -ar 48000 b10/post.f32')
    pre=load('b10/pre.f32'); post=load('b10/post.f32')
    G=gr(pre,post)
    print(name,f"g={g:.1f} I={I} LRA={R} peak={P} | 보컬대역 리미터 감쇠: 평균 {G.mean():.2f} dB, 최대 {G.min():.2f} dB, 3dB이상 {np.mean(G<-3)*100:.2f}%, 1.5dB이상 {np.mean(G<-1.5)*100:.1f}%",flush=True)
