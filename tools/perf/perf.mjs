// Repeatable frame-time profile of Mini Phoenix (perf pass). Runs the Vite dev server (it exposes window.__miniPhoenix) in
// Chromium with SwiftShader and 4x CDP CPU throttling, at a phone (390x844 @3x) and a desktop (1440x900 @1) viewport, fast-forwards
// to a busy noon (30 guests + 12 cars) and records, per quality tier and view (overview, interior, follow = playing the cook):
// average and p95 frame time, draw calls, triangles and main-thread long tasks, plus the per-frame CPU buckets of the draw loop.
// Software GL numbers say nothing about a phone GPU: use them to compare before and after.
// Pacing: at 60 Hz or more, software GL queues more work than it can finish and the main thread stalls for seconds per frame on the
// perspective views (the same scene held at 30 fps costs 0.15 s a frame). Phones and the Battery saver tier therefore cap the loop
// at 30 fps in the app itself; --raf-cap <ms> paces the page's animation frames from outside (off by default, it does not help).
//
//   node tools/perf/perf.mjs [--label before] [--tiers low,medium,high] [--viewports phone,desktop] [--views overview,interior,follow,downtown,mid]
//        [--ms 8000] [--profile] [--out tools/perf/results] [--shots <dir>] [--reduced]
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1]?.startsWith('--') || args[i + 1] === undefined ? true : args[i + 1]) : def;
};
const label = opt('label', 'run');
const TIERS = String(opt('tiers', 'low,medium,high')).split(',');
const VIEWPORTS = String(opt('viewports', 'phone,desktop')).split(',');
const VIEWS = String(opt('views', 'overview,interior,follow')).split(',');
const WINDOW_MS = Number(opt('ms', 6000));
const MIN_FRAMES = Number(opt('min-frames', 16));
const MAX_MS = Number(opt('max-ms', 30000));
const PROFILE = opt('profile', false) === true;
const REDUCED = opt('reduced', false) === true;
const OUT = String(opt('out', 'tools/perf/results'));
const SHOTS = opt('shots', null);
const ABLATE = opt('ablate', null); // a tier: switch single costs off one at a time on that tier (overview) instead of the normal table
const RAF_CAP = Number(opt('raf-cap', 0)); // ms between animation frames; see the note at the top
const INTERIOR_TIERS = String(opt('interior-tiers', 'saver,low,medium,high')).split(','); // High is 40 s per frame in software GL
const ABLATE_VIEW = String(opt('ablate-view', 'overview'));
const THROTTLE = Number(opt('throttle', 4));
const WEATHER = opt('weather', null); // a weather id (monsoon, dust, ...): set before measuring (v6.1 10); the baseline checkout has no such command, so omit it there
const NIGHT = opt('night', false) === true; // render the 21:30 sky
const port = Number(process.env.PERF_PORT ?? 4183);
const base = `http://127.0.0.1:${port}`;
const date = '2026-12-03';
const chrome = process.env.E2E_CHROME ?? ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => existsSync(p));

const VP = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  // v6 11: a Galaxy A73 held sideways (phone mode); the same scene, the sim and the draw loop, wider than tall
  phoneland: { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
};

async function ensureServer() {
  try {
    const r = await fetch(base);
    if (r.ok) return null;
  } catch {
    /* start one */
  }
  const child = spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 500));
    try {
      if ((await fetch(base)).ok) return child;
    } catch {
      /* wait */
    }
  }
  throw new Error('dev server did not start');
}

const hook = (page, expr) => page.evaluate(`(async () => { const m = window.__miniPhoenix; return (${expr}); })()`);
const pct = (arr, p) => {
  const a = [...arr].sort((x, y) => x - y);
  return a.length ? a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))] : 0;
};
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

