import numpy as np, subprocess, re
from scipy import signal
from scipy.io import wavfile
sr=48000
L=lambda p: np.fromfile(p,dtype=np.float32).reshape(-1,2).astype(np.float64)
w=L('wav/wav.f32'); ori=L('cmp/ori.f32')
def sh(c): return subprocess.run(c,shell=True,capture_output=True,text=True)
def lufs(p):
    t=(lambda r:r.stdout+r.stderr)(sh(f'ffmpeg -nostats -i {p} -af ebur128=peak=true -f null - 2>&1'))
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS",t)[-1]), float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS",t)[-1])
rms=lambda x: np.sqrt((x**2).mean())
# 1) 음량을 원본과 맞춘 뒤 장기 평균 스펙트럼 비교 → 원본 음색에 맞추는 보정 곡선(최대 ±6dB, 1/3옥타브 평활)
g0=rms(ori)/rms(w); wm=w*g0
def spec(x):
    f,P=signal.welch(x.mean(1)[sr*20:sr*230],sr,nperseg=16384); return f,P
f,Pw=spec(wm); _,Po=spec(ori)
ratio=10*np.log10(Po/Pw)                                     # dB: 원본 ÷ WAV
sm=np.zeros_like(ratio)
for i,fc in enumerate(f):
    if fc<20: continue
    k=(f>=fc/2**(1/6))&(f<=fc*2**(1/6)); sm[i]=ratio[k].mean()
corr=np.clip(sm,-6,6); corr[f<25]=0
corr[f>16000]*=np.clip((20000-f[f>16000])/4000,0,1)           # 초고역은 서서히 0 으로
fr=f.copy(); fg=10**(corr/20); fg[0]=1.0; fg[-1]=1.0
fir=signal.firwin2(8191,fr/(sr/2),fg)                       # 선형위상 FIR
def eq(x): return np.stack([signal.fftconvolve(x[:,c],fir)[4095:4095+len(x)] for c in (0,1)],1)
y=eq(w)
# 2) 보컬 중앙 선명도: 스테레오 폭(Side)을 3.5dB 줄임
mid=(y[:,0]+y[:,1])/2; side=(y[:,0]-y[:,1])/2*10**(-3.5/20); y=np.stack([mid+side,mid-side],1)
# 3) 잔향(강): 에코강과 같은 설정
def reverb_ir(seed,rt60=1.7,predelay=0.035):
    rng=np.random.default_rng(seed); n=int(sr*(rt60+0.2)); t=np.arange(n)/sr
    ir=rng.standard_normal(n)*np.exp(-6.91*t/rt60)
    ir=signal.sosfilt(signal.butter(2,6000,'low',fs=sr,output='sos'),ir)
    ir=np.concatenate([np.zeros(int(sr*predelay)),ir]); return ir/np.sqrt((ir**2).sum())
wet=np.stack([signal.fftconvolve(y[:,c],reverb_ir(11+c))[:len(y)] for c in (0,1)],1)
wet=signal.sosfilt(signal.butter(2,250,'high',fs=sr,output='sos'),wet,axis=0)
y=y+wet*(10**(-15/20)*rms(y)/rms(wet))
wavfile.write('mst2/stage.wav',sr,y.astype(np.float32))
# 4) 목표 -14 LUFS, 천장 -1.4dBFS 리미터 (24bit 출력)
g=0
for _ in range(4):
    sh(f'ffmpeg -y -v error -i mst2/stage.wav -af "volume={g}dB,alimiter=limit=0.85:attack=7:release=80:level=disabled" -c:a pcm_s24le mst2/fromwav_strong_24.wav')
    I,P=lufs('mst2/fromwav_strong_24.wav'); g+=-14-I
    if abs(-14-I)<0.1: break
print(f"최종 {I:.1f} LUFS, 피크 {P:.1f} dBFS, 길이 {len(y)/sr:.3f}s")
sh('ffmpeg -y -v error -i mst2/fromwav_strong_24.wav -c:a libmp3lame -b:a 320k mst2/fromwav_strong.mp3')
sh('ffmpeg -y -v error -i mst2/fromwav_strong_24.wav -f f32le -ac 2 -ar 48000 mst2/fromwav_strong.f32')
