// 데모(아티팩트) 전용 단일 파일 빌드 — Firebase 없이 esbuild로 번들
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const stubFirebase = {
  name: 'stub-firebase',
  setup(b) {
    b.onResolve({ filter: /firebaseStore\.js$/ }, () => ({ path: 'stub', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export function createFirebaseStore(){throw new Error("demo")}', loader: 'js' }));
  },
};

const r = await build({
  entryPoints: ['src/main.jsx'], bundle: true, minify: true, write: false, format: 'iife',
  outdir: 'dist-demo', jsx: 'automatic', loader: { '.js': 'jsx' },
  define: { 'import.meta.env': '{"VITE_FORCE_DEMO":"true"}', 'process.env.NODE_ENV': '"production"' },
  plugins: [stubFirebase], logLevel: 'warning',
});
const js = r.outputFiles.find((f) => f.path.endsWith('.js')).text;
const css = r.outputFiles.find((f) => f.path.endsWith('.css')).text;
const head = `<title>몰입관 수업체크</title>
<meta name="theme-color" content="#13284b">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans+KR:wght@400;600;700&display=swap">
<style>${css}</style>`;
mkdirSync('dist-demo', { recursive: true });
// 아티팩트용(스켈레톤 없음)
writeFileSync('dist-demo/artifact.html', `${head}\n<div id="root"></div>\n<script>${js.replace(/<\/script/g, '<\\/script')}</script>\n`);
// 로컬 확인용(완전한 문서)
writeFileSync('dist-demo/standalone.html', `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${head}</head><body><div id="root"></div><script>${js.replace(/<\/script/g, '<\\/script')}</script></body></html>`);
console.log('ok', (js.length / 1024).toFixed(0) + 'KB js', (css.length / 1024).toFixed(0) + 'KB css');
