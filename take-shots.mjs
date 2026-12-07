// Render the four entry screenshots of TINY TACTICS FC with headless
// Chrome against the local server, then convert each PNG capture to a
// JPEG inside the bounty's 256 KiB cap. The images are unedited renders
// of the game's own code, staged through its ?shot= parameter.

import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const CHROME = process.env.CHROME_BIN || '/home/hatch/workspace/tmp-shot-tools/pw-browsers/chrome-linux/headless_shell';
const PORT = 8143;
const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));
const outDir = join(here, 'screenshots');
const tmpDir = join(here, '.shot-tmp');
mkdirSync(outDir, { recursive: true });
mkdirSync(tmpDir, { recursive: true });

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

function capturePng(url, pngPath) {
  const res = spawnSync(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--window-size=1280,720',
    '--virtual-time-budget=4000',
    `--screenshot=${pngPath}`,
    url,
  ], { encoding: 'utf8', timeout: 60000 });
  if (res.status !== 0 || !existsSync(pngPath)) {
    throw new Error(`chrome screenshot failed for ${url}: ${res.stderr || res.stdout || res.status}`);
  }
}

function toJpeg(pngPath, jpgPath) {
  // PIL is present on this machine; step quality down until under the cap.
  const script = `
from PIL import Image
import sys
src, dst = sys.argv[1], sys.argv[2]
img = Image.open(src).convert('RGB')
print('size', img.size)
for q in (86, 80, 74, 68, 60, 52):
    img.save(dst, 'JPEG', quality=q)
    import os
    size = os.path.getsize(dst)
    print('quality', q, 'bytes', size)
    if size <= 262144:
        break
`;
  const res = spawnSync('python3', ['-c', script, pngPath, jpgPath], { encoding: 'utf8' });
  if (res.status !== 0) throw new Error(`JPEG conversion failed: ${res.stderr}`);
  return res.stdout.trim();
}

const server = await startServer();
try {
  for (const shot of shots) {
    const url = `http://127.0.0.1:${PORT}/${shot.query}`;
    const pngPath = join(tmpDir, shot.name.replace(/\.jpg$/, '.png'));
    const jpgPath = join(outDir, shot.name);
    capturePng(url, pngPath);
    const info = toJpeg(pngPath, jpgPath);
    const size = statSync(jpgPath).size;
    console.log(`${shot.name}: ${size} bytes (${info.replace(/\n/g, '; ')})`);
    if (size > 262144) throw new Error(`${shot.name} exceeds 262144 bytes`);
  }
  console.log('all screenshots rendered');
} finally {
  server.kill('SIGKILL');
}