async function startRecorder(page) {
  await page.evaluate(() => {
    const w = window;
    w.__perf = { deltas: [], long: [], stats: [], on: true };
    let last = 0;
    const tick = (t) => {
      if (!w.__perf.on) return;
      if (last) w.__perf.deltas.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    try {
      const ob = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) w.__perf.long.push(e.duration);
      });
      ob.observe({ entryTypes: ['longtask'] });
      w.__perf.ob = ob;
    } catch {
      /* longtask unsupported */
    }
    w.__perf.timer = setInterval(() => {
      const s = w.__miniPhoenix.stats();
      if (s) w.__perf.stats.push({ calls: s.drawCalls, tris: s.triangles, colour: s.trianglesColour, tier: s.tier, simThread: s.simThread, chars: s.characters });
    }, 400);
    const prof = w.__miniPhoenix.debug.profile; // absent on builds from before the perf pass
    if (prof) {
      prof.sums = {};
      prof.frames = 0;
      prof.on = true;
    }
  });
}
async function stopRecorder(page) {
  return page.evaluate(() => {
    const w = window;
    w.__perf.on = false;
    clearInterval(w.__perf.timer);
    w.__perf.ob?.disconnect();
    const prof = w.__miniPhoenix.debug.profile ?? { on: false, sums: {}, frames: 0 };
    prof.on = false;
    return { deltas: w.__perf.deltas, long: w.__perf.long, stats: w.__perf.stats, sums: { ...prof.sums }, frames: prof.frames };
  });
}

function summarise(rec) {
  const d = rec.deltas.slice(2);
  const avg = d.reduce((a, b) => a + b, 0) / Math.max(1, d.length);
  const calls = rec.stats.map((s) => s.calls);
  const tris = rec.stats.map((s) => s.tris);
  const per = {};
  for (const [k, v] of Object.entries(rec.sums)) per[k] = round(v / Math.max(1, rec.frames), 2);
  return {
    avgMs: round(avg),
    p95Ms: round(pct(d, 95)),
    fps: round(1000 / Math.max(1, avg)),
    frames: d.length,
    drawCalls: Math.round(pct(calls, 50)),
    triangles: Math.round(pct(tris, 50)),
    tier: rec.stats.at(-1)?.tier,
    simThread: rec.stats.at(-1)?.simThread,
    characters: rec.stats.at(-1)?.chars,
    longTasks: rec.long.length,
    longTaskMs: Math.round(rec.long.reduce((a, b) => a + b, 0)),
    jsMsPerFrame: per,
  };
}

function bucketOf(url, fn) {
  if (!url) return fn === '(idle)' ? 'idle' : fn === '(program)' ? 'native program' : fn === '(garbage collector)' ? 'gc' : fn === '(root)' ? 'root' : 'native/other';
  if (/react-dom|react\.js|react_/.test(url)) return 'react';
  if (/postprocessing/.test(url)) return 'postprocessing';
  if (/n8ao/.test(url)) return 'n8ao';
  if (/three-mesh-bvh|recast/.test(url)) return 'navmesh/bvh';
  if (/three/.test(url)) return 'three.js';
  if (/src\/diorama\/actors/.test(url)) return 'actors';
  if (/src\/diorama\/feedback|labels/.test(url)) return 'labels/feedback';
  if (/src\/sim\//.test(url)) return 'sim (main thread)';
  if (/src\/components/.test(url)) return 'app components';
  if (/src\/diorama/.test(url)) return 'diorama';
  return 'other js';
}
function aggregateProfile(profile) {
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  for (let i = 0; i < profile.samples.length; i++) self.set(profile.samples[i], (self.get(profile.samples[i]) ?? 0) + (profile.timeDeltas[i] ?? 0));
  const buckets = {};
  const fns = {};
  let total = 0;
  for (const [id, us] of self) {
    const n = byId.get(id);
    const b = bucketOf(n.callFrame.url, n.callFrame.functionName);
    buckets[b] = (buckets[b] ?? 0) + us;
    if (b !== 'idle') {
      const key = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').slice(-2).join('/')}:${n.callFrame.lineNumber}`;
      fns[key] = (fns[key] ?? 0) + us;
    }
    total += us;
  }
  const out = {};
  for (const [k, v] of Object.entries(buckets)) out[k] = round((v / total) * 100, 1);
  const top = Object.entries(fns)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([k, v]) => `${round((v / total) * 100, 1)}% ${k}`);
  return { pctOfWall: out, top };
}

