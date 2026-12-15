// Standalone renderer used by local previews and the Worker subprocess.
const fs = require('node:fs');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const { once } = require('node:events');
const { Resvg } = require('@resvg/resvg-js');

const ROOT = path.resolve(__dirname, '..');
const WIDTH = 1080, HEIGHT = 1920, FPS = 24, SECONDS = 19;
const timelines = {
  pulse: [2.1, 7.5, 12.8, 17], briefing: [.72, 4.4, 10.25, 17],
  board: [2.1, 6.5, 17], session: [2.1, 8.5, 17]
};
const IDS = ['USD', 'USD_CHECKS', 'EUR'];
const LABELS = { USD: 'دولار كاش', USD_CHECKS: 'دولار صكوك', EUR: 'يورو' };
const COLORS = { USD: '#60E3B5', USD_CHECKS: '#F1C66E', EUR: '#8ABFFF' };
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0;
const xml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const tripoliDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tripoli' }).format;
const clock = new Intl.DateTimeFormat('ar-LY-u-nu-latn', { timeZone: 'Africa/Tripoli', hour: '2-digit', minute: '2-digit', hour12: false }).format;
const weekday = new Intl.DateTimeFormat('ar-LY', { timeZone: 'Africa/Tripoli', weekday: 'long' }).format;
const ease = value => {
  const c = Math.max(0, Math.min(1, value));
  const e = 1 - (1 - c) ** 3;
  return e >= 0.998 ? 1 : e <= 0.002 ? 0 : +e.toFixed(4);
};
const stepTrace = (points, px, py, end) => points.map(({ at, price }, i) =>
  i ? `H${px(at)} V${py(price)}` : `M${px(at)} ${py(price)}`).join(' ') +
  (points.length ? ` H${px(end)}` : '');

function prepareData(input) {
  const now = Date.parse(input.generatedAt);
  if (!Number.isFinite(now)) throw Error('A valid generatedAt timestamp is required');
  if (!Array.isArray(input.history) || input.history.length > 5000) throw Error('History must contain at most 5000 rows');
  const currentDay = tripoliDate(now);
  const quotes = [...IDS, 'GOLD_SCRAP_18'].map(id => {
    const price = input.rates?.parallel?.[id], at = Date.parse(input.rates?.lastChanged?.parallel?.[id]);
    return positive(price) && Number.isFinite(at) && at <= now ? { id, price, at } : null;
  }).filter(Boolean);
  if (!quotes.some(q => IDS.includes(q.id))) throw Error('No currency has an eligible recorded price');
  const rows = input.history.map(row => ({ ...row, at: Date.parse(row.time) }))
    .filter(row => Number.isFinite(row.at) && row.at <= now && row.at >= now - 48 * 3600000)
    .sort((a, b) => a.at - b.at);
  const series = Object.fromEntries(IDS.map(id => {
    const points = new Map();
    for (const row of rows) {
      if (row.observed?.parallel?.includes(id) && positive(row.ratesParallel?.[id])) points.set(row.at, { at: row.at, price: row.ratesParallel[id] });
    }
    return [id, [...points.values()]];
  }));
  const shared = rows.filter(row => row.sharedPair !== false && ['USD', 'USD_CHECKS'].every(id => row.observed?.parallel?.includes(id) && positive(row.ratesParallel?.[id]))).at(-1);
  let spread = null;
  if (shared && now - shared.at <= 12 * 3600000 && tripoliDate(shared.at) === currentDay) {
    const cash = shared.ratesParallel.USD, checks = shared.ratesParallel.USD_CHECKS;
    const amount = checks - cash, percent = amount / cash * 100;
    if (Number.isFinite(amount) && Number.isFinite(percent)) spread = { amount, percent, cash, checks, at: shared.at };
  }
  const points = Object.values(series).flat();
  const minAt = points.length ? Math.min(...points.map(p => p.at)) : now - 3600000;
  const maxAt = points.length ? Math.max(...points.map(p => p.at)) : now;
  const low = points.length ? Math.min(...points.map(p => p.price)) : 0;
  const high = points.length ? Math.max(...points.map(p => p.price)) : 1;
  const pad = Math.max((high - low) * .18, .05);
  const template = Object.hasOwn(timelines, input.template) ? input.template : 'pulse';
  const changes = quotes.filter(q => IDS.includes(q.id)).flatMap(q => {
    const first = series[q.id].find(point => point.at < q.at && tripoliDate(point.at) === currentDay);
    return first ? [{ ...q, firstPrice: first.price, percent: (q.price - first.price) / first.price * 100 }] : [];
  });
  return { now, template, demo: input.demo === true, quotes, series, spread, changes, minAt, maxAt: Math.max(now, maxAt, minAt + 60000), low: low - pad, high: high + pad };
}

