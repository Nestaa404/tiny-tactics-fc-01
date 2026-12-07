// Headless gate runner for TINY TACTICS FC. Runs the same simulation code
// the browser uses and checks: full matches end in every mode, all seven
// AI actions fire in one match, the same seed replays identically, the
// dossier builds byte-identically twice, game/ references nothing on the
// network, and the real page in headless Chrome reaches full time with
// no console errors. Results land in playtest-output.txt.

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMatch, runToEnd, stepMatch, matchFingerprint } from './game/src/world.js';
import { ACTIONS, DIFFICULTIES, FORMATION_PRESETS, tacticsFromSliders } from './game/src/config.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const lines = [];
let failures = 0;

function report(text) {
  lines.push(text);
  console.log(text);
}

function check(name, ok, detail) {
  report(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` - ${detail}` : ''}`);
  if (!ok) failures += 1;
  return ok;
}

function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// ---- (a) full matches in every mode ---------------------------------------
report('== (a) AI-vs-AI full matches ==');
for (const mode of ['1v1', '3v3', '5v5']) {
  const w = createMatch({ mode, seed: 20261207, human: false });
  const frames = runToEnd(w);
  check(
    `${mode} reaches full time`,
    w.phase === 'result' && w.tick >= 60,
    `frames=${frames} tick=${w.tick} score RED ${w.score.red}-${w.score.blue} BLUE winner=${w.winner} shots=${w.stats.shots.red}/${w.stats.shots.blue} tacklesWon=${w.stats.tacklesWon.red}/${w.stats.tacklesWon.blue}`,
  );
}

// ---- (b) all seven actions in one match -----------------------------------
report('== (b) seven-action coverage ==');
let coverage = null;
for (let seed = 20261207; seed < 20261207 + 60 && !coverage; seed++) {
  const w = createMatch({ mode: '5v5', seed, human: false });
  runToEnd(w);
  if (ACTIONS.every((a) => w.actionCounts[a] >= 1)) coverage = { seed, counts: w.actionCounts, score: `${w.score.red}-${w.score.blue}` };
}
if (coverage) {
  report(`coverage match: 5v5 seed=${coverage.seed} score=${coverage.score}`);
  for (const a of ACTIONS) report(`  ${a}: ${coverage.counts[a]}`);
}
check('all 7 actions used in one match', !!coverage, coverage ? ACTIONS.map((a) => `${a}=${coverage.counts[a]}`).join(' ') : 'no seed in range covered all actions');

// ---- (e) determinism -------------------------------------------------------
report('== (e) determinism ==');
const runA = createMatch({ mode: '5v5', seed: 424242, human: false });
runToEnd(runA);
const runB = createMatch({ mode: '5v5', seed: 424242, human: false });
runToEnd(runB);
const fpA = matchFingerprint(runA);
const fpB = matchFingerprint(runB);
check(
  'same seed, same match',
  fpA === fpB && runA.score.red === runB.score.red && runA.score.blue === runB.score.blue,
  `score=${runA.score.red}-${runA.score.blue} fingerprint=${fpA}`,
);

// ---- difficulty + formation presets -----------------------------------------
report('== difficulty and presets ==');
{
  const pro = tacticsFromSliders(55, 50, 50, 'Pro');
  const plain = tacticsFromSliders(55, 50, 50);
  check(
    'Pro tactics identical to plain sliders',
    pro.pressRange === plain.pressRange && pro.tackleRange === plain.tackleRange && pro.speedScale === plain.speedScale,
    `pressRange=${pro.pressRange} tackleRange=${pro.tackleRange} speedScale=${pro.speedScale}`,
  );
  check(
    'Pro match fingerprint matches v1 (seed 424242)',
    fpA === 'e53be0889fb3d244',
    `fingerprint=${fpA}`,
  );
  const casual = tacticsFromSliders(55, 50, 50, 'Casual');
  const legend = tacticsFromSliders(55, 50, 50, 'Legend');
  check(
    'Casual softer, Legend harder than Pro',
    casual.pressRange < pro.pressRange && casual.speedScale < pro.speedScale && legend.pressRange > pro.pressRange && legend.speedScale > pro.speedScale,
    `casual press=${casual.pressRange.toFixed(1)} speed=${casual.speedScale.toFixed(3)} | legend press=${legend.pressRange.toFixed(1)} speed=${legend.speedScale.toFixed(3)}`,
  );
  for (const difficulty of DIFFICULTIES) {
    const w = createMatch({ mode: '5v5', seed: 20261207, human: false, difficulty });
    runToEnd(w);
    check(
      `${difficulty} 5v5 reaches full time`,
      w.phase === 'result' && w.tick >= 60 && w.difficulty === difficulty,
      `tick=${w.tick} score RED ${w.score.red}-${w.score.blue} BLUE winner=${w.winner}`,
    );
  }
  check(
    'formation presets cover all formations',
    ['Balanced', 'Attacking', 'Defensive'].every((f) => FORMATION_PRESETS[f] && FORMATION_PRESETS[f].pressing >= 0 && FORMATION_PRESETS[f].pressing <= 100),
    Object.entries(FORMATION_PRESETS).map(([f, p]) => `${f}=${p.pressing}/${p.tempo}/${p.width}`).join(' '),
  );
}

// ---- scripted human input in the simulation --------------------------------
report('== scripted human input (simulation) ==');
{
  const w = createMatch({ mode: '5v5', seed: 777, human: true });
  let sawPass = false;
  let sawShoot = false;
  for (let f = 0; f < 60 * 45 && w.phase !== 'result'; f++) {
    const acts = [];
    if (f === 40) acts.push('pass');
    if (f === 150) acts.push('switch');
    if (f === 220) acts.push('tackle');
    if (f === 320) acts.push('shoot:0.80');
    if (f === 500) acts.push('pass');
    if (f === 700) acts.push('shoot:1.00');
    stepMatch(w, { mx: 1, my: f % 120 < 60 ? 0.3 : -0.3, aimX: 1170, aimY: 340, sprint: f % 90 < 30, acts });
    if (w.actionCounts.Pass > 0) sawPass = true;
    if (w.stats.shots.red > 0) sawShoot = true;
  }
  check('human match runs to full time without error', w.phase === 'result', `tick=${w.tick} score=${w.score.red}-${w.score.blue} passSeen=${sawPass} redShots=${w.stats.shots.red}`);
}

// ---- (d) network references + dossier --------------------------------------
report('== (d) offline references and dossier ==');
function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}
const gameFiles = walk(join(here, 'game'));
const banned = ['http://', 'https://', 'fetch(', 'XMLHttpRequest', 'WebSocket'];
const hits = [];
for (const file of gameFiles) {
  const text = readFileSync(file, 'utf8');
  for (const token of banned) if (text.includes(token)) hits.push(`${file.slice(here.length)} contains ${token}`);
}
check('game/ has no network references', hits.length === 0, hits.length ? hits.join('; ') : `${gameFiles.length} files clean`);

const shotsDir = join(here, 'screenshots');
const shotFiles = existsSync(shotsDir) ? readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort() : [];
check('screenshots present (3-4)', shotFiles.length >= 3 && shotFiles.length <= 4, shotFiles.join(', ') || 'none');
for (const name of shotFiles) {
  const size = statSync(join(shotsDir, name)).size;
  check(`screenshot ${name} within 256 KiB`, size <= 262144, `${size} bytes`);
}

function buildDossierTo(dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const res = spawnSync('node', ['main.ts'], {
    cwd: here,
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: dir },
    encoding: 'utf8',
  });
  return res;
}
const out1 = join(here, 'out-check-1');
const out2 = join(here, 'out-check-2');
const build1 = buildDossierTo(out1);
const build2 = buildDossierTo(out2);
check('main.ts run 1 succeeds', build1.status === 0, (build1.stderr || build1.stdout || '').trim().split('\n')[0] || '');
check('main.ts run 2 succeeds', build2.status === 0, (build2.stderr || build2.stdout || '').trim().split('\n')[0] || '');
if (build1.status === 0 && build2.status === 0) {
  const h1 = sha256File(join(out1, 'dossier.json'));
  const h2 = sha256File(join(out2, 'dossier.json'));
  const size = statSync(join(out1, 'dossier.json')).size;
  report(`dossier run1 sha256=${h1}`);
  report(`dossier run2 sha256=${h2}`);
  check('dossier byte-identical across two runs', h1 === h2, `${size} bytes`);
}

// ---- (f) the real page in headless Chrome ----------------------------------
report('== (f) browser playtest (headless Chrome via CDP) ==');
const CHROME = process.env.CHROME_BIN || '/home/hatch/workspace/tmp-shot-tools/pw-browsers/chrome-linux/headless_shell';
const PORT = 8141;
const CDP_PORT = 9337;

function startServer() {
  const proc = spawn('node', ['serve.ts', '--port', String(PORT)], { cwd: here, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server start timeout')), 8000);
    proc.stdout.on('data', (d) => {
      if (String(d).includes('serving')) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.on('error', reject);
  });
}

async function cdpSession(url) {
  const created = await fetch(`http://127.0.0.1:${CDP_PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  const target = await created.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let nextId = 1;
  const pending = new Map();
  const consoleErrors = [];
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails?.text || 'exception');
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      consoleErrors.push(msg.params.entry.text);
    }
  });
  const send = (method, params) =>
    new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.text || 'evaluate failed');
    return res.result?.result?.value;
  };
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  return { ws, send, evaluate, consoleErrors };
}

