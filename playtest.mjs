// Headless gate runner for TINY TACTICS FC. Runs the same simulation code
// the browser uses and checks the v3 gates: (a) full matches end in all
// four modes, (b) all seven AI actions fire in one match's tick log,
// (c) the same seed replays identically (including a recorded-input
// replay), (d) fouls award free kicks and penalties deterministically,
// (e) the goal log matches the scoreline, (f) the dossier builds
// byte-identically twice, (g) the real page in headless Chrome reaches
// full time with no console errors, (h) game/ references nothing on
// the network. Results land in playtest-output.txt; any failure exits
// non-zero.

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMatch, runToEnd, stepMatch, matchFingerprint } from './game/src/world.js';
import { doTackle, playerById } from './game/src/ai.js';
import { ACTIONS, DIFFICULTIES, FORMATION_PRESETS, MODE_ORDER, tacticsFromSliders } from './game/src/config.js';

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

function scoreText(w) {
  return `KALA ${w.score.red}-${w.score.blue} NUSA`;
}

// ---- (a) full matches in every mode ---------------------------------------
report('== (a) AI-vs-AI full matches ==');
const modeMatches = {};
for (const mode of MODE_ORDER) {
  const w = createMatch({ mode, seed: 20261207, human: false });
  const frames = runToEnd(w);
  modeMatches[mode] = w;
  const expectedPlayers = mode === '1v1' ? 4 : mode === '3v3' ? 6 : mode === '5v5' ? 10 : 14;
  check(
    `${mode} reaches full time`,
    w.phase === 'result' && w.tick >= 60 && w.players.length === expectedPlayers,
    `frames=${frames} tick=${w.tick} players=${w.players.length} score=${scoreText(w)} winner=${w.winner} shots=${w.stats.shots.red}/${w.stats.shots.blue} onTarget=${w.stats.shotsOnTarget.red}/${w.stats.shotsOnTarget.blue} tacklesWon=${w.stats.tacklesWon.red}/${w.stats.tacklesWon.blue} fouls=${w.stats.fouls.red}/${w.stats.fouls.blue} cards=${w.stats.cards.red}/${w.stats.cards.blue} penalties=${w.stats.penalties.red}/${w.stats.penalties.blue}`,
  );
}

// ---- (b) all seven actions in one match's tick log -------------------------
report('== (b) seven-action coverage ==');
let coverage = null;
for (let seed = 20261207; seed < 20261207 + 120 && !coverage; seed++) {
  const w = createMatch({ mode: '5v5', seed, human: false });
  runToEnd(w);
  const tally = Object.fromEntries(ACTIONS.map((a) => [a, 0]));
  for (const entry of w.log) tally[entry.action] += 1;
  if (ACTIONS.every((a) => tally[a] >= 1)) {
    coverage = { seed, tally, counts: w.actionCounts, score: scoreText(w), world: w };
  }
}
if (coverage) {
  report(`coverage match: 5v5 seed=${coverage.seed} score=${coverage.score}`);
  for (const a of ACTIONS) report(`  ${a}: ${coverage.tally[a]}`);
}
check(
  'all 7 actions used in one match tick log',
  !!coverage && ACTIONS.every((a) => coverage.tally[a] === coverage.counts[a]),
  coverage ? ACTIONS.map((a) => `${a}=${coverage.tally[a]}`).join(' ') : 'no seed in range covered all actions',
);

// ---- (c) determinism and replay --------------------------------------------
report('== (c) determinism ==');
for (const mode of ['5v5', '7v7']) {
  const runA = createMatch({ mode, seed: 424242, human: false });
  runToEnd(runA);
  const runB = createMatch({ mode, seed: 424242, human: false });
  runToEnd(runB);
  const fpA = matchFingerprint(runA);
  const fpB = matchFingerprint(runB);
  check(
    `${mode} same seed, same match`,
    fpA === fpB && runA.score.red === runB.score.red && runA.score.blue === runB.score.blue,
    `score=${scoreText(runA)} fingerprint=${fpA}`,
  );
}

// A scripted human match, recorded frame by frame and replayed into a
// fresh world with the same seed, must land on the identical match.
function scriptedInput(f) {
  const acts = [];
  if (f === 40) acts.push('pass');
  if (f === 150) acts.push('switch');
  if (f === 220) acts.push('tackle');
  if (f === 320) acts.push('shoot:0.80');
  if (f === 500) acts.push('pass');
  if (f === 700) acts.push('shoot:1.00');
  return { mx: 1, my: f % 120 < 60 ? 0.3 : -0.3, aimX: 1170, aimY: 340, sprint: f % 90 < 30, acts };
}
{
  const live = createMatch({ mode: '5v5', seed: 777, human: true });
  const recorded = [];
  for (let f = 0; f < 60 * 60 && live.phase !== 'result'; f++) {
    const inp = scriptedInput(f);
    recorded.push(inp);
    stepMatch(live, inp);
  }
  const replay = createMatch({ mode: '5v5', seed: 777, human: true });
  for (const inp of recorded) stepMatch(replay, inp);
  check(
    'recorded human match replays identically',
    live.phase === 'result' &&
      matchFingerprint(live) === matchFingerprint(replay) &&
      live.score.red === replay.score.red &&
      live.score.blue === replay.score.blue &&
      JSON.stringify(live.goalLog) === JSON.stringify(replay.goalLog),
    `frames=${recorded.length} score=${scoreText(live)} fingerprint=${matchFingerprint(live)} passSeen=${live.actionCounts.Pass > 0} redShots=${live.stats.shots.red}`,
  );
}