function demoInput() {
  const start = Date.parse('2026-12-11T09:00:00Z');
  const cash = [11.12, 11.14, 11.14, 11.16, 11.15, 11.18, 11.18, 11.21, 11.20, 11.23, 11.25, 11.26, 11.24, 11.28, 11.29, 11.31, 11.31];
  const checks = [11.42, 11.43, 11.43, 11.45, 11.44, 11.47, 11.46, 11.49, 11.50, 11.49, 11.51, 11.52, 11.51, 11.54, 11.54, 11.55, 11.55];
  const euros = [12.18, 12.20, 12.19, 12.21, 12.22, 12.21, 12.23, 12.24, 12.25, 12.24, 12.27, 12.28, 12.27, 12.29, 12.31, 12.30, 12.30];
  const history = cash.map((price, i) => ({ time: new Date(start + i * 1800000).toISOString(), ratesParallel: { USD: price, USD_CHECKS: checks[i], EUR: euros[i] }, observed: { parallel: IDS } }));
  const generatedAt = history.at(-1).time;
  return { demo: true, generatedAt, history, rates: { parallel: { ...history.at(-1).ratesParallel, GOLD_SCRAP_18: 993 }, lastChanged: { parallel: Object.fromEntries([...IDS, 'GOLD_SCRAP_18'].map(id => [id, generatedAt])) } } };
}