async function waitFor(fn, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return true;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`timeout waiting for ${label}`);
}

let server = null;
let chrome = null;
try {
  server = await startServer();
  chrome = spawn(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    `--remote-debugging-port=${CDP_PORT}`,
    '--remote-debugging-address=127.0.0.1',
    '--window-size=1280,720',
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  await waitFor(async () => {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`);
      return r.ok;
    } catch {
      return false;
    }
  }, 10000, 'chrome CDP');

  const session = await cdpSession(`http://127.0.0.1:${PORT}/?seed=31337`);
  await waitFor(async () => (await session.evaluate('typeof window.__game')) === 'object', 10000, '__game hook');
  const startScreen = await session.evaluate('window.__game.screen');
  check('page loads into tactics screen', startScreen === 'tactics', `screen=${startScreen}`);
  await session.evaluate('window.__game.startMatch()');
  const playScreen = await session.evaluate('window.__game.screen');
  check('kickoff enters play screen', playScreen === 'play', `screen=${playScreen}`);
  await session.evaluate('window.__game.stepFrames(120)');
  await session.evaluate("window.__game.queueAct('pass')");
  await session.evaluate('window.__game.stepFrames(90)');
  await session.evaluate("window.__game.queueAct('shoot:0.85')");
  await session.evaluate('window.__game.stepFrames(90)');
  await session.evaluate("window.__game.queueAct('tackle')");
  const midState = await session.evaluate('JSON.stringify({tick: window.__game.world.tick, phase: window.__game.world.phase, passes: window.__game.world.actionCounts.Pass})');
  report(`mid-match state: ${midState}`);
  const finalState = await session.evaluate('window.__game.stepFrames(6000); JSON.stringify({screen: window.__game.screen, phase: window.__game.world.phase, tick: window.__game.world.tick, score: window.__game.world.score, winner: window.__game.world.winner})');
  const parsed = JSON.parse(finalState);
  check('browser match reaches result screen', parsed.screen === 'result' && parsed.phase === 'result' && parsed.tick >= 60, finalState);
  check('no console errors in browser', session.consoleErrors.length === 0, session.consoleErrors.join(' | ') || 'clean');
  session.ws.close();

  const shotSession = await cdpSession(`http://127.0.0.1:${PORT}/?shot=result&seed=20261207`);
  await waitFor(async () => (await shotSession.evaluate('window.__shotReady === true')) === true, 10000, 'shot staging');
  const shotScreen = await shotSession.evaluate('window.__game.screen');
  check('screenshot staging renders result screen', shotScreen === 'result', `screen=${shotScreen}`);
  check('no console errors in staged shot', shotSession.consoleErrors.length === 0, shotSession.consoleErrors.join(' | ') || 'clean');
  shotSession.ws.close();

  for (const [shot, expected] of [['cover', 'play'], ['goal', 'play'], ['tactics', 'tactics']]) {
    const s = await cdpSession(`http://127.0.0.1:${PORT}/?shot=${shot}&seed=20261207`);
    await waitFor(async () => (await s.evaluate('window.__shotReady === true')) === true, 10000, `${shot} staging`);
    const scr = await s.evaluate('window.__game.screen');
    check(`staged ${shot} renders ${expected} screen`, scr === expected, `screen=${scr}`);
    check(`no console errors in staged ${shot}`, s.consoleErrors.length === 0, s.consoleErrors.join(' | ') || 'clean');
    s.ws.close();
  }
} catch (err) {
  check('browser playtest completed', false, String(err.message || err));
} finally {
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.kill('SIGKILL');
}

report(`== summary: ${failures === 0 ? 'ALL GATES PASS' : `${failures} FAILURE(S)`} ==`);
writeFileSync(join(here, 'playtest-output.txt'), lines.join('\n') + '\n');
process.exit(failures === 0 ? 0 : 1);
