import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';
// Pages copies the validated single file into _site after npm run build:offline.
const ci = process.argv[2] === '--ci';
if (ci && process.env.GITHUB_ACTIONS !== 'true') process.exit(0);
const source = '../HIAS-CSA-2026秋季预选课助手-离线版.html';
const out = ci ? '_site' : '.offline-build/site';
await mkdir(out, { recursive: true });
const html = await readFile(source, 'utf8');
const pwa = `<link rel="manifest" href="./journey.webmanifest">
<link rel="apple-touch-icon" href="./journey-192.png">
<script>
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./journey-sw.js').catch(()=>{});
</script>`;
await writeFile(
  ci ? source : out + '/index.html',
  html.replaceAll('（离线版）', '').replace('</head>', pwa + '</head>'),
);
await writeFile(out + '/.nojekyll', '');
for (const file of [
  'journey.webmanifest',
  'journey-sw.js',
  'journey-192.png',
  'journey-512.png',
])
  await copyFile('public/' + file, out + '/' + file);
