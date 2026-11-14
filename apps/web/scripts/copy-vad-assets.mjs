// Copies Silero VAD model, VAD worklet and onnxruntime wasm files into public/vad (served at /vad/).
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = join(here, '..', 'public', 'vad');
mkdirSync(target, { recursive: true });

const require = createRequire(join(here, '..', 'package.json'));
const vadDist = dirname(require.resolve('@ricky0123/vad-web'));
const vadRequire = createRequire(join(vadDist, '..', 'package.json'));
const ortDist = dirname(vadRequire.resolve('onnxruntime-web/wasm'));

const files = [
  [vadDist, 'vad.worklet.bundle.min.js'],
  [vadDist, 'silero_vad_v5.onnx'],
  [vadDist, 'silero_vad_legacy.onnx'],
  ...readdirSync(ortDist)
    .filter((f) => /^ort-wasm-simd-threaded.*\.(wasm|mjs)$/.test(f))
    .map((f) => [ortDist, f]),
];

let copied = 0;
for (const [dir, file] of files) {
  const from = join(dir, file);
  if (!existsSync(from)) {
    console.warn(`[vad-assets] missing ${from}`);
    continue;
  }
  copyFileSync(from, join(target, file));
  copied += 1;
}
console.log(`[vad-assets] copied ${copied} files to public/vad`);