async function setupBusy(page) {
  await page.evaluate(() => {
    const m = window.__miniPhoenix;
    const now = m.debug.snapshot.now;
    const list = [];
    for (let i = 0; i < 30; i++) list.push({ atSec: now + 3 + i * 4, dishId: i % 2 ? 'bm-bbq-pork' : 'cn-thit-kho', channel: i % 3 === 0 ? 'walk_up' : 'dine_in' });
    for (let i = 0; i < 12; i++) list.push({ atSec: now + 4 + i * 8, dishId: 'ref-ca-phe-sua-da', channel: 'drive_thru' });
    list.sort((a, b) => a.atSec - b.atSec);
    m.command({ type: 'set_inputs', inputs: { scheduledArrivals: list, laneCapacity: 12 } });
  });
  await page.evaluate(() => window.__miniPhoenix.fastForward(140));
  await page.waitForTimeout(3000);
}

async function framesSoFar(page) {
  return page.evaluate(() => window.__perf?.deltas.length ?? 0);
}

/** Warms up until a few frames have gone by (shader compiles can stall the first frames of a view for seconds), then records for
 *  WINDOW_MS or until MIN_FRAMES frames were seen, whichever is later, but never longer than MAX_MS. */
async function waitFor(page, expr, timeoutMs = 300_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await hook(page, expr)) return true;
    await page.waitForTimeout(500);
  }
  return false;
}

async function measureWindow(page, cdp, tag, { minFrames = MIN_FRAMES, maxMs = MAX_MS, warmFrames = 6 } = {}) {
  await startRecorder(page);
  const warmStart = Date.now();
  while ((await framesSoFar(page)) < warmFrames && Date.now() - warmStart < 240_000) await page.waitForTimeout(300);
  await page.waitForTimeout(1500);
  await stopRecorder(page);
  if (PROFILE) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
    await cdp.send('Profiler.start');
  }
  await startRecorder(page);
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs && (Date.now() - t0 < WINDOW_MS || (await framesSoFar(page)) < minFrames)) await page.waitForTimeout(500);
  const rec = await stopRecorder(page);
  const res = summarise(rec);
  if (PROFILE) {
    const { profile } = await cdp.send('Profiler.stop');
    res.profile = aggregateProfile(profile);
  }
  console.log(`  ${tag}: avg ${res.avgMs} ms (${res.fps} fps)  p95 ${res.p95Ms}  calls ${res.drawCalls}  tris ${res.triangles}  long ${res.longTasks}/${res.longTaskMs}ms  frames ${res.frames}  js/frame ${JSON.stringify(res.jsMsPerFrame)}`);
  return res;
}