// ---- (d) set pieces: fouls, free kicks, penalties, cards -------------------
report('== (d) set pieces ==');
// Natural fouls: scan 7v7 seeds for a match with at least one foul.
let natural = null;
for (let seed = 20261207; seed < 20261207 + 40 && !natural; seed++) {
  const w = createMatch({ mode: '7v7', seed, human: false });
  runToEnd(w);
  if (w.stats.fouls.red + w.stats.fouls.blue >= 1) natural = { seed, world: w };
}
check(
  'natural foul occurs in a seeded 7v7 match',
  !!natural,
  natural
    ? `seed=${natural.seed} fouls=${natural.world.stats.fouls.red}/${natural.world.stats.fouls.blue} cards=${natural.world.stats.cards.red}/${natural.world.stats.cards.blue} penalties=${natural.world.stats.penalties.red}/${natural.world.stats.penalties.blue} score=${scoreText(natural.world)}`
    : 'no foul in scanned seeds',
);

// Directed scenario: place the carrier, let the tackler challenge him
// repeatedly (positions and cooldowns reset between challenges, the
// seeded rng stream untouched) until the referee awards a set piece.
// Seed 20261208 for both scenarios; the probabilities under test are
// the game's own (FOUL_CHANCE of missed tackles), not test-tuned.
function forceSetPiece({ seed, carrierPos, tacklerId }) {
  const w = createMatch({ mode: '5v5', seed, human: false });
  const carrier = playerById(w.players, 'red-9');
  const tackler = playerById(w.players, tacklerId);
  let tries = 0;
  while (!w.setpiece && tries < 500) {
    tries += 1;
    carrier.x = carrierPos.x;
    carrier.y = carrierPos.y;
    carrier.stamina = 100;
    carrier.cooldown = 0;
    tackler.x = carrierPos.x - 22;
    tackler.y = carrierPos.y - 13;
    tackler.stamina = 90;
    tackler.cooldown = 0;
    w.ball.owner = 'red-9';
    w.ball.x = carrierPos.x;
    w.ball.y = carrierPos.y;
    doTackle(tackler, w);
  }
  return { w, tries };
}

// Penalty: carrier fouled inside the blue box (x=1060 > 1020).
{
  const { w, tries } = forceSetPiece({ seed: 20261208, carrierPos: { x: 1060, y: 355 }, tacklerId: 'blue-4' });
  const awarded = w.setpiece && w.setpiece.kind === 'penalty' && w.stats.penalties.red === 1;
  let outcome = null;
  for (let f = 0; f < 1200 && !outcome; f++) {
    stepMatch(w, null);
    if (w.goalLog.some((g) => g.penalty)) outcome = 'goal';
    else if (w.ticker.some((t) => t.text.includes('PENALTY SAVED'))) outcome = 'saved';
    else if (w.ticker.some((t) => t.text.includes('PENALTY MISSED'))) outcome = 'missed';
  }
  runToEnd(w);
  check(
    'directed foul in the box awards and resolves a penalty',
    !!awarded && !!outcome && w.phase === 'result',
    `seed=20261208 tries=${tries} outcome=${outcome} foulsBlue=${w.stats.fouls.blue} cardsBlue=${w.stats.cards.blue} final=${scoreText(w)} goalLog=${JSON.stringify(w.goalLog)}`,
  );
}

// Free kick: carrier fouled in shooting range (x=740, 430px from goal),
// so the taker shoots directly.
{
  const { w, tries } = forceSetPiece({ seed: 20261208, carrierPos: { x: 740, y: 355 }, tacklerId: 'blue-8' });
  const awarded = w.setpiece && w.setpiece.kind === 'freekick' && w.setpiece.takerId === 'red-9';
  const awardTick = w.tick;
  let taken = null;
  for (let f = 0; f < 900 && !taken; f++) {
    stepMatch(w, null);
    const kick = [...w.log].reverse().find((e) => e.player === 'red-9' && (e.action === 'Shoot' || e.action === 'Pass') && e.tick > awardTick);
    if (!w.setpiece && kick) taken = kick.action;
  }
  runToEnd(w);
  check(
    'directed foul in shooting range awards a free kick that is taken',
    !!awarded && taken === 'Shoot' && w.stats.shots.red >= 1 && w.phase === 'result',
    `seed=20261208 tries=${tries} taken=${taken} redShots=${w.stats.shots.red} final=${scoreText(w)}`,
  );
}

