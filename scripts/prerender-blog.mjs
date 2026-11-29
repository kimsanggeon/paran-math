// ─────────────────────────────────────────────────────────────────────────
// 블로그 글 정적 프리렌더 — 빌드 후 실행
//   • Firestore에서 발행된 글을 모두 받아옴
//   • dist/blog/{slug}/index.html 파일로 저장 (전체 콘텐츠 + 메타태그 포함)
//   • 카카오톡·라인 등 인앱 브라우저에서도 JS 없이 본문이 즉시 보임
//   • SEO도 함께 개선 (구글·네이버 크롤러가 본문을 직접 읽음)
// ─────────────────────────────────────────────────────────────────────────
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, query, orderBy } from 'firebase/firestore';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const DIST = resolve(ROOT, 'dist');
const SITE_URL = 'https://paran-math.vercel.app';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com',
  projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378',
  appId: '1:876432468378:web:0d921baad20f3522293223',
};

const escapeHtml = (s = '') => String(s)
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const escapeAttr = (s = '') => escapeHtml(s);

// 매우 단순한 마크다운→HTML 변환 (앱의 mdToHtml과 동일 규칙) — 스타일은 .blog-content CSS로 통일
const mdToHtml = (md = '') => {
  // 🆕 줄바꿈 정규화 — CRLF/CR 로 저장된 글도 문단이 정상 분리되도록 (App.jsx와 동일)
  let html = escapeHtml(String(md).replace(/\r\n?/g, '\n'));
  // 코드블록
  html = html.replace(/```([\s\S]*?)```/g, (m, c) => `<pre><code>${c.trim()}</code></pre>`);
  // 인라인 코드
  html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  // 📱 반응형 이미지 — ![alt](desktop.svg||mobile.svg) 형식 (먼저 매칭)
  html = html.replace(/!\[([^\]]*)\]\(([^()|]+)\|\|([^()|]+)\)/g, (m, alt, desktop, mobile) =>
    `<picture><source media="(max-width: 640px)" srcset="${mobile}" /><img src="${desktop}" alt="${alt}" loading="lazy" /></picture>`
  );
  // 이미지 (![alt](url)) — 인라인 스타일 제거, CSS가 처리
  html = html.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (m, alt, src) => `<img src="${src}" alt="${alt}" loading="lazy" />`);
  // 링크
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  // 강조
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/(?<!\*)\*([^*\n]+?)\*(?!\*)/g, '<em>$1</em>');
  // 블록 단위 처리
  const blocks = html.split(/\n{2,}/);
  const out = blocks.map(block => {
    const lines = block.split(/\n/);
    // 📦 글 상자 — 첫 줄 ":::tip 제목" … 마지막 줄 ":::" (tip·info·warn·notice)
    const co = lines[0].match(/^:::\s*(tip|info|warn|notice)\s*(.*)$/);
    if (co) {
      const body = lines.slice(1).filter(l => !/^:::\s*$/.test(l));
      return `<div class="blog-callout blog-callout-${co[1]}">${co[2] ? `<strong class="blog-callout-title">${co[2]}</strong>` : ''}<p>${body.join('<br/>')}</p></div>`;
    }
    // 헤딩
    const h = block.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const lv = h[1].length + 1; // # → h2, ## → h3
      const tag = `h${Math.min(6, lv)}`;
      return `<${tag}>${h[2]}</${tag}>`;
    }
    // 🆕 구분선 (App.jsx mdToHtml과 동일 규칙)
    if (/^\s*([-*_])\1{2,}\s*$/.test(block)) return '<hr/>';
    // 🆕 표 (GFM)
    if (lines.length >= 2 && /^\s*\|/.test(lines[0]) && /^\s*\|?[\s:-]*-[\s|:-]*$/.test(lines[1])) {
      const cells = (l) => l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(c => c.trim());
      const aligns = cells(lines[1]).map(c => {
        const l = c.startsWith(':'), r = c.endsWith(':');
        return l && r ? 'center' : r ? 'right' : l ? 'left' : '';
      });
      const at = (i) => (aligns[i] ? ` style="text-align:${aligns[i]}"` : '');
      const head = `<thead><tr>${cells(lines[0]).map((c, i) => `<th${at(i)}>${c}</th>`).join('')}</tr></thead>`;
      const body = lines.slice(2).filter(l => l.trim()).map(l =>
        `<tr>${cells(l).map((c, i) => `<td${at(i)}>${c}</td>`).join('')}</tr>`).join('');
      return `<div class="blog-table-wrap"><table>${head}<tbody>${body}</tbody></table></div>`;
    }
    // 인용
    if (lines.every(l => /^\s*&gt;\s*/.test(l))) {
      const inner = lines.map(l => l.replace(/^\s*&gt;\s?/, '')).join('<br/>');
      return `<blockquote><p>${inner}</p></blockquote>`;
    }
    // 목록
    if (lines.every(l => /^\s*[-*]\s+/.test(l))) {
      const items = lines.map(l => `<li>${l.replace(/^\s*[-*]\s+/, '')}</li>`).join('');
      return `<ul>${items}</ul>`;
    }
    // 이미 블록 태그면 그대로
    if (/^\s*<(h[1-6]|ul|ol|li|pre|blockquote|p|img|div)/.test(block)) return block;
    return `<p>${lines.join('<br/>')}</p>`;
  }).join('\n');
  return out;
};

