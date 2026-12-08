// 사용법: node render.js [페이지.html] [출력.mp4]
//  1) 화면을 영상(무음)으로 렌더링한 뒤
//  2) song.mp3 의 오디오를 재인코딩 없이 그대로 복사(-c:a copy)해 mp4 에 담습니다 → 음질 손상 0 (원본과 비트 단위로 동일)
//  3) 호환성용으로 AAC 320kbps 버전(*-aac.mp4)도 함께 만듭니다.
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
    '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-r', String(FPS), '-movflags', '+faststart', tmpVideo];
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < total; i++) {
    await page.evaluate(t => window.renderAt(t), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`${i}/${total}`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close();
  if (hasAudio) {
    const aacPath = outPath.replace(/\.mp4$/, '') + '-aac.mp4';
    execSync(`ffmpeg -y -v error -i "${tmpVideo}" -i "${audio}" -map 0:v -map 1:a -c copy -movflags +faststart "${outPath}"`);
    execSync(`ffmpeg -y -v error -i "${tmpVideo}" -i "${audio}" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -movflags +faststart "${aacPath}"`);
    fs.unlinkSync(tmpVideo);
  } else fs.renameSync(tmpVideo, outPath);
  console.log('완료:', outName);
})();
