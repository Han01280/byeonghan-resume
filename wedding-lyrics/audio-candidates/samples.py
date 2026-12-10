import numpy as np, subprocess, re
from scipy import signal
from scipy.io import wavfile
sr=48000
x=np.fromfile('cmp/ori.f32',dtype=np.float32).reshape(-1,2).astype(np.float64)
def sh(c): return subprocess.run(c,shell=True,capture_output=True,text=True)
def lufs(p):
    t=(lambda r:r.stdout+r.stderr)(sh(f'ffmpeg -nostats -i {p} -af ebur128=peak=true -f null - 2>&1'))
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS",t)[-1]), float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS",t)[-1])
rms=lambda v: np.sqrt((v**2).mean())
def ir(seed,rt60,pre=0.035,lp=6000):
    r=np.random.default_rng(seed); n=int(sr*(rt60+.2)); t=np.arange(n)/sr; h=r.standard_normal(n)*np.exp(-6.91*t/rt60)
    h=signal.sosfilt(signal.butter(2,lp,'low',fs=sr,output='sos'),h); h=np.concatenate([np.zeros(int(sr*pre)),h]); return h/np.sqrt((h**2).sum())
def reverb(y,rt60,db_,seed=11,lp=6000):
    w=np.stack([signal.fftconvolve(y[:,c],ir(seed+c,rt60,lp=lp))[:len(y)] for c in (0,1)],1)
    w=signal.sosfilt(signal.butter(2,250,'high',fs=sr,output='sos'),w,axis=0); return w*(10**(db_/20)*rms(y)/rms(w))
def echo(y,db_,taps):
    e=np.zeros_like(y)
    for d,a in taps:
        n=int(sr*d); e[n:,0]+=a*y[:-n,1]; e[n:,1]+=a*y[:-n,0]
    e=signal.sosfilt(signal.butter(2,[300,5000],'band',fs=sr,output='sos'),e,axis=0); return e*(10**(db_/20)*rms(y)/rms(e))
def finish(y,name,comp,target=-14.0):
    wavfile.write(f'samp/{name}_stage.wav',sr,y.astype(np.float32))
    sh(f'ffmpeg -y -v error -i samp/{name}_stage.wav -af "{comp}" samp/{name}_c.wav'); g=0
    for _ in range(4):
        sh(f'ffmpeg -y -v error -i samp/{name}_c.wav -af "volume={g}dB,alimiter=limit=0.85:attack=7:release=80:level=disabled" samp/{name}_l.wav'); I,P=lufs(f'samp/{name}_l.wav'); g+=target-I
        if abs(target-I)<0.1: break
    print(name,round(I,1),"LUFS 피크",round(P,1))
hp=signal.sosfilt(signal.butter(2,30,'high',fs=sr,output='sos'),x,axis=0)
# B) 에코강 + 에코(되울림)만 추가: 압축은 에코강과 동일(약하게)
B=hp+reverb(hp,1.7,-15)+echo(hp,-17,((0.32,0.30),(0.64,0.15),(0.96,0.07)))
finish(B,"B_echo_plus","acompressor=threshold=0.063:ratio=1.8:attack=25:release=300:knee=6:makeup=1")
# A) 노래방식: 음색 V자 + 강한 압축 + 긴 잔향 + 에코 (음량은 비교를 위해 -14 로 통일)
f=np.linspace(0,sr/2,4097); g=2/(1+(f/150)**4)+2*np.exp(-0.5*(np.log2(np.maximum(f,1)/3500)/0.8)**2)+3/(1+(8000/np.maximum(f,1))**4)
fir=signal.firwin2(8191,f/(sr/2),10**(g/20)); y=np.stack([signal.fftconvolve(x[:,c],fir)[4095:4095+len(x)] for c in (0,1)],1)
A=y+reverb(y,2.2,-10,seed=21,lp=7000)+echo(y,-13,((0.32,0.35),(0.64,0.18),(0.96,0.09)))
finish(A,"A_karaoke","acompressor=threshold=0.04:ratio=3:attack=10:release=200:knee=4:makeup=1")
# C) 현재 에코강 (비교 기준)
sh('cp mst/echo-strong_l.wav samp/C_current_l.wav')
# 3:00~4:00 60초 구간 (3:18 "단 한 사람" 포함)
for n,label in (("A_karaoke","A_노래방식"),("B_echo_plus","B_에코강+에코추가"),("C_current","C_현재에코강")):
    sh(f'ffmpeg -y -v error -ss 180 -t 60 -i samp/{n}_l.wav -af "afade=t=in:d=0.3,afade=t=out:st=59.5:d=0.5" -c:a libmp3lame -b:a 320k "samp/{label}_3분~4분.mp3"')
