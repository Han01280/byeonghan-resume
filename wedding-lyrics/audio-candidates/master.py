import numpy as np, subprocess, sys, json, re
from scipy import signal
from scipy.io import wavfile
sr=48000
W="mst/"
x=np.fromfile('cmp/ori.f32',dtype=np.float32).reshape(-1,2).astype(np.float64)   # 원본(Ori) 디코딩본

def sh(cmd): return subprocess.run(cmd,shell=True,capture_output=True,text=True)
def lufs(path):
    r=sh(f'ffmpeg -nostats -i {path} -af ebur128=peak=true -f null - 2>&1')
    t=r.stdout+r.stderr
    I=float(re.findall(r"I:\s+(-?[\d.]+) LUFS",t)[-1]); P=float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS",t)[-1]); return I,P

def reverb_ir(seed,rt60=1.7,predelay=0.035):
    rng=np.random.default_rng(seed); n=int(sr*(rt60+0.2)); t=np.arange(n)/sr
    ir=rng.standard_normal(n)*np.exp(-6.91*t/rt60)
    ir=signal.sosfilt(signal.butter(2,6000,'low',fs=sr,output='sos'),ir)      # 잔향의 고음은 부드럽게
    ir=np.concatenate([np.zeros(int(sr*predelay)),ir]); return ir/np.sqrt((ir**2).sum())

def make(wet_db,name):
    # 1) 저역 정리(HPF 30Hz)만 – 음색은 거의 그대로
    y=signal.sosfilt(signal.butter(2,30,'high',fs=sr,output='sos'),x,axis=0)
    # 2) 잔향: 좌우 서로 다른 IR → 자연스러운 폭, 잔향 쪽 저역(250Hz↓)과 초고역은 제거해 먹먹함 방지
    wet=np.stack([signal.fftconvolve(y[:,c],reverb_ir(11+c))[:len(y)] for c in (0,1)],1)
    wet=signal.sosfilt(signal.butter(2,250,'high',fs=sr,output='sos'),wet,axis=0)
    gain=10**(wet_db/20)*np.sqrt((y**2).mean())/np.sqrt((wet**2).mean())
    mix=y+wet*gain
    wavfile.write(W+f"{name}_dry_wet.wav",sr,mix.astype(np.float32))
    # 3) 약한 압축(1.8:1) → 4) 목표 음량 → 5) 리미터(천장 -1.4dBFS)
    sh(f'ffmpeg -y -v error -i {W}{name}_dry_wet.wav -af "acompressor=threshold=0.063:ratio=1.8:attack=25:release=300:knee=6:makeup=1" {W}{name}_c.wav')
    target=-14.0; g=0
    for _ in range(3):
        sh(f'ffmpeg -y -v error -i {W}{name}_c.wav -af "volume={g}dB,alimiter=limit=0.85:attack=7:release=80:level=disabled" {W}{name}_l.wav')
        I,P=lufs(W+name+"_l.wav"); g+=target-I
        if abs(target-I)<0.1: break
    # 6) mp3 320k 로 한 번만 인코딩
    sh(f'ffmpeg -y -v error -i {W}{name}_l.wav -c:a libmp3lame -b:a 320k -ar 48000 -ac 2 {W}{name}.mp3')
    I,P=lufs(W+name+".mp3"); print(f"{name}: wet {wet_db} dB → 최종 {I:.1f} LUFS, 피크 {P:.1f} dBFS")
for db_,nm in ((-24,"echo-light"),(-19,"echo-medium"),(-15,"echo-strong")): make(db_,nm)