function assets() {
  const fontFiles = ['Regular', 'Bold'].map(weight => path.join(ROOT, `assets/private-fonts/thmanyahsans-${weight}.otf`));
  const usePrivate = fontFiles.every(file => fs.existsSync(file));
  const original = fs.readFileSync(path.join(ROOT, 'assets/brand-logo.png')).toString('base64');
  // Decode the original once at the largest on-screen size required.
  const logo = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><image width="512" height="512" href="data:image/png;base64,${original}"/></svg>`)
    .render().asPng().toString('base64');
  return {
    fontFiles: usePrivate ? fontFiles : [path.join(ROOT, 'assets/reel-fonts/Cairo.ttf')],
    fontFamily: usePrivate ? 'thmanyah sans' : 'Cairo',
    logo
  };
}

const motionTools = { xml, clock, weekday, tripoliDate, ease, IDS, LABELS, COLORS, timelines, stepTrace };
const pulseFrame = require('./market-reel-motion.cjs')(motionTools);
const editorialFrame = require('./market-reel-editorial.cjs')(motionTools);
const editionFrame = require('./market-reel-editions.cjs')(motionTools);
const frames = { pulse: pulseFrame, briefing: editorialFrame, board: editionFrame, session: editionFrame };
const studioFrame = require('./reel-studio-motion.cjs');
const frameSvg = (data, seconds, art) => data.studio ? studioFrame(motionTools, data, seconds, art) : frames[data.template](data, seconds, art);
const soundtrack = require('./market-reel-audio.cjs');

async function renderVideo(input, output, ffmpeg) {
  const data = prepareData(input), art = assets();
  const studio = input.studio;
  data.studio = studio;
  data.duration = studio ? (studio.style === 'chart' ? 21 : studio.style === 'rank' ? 19 : 17) : SECONDS;
  if (studio) {
    art.fontFiles = [path.join(ROOT, 'assets/reel-fonts/Alexandria.ttf')];
    art.fontFamily = 'Alexandria';
  }
  const width = data.demo || studio ? WIDTH : 720, height = data.demo || studio ? HEIGHT : 1280;
  const renderFps = data.demo && !studio ? FPS : FPS / 2;
  const outputFps = studio ? 30 : FPS;
  const duration = data.duration;
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const recordedMusic = !studio && data.template === 'briefing';
  const silent = studio?.music === 'silent';
  const audioPath = recordedMusic
    ? path.join(ROOT, 'assets/clean-soul-briefing.m4a') : output.replace(/\.mp4$/i, '-audio.wav');
  const cues = studio ? [3, duration - 3] : timelines[data.template];
  if (!recordedMusic && !silent) fs.writeFileSync(audioPath, soundtrack(duration, cues, studio ? (studio.music === 'calm' ? 'board' : 'pulse') : data.template));
  const started = performance.now();
  const encoder = spawn(ffmpeg || 'ffmpeg', ['-hide_banner', '-loglevel', 'info', '-benchmark', '-y', '-f', 'rawvideo',
    '-pixel_format', 'rgba', '-video_size', `${width}x${height}`, '-framerate', String(renderFps), '-i', 'pipe:0',
    ...(!silent ? ['-i', audioPath, '-c:a', recordedMusic ? 'copy' : 'aac', ...(!recordedMusic ? ['-b:a', '160k'] : [])] : []),
    '-c:v', 'libx264', '-r', String(outputFps), '-threads', data.demo && !studio ? '2' : '1', '-filter_threads', '1',
    '-preset', 'veryfast', ...(!data.demo || studio ? ['-tune', 'zerolatency', '-maxrate', '2200k', '-bufsize', '2200k'] : []),
    '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', output], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  const stopEncoder = () => { encoder.kill(); process.exit(1); };
  process.once('SIGTERM', stopEncoder);
  let stderr = '', encoderError;
  encoder.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-16000); });
  encoder.stdin.on('error', error => { encoderError = error; });
  const completion = new Promise((resolve, reject) => { encoder.once('error', reject); encoder.once('close', code => code === 0 ? resolve() : reject(Error(`FFmpeg failed (${code}): ${stderr.slice(-2500)}`))); });
  completion.catch(() => {});
  try {
    await once(encoder, 'spawn');
    let lastSvg, pixels;
    for (let frame = 0; frame < renderFps * duration; frame++) {
      if (encoderError) throw encoderError;
      const svg = frameSvg(data, frame / renderFps, art).replace('font-family="thmanyah sans"', 'font-family="'+art.fontFamily+'"');
      if (svg !== lastSvg) {
        let render = new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { fontFiles: art.fontFiles, loadSystemFonts: false, defaultFontFamily: art.fontFamily } }).render();
        pixels = Buffer.from(render.pixels);
        if (input.demo && [36, 120, 264, 360, 432].includes(frame)) fs.writeFileSync(output.replace(/\.mp4$/i, `-frame-${frame}.png`), render.asPng());
        render = null;
        lastSvg = svg;
      }
      if (!encoder.stdin.write(pixels)) await once(encoder.stdin, 'drain');
      if (frame % (3 * renderFps) === 0) console.log(`Rendering ${Math.round(frame / (renderFps * duration) * 100)}%`);
    }
    encoder.stdin.end();
    await completion;
  } catch (error) {
    if (error.code === 'EPIPE') await completion;
    encoder.kill();
    throw error;
  }
  finally { process.removeListener('SIGTERM', stopEncoder); }
  if (studio) {
    const directory = path.dirname(output);
    await promisify(execFile)(ffmpeg || 'ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-threads', '1', '-i', output,
      '-vf', 'scale=360:640', '-c:v', 'libx264', '-threads', '1', '-preset', 'veryfast', '-crf', '25', '-c:a', 'copy',
      '-movflags', '+faststart', path.join(directory, 'preview.mp4')], { timeout: 25000, windowsHide: true });
    await promisify(execFile)(ffmpeg || 'ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '2', '-i', output,
      '-frames:v', '1', '-threads', '1', '-q:v', '3', path.join(directory, 'cover.jpg')], { timeout: 10000, windowsHide: true });
  }
  const metrics = { width, height, fps: outputFps, seconds: duration, wallSeconds: +((performance.now() - started) / 1000).toFixed(2), rendererPeakMiB: +(process.resourceUsage().maxRSS / 1024).toFixed(1), fileMiB: +(fs.statSync(output).size / 1048576).toFixed(2), encoder: stderr.split(/[\r\n]+/).filter(line => line.startsWith('bench:')), databaseRequests: 0, networkRequests: 0 };
  fs.writeFileSync(output.replace(/\.mp4$/i, '-metrics.json'), JSON.stringify(metrics, null, 2));
  console.log(JSON.stringify(metrics));
}

module.exports = { prepareData, demoInput, frameSvg, assets, renderVideo, stepTrace };
if (require.main === module) {
  const args = process.argv.slice(2), output = args[args.indexOf('--output') + 1];
  if (!args.includes('--output') || !output || !output.toLowerCase().endsWith('.mp4')) throw Error('Usage: node scripts/market-reel.cjs --demo --output <absolute.mp4> or --input <snapshot.json> --output <absolute.mp4>');
  let input;
  if (args.includes('--demo')) input = demoInput();
  else {
    const file = args[args.indexOf('--input') + 1];
    if (!args.includes('--input') || !file || fs.statSync(file).size > 5 * 1024 * 1024) throw Error('Supply a snapshot JSON file of at most 5 MiB');
    input = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  if (args.includes('--briefing')) input.template = 'briefing';
  if (args.includes('--template')) {
    const template = args[args.indexOf('--template') + 1];
    if (!Object.hasOwn(timelines, template)) throw Error('Choose pulse, briefing, board or session');
    input.template = template;
  }
  renderVideo(input, path.resolve(output), process.env.FFMPEG_PATH).catch(error => { console.error(error.message); process.exitCode = 1; });
}