/** One cost off at a time on one tier: what each pass, the shadow map and the pixel count add (relative numbers under software GL). */
async function ablate(page, cdp, tier) {
  const variants = [
    ['all on', "0", "0"],
    ['no shadow map', 'm.debug.sun.castShadow = false', 'm.debug.sun.castShadow = true'],
    ['no AO', 'm.debug.post.passes.ao.enabled = false', 'm.debug.post.passes.ao.enabled = true'],
    ['no tilt-shift', 'm.debug.post.passes.tilt.enabled = false', 'm.debug.post.passes.tilt.enabled = true'],
    ['no grade+vignette', 'm.debug.post.passes.grade.enabled = false', 'm.debug.post.passes.grade.enabled = true'],
    ['no AA', '(m.debug.post.passes.smaa.enabled = false, m.debug.post.passes.fxaa.enabled = false, m.debug.post.passes.grade.renderToScreen = true)', 'm.setQuality(m.qualitySettings.tier)'],
    ['pixel ratio 1', '(m.debug.renderer.setPixelRatio(1), m.resize())', 'm.setQuality(m.qualitySettings.tier)'],
    ['pixel ratio 0.5', '(m.debug.renderer.setPixelRatio(0.5), m.resize())', 'm.setQuality(m.qualitySettings.tier)'],
    ['no characters (cull all)', 'm.debug.scene.traverse((o) => { if (o.name.startsWith("char:")) o.visible = false })', 'm.debug.scene.traverse((o) => { if (o.name.startsWith("char:")) o.visible = true })'],
  ];
  if (tier === 'saver') {
    // bisect the Battery saver: give it one setting of Low at a time (the settings object is shared, so patch it and re-apply)
    const patch = (fields) => `(() => { const S = (window.__S ??= (m.setQuality('saver'), m.qualitySettings)); window.__S0 ??= { ...S }; Object.assign(S, ${JSON.stringify(fields)}); m.setQuality('low'); m.setQuality('saver'); })()`;
    const restore = `(() => { Object.assign(window.__S, window.__S0); m.setQuality('low'); m.setQuality('saver'); })()`;
    variants.length = 0;
    variants.push(['saver as is', '0', '0']);
    variants.push(['saver + low pixel ratio', patch({ hiDpiScale: 1 }), restore]);
    variants.push(['saver + dynamic shadows', patch({ shadows: 'dynamic', shadowEveryMs: 60 }), restore]);
    variants.push(['saver + no fps cap', patch({ fpsCap: 0 }), restore]);
    variants.push(['saver + low crowd', patch({ maxGuests: 15, maxCars: 8, ambientCars: 2, maxPassers: 2 }), restore]);
  }
  const out = [];
  await hook(page, `m.setView('${ABLATE_VIEW}')`);
  if (ABLATE_VIEW === 'interior') await waitFor(page, 'm.debug.views.amount >= 0.999');
  await hook(page, `m.setQuality('${tier}')`);
  const only = opt('only', null);
  for (const [name, on, off] of variants) {
    if (only && !String(only).split(',').includes(name)) continue;
    await hook(page, on);
    const r = await measureWindow(page, cdp, `${tier} ${ABLATE_VIEW}, ${name}`, ABLATE_VIEW === 'interior' ? { minFrames: 3, maxMs: 90_000, warmFrames: 2 } : {});
    out.push({ variant: name, ...r });
    await hook(page, off);
  }
  return out;
}

