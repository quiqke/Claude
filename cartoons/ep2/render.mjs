#!/usr/bin/env node
// render.mjs — рендер scene.html в MP4 (по умолчанию 1080×1920, 30 fps) через Playwright + FFmpeg.
//
//   node render.mjs scene.html                         → scene.mp4
//   node render.mjs scene.html --out ep1.mp4 --fps 60 --audio voice.mp3
//   node render.mjs scene.html --still 4.5 --out check.png   → один кадр для проверки
//   node render.mjs scene.html --preview                → локальный сервер для превью в браузере
//   node render.mjs index.html --w 1920 --h 1080 --fps 24 --format jpeg --jobs 4 --audio mix.wav   → длинный ролик параллельно
//   node render.mjs index.html --cues cues.json         → выгрузить звуковые метки сцены (window.__sfx) для audio.py
//
// Флаги: --out, --fps (30), --w (1080), --h (1920), --start (0), --duration (из сцены),
//        --audio <file>, --crf (18), --preset (veryfast), --format png|jpeg (png),
//        --gl swiftshader|gpu (swiftshader), --port (0 = случайный), --still <sec>, --preview,
//        --jobs N (параллельные куски + склейка), --query "k=v&…" (параметры страницы), --cues <file.json>
//
// Требования: Node 18+, `npm i three playwright`, `npx playwright install chromium`, ffmpeg в PATH.
// Если пакета three нет локально, сервер отдаёт его с jsDelivr (нужен интернет).

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0';