// 📱 블로그 반응형 CSS (앱의 BLOG_RESPONSIVE_CSS와 동일 — 카카오톡/모바일 최적화)
const BLOG_RESPONSIVE_CSS = `
  .blog-root { min-height: 100vh; background: #f8fafc; font-family: 'Noto Sans KR', 'Malgun Gothic', sans-serif; -webkit-text-size-adjust: 100%; }
  .blog-header { position: sticky; top: 0; z-index: 10; background: #fff; border-bottom: 1px solid #e2e8f0; box-shadow: 0 1px 2px rgba(0,0,0,0.04); }
  .blog-header-inner { max-width: 760px; margin: 0 auto; padding: 14px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .blog-header-brand { display: flex; align-items: center; gap: 10px; text-decoration: none; color: #0f172a; min-width: 0; }
  .blog-header-brand img { width: 28px; height: 28px; flex-shrink: 0; }
  .blog-header-brand-name { font-weight: 900; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .blog-nav { display: flex; gap: 14px; flex-shrink: 0; }
  .blog-nav a { text-decoration: none; font-size: 13px; padding: 4px 0; }
  .blog-nav a.is-home { color: #475569; }
  .blog-nav a.is-blog { color: #0f172a; font-weight: 700; }
  .blog-main { max-width: 760px; margin: 0 auto; padding: 40px 20px 80px; }
  .blog-back-link { display: inline-block; color: #2563eb; text-decoration: none; font-size: 13px; font-weight: 600; margin-bottom: 24px; padding: 6px 0; }
  .blog-tag-row { margin-bottom: 16px; display: flex; flex-wrap: wrap; gap: 6px; }
  .blog-tag-chip { font-size: 11px; color: #2563eb; background: #eff6ff; padding: 3px 10px; border-radius: 999px; font-weight: 700; }
  .blog-title { font-size: 32px; font-weight: 900; color: #0f172a; line-height: 1.3; margin: 0 0 12px; word-break: keep-all; overflow-wrap: break-word; }
  .blog-meta { color: #94a3b8; font-size: 13px; margin: 0 0 28px; }
  .blog-cover { width: 100%; border-radius: 12px; margin-bottom: 24px; max-height: 420px; object-fit: contain; display: block; background: #f8fafc; }
  .blog-content { background: #fff; padding: 32px 28px; border-radius: 14px; border: 1px solid #e2e8f0; font-size: 16px; line-height: 1.85; color: #1e293b; word-break: keep-all; overflow-wrap: break-word; }
  .blog-content picture { display: block; margin: 16px auto; }
  .blog-content picture img { max-width: 100%; height: auto; border-radius: 12px; display: block; box-shadow: 0 2px 8px rgba(0,0,0,0.06); margin: 0 auto; }
  .blog-content > *:first-child { margin-top: 0; }
  .blog-content > *:last-child { margin-bottom: 0; }
  .blog-content img { max-width: 100%; height: auto; border-radius: 12px; display: block; margin: 16px auto; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
  .blog-content h1, .blog-content h2, .blog-content h3, .blog-content h4 { color: #0f172a; line-height: 1.4; word-break: keep-all; }
  .blog-content h2 { font-size: 24px; font-weight: 900; margin: 32px 0 14px; padding-left: 12px; border-left: 4px solid #2563eb; }
  /* 🎨 본문 소제목 — 마크다운 ##/### 는 h3/h4가 되므로 색은 여기에 준다 (App.jsx와 동일) */
  .blog-content h3 { font-size: 21px; font-weight: 900; color: #1e3a8a; margin: 40px 0 13px;
    padding-bottom: 9px; border-bottom: 2px solid #e0e7ff; position: relative; }
  .blog-content h3::after { content: ''; position: absolute; left: 0; bottom: -2px;
    width: 48px; height: 2px; background: #2563eb; }
  .blog-content h3:first-child { margin-top: 4px; }
  .blog-content h4 { font-size: 16.5px; font-weight: 800; color: #1d4ed8; margin: 28px 0 8px;
    padding-left: 11px; border-left: 3px solid #93c5fd; }
  .blog-content p { margin: 12px 0; }
  .blog-content ul, .blog-content ol { padding-left: 1.4em; margin: 12px 0; }
  .blog-content li { margin: 4px 0; line-height: 1.75; }
  .blog-content li + li { margin-top: 6px; }
  /* 🎨 인용 — 글의 핵심 메시지 자리 (App.jsx와 동일) */
  .blog-content blockquote { border: 0; border-left: 4px solid #fbbf24;
    background: linear-gradient(90deg, #fffbeb, #fffdf7); padding: 15px 20px; margin: 24px 0;
    color: #78350f; font-size: 16.5px; line-height: 1.75; border-radius: 0 10px 10px 0; }
  .blog-content blockquote strong { color: #92400e; }
  .blog-content blockquote p { margin: 4px 0; }

  /* 📦 글 상자 (:::tip / info / warn / notice) */
  .blog-callout { border-radius: 12px; padding: 14px 16px; margin: 20px 0; border: 1px solid; font-size: 15.5px; line-height: 1.75; }
  .blog-callout p { margin: 0; }
  .blog-callout-title { display: block; font-weight: 900; margin-bottom: 4px; }
  .blog-callout-tip { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; }
  .blog-callout-info { background: #eff6ff; border-color: #bfdbfe; color: #1e3a8a; }
  .blog-callout-warn { background: #fff7ed; border-color: #fed7aa; color: #9a3412; }
  .blog-callout-notice { background: #0f1f3d; border-color: #0f1f3d; color: #e6d4a8; }
  .blog-callout-notice .blog-callout-title { color: #fff; }
  /* 🎨 디자인 폼 — 글마다 고르는 본문 모양 (bd-default 는 기본 스타일 그대로) */
  .blog-content.bd-notice { border-top: 6px solid #0f1f3d; border-radius: 4px 4px 14px 14px; }
  .blog-content.bd-notice h3 { color: #0f1f3d; border-bottom: 2px solid #0f1f3d; }
  .blog-content.bd-notice h3::after { display: none; }
  .blog-content.bd-notice table th { background: #0f1f3d; color: #fff; }
  .blog-content.bd-magazine { font-family: 'Noto Serif KR', serif; line-height: 2.05; font-size: 16.5px; border: 0; padding: 36px 30px; }
  .blog-content.bd-magazine > p:first-of-type::first-letter { float: left; font-size: 3.1em; line-height: 0.95; font-weight: 900; padding: 4px 8px 0 0; color: #a88a4a; }
  .blog-content.bd-magazine h3 { font-family: 'Noto Serif KR', serif; color: #0f1f3d; border-bottom: 0; text-align: center; margin: 48px 0 16px; }
  .blog-content.bd-magazine h3::after { left: 50%; transform: translateX(-50%); width: 36px; background: #c6a969; }
  .blog-content.bd-magazine blockquote { border-left: 0; border-top: 2px solid #c6a969; border-bottom: 2px solid #c6a969; background: none; text-align: center; font-size: 18px; color: #0f1f3d; }
  .blog-content.bd-letter { background: #fffaf0; border-color: #ecdcb8; font-family: 'Noto Serif KR', serif; line-height: 2.1; color: #4a3b22; padding: 38px 32px; }
  .blog-content.bd-letter h3 { color: #6b4e1e; border-bottom: 1px dashed #d9c49a; }
  .blog-content.bd-letter h3::after { display: none; }
  .blog-content.bd-letter > p:last-child { text-align: right; }
  .blog-content.bd-card { background: transparent; border: 0; padding: 0; }
  .blog-content.bd-card > * { border-radius: 14px; padding: 16px 18px; margin: 0 0 10px; }
  .blog-content.bd-card > *:not(.blog-callout) { background: #fff; border: 1px solid #e2e8f0; }
  .blog-content.bd-card > h3 { margin: 26px 0 0; border-radius: 14px 14px 0 0; border-bottom: 0; background: #0f1f3d; color: #fff; padding: 12px 18px; font-size: 18px; }
  .blog-content.bd-card > h3::after { display: none; }
  .blog-content.bd-card > h3 + * { border-radius: 0 0 14px 14px; border-top: 0; }
  .blog-content.bd-card > hr { display: none; }
  .blog-content.bd-card > .blog-table-wrap { padding: 8px; }
  .blog-content pre { background: #0f172a; color: #f8fafc; padding: 14px 16px; border-radius: 10px; overflow-x: auto; margin: 16px 0; font-size: 13px; -webkit-overflow-scrolling: touch; }
  .blog-content code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 0.92em; font-family: 'D2Coding', Consolas, Monaco, monospace; }
  .blog-content pre code { background: transparent; padding: 0; color: inherit; font-size: 13px; }
  .blog-content a { color: #2563eb; text-decoration: underline; word-break: break-all; }
  /* 🎨 강조·목록 (App.jsx와 동일) */
  .blog-content strong { font-weight: 700; color: #1d4ed8; }
  .blog-content em { font-style: normal; color: #475569; background: #f1f5f9;
    padding: 1px 6px; border-radius: 4px; font-size: 0.96em; }
  .blog-content ul { list-style: none; padding-left: 2px; }
  .blog-content ul > li { position: relative; padding-left: 19px; }
  .blog-content ul > li::before { content: ''; position: absolute; left: 3px; top: 0.6em;
    width: 6px; height: 6px; border-radius: 50%; background: #60a5fa; }
  /* 📊 표 — 가로 스크롤 래퍼 + 세련된 카드형 스타일 */
  .blog-table-wrap { margin: 22px 0; overflow-x: auto; -webkit-overflow-scrolling: touch; border: 1px solid #e2e8f0; border-radius: 12px; box-shadow: 0 1px 3px rgba(15,23,42,0.05); background: #fff; }
  .blog-content table { border-collapse: collapse; width: 100%; margin: 0; font-size: 15px; min-width: 460px; }
  .blog-content thead th { background: linear-gradient(180deg, #1e3a8a, #1d4ed8); color: #fff; font-weight: 700; font-size: 13.5px; letter-spacing: -0.2px; padding: 12px 14px; text-align: center; border: 0; white-space: nowrap; }
  .blog-content thead th:first-child { border-top-left-radius: 11px; }
  .blog-content thead th:last-child { border-top-right-radius: 11px; }
  .blog-content tbody td { border: 0; border-top: 1px solid #eef2f7; padding: 11px 14px; text-align: center; vertical-align: middle; color: #334155; }
  .blog-content tbody td:first-child { text-align: left; font-weight: 600; color: #0f172a; white-space: nowrap; }
  .blog-content tbody tr:nth-child(even) { background: #f8fafc; }
  .blog-content tbody tr:hover { background: #eff6ff; }
  /* 표 안의 굵은 글씨 = 강조 수치 (글쓴이가 **로 표시한 곳만) */
  .blog-content table strong { color: #1d4ed8; font-weight: 800; }
  .blog-content tbody td:first-child strong { color: #b45309; }
  /* 구분선 — 옅은 그러데이션 */
  .blog-content hr { border: 0; height: 1px; background: linear-gradient(90deg, transparent, #cbd5e1 25%, #cbd5e1 75%, transparent); margin: 36px 0; }
  /* 첫 문단 리드 — 도입부를 크고 부드럽게 */
  .blog-content > p:first-of-type { font-size: 17.5px; line-height: 1.8; color: #334155; }
  .blog-content h2 + p, .blog-content h3 + p { margin-top: 10px; }
  @media (max-width: 640px) {
    .blog-content table { font-size: 14px; min-width: 420px; }
    .blog-content thead th { padding: 10px 10px; font-size: 12.5px; }
    .blog-content tbody td { padding: 9px 10px; }
  }
  .blog-footer-card { margin-top: 40px; padding: 20px; background: #eff6ff; border-radius: 12px; border: 1px solid #bfdbfe; }
  .blog-footer-card-title { font-size: 13px; color: #1e40af; margin: 0 0 4px; font-weight: 700; }
  .blog-footer-card-body { font-size: 13px; color: #475569; margin: 0; }
  @media (max-width: 640px) {
    .blog-header-inner { padding: 11px 14px; gap: 8px; }
    .blog-header-brand img { width: 24px; height: 24px; }
    .blog-header-brand-name { font-size: 13.5px; }
    .blog-nav { gap: 10px; }
    .blog-nav a { font-size: 12.5px; }
    .blog-main { padding: 22px 14px 60px; }
    .blog-back-link { font-size: 12.5px; margin-bottom: 18px; }
    .blog-tag-chip { font-size: 10.5px; padding: 2px 8px; }
    .blog-title { font-size: 22px; line-height: 1.35; margin-bottom: 8px; }
    .blog-meta { font-size: 12px; margin-bottom: 20px; }
    .blog-cover { max-height: none; margin-bottom: 16px; border-radius: 10px; }
    .blog-content picture img { max-width: 100%; border-radius: 10px; }
    .blog-content { padding: 20px 16px; font-size: 15px; line-height: 1.75; border-radius: 12px; }
    .blog-content h2 { font-size: 19px; margin: 24px 0 10px; padding-left: 10px; border-left-width: 3px; }
    .blog-content h3 { font-size: 18px; margin: 30px 0 10px; padding-bottom: 7px; }
    .blog-content h3::after { width: 40px; }
    .blog-content h4 { font-size: 15.5px; margin: 22px 0 7px; padding-left: 9px; }
    .blog-content ol { padding-left: 1.2em; }
    .blog-content ul > li { padding-left: 17px; }
    .blog-content blockquote { padding: 13px 15px; margin: 20px 0; font-size: 15.5px; }
    .blog-content pre { font-size: 12.5px; padding: 12px; border-radius: 8px; }
    .blog-content blockquote { padding: 10px 12px; margin: 14px 0; }
    .blog-footer-card { padding: 16px; margin-top: 32px; }
  }
  @media (min-width: 641px) and (max-width: 900px) {
    .blog-main { padding: 32px 18px 70px; }
    .blog-content { padding: 28px 22px; }
  }
  @supports (padding: env(safe-area-inset-bottom)) {
    .blog-main { padding-bottom: max(60px, calc(60px + env(safe-area-inset-bottom))); }
  }
`;

