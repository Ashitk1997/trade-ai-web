import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const envLocal = path.join(root, '.env.local');
const envDefault = path.join(root, '.env');
const envPath = (() => {
  try {
    readFileSync(envLocal, 'utf8');
    return envLocal;
  } catch {
    return envDefault;
  }
})();
const swPath = path.join(root, 'public', 'firebase-messaging-sw.js');

function loadEnv(file) {
  try {
    const raw = readFileSync(file, 'utf8');
    const out = {};
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (!m) continue;
      out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '').trim();
    }
    return out;
  } catch {
    return {};
  }
}

// Hosts such as Render give settings as environment variables (no .env file in the repo):
// those win over the file.
const fileEnv = loadEnv(envPath);
const env = { ...fileEnv };
for (const [key, value] of Object.entries(process.env)) {
  if (key.startsWith('NEXT_PUBLIC_FIREBASE_') && value) env[key] = value.trim();
}
const projectId = env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '';
if (!projectId) {
  // Do not fail the build: keep the committed service worker as it is (web push stays off).
  console.warn('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set (environment or .env): public/firebase-messaging-sw.js left unchanged.');
  process.exit(0);
}
const source = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ? 'environment variables' : path.basename(envPath);

const config = {
  apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
  authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  projectId,
  storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || `${projectId}.appspot.com`,
  messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
};

let sw = readFileSync(swPath, 'utf8');
sw = sw.replace(
  /const firebaseConfig = \{[\s\S]*?\};/,
  `const firebaseConfig = ${JSON.stringify(config, null, 2)};`,
);
writeFileSync(swPath, sw);
console.log(`Updated public/firebase-messaging-sw.js from ${source}`);