// ───────── аргументы ─────────
const argv = process.argv.slice(2);
if (!argv.length || argv.includes('-h') || argv.includes('--help')) {
  console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 17).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
  process.exit(0);
}
const scenePath = path.resolve(argv.find(a => !a.startsWith('--') && /\.html?$/i.test(a)) || 'scene.html');
const flag = (name, def) => {
  const i = argv.indexOf('--' + name);
  if (i === -1) return def;
  const v = argv[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
// AAC даёт выбросы true-peak до +3 dB над исходником — лимитер на -3 dBFS держит итог ≈ -2 dBTP
const AUDIO_LIMIT = 'alimiter=limit=0.7:level=false:attack=2:release=60';
const opt = {
  fps: +flag('fps', 30),
  w: +flag('w', 1080),
  h: +flag('h', 1920),
  start: +flag('start', 0),
  duration: flag('duration', null),
  audio: flag('audio', null),
  crf: +flag('crf', 18),
  preset: flag('preset', 'veryfast'),
  format: flag('format', 'png'),
  gl: flag('gl', 'swiftshader'),
  port: +flag('port', 0),
  still: flag('still', null),
  preview: flag('preview', false),
  query: flag('query', ''),
  jobs: +flag('jobs', 1),
  cues: flag('cues', null),          // доп. параметры страницы, напр. --query "cam=0,5,10,0,3,0&light=store"
};
opt.out = path.resolve(flag('out', scenePath.replace(/\.html?$/i, opt.still != null ? '.png' : '.mp4')));

if (!fs.existsSync(scenePath)) die(`Сцена не найдена: ${scenePath}`);
const root = path.dirname(scenePath);

// ───────── поиск модулей (рядом со скриптом, в cwd, в корне сцены, глобально через NODE_PATH) ─────────
function resolvePkg(spec) {
  for (const base of [import.meta.url, path.join(process.cwd(), 'x.js'), path.join(root, 'x.js')]) {
    try { return createRequire(base).resolve(spec); } catch {}
  }
  return null;
}
const threeDir = (() => {
  // у three поле exports не отдаёт package.json → резолвим главный файл и поднимаемся до корня пакета
  let p = resolvePkg('three/package.json') || resolvePkg('three');
  if (!p) return null;
  let d = path.dirname(p);
  while (d !== path.dirname(d) && !fs.existsSync(path.join(d, 'package.json'))) d = path.dirname(d);
  return d;
})();

// ───────── статический сервер ─────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file;
  if (url.startsWith('/vendor/three/')) {
    const rel = url.slice('/vendor/three/'.length);
    if (!threeDir) { res.writeHead(302, { Location: `${THREE_CDN}/${rel}` }); return res.end(); }
    file = path.join(threeDir, rel);
    if (!file.startsWith(threeDir)) { res.writeHead(403); return res.end(); }
  } else {
    file = path.join(root, url === '/' ? path.basename(scenePath) : url);
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Not found: ' + url); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(buf);
  });
});
await new Promise(r => server.listen(opt.port, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/${encodeURIComponent(path.basename(scenePath))}`;

if (!threeDir) console.warn('⚠ Пакет three не найден локально — беру с jsDelivr. Для офлайна: npm i three');

if (opt.preview) {
  console.log(`Превью: ${base}\n(Пробел — пауза, ползунок — перемотка. Ctrl+C — выход.)`);
  await new Promise(() => {});
}

// ───────── браузер ─────────
const pwPath = resolvePkg('playwright');
if (!pwPath) die('Не найден playwright. Установите: npm i playwright && npx playwright install chromium');
const pw = await import(pathToFileURL(pwPath).href);
const chromium = pw.chromium ?? pw.default?.chromium;

const glArgs = opt.gl === 'gpu'
  ? ['--ignore-gpu-blocklist', '--enable-gpu-rasterization']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: [...glArgs, '--hide-scrollbars', '--font-render-hinting=none'] });
const page = await browser.newPage({ viewport: { width: opt.w, height: opt.h }, deviceScaleFactor: 1 });

const pageErrors = [];
page.on('pageerror', e => { pageErrors.push(e.message); console.error('[page error]', e.message); });
page.on('console', m => { if (m.type() === 'error') console.error('[console]', m.text()); });

await page.goto(`${base}?render=1&w=${opt.w}&h=${opt.h}${opt.query ? '&' + opt.query : ''}`, { waitUntil: 'load' });
try {
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
} catch {
  await cleanup();
  die(`Сцена не сообщила window.__ready за 60 с.${pageErrors.length ? '\nОшибки страницы:\n  ' + pageErrors.join('\n  ') : ''}`);
}

const sceneDuration = await page.evaluate(() => window.__duration);
const duration = opt.duration != null ? +opt.duration : +sceneDuration;
if (!(duration > 0) && opt.still == null) { await cleanup(); die('Длительность не задана: укажите window.__duration в сцене или --duration'); }

// ───────── звуковые метки ─────────
if (opt.cues) {
  const cues = await page.evaluate(() => ({ duration: window.__duration, sfx: window.__sfx || [] }));
  fs.writeFileSync(path.resolve(String(opt.cues)), JSON.stringify(cues, null, 1));
  console.log(`✓ ${cues.sfx.length} меток → ${opt.cues}`);
  await cleanup(); process.exit(0);
}

// ───────── параллельный рендер: N процессов по кускам, затем склейка без перекодирования ─────────
if (opt.jobs > 1 && opt.still == null) {
  await cleanup();
  const totalF = Math.round(duration * opt.fps), n = Math.min(opt.jobs, totalF);
  const tmp = fs.mkdtempSync(path.join(path.dirname(opt.out), '.render-'));
  const strip = new Set(['--jobs', '--out', '--audio', '--start', '--duration']);
  const rest = []; for (let i = 0; i < argv.length; i++) { if (strip.has(argv[i])) { i++; continue; } rest.push(argv[i]); }
  const t0 = Date.now(), parts = [];
  const progress = new Array(n).fill('');
  await Promise.all(Array.from({ length: n }, (_, k) => {
    const a = Math.floor(totalF * k / n), b = Math.floor(totalF * (k + 1) / n);
    const out = path.join(tmp, `part${String(k).padStart(2, '0')}.mp4`); parts.push(out);
    const args = [new URL(import.meta.url).pathname, ...rest, '--start', String(opt.start + a / opt.fps), '--duration', String((b - a) / opt.fps), '--out', out];
    return new Promise((res, rej) => {
      const ch = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
      ch.stdout.on('data', d => { const m = String(d).match(/кадр (\d+)\/(\d+)/g); if (m) { progress[k] = m.at(-1).replace('кадр ', ''); process.stdout.write(`\r  [${progress.join(' | ')}]  ${((Date.now() - t0) / 60000).toFixed(1)} мин   `); } });
      ch.on('close', c => c === 0 ? res() : rej(new Error(`кусок ${k} завершился с кодом ${c}`)));
    });
  })).catch(e => die(e.message));
  process.stdout.write('\n');
  const list = path.join(tmp, 'list.txt');
  fs.writeFileSync(list, parts.map(p => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
  const cat = ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list];
  if (opt.audio) cat.push('-i', path.resolve(String(opt.audio)), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', AUDIO_LIMIT, '-c:a', 'aac', '-b:a', '192k', '-shortest');
  else cat.push('-c', 'copy');
  cat.push('-movflags', '+faststart', opt.out);
  const code = await new Promise(r => spawn('ffmpeg', cat, { stdio: 'inherit' }).on('close', r));
  if (code !== 0) die(`склейка ffmpeg: код ${code} (куски остались в ${tmp})`);
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`✓ ${opt.out}  (${opt.w}×${opt.h}, ${opt.fps} fps, ${duration.toFixed(2)} с, ${n} процессов, ${((Date.now() - t0) / 60000).toFixed(1)} мин)`);
  process.exit(0);
}

const shoot = () => page.screenshot({ type: opt.format === 'jpeg' ? 'jpeg' : 'png', ...(opt.format === 'jpeg' ? { quality: 95 } : {}) });

// ───────── один кадр ─────────
if (opt.still != null) {
  await page.evaluate(t => window.__setTime(t), +opt.still);
  fs.writeFileSync(opt.out, await shoot());
  console.log(`✓ Кадр t=${opt.still}s → ${opt.out}`);
  await cleanup();
  process.exit(0);
}

// ───────── видео ─────────
const total = Math.round(duration * opt.fps);
const ffArgs = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(opt.fps), '-i', '-'];
if (opt.audio) ffArgs.push('-i', path.resolve(String(opt.audio)));
ffArgs.push('-map', '0:v');
if (opt.audio) ffArgs.push('-map', '1:a', '-af', AUDIO_LIMIT, '-c:a', 'aac', '-b:a', '192k', '-shortest');
ffArgs.push('-c:v', 'libx264', '-preset', String(opt.preset), '-crf', String(opt.crf), '-pix_fmt', 'yuv420p',
  '-movflags', '+faststart', opt.out);

const ff = spawn('ffmpeg', ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
ff.on('error', e => die(`Не удалось запустить ffmpeg: ${e.message}`));
const ffDone = new Promise(r => ff.on('close', r));

const t0 = Date.now();
for (let i = 0; i < total; i++) {
  const t = opt.start + i / opt.fps;
  await page.evaluate(t => window.__setTime(t), t);
  const buf = await shoot();
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  if (i % opt.fps === 0 || i === total - 1) {
    const el = (Date.now() - t0) / 1000, eta = el / (i + 1) * (total - i - 1);
    process.stdout.write(`\r  кадр ${i + 1}/${total}  (${(100 * (i + 1) / total).toFixed(0)}%, осталось ~${eta.toFixed(0)} с)   `);
  }
}
ff.stdin.end();
const code = await ffDone;
await cleanup();
process.stdout.write('\n');
if (code !== 0) die(`ffmpeg завершился с кодом ${code}`);
console.log(`✓ ${opt.out}  (${opt.w}×${opt.h}, ${opt.fps} fps, ${duration.toFixed(2)} с, ${((Date.now() - t0) / 1000).toFixed(1)} с рендера)`);

async function cleanup() { try { await browser?.close(); } catch {} server.close(); }
function die(msg) { console.error('✗ ' + msg); process.exit(1); }