async function main() {
  const server = await ensureServer();
  const browser = await chromium.launch({
    executablePath: chrome,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const results = { label, throttle: THROTTLE, windowMs: WINDOW_MS, rows: [] };
  try {
    for (const vpName of VIEWPORTS) {
      console.log(`== ${vpName}`);
      const ctx = await browser.newContext({ ...VP[vpName], reducedMotion: REDUCED ? 'reduce' : 'no-preference' });
      const page = await ctx.newPage();
      if (RAF_CAP > 0) {
        await page.addInitScript((cap) => {
          const orig = window.requestAnimationFrame.bind(window);
          let last = -1e9;
          window.requestAnimationFrame = (cb) =>
            orig(function wrap(t) {
              if (t === last || t - last >= cap * 0.9) {
                last = t;
                cb(t);
              } else orig(wrap);
            });
        }, RAF_CAP);
      }
      const cdp = await ctx.newCDPSession(page);
      page.on('pageerror', (e) => console.log('  PAGEERROR', String(e.message).slice(0, 300)));
      page.on('console', (m) => {
        if (m.type() === 'error') console.log('  CONSOLE.ERROR', m.text().slice(0, 300));
      });
      await page.goto(`${base}/?opening=skip&date=${date}`);
      await page.waitForFunction(() => window.__miniPhoenix?.stats() != null, undefined, { timeout: 180_000 });
      await page.getByTestId('mini-phoenix-canvas').waitFor();
      await hook(page, "m.setQuality('low')");
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
      await setupBusy(page);
      if (WEATHER && WEATHER !== true) await hook(page, `(m.command({ type: 'set_weather', weather: { kind: 'fixed', id: '${WEATHER}', rampSec: 1 } }), m.fastForward(200))`);
      if (NIGHT) await hook(page, 'm.setNightPreview(true)');
      const seen = await hook(page, '({ guests: m.debug.snapshot.guests.length, lane: m.debug.snapshot.lane.length, chars: m.stats().characters })');
      console.log('  busy', JSON.stringify(seen));
      if (ABLATE) {
        results.rows.push(...(await ablate(page, cdp, String(ABLATE))).map((r) => ({ viewport: vpName, tier: String(ABLATE), view: ABLATE_VIEW, ...r })));
        await ctx.close();
        continue;
      }
      const put = (tier, view, r) => {
        results.rows.push({ viewport: vpName, tier, view, ...r });
        mkdirSync(OUT, { recursive: true });
        writeFileSync(`${OUT}/${label}.json`, JSON.stringify(results, null, 1)); // kept after every cell: a long run can be cut short
      };
      for (const view of VIEWS.filter((v) => v !== 'follow')) {
        // 'downtown': the overview with the camera on the high city view (v7); 'mid': the overview at mid zoom (about 90 m half height)
        await hook(page, `m.setView('${view === 'downtown' || view === 'mid' ? 'overview' : view}')`);
        if (view === 'downtown') await hook(page, '(m.focusDowntown ? m.focusDowntown() : m.debug.rig.cutTo(-2, -80, 45))');
        if (view === 'mid') await hook(page, 'm.debug.rig.cutTo(-4.75, -3.28, 90)');
        // the camera move runs on game frames (software GL needs many seconds for them): measure the steady view
        if (view === 'interior') await waitFor(page, 'm.debug.views.amount >= 0.999');
        for (const tier of view === 'interior' ? TIERS.filter((t) => INTERIOR_TIERS.includes(t)) : TIERS) {
          await hook(page, `m.setQuality('${tier}')`);
          // the interior is far heavier than the overview in software GL (seconds per frame): fewer frames, longer cap
          const r = await measureWindow(page, cdp, `${tier} ${view}`, view === 'interior' ? { minFrames: 3, maxMs: 90_000, warmFrames: 2 } : {});
          put(tier, view, r);
          if (SHOTS && view === 'overview') {
            mkdirSync(String(SHOTS), { recursive: true });
            await page.screenshot({ path: `${SHOTS}/${label}-${vpName}-${tier}.png` });
          }
        }
        await hook(page, "m.setQuality('low')"); // coming back from a heavy tier takes forever in software GL
        await hook(page, "m.setView('overview')");
        if (view === 'downtown' || view === 'mid') await hook(page, "m.setPreset('center')");
      }
      if (VIEWS.includes('follow')) {
        await hook(page, "m.setView('overview')");
        await hook(page, "m.follow('anh')"); // the same call the Thử vai dialog makes (Loan Anh is the cook at noon)
        await waitFor(page, "m.debug.views.followPhase === 'on'");
        await page.waitForTimeout(2000);
        for (const tier of TIERS) {
          await hook(page, `m.setQuality('${tier}')`);
          const r = await measureWindow(page, cdp, `${tier} follow(cook)`);
          put(tier, 'follow', r);
          if (SHOTS) await page.screenshot({ path: `${SHOTS}/${label}-${vpName}-${tier}-follow.png` });
        }
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
    server?.kill();
  }
  mkdirSync(OUT, { recursive: true });
  const file = `${OUT}/${label}.json`;
  writeFileSync(file, JSON.stringify(results, null, 1));
  console.log('\n| viewport | tier | view | avg ms | p95 ms | calls | tris | long tasks |\n|---|---|---|---|---|---|---|---|');
  for (const r of results.rows) console.log(`| ${r.viewport} | ${r.tier} | ${r.view}${r.variant ? ' (' + r.variant + ')' : ''} | ${r.avgMs} | ${r.p95Ms} | ${r.drawCalls} | ${r.triangles} | ${r.longTasks} (${r.longTaskMs} ms) |`);
  console.log(`\nwritten ${file}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