const summarize = (txt = '', max = 155) => {
  const plain = String(txt).replace(/[#*_>`\[\]!]/g, '').replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
  return plain.length > max ? plain.slice(0, max - 1) + '…' : plain;
};

const formatKoDate = (iso) => {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`;
  } catch (e) { return ''; }
};

// React가 마운트되면 프리렌더 본문을 숨기는 스크립트 (글 페이지·목록 페이지 공용)
const CLEANUP_SCRIPT = `
    <script>
      (function() {
        var checkRoot = function() {
          var root = document.getElementById('root');
          var pre = document.getElementById('prerendered-blog');
          if (root && root.childNodes.length > 0 && pre) {
            pre.style.display = 'none';
          } else {
            setTimeout(checkRoot, 200);
          }
        };
        setTimeout(checkRoot, 1000);
      })();
    </script>
  `;

const renderPostHtml = (post, indexTemplate) => {
  const url = `${SITE_URL}/blog/${encodeURIComponent(post.slug)}`;
  const title = `${post.title} | 파란수학학원 몰입관 블로그`;
  const description = post.summary || summarize(post.content, 155);
  // 🔗 링크 미리보기(카카오톡·문자 등)는 SVG 와 상대 경로를 못 읽는다 → 절대 주소 + PNG 사본(/blog/og/{이름}.png) 사용
  //    PNG 사본 만들기: scripts/make-og-png.ps1
  let image = post.coverImage || '/logo.png';
  const svgCover = /^\/blog\/([^/]+)\.svg$/.exec(image);
  if (svgCover && existsSync(resolve(process.cwd(), 'public', 'blog', 'og', `${svgCover[1]}.png`))) image = `/blog/og/${svgCover[1]}.png`;
  if (image.startsWith('/')) image = SITE_URL + image;
  const tags = (post.tags || []).join(', ');

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    image,
    datePublished: post.publishedAt || post.createdAt,
    dateModified: post.updatedAt || post.publishedAt || post.createdAt,
    author: { '@type': 'Organization', name: post.author || '파란수학학원 몰입관' },
    publisher: {
      '@type': 'Organization',
      name: '파란수학학원 몰입관',
      logo: { '@type': 'ImageObject', url: `${SITE_URL}/logo.png` },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    inLanguage: 'ko-KR',
    keywords: tags,
  };

  // 본문 HTML
  const bodyHtml = mdToHtml(post.content || '');

  // <head> 메타태그 (기존 메타를 교체)
  // 🆕 비공개(draft) 글 — 링크를 아는 사람만 보는 안내문 등. 페이지는 만들되 검색엔진에서는 제외한다.
  const noindex = post.status === 'draft'
    ? '\n    <meta name="robots" content="noindex, nofollow" />' : '';
  const headInjection = `
    <title>${escapeHtml(title)}</title>${noindex}
    <meta name="description" content="${escapeAttr(description)}" />
    <meta name="keywords" content="${escapeAttr(tags || '파란수학학원, 수학 학습법')}" />
    <link rel="canonical" href="${escapeAttr(url)}" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="파란수학학원 몰입관" />
    <meta property="og:title" content="${escapeAttr(post.title)}" />
    <meta property="og:description" content="${escapeAttr(description)}" />
    <meta property="og:image" content="${escapeAttr(image)}" />
    <meta property="og:url" content="${escapeAttr(url)}" />
    <meta property="og:locale" content="ko_KR" />
    <meta property="article:published_time" content="${escapeAttr(post.publishedAt || post.createdAt || '')}" />
    <meta property="article:modified_time" content="${escapeAttr(post.updatedAt || post.publishedAt || '')}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeAttr(post.title)}" />
    <meta name="twitter:description" content="${escapeAttr(description)}" />
    <meta name="twitter:image" content="${escapeAttr(image)}" />
    <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
  `;

  // <body> 안에 정적 본문 추가 (React가 hydrate되기 전까지 KakaoTalk/Line에서 즉시 보이도록)
  const tagBadges = (post.tags || []).map(t =>
    `<span class="blog-tag-chip">#${escapeHtml(t)}</span>`
  ).join('');

  // 📱 표지 이미지 — 모바일 버전이 /blog/mobile/{filename}-m.svg 로 있으면 자동 사용
  let coverImg = '';
  if (post.coverImage) {
    const desktop = post.coverImage;
    // /blog/foo.svg → /blog/mobile/foo-m.svg
    const mobile = desktop.replace(/^\/blog\/([^/]+)\.svg$/, '/blog/mobile/$1-m.svg');
    if (mobile !== desktop && /\.svg$/.test(desktop)) {
      coverImg = `<picture><source media="(max-width: 640px)" srcset="${escapeAttr(mobile)}" /><img src="${escapeAttr(desktop)}" alt="${escapeAttr(post.title)}" class="blog-cover" loading="eager" /></picture>`;
    } else {
      coverImg = `<img src="${escapeAttr(desktop)}" alt="${escapeAttr(post.title)}" class="blog-cover" loading="eager" />`;
    }
  }

  const staticArticle = `
    <style>${BLOG_RESPONSIVE_CSS}</style>
    <div id="prerendered-blog" class="blog-root">
      <header class="blog-header">
        <div class="blog-header-inner">
          <a href="/" class="blog-header-brand">
            <img src="/logo-icon.png" alt="" />
            <span class="blog-header-brand-name">파란수학학원 몰입관</span>
          </a>
          <nav class="blog-nav">
            <a href="/" class="is-home">홈</a>
            <a href="/blog" class="is-blog">블로그</a>
          </nav>
        </div>
      </header>
      <main class="blog-main">
        <article>
          <a href="/blog" class="blog-back-link">← 블로그 목록</a>
          <div class="blog-tag-row">${tagBadges}</div>
          <h1 class="blog-title">${escapeHtml(post.title)}</h1>
          <p class="blog-meta">
            ${escapeHtml(post.author || '파란수학학원 몰입관')} · <time datetime="${escapeAttr(post.publishedAt || '')}">${escapeHtml(formatKoDate(post.publishedAt || post.updatedAt))}</time>
          </p>
          ${coverImg}
          <div class="blog-content bd-${escapeAttr(post.design || 'default')}">
            ${bodyHtml}
          </div>
          <div class="blog-footer-card">
            <p class="blog-footer-card-title">📚 파란수학학원 몰입관</p>
            <p class="blog-footer-card-body">학원 시스템에 접속하시려면 <a href="/" style="color:#2563eb;font-weight:600;">여기를 누르세요</a>.</p>
          </div>
        </article>
      </main>
      <footer style="text-align:center;padding:32px 20px;color:#94a3b8;font-size:12px;">
        © 파란수학학원 몰입관 · <a href="/" style="color:#2563eb;">홈으로</a>
      </footer>
    </div>
  `;

  // index.html을 복제하여 메타태그 교체 + 본문 주입
  let html = indexTemplate;

  // <title>...</title> 교체
  html = html.replace(/<title>[\s\S]*?<\/title>/, ''); // 기존 제거
  // description, keywords, canonical, og:*, twitter:*, json-ld 다 교체할 거라서 한 번에 처리하지 않고 head 끝에 새로 주입 후 기존 SEO 태그는 그대로 남겨두되, 새 것이 우선됨 (마지막 정의가 적용)
  // 더 깔끔하게: SEO 관련 기존 태그 제거
  html = html.replace(/<meta name="description"[^>]*>/, '');
  html = html.replace(/<meta name="keywords"[^>]*>/, '');
  html = html.replace(/<link rel="canonical"[^>]*>/, '');
  html = html.replace(/<meta property="og:[^"]*"[^>]*>/g, '');
  html = html.replace(/<meta name="twitter:[^"]*"[^>]*>/g, '');
  // <script type="application/ld+json">...EducationalOrganization...</script> 는 그대로 두고 BlogPosting 추가

  // </head> 직전에 새 메타태그 삽입
  html = html.replace('</head>', `${headInjection}\n  </head>`);

  // <div id="root"></div> 직후에 정적 본문 삽입 (root 안에 넣으면 React가 hydrate 시 덮어씀)
  // root 다음 형제로 prerender 본문을 두고, React가 마운트되면 prerender 본문을 제거
  html = html.replace('<div id="root"></div>', `<div id="root"></div>\n${staticArticle}`);

  html = html.replace('</body>', `${CLEANUP_SCRIPT}\n</body>`);

  return html;
};

const main = async () => {
  console.log('📝 블로그 글 프리렌더 시작…');

  if (!existsSync(DIST)) {
    console.error('❌ dist/ 폴더가 없습니다. 먼저 npm run build를 실행하세요.');
    process.exit(1);
  }

  const indexPath = resolve(DIST, 'index.html');
  const indexTemplate = await readFile(indexPath, 'utf-8');

  // Firebase 초기화 (클라이언트 SDK) — 익명 읽기 가능
  const app = initializeApp(FIREBASE_CONFIG);
  const db = getFirestore(app);

  // 발행된 블로그 글 가져오기
  let posts = [];
  try {
    const snap = await getDocs(query(collection(db, 'academies', 'default', 'blog'), orderBy('publishedAt', 'desc')));
    // 🆕 비공개(draft) 글도 페이지는 만든다 — 링크로 공유하는 안내문이 404가 나지 않도록.
    //    블로그 목록에는 앱이 걸러서 표시하지 않고, 위에서 noindex를 붙여 검색엔진에도 노출되지 않는다.
    snap.forEach(d => {
      const data = d.data();
      posts.push({ ...data, slug: data.slug || d.id });
    });
  } catch (e) {
    console.error('⚠️  Firestore 로드 실패 — 프리렌더를 건너뜁니다:', e.message);
    return; // 빌드를 실패시키지 않음
  }

  console.log(`📚 발행된 글 ${posts.length}개 발견`);

  let success = 0;
  for (const post of posts) {
    if (!post.slug || !post.title) {
      console.log(`  ⚠️  슬러그/제목 없음 — 건너뜀`);
      continue;
    }
    const dir = resolve(DIST, 'blog', post.slug);
    await mkdir(dir, { recursive: true });
    const html = renderPostHtml(post, indexTemplate);
    await writeFile(resolve(dir, 'index.html'), html, 'utf-8');
    console.log(`  ✅ /blog/${post.slug}/index.html  (${post.title.slice(0, 36)})${post.status === 'draft' ? ' 🔒비공개' : ''}`);
    success++;
  }

  // 🆕 블로그 목록 페이지(/blog) — dist/blog 는 글 폴더·이미지가 든 실제 디렉터리라
  //    index.html이 없으면 Vercel이 404를 낸다(리라이트가 적용되기 전에 파일시스템에서 막힘).
  //    목록 카드까지 정적으로 넣어 검색엔진이 글을 발견할 수 있게 한다.
  try {
    const listed = posts.filter(p => p.status !== 'draft'); // 비공개 글은 목록에서 제외
    const cards = listed.map(p => {
      const tagBadges = (p.tags || []).slice(0, 3)
        .map(t => `<span class="blog-tag-chip">#${escapeHtml(t)}</span>`).join('');
      const summary = p.summary || summarize(p.content, 120);
      return `
        <article class="blog-list-card">
          <a href="/blog/${encodeURIComponent(p.slug)}" class="blog-list-card-link">
            <div class="blog-list-card-tags">${tagBadges}
              <span class="blog-list-card-date">${escapeHtml(formatKoDate(p.publishedAt || p.updatedAt))}</span>
            </div>
            <h2 class="blog-list-card-h2">${escapeHtml(p.title)}</h2>
            <p class="blog-list-card-summary">${escapeHtml(summary)}</p>
          </a>
        </article>`;
    }).join('');

    const listBody = `
    <style>${BLOG_RESPONSIVE_CSS}</style>
    <div id="prerendered-blog" class="blog-root">
      <header class="blog-header">
        <div class="blog-header-inner">
          <a href="/" class="blog-header-brand">
            <img src="/logo-icon.png" alt="" />
            <span class="blog-header-brand-name">파란수학학원 몰입관</span>
          </a>
          <nav class="blog-nav"><a href="/" class="is-home">홈</a><a href="/blog" class="is-blog">블로그</a></nav>
        </div>
      </header>
      <main class="blog-list-main">
        <div class="blog-list-hero">
          <p class="blog-list-eyebrow">PARAN MATH BLOG</p>
          <h1 class="blog-list-title">교육 블로그</h1>
          <p class="blog-list-subtitle">일산 중등 수학, 학부모님께 도움이 되는 이야기를 정리합니다.</p>
        </div>
        <div class="blog-list-grid">${cards}</div>
      </main>
      <footer style="text-align:center;padding:32px 20px;color:#94a3b8;font-size:12px;">
        © 파란수학학원 몰입관 · <a href="/" style="color:#2563eb;">홈으로</a>
      </footer>
    </div>`;

    const listUrl = 'https://paran-math.vercel.app/blog';
    const listHead = `
    <title>교육 블로그 | 파란수학학원 몰입관 — 학부모를 위한 교육 정보</title>
    <meta name="description" content="일산 중등 수학 학습법, 학부모를 위한 교육 정보를 파란수학학원 몰입관이 정리합니다." />
    <link rel="canonical" href="${listUrl}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="파란수학학원 몰입관" />
    <meta property="og:title" content="교육 블로그 | 파란수학학원 몰입관" />
    <meta property="og:url" content="${listUrl}" />
    <meta property="og:locale" content="ko_KR" />`;

    let listHtml = indexTemplate;
    listHtml = listHtml.replace(/<title>[\s\S]*?<\/title>/, '');
    listHtml = listHtml.replace(/<meta name="description"[^>]*>/, '');
    listHtml = listHtml.replace(/<link rel="canonical"[^>]*>/, '');
    listHtml = listHtml.replace(/<meta property="og:[^"]*"[^>]*>/g, '');
    listHtml = listHtml.replace('</head>', `${listHead}\n  </head>`);
    listHtml = listHtml.replace('<div id="root"></div>', `<div id="root"></div>\n${listBody}`);
    listHtml = listHtml.replace('</body>', `${CLEANUP_SCRIPT}\n</body>`);

    await mkdir(resolve(DIST, 'blog'), { recursive: true });
    await writeFile(resolve(DIST, 'blog', 'index.html'), listHtml, 'utf-8');
    console.log(`  ✅ /blog/index.html  (목록 — 공개 글 ${listed.length}개)`);
  } catch (e) {
    console.error('  ⚠️ 블로그 목록 페이지 생성 실패:', e.message);
  }

  console.log(`✨ 프리렌더 완료: ${success}/${posts.length}개`);
};

main().catch(err => {
  console.error('❌ 프리렌더 오류:', err);
  // 빌드를 실패시키지 않음 (SPA는 여전히 동작함)
  process.exit(0);
});