// ---- (e) goal log consistency ----------------------------------------------
report('== (e) goal log consistency ==');
{
  const worlds = [...Object.values(modeMatches), ...(coverage ? [coverage.world] : []), ...(natural ? [natural.world] : [])];
  let ok = true;
  const details = [];
  for (const w of worlds) {
    const total = w.score.red + w.score.blue;
    if (w.goalLog.length !== total) ok = false;
    for (const g of w.goalLog) {
      const scorer = playerById(w.players, g.scorerId);
      if (!scorer || scorer.team !== g.team) ok = false;
      if (!(g.minute >= 0 && g.minute <= 105)) ok = false;
    }
    for (const t of ['red', 'blue']) {
      if (w.stats.shotsOnTarget[t] > w.stats.shots[t]) ok = false;
      if (w.stats.cards[t] > w.stats.fouls[t]) ok = false;
    }
    if (w.stats.penalties.red > w.stats.fouls.blue || w.stats.penalties.blue > w.stats.fouls.red) ok = false;
    details.push(`${w.mode}:${w.goalLog.length}/${total}`);
  }
  const sample = modeMatches['7v7'];
  const sampleText = sample.goalLog
    .map((g) => {
      const scorer = playerById(sample.players, g.scorerId);
      return `${scorer ? scorer.name : '?'} ${g.minute > 90 ? '90+' : `${g.minute}'`}${g.penalty ? ' (pen)' : ''} (${g.team})`;
    })
    .join(', ');
  check('goalLog entries equal total goals, scorers valid, stats consistent', ok, `per-match=${details.join(' ')} | 7v7 scorers: ${sampleText || 'none'}`);
}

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
      `tick=${w.tick} score=${scoreText(w)} winner=${w.winner}`,
    );
  }
  check(
    'formation presets cover all formations',
    ['Balanced', 'Attacking', 'Defensive'].every((f) => FORMATION_PRESETS[f] && FORMATION_PRESETS[f].pressing >= 0 && FORMATION_PRESETS[f].pressing <= 100),
    Object.entries(FORMATION_PRESETS).map(([f, p]) => `${f}=${p.pressing}/${p.tempo}/${p.width}`).join(' '),
  );
}

// ---- (h) network references -------------------------------------------------
report('== (h) offline references ==');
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

// ---- (f) screenshots and dossier --------------------------------------------
report('== (f) screenshots and dossier ==');
function jpegSize(path) {
  const buf = readFileSync(path);
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
const shotsDir = join(here, 'screenshots');
const shotFiles = existsSync(shotsDir) ? readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort() : [];
check('screenshots present (3-4)', shotFiles.length >= 3 && shotFiles.length <= 4, shotFiles.join(', ') || 'none');
for (const name of shotFiles) {
  const path = join(shotsDir, name);
  const size = statSync(path).size;
  const dims = jpegSize(path);
  check(
    `screenshot ${name} within 256 KiB at 1280x720`,
    size <= 262144 && dims && dims.w === 1280 && dims.h === 720 && Math.min(dims.w, dims.h) >= 480,
    `${size} bytes ${dims ? `${dims.w}x${dims.h}` : 'dims?'}`,
  );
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

// ---- (g) the real page in headless Chrome ----------------------------------
report('== (g) browser playtest (headless Chrome via CDP) ==');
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

  const sevenSession = await cdpSession(`http://127.0.0.1:${PORT}/?mode=7v7&seed=20261207`);
  await waitFor(async () => (await sevenSession.evaluate('typeof window.__game')) === 'object', 10000, '__game hook (7v7)');
  await sevenSession.evaluate('window.__game.startMatch()');
  const sevenState = await sevenSession.evaluate('window.__game.stepFrames(6000); JSON.stringify({screen: window.__game.screen, mode: window.__game.world.mode, players: window.__game.world.players.length, phase: window.__game.world.phase, tick: window.__game.world.tick, score: window.__game.world.score, goalLog: window.__game.world.goalLog.length})');
  const sevenParsed = JSON.parse(sevenState);
  check(
    'browser 7v7 match reaches result with 14 players',
    sevenParsed.screen === 'result' && sevenParsed.mode === '7v7' && sevenParsed.players === 14 && sevenParsed.phase === 'result',
    sevenState,
  );
  check('no console errors in browser 7v7', sevenSession.consoleErrors.length === 0, sevenSession.consoleErrors.join(' | ') || 'clean');
  sevenSession.ws.close();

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
