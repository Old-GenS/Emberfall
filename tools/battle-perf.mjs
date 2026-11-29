import { chromium } from 'playwright-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(ROOT, '.handoff', 'shots');
const CHROMIUM_CANDIDATES = [
  '/usr/lib64/chromium-browser/chromium-browser',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.map': 'application/json; charset=utf-8',
};

const SCENARIOS = [
  { scenario: 'fight0', stage: 0, width: 1280, height: 800, deviceScaleFactor: 1 },
  { scenario: 'boss4', stage: 4, width: 1280, height: 800, deviceScaleFactor: 1 },
  { scenario: 'boss24', stage: 24, width: 1280, height: 800, deviceScaleFactor: 1 },
  { scenario: 'boss4-dsf2', stage: 4, width: 1280, height: 800, deviceScaleFactor: 2 },
];

const exists = (p) => {
  try {
    fs.accessSync(p);
    return true;
  } catch {
    return false;
  }
};

const oneLine = (err) => String(err instanceof Error ? err.message : err).split('\n')[0];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  return CHROMIUM_CANDIDATES.find(exists);
}

function staticServer() {
  return http.createServer((req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(url.pathname);
      let file = path.resolve(DIST, `.${pathname === '/' ? '/index.html' : pathname}`);
      if (file !== DIST && !file.startsWith(`${DIST}${path.sep}`)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      const body = fs.readFileSync(file);
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
}

// Runs in the page. Samples one rAF timestamp per frame for the requested window, captures the
// arena canvas 3 s in, and returns the interval statistics plus the PNG data URL.
function measureBattle({ seconds }) {
  const round1 = (v) => Math.round(v * 10) / 10;
  return new Promise((resolve) => {
    const frames = [];
    let shot = null;
    const start = performance.now();
    const shotAt = 3000;

    const finish = () => {
      const intervals = [];
      for (let i = 1; i < frames.length; i++) intervals.push(frames[i] - frames[i - 1]);
      intervals.sort((a, b) => a - b);
      const rank = (p) => {
        if (!intervals.length) return 0;
        const idx = Math.min(intervals.length - 1, Math.max(0, Math.ceil((p / 100) * intervals.length) - 1));
        return intervals[idx];
      };
      let over50ms = 0;
      for (const v of intervals) if (v > 50) over50ms++;
      const span = frames.length > 1 ? (frames[frames.length - 1] - frames[0]) / 1000 : 0;
      resolve({
        fps: span > 0 ? round1(intervals.length / span) : 0,
        p50: round1(rank(50)),
        p95: round1(rank(95)),
        max: round1(intervals.length ? intervals[intervals.length - 1] : 0),
        over50ms,
        shot,
      });
    };

    const tick = (t) => {
      frames.push(t);
      const elapsed = t - start;
      if (!shot && elapsed >= shotAt) {
        const canvas = document.getElementById('battle-canvas');
        if (canvas) shot = canvas.toDataURL('image/png');
      }
      if (elapsed >= seconds * 1000) {
        finish();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

async function runScenario(browser, base, config, prefix) {
  const { scenario, stage, width, height, deviceScaleFactor } = config;
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', (err) => {
    // Surfaced below only if setup or measurement fails; a page error would otherwise just make
    // the measurement meaningless.
    if (process.env.BATTLE_PERF_VERBOSE) console.error(`pageerror (${scenario}): ${oneLine(err)}`);
  });

  try {
    await page.goto(`${base}?debug=1`, { waitUntil: 'load' });
    await page.click('[data-nav="classes"]');
    await page.click('[data-choose="warden"]');
    await page.waitForTimeout(1000);

    await page.evaluate(({ stage: targetStage, node }) => {
      const key = 'emberfall-save-v1';
      const raw = localStorage.getItem(key);
      if (!raw) throw new Error(`save ${key} is missing after class selection`);
      const save = JSON.parse(raw);
      save.stage = targetStage;
      save.path = Array.from({ length: targetStage }, (_, i) => (i % 5 === 4 ? 'boss' : 'fight'));
      save.node = node;
      save.hpPct = 1;
      localStorage.setItem(key, JSON.stringify(save));
    }, { stage, node: stage % 5 === 4 ? 'boss' : 'fight' });

    await page.reload({ waitUntil: 'load' });
    await page.click('body');
    await page.click('[data-nav="map"]').catch(() => {});
    await page.waitForTimeout(500);
    await page.locator('.btn[data-battle]').first().click();
    await page.waitForTimeout(1500);

    await page.evaluate(() => {
      const battle = window.__emberfall?.battle;
      if (!battle) throw new Error('__emberfall.battle is missing (debug hook not installed)');
      for (const unit of [battle.hero, ...battle.allies, ...battle.enemies]) {
        unit.stats.maxHp = 1e9;
        unit.hp = 1e9;
      }
    });

    const result = await page.evaluate(measureBattle, { seconds: 10 });
    if (!result.shot) throw new Error('battle canvas PNG was not captured at 3 s');
    const file = path.join(SHOTS, `${prefix}-${scenario}.png`);
    fs.writeFileSync(file, Buffer.from(result.shot.split(',')[1], 'base64'));
    const { shot, ...stats } = result;
    console.log(JSON.stringify({ scenario, ...stats }));
  } finally {
    await context.close().catch(() => {});
  }
}

async function main() {
  if (!exists(DIST)) throw new Error(`Missing dist: ${DIST} (run npm run build)`);
  const executablePath = findChromium();
  if (!executablePath) throw new Error('No Chromium binary found (set CHROMIUM_PATH)');
  const prefix = process.argv[2] ?? 'run';
  fs.mkdirSync(SHOTS, { recursive: true });

  const server = staticServer();
  let browser = null;

  try {
    // A short-lived concrete port on loopback (this sandbox refuses OS-assigned listen(0) ports).
    let port = 0;
    for (let attempt = 0; attempt < 20 && !port; attempt++) {
      const candidate = 20000 + Math.floor(Math.random() * 40000);
      try {
        await new Promise((resolve, reject) => {
          const onError = (err) => { server.off('listening', onListening); reject(err); };
          const onListening = () => { server.off('error', onError); resolve(); };
          server.once('error', onError);
          server.once('listening', onListening);
          server.listen(candidate, '127.0.0.1');
        });
        port = candidate;
      } catch {
        // EADDRINUSE: try another short-lived port.
      }
    }
    assert(port, 'could not bind a local server port');
    const base = `http://127.0.0.1:${port}/`;

    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
      executablePath,
    });

    for (const config of SCENARIOS) await runScenario(browser, base, config, prefix);
  } catch (err) {
    console.log(JSON.stringify({ ok: false, error: oneLine(err) }));
    process.exitCode = 1;
    return;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  }

  console.log(JSON.stringify({ ok: true }));
}

await main();
