import { chromium } from 'playwright-core';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gatedLoudness, kWeighting } from 'toneweft/tools/loudness';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CHROMIUM_CANDIDATES = [
  '/usr/lib64/chromium-browser/chromium-browser',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/opt/pw-browsers/chromium',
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

// The level approved by ear. It read -38.5 on the meter used before Toneweft 0.10.0, which measured
// bass too loud; the music itself did not change.
const LEVEL_TARGET_LUFS = -39.5;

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

// Runs in the page. Connects an analyser to the music bus and takes the peak RMS of 50 ms
// windows across the requested span (max, so a quiet moment between notes does not win).
// Windows overlap (sampled every 10 ms) so the peak does not depend on where a 50 ms grid lands.
async function measureRms(seconds) {
  const a = window.__emberfallAudio;
  const ctx = a.ctx;
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  a.musicBus.connect(analyser);
  const buffer = new Float32Array(analyser.fftSize);
  let max = 0;
  const end = performance.now() + seconds * 1000;
  try {
    while (performance.now() < end) {
      analyser.getFloatTimeDomainData(buffer);
      let sum = 0;
      for (let i = 0; i < buffer.length; i++) sum += buffer[i] * buffer[i];
      max = Math.max(max, Math.sqrt(sum / buffer.length));
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  } finally {
    a.musicBus.disconnect(analyser);
  }
  return max;
}

// Runs in the page. Taps the music bus through BS.1770 K-weighting (high-shelf then high-pass),
// captures the K-weighted stereo sum for the requested span, and returns gated LUFS.
async function measureLufs({ seconds, meter, filters }) {
  const gated = new Function('return ' + meter)();
  const a = window.__emberfallAudio;
  const ctx = a.ctx;
  const weighting = new Function('return ' + filters)()(ctx);
  const tap = ctx.createScriptProcessor(4096, 2, 1);
  const silent = ctx.createGain();
  silent.gain.value = 0;
  a.musicBus.connect(weighting.input);
  weighting.output.connect(tap);
  tap.connect(silent);
  silent.connect(ctx.destination);
  const chunks = [];
  let done = false;
  tap.onaudioprocess = (event) => {
    if (done) return;
    const L = event.inputBuffer.getChannelData(0);
    const R = event.inputBuffer.numberOfChannels > 1 ? event.inputBuffer.getChannelData(1) : null;
    const chunk = new Float32Array(L.length);
    for (let i = 0; i < L.length; i++) {
      chunk[i] = R ? Math.sqrt(L[i] * L[i] + R[i] * R[i]) : Math.abs(L[i]);
    }
    chunks.push(chunk);
  };
  try {
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  } finally {
    done = true;
    tap.onaudioprocess = null;
    a.musicBus.disconnect(weighting.input);
    weighting.input.disconnect();
    weighting.output.disconnect();
    tap.disconnect();
    silent.disconnect();
  }
  let length = 0;
  for (const chunk of chunks) length += chunk.length;
  const data = new Float32Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.length;
  }
  return gated(data, 0, data.length, ctx.sampleRate);
}

async function main() {
  if (!exists(DIST)) throw new Error(`Missing dist: ${DIST} (run npm run build)`);
  const executablePath = findChromium();
  if (!executablePath) throw new Error('No Chromium binary found (set CHROMIUM_PATH)');

  const server = staticServer();
  let browser = null;
  const results = [];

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
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const pageErrors = [];
    page.on('pageerror', (err) => pageErrors.push(oneLine(err)));

    const openAudioPage = async (url, init = true) => {
      const p = await context.newPage();
      p.setDefaultTimeout(15000);
      p.on('pageerror', (err) => pageErrors.push(oneLine(err)));
      await p.goto(url, { waitUntil: 'load' });
      await p.click('body');
      if (init) await p.evaluate(async () => { await window.__emberfallAudio.init(); });
      return p;
    };

    const run = async (name, fn) => {
      try {
        const detail = await fn();
        results.push(true);
        console.log(JSON.stringify({ check: name, ok: true, ...detail }));
      } catch (err) {
        results.push(false);
        console.log(JSON.stringify({ check: name, ok: false, error: oneLine(err) }));
      }
    };

    const toneweftPage = await openAudioPage(`${base}?audiodebug`);

    await run('engine', async () => {
      const info = await toneweftPage.evaluate(() => {
        const a = window.__emberfallAudio;
        return { toneweft: a.engine !== null };
      });
      assert(info.toneweft, 'a.engine is null');
      return info;
    });

    await run('plays', async () => {
      await toneweftPage.evaluate(() => window.__emberfallAudio.playMusic('ashen'));
      await toneweftPage.waitForTimeout(1500);
      const state = await toneweftPage.evaluate(() => {
        const a = window.__emberfallAudio;
        return {
          playing: a.engine.playing,
          loop: a.engine.loop,
          timer: a.timer,
        };
      });
      const rms = await toneweftPage.evaluate(measureRms, 1);
      assert(state.playing === true, 'a.engine.playing is not true');
      assert(state.loop !== null, 'a.engine.loop is null');
      assert(state.loop.fromBar === 1, `a.engine.loop.fromBar was ${state.loop.fromBar}`);
      assert(state.loop.toBar === 48, `a.engine.loop.toBar was ${state.loop.toBar}`);
      assert(rms > 0.001, `RMS over 1 s was ${rms}`);
      return { playing: state.playing, loop: state.loop, rms, timer: state.timer };
    });

    await run('menu', async () => {
      await toneweftPage.evaluate(() => window.__emberfallAudio.playMusic('menu'));
      await toneweftPage.waitForTimeout(1500);
      const state = await toneweftPage.evaluate(() => {
        const a = window.__emberfallAudio;
        return {
          theme: a.theme,
          playing: a.engine.playing,
          loop: a.engine.loop,
        };
      });
      const rms = await toneweftPage.evaluate(measureRms, 1);
      assert(state.theme === 'menu', `a.theme was ${String(state.theme)}`);
      assert(state.playing === true, 'a.engine.playing is not true');
      assert(state.loop.fromBar === 5, `a.engine.loop.fromBar was ${state.loop.fromBar}`);
      assert(state.loop.toBar === 32, `a.engine.loop.toBar was ${state.loop.toBar}`);
      assert(rms > 0.001, `RMS over 1 s was ${rms}`);
      return { theme: state.theme, playing: state.playing, loop: state.loop, rms };
    });

    await run('boss', async () => {
      await toneweftPage.evaluate(() => window.__emberfallAudio.playMusic('ashen', true));
      await toneweftPage.waitForTimeout(2000);
      const on = await toneweftPage.evaluate(() => window.__emberfallAudio.engine.getLayerVolume('boss'));
      await toneweftPage.evaluate(() => window.__emberfallAudio.playMusic('ashen', false));
      await toneweftPage.waitForTimeout(2000);
      const off = await toneweftPage.evaluate(() => window.__emberfallAudio.engine.getLayerVolume('boss'));
      assert(on === 1, `boss layer volume was ${on}`);
      assert(off === 0, `boss layer volume was ${off}`);
      return { bossOn: on, bossOff: off };
    });

    await run('switch', async () => {
      await toneweftPage.evaluate(() => window.__emberfallAudio.playMusic('map'));
      await toneweftPage.waitForTimeout(1000);
      const state = await toneweftPage.evaluate(() => {
        const a = window.__emberfallAudio;
        return { theme: a.theme, playing: a.engine.playing };
      });
      assert(state.theme === 'map', `a.theme was ${String(state.theme)}`);
      assert(state.playing === true, 'a.engine.playing is not true');
      return state;
    });

    await run('mute', async () => {
      await toneweftPage.evaluate(() => window.__emberfallAudio.setMusicLevel(0));
      await toneweftPage.waitForTimeout(1000);
      const rms = await toneweftPage.evaluate(measureRms, 0.5);
      await toneweftPage.evaluate(() => window.__emberfallAudio.setMusicLevel(1));
      assert(rms < 0.0005, `muted RMS over 0.5 s was ${rms}`);
      return { mutedRms: rms };
    });

    await run('stop', async () => {
      await toneweftPage.evaluate(() => window.__emberfallAudio.stopMusic());
      await toneweftPage.waitForTimeout(500);
      const playing = await toneweftPage.evaluate(() => window.__emberfallAudio.engine.playing);
      assert(playing === false, 'a.engine.playing is not false after stopMusic()');
      return { playing };
    });

    await run('sfx', async () => {
      const state = await toneweftPage.evaluate(async () => {
        const a = window.__emberfallAudio;
        const analyser = a.ctx.createAnalyser();
        analyser.fftSize = 2048;
        a.sfxBus.connect(analyser);
        const buffer = new Float32Array(analyser.fftSize);
        let max = 0;
        a.sfx('crit');
        const end = performance.now() + 300;
        while (performance.now() < end) {
          analyser.getFloatTimeDomainData(buffer);
          for (let i = 0; i < buffer.length; i++) max = Math.max(max, Math.abs(buffer[i]));
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        a.sfxBus.disconnect(analyser);
        return { sounds: a.player ? a.player.names.length : 0, peak: max };
      });
      assert(state.sounds === 19, `a.player has ${state.sounds} sounds`);
      assert(state.peak > 0.01, `sfx bus peak after crit was ${state.peak}`);
      return state;
    });

    await run('levels', async () => {
      const themes = ['menu', 'map', 'ashen', 'whisper', 'frost', 'sanctum', 'throne'];
      const levels = {};
      const outside = [];
      for (const theme of themes) {
        await toneweftPage.evaluate((t) => {
          const a = window.__emberfallAudio;
          a.setMusicLevel(1);
          a.stopMusic();
          a.playMusic(t, false);
        }, theme);
        await toneweftPage.waitForTimeout(2500);
        const lufs = await toneweftPage.evaluate(measureLufs, {
          seconds: 20,
          meter: gatedLoudness.toString(),
          filters: kWeighting.toString(),
        });
        levels[theme] = Math.round(lufs * 10) / 10;
        if (Math.abs(lufs - LEVEL_TARGET_LUFS) > 2) {
          outside.push(
            `${theme} measured ${lufs.toFixed(1)} LUFS (outside ${LEVEL_TARGET_LUFS} ± 2 LUFS)`,
          );
        }
      }
      if (outside.length) {
        throw new Error(`${outside.join('; ')}; levels ${JSON.stringify(levels)}`);
      }
      return { target: LEVEL_TARGET_LUFS, unit: 'LUFS', levels };
    });

    await run('no-sequencer', async () => {
      const state = await toneweftPage.evaluate(() => {
        const a = window.__emberfallAudio;
        return { timer: a.timer, step: a.step };
      });
      assert(state.timer === undefined, 'a.timer is defined');
      assert(state.step === undefined, 'a.step is defined');
      return state;
    });

    if (pageErrors.length) console.log(JSON.stringify({ pageErrors }));
  } catch (err) {
    results.push(false);
    console.log(JSON.stringify({ check: 'setup', ok: false, error: oneLine(err) }));
  } finally {
    if (browser) await browser.close().catch(() => {});
    await new Promise((resolve) => server.close(resolve));
  }

  const ok = results.length > 0 && results.every(Boolean);
  console.log(JSON.stringify({ ok }));
  process.exitCode = ok ? 0 : 1;
}

await main();
