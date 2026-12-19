// Downloads the hand-gesture model the deck runs on (8 MB, once) and checks it.
//   node tools/fetch-model.mjs        (also runs before `npm run dev` / `npm run build`)
// The model is Google's MediaPipe Gesture Recognizer. It is not kept in this
// repository; it comes from Google's public model storage.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_ = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
const SHA256 = '97952348cf6a6a4915c2ea1496b4b37ebabc50cbbf80571435643c455f2b0482';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.join(root, 'public', 'models', 'gesture_recognizer.task');
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

if (fs.existsSync(file) && sha(fs.readFileSync(file)) === SHA256) process.exit(0);

console.log('Downloading the hand model (8 MB) from Google\'s MediaPipe model storage…');
try {
  const res = await fetch(URL_);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha(buf) !== SHA256) throw new Error('the downloaded file does not match the expected checksum');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  console.log(`Saved ${path.relative(root, file)}`);
} catch (err) {
  console.error(`Could not get the hand model: ${err.message}`);
  console.error(`Download it yourself from\n  ${URL_}\nand save it as ${path.relative(root, file)}`);
  process.exit(1);
}
