// 사용법: node render.js [페이지.html] [출력.mp4]
//  1) 화면을 영상(무음)으로 렌더링한 뒤
//  2) 메인 영상: 무손실 마스터(환경변수 AAC_SRC)에서 AAC 320kbps 로 인코딩 → 어디서나 재생(예식장 장비용)
//  3) 예비 영상(*-mp3audio.mp4): song.mp3 소리를 그대로 복사(손실 없음, 일부 기기 호환성 낮음)
const { chromium } = require('playwright');
const { spawn, execSync } = require('child_process');
const fs = require('fs'), path = require('path');
const dir = __dirname, FPS = 30;
const cfgSrc = fs.readFileSync(path.join(dir, 'config.js'), 'utf8');
const cfg = new Function('window', cfgSrc + '; return window.CONFIG;')({});
const audio = path.join(dir, cfg.audio), hasAudio = fs.existsSync(audio);
let dur = cfg.duration;
if (!dur && hasAudio) dur = parseFloat(execSync(`ffprobe -v error -show_entries format=duration -of csv=p=0 "${audio}"`).toString());
if (!dur) dur = 20;
const total = Math.ceil(dur * FPS);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.goto('file://' + path.join(dir, process.argv[2] || 'index.html') + '?clean', { waitUntil: 'networkidle' }).catch(()=>{});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  const outName = process.argv[3] || 'output.mp4';
  const outPath = path.join(dir, outName), tmpVideo = outPath.replace(/\.mp4$/, '') + '.video-only.mp4';
  const args = ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-an', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',   // HD(1080p) 표준 색 규격
    '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.0', '-crf', '17', '-r', String(FPS), '-movflags', '+faststart', tmpVideo];
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < total; i++) {
    await page.evaluate(t => window.renderAt(t), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`${i}/${total}`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close();
  if (hasAudio) {
    // 메인(AAC): 가공이 끝난 무손실 마스터(AAC_SRC, WAV)에서 바로 AAC 320kbps 로 한 번만 압축 → 호환성 최고 + 손실 최소
    // 예비(mp3): song.mp3 의 소리를 재인코딩 없이 그대로 복사
    const aacSrc = process.env.AAC_SRC || audio;
    const mp3Path = outPath.replace(/\.mp4$/, '') + '-mp3audio.mp4';
    execSync(`ffmpeg -y -v error -i "${tmpVideo}" -i "${aacSrc}" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -ar 48000 -movflags +faststart "${outPath}"`);
    execSync(`ffmpeg -y -v error -i "${tmpVideo}" -i "${audio}" -map 0:v -map 1:a -c copy -movflags +faststart "${mp3Path}"`);
    fs.unlinkSync(tmpVideo);
  } else fs.renameSync(tmpVideo, outPath);
  console.log('완료:', outName);
})();
