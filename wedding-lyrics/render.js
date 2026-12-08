// 사용법: node render.js            -> output.mp4 생성 (1920x1080, 30fps, song.mp3 합성)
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
  const args = ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-'];
  if (hasAudio) args.push('-i', audio);
  args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-r', String(FPS));
  if (hasAudio) args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  args.push(path.join(dir, process.argv[3] || 'output.mp4'));
  const ff = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < total; i++) {
    await page.evaluate(t => window.renderAt(t), i / FPS);
    const buf = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`${i}/${total}`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); await browser.close();
  console.log('완료: output.mp4');
})();
