// GET /api/r/{token} (vercel.json 이 /api/report?token= 으로 넘겨 준다) — 📄 수업 정밀 보고서 (학부모 공개 링크, 서버에서 완성된 HTML로 응답)
//   왜 서버에서 그리나: 몰입관 웹앱을 한 번이라도 연 기기는 서비스워커가 '예전 앱 화면'을 캐시해 두고 있어,
//   /r/… 같은 새 주소를 열면 예전 화면(랜딩 페이지)이 먼저 떴다. /api/ 주소는 서비스워커가 건드리지 않으므로
//   언제나 이 함수가 직접 응답한다. 앱(자바스크립트)을 내려받지 않아 카카오톡 안에서도 바로 열린다.
//   · 주소의 token(무작위 24자)을 아는 사람만 볼 수 있다. 사본이라 다른 학생·원본 기록에는 닿지 않는다.
import { admin } from './_lib/admin.js';

const C = { navy: '#0f1f3d', gold: '#c6a969', ink: '#1b2740', mute: '#6b7590', line: '#e3e8f0', soft: '#f4f6fa', good: '#2b8765', warn: '#b97d12', bad: '#c0443c' };
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const tone = (t) => (t === 'good' ? C.good : t === 'warn' ? C.warn : t === 'bad' ? C.bad : C.ink);

const asCounts = (list) => (list || []).map((t) => { const m = String(t).match(/\d{1,2}:\d{2}/g); return m ? `${String(t).replace(/\s*\d{1,2}:\d{2}(\s*·\s*\d{1,2}:\d{2})*\s*$/, '')} ${m.length}회` : String(t); });
const section = (title, inner) => `<section class="sec"><h2><i></i>${esc(title)}</h2>${inner}</section>`;
const rows = (list) => `<dl>${(list || []).map(([k, v, t]) => `<dt>${esc(k)}</dt><dd style="color:${tone(t)}">${esc(v)}</dd>`).join('')}</dl>`;

function page(body, { status = 200, og = null, title = '수업 안내 | 파란수학학원 몰입관' } = {}) {
  return { status, html: `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<title>${esc(title)}</title>
<meta property="og:type" content="article">
<meta property="og:site_name" content="파란수학학원 몰입관">
<meta property="og:title" content="${esc(og?.title || '파란수학학원 몰입관 — 오늘의 수업 안내')}">
<meta property="og:description" content="${esc(og?.description || '선생님이 수업 시간에 직접 기록한 정밀 보고서입니다.')}">
<meta property="og:image" content="${esc(og?.image || 'https://paran-math.vercel.app/logo.png')}">
${og?.image ? '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">' : ''}
<link rel="icon" href="/favicon.ico">
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;800&family=Noto+Serif+KR:wght@800&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;background:${C.soft};color:${C.ink};font-family:'Noto Sans KR','Malgun Gothic','Apple SD Gothic Neo',sans-serif;-webkit-text-size-adjust:100%}
header{background:linear-gradient(135deg,#182b52,${C.navy});color:#fff;padding:26px 20px 30px}
.wrap{max-width:680px;margin:0 auto}.brand{display:flex;align-items:center;gap:10px;margin-bottom:18px;line-height:1.25}
.brand img{width:34px;height:34px;filter:brightness(1.5) saturate(1.2)}.brand b{font-size:14px}.brand b span{color:${C.gold}}.brand small{display:block;font-size:11px;color:#e6d4a8;letter-spacing:.2em}
h1{margin:0;font-size:34px;font-weight:800;font-family:'Noto Serif KR',serif}h1 span{font-size:16px;color:${C.gold};font-family:'Noto Sans KR',sans-serif;font-weight:600}
.sub{margin:6px 0 0;color:#b7c3da;font-size:14px}main{padding:16px 14px 40px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:14px}
.tile{background:#fff;border:1px solid ${C.line};border-radius:14px;padding:14px 14px 12px}.tile .l{font-size:12px;color:${C.mute};margin-bottom:6px}.tile .v{font-size:21px;font-weight:800;line-height:1.2;word-break:keep-all}.tile .s{font-size:12px;color:${C.mute};margin-top:4px}
.words{background:#faf6ec;border-left:4px solid ${C.gold};border-radius:14px;padding:16px 18px;margin-bottom:14px}.words h2{margin:0 0 8px;font-size:14px;font-weight:800;color:#8a6f3a}
.words p{margin:5px 0;font-size:15.5px;line-height:1.6;word-break:keep-all}.words p i{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:9px;vertical-align:middle}.words .c{margin-top:8px;line-height:1.7;white-space:pre-wrap}
.sec{background:#fff;border:1px solid ${C.line};border-radius:16px;padding:18px 18px 16px;margin-bottom:14px}
.sec h2{margin:0 0 12px;font-size:15px;font-weight:800;color:${C.navy};display:flex;align-items:center;gap:8px}.sec h2 i{width:4px;height:16px;background:${C.gold};border-radius:2px;display:inline-block}
dl{margin:0;display:grid;grid-template-columns:minmax(84px,auto) 1fr;gap:0 14px;font-size:14.5px}dt,dd{padding:9px 0;border-top:1px solid ${C.line};margin:0}dt{color:${C.mute}}dd{font-weight:700;word-break:keep-all}dt:first-of-type,dt:first-of-type+dd{border-top:0}
.sec p.t{margin:0 0 9px;font-size:14.5px;line-height:1.75;word-break:keep-all}.sec p.t:last-child{margin-bottom:0}.score .m{line-height:1.6}
dl.ex dt{font-weight:800}dl.ex dd{font-weight:400;line-height:1.7}
dl.qa{grid-template-columns:1fr auto}dl.qa dt{color:${C.ink};word-break:keep-all}dl.qa dd{text-align:right;white-space:nowrap}
.score{padding:10px 0;border-top:1px solid ${C.line}}.score:first-of-type{border-top:0}.score .top{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap}
.score .top b{font-size:15px}.score .top b small{font-weight:500;color:${C.mute};font-size:12.5px}.score .n{font-size:19px;font-weight:800}.score .n small{font-size:12.5px;color:${C.mute};font-weight:500}
.bar{height:8px;background:${C.soft};border-radius:99px;margin-top:8px;overflow:hidden}.bar i{display:block;height:100%;border-radius:99px}
.score .m{font-size:12.5px;color:${C.mute};margin-top:6px}.score .nx{font-size:13.5px;color:${C.navy};margin-top:6px;font-weight:700}
.next p{margin:4px 0;font-size:15px;font-weight:700;word-break:keep-all}.mk{margin:10px 0 0;padding:10px 12px;background:#fff7e6;color:${C.warn};border-radius:10px;font-weight:700;font-size:14px}
.times{margin:0;font-size:13.5px;color:${C.mute};line-height:1.9}.absent{background:#fdecec;color:${C.bad};border-radius:14px;padding:18px;font-weight:800;margin-bottom:14px}
footer{text-align:center;color:${C.mute};font-size:12.5px;line-height:1.9;padding:14px 8px 0}footer p{margin:0}footer a{color:${C.navy};font-weight:700}
.err{max-width:480px;margin:0 auto;padding:90px 24px;text-align:center}.err p{font-weight:700;margin:12px 0 18px;word-break:keep-all}
</style></head><body>${body}</body></html>` };
}

const errorPage = (msg, status) => page(`<div class="err"><div style="font-size:44px">📄</div><p>${esc(msg)}</p><a href="https://paran-math.vercel.app/" style="color:${C.navy};font-weight:700">파란수학학원 몰입관 홈으로 →</a></div>`, { status });

function render(d, og) {
  const sc = (s) => { const col = s.score >= 80 ? C.good : s.score >= 60 ? C.warn : C.bad; return `<div class="score"><div class="top"><b>${esc(s.label)}${s.difficulty ? `<small> · 난이도 ${esc(s.difficulty)}</small>` : ''}</b>
    <span class="n" style="color:${col}">${esc(s.score)}점<small> ${s.scoreOnly ? esc(s.stageText || '100점 만점') : `${esc(s.correct)}/${esc(s.total)}문항`}</small></span></div>
    <div class="bar"><i style="width:${Math.max(0, Math.min(100, Number(s.score) || 0))}%;background:${col}"></i></div>
    <div class="m">${[s.date && `응시 ${esc(s.date)}`, s.sourceDate && `원시험 ${esc(s.sourceDate)}`, s.result === 'pass' ? '통과 ✓' : s.result === 'retry' ? '재시험' : ''].filter(Boolean).join(' · ')}</div>
    ${s.scope ? `<div class="nx">📝 시험 범위: ${esc(s.scope)}</div>` : ''}
    ${s.nextScope ? `<div class="nx">📌 다음 시험 범위: ${esc(s.nextScope)}</div>` : ''}</div>`; };
  const words = (d.words?.chips?.length || d.words?.comment) ? `<section class="words"><h2>선생님의 한마디</h2>
    ${(d.words.chips || []).map((c) => `<p><i style="background:${c.sign === '+' ? C.good : c.sign === '-' ? C.warn : C.navy}"></i>${esc(c.label)}</p>`).join('')}
    ${d.words.comment ? `<p class="c">${esc(d.words.comment)}</p>` : ''}</section>` : '';
  return page(`<header><div class="wrap">
    <div class="brand"><img src="/logo-icon.png?v=3" alt=""><div><b>파란수학학원 <span>몰입관</span></b><small>수업 정밀 보고서</small></div></div>
    <h1>${esc(d.studentName)} <span>학생</span></h1><p class="sub">${esc(d.dateLabel)}${d.classLabel ? ` · ${esc(d.classLabel)}` : ''}</p></div></header>
  <main class="wrap">
    ${d.absent ? '<div class="absent">오늘은 결석했습니다</div>' : `<div class="tiles">${(d.tiles || []).map((t) => `<div class="tile"><div class="l">${esc(t.label)}</div><div class="v" style="color:${tone(t.tone)}">${esc(t.value)}</div>${t.sub ? `<div class="s">${esc(t.sub)}</div>` : ''}</div>`).join('')}</div>`}
    ${words}
    ${d.arrival?.length ? section('입실 체크 — 숙제와 준비', rows(d.arrival)) : ''}
    ${d.live?.length ? section('수업 중 — 몰입과 참여', rows(d.live)) : ''}
    ${d.scores?.length ? section('테스트', d.scores.map(sc).join('')) : ''}
    ${d.wrap?.length ? section('마무리', rows(d.wrap)) : ''}
    ${d.times?.length ? section('횟수 기록', `<p class="times">${asCounts(d.times).map(esc).join('  /  ')}</p>`) : ''}
    ${(d.next?.length || d.makeup) ? section('다음 준비', `<div class="next">${(d.next || []).map((t) => `<p>${esc(t)}</p>`).join('')}${d.makeup ? `<p class="mk">⏳ ${esc(d.makeup)}</p>` : ''}</div>`) : ''}
    ${d.cumulative?.length ? section('누적 기록 (10월 1일 이후)', rows(d.cumulative)) : ''}
    <footer><p>이 보고서는 ${d.teacherName ? `${esc(d.teacherName)} 선생님이 ` : ''}수업 시간에 직접 기록한 내용입니다.</p>
      <p>최근 수업의 흐름과 몰입의 탑은 <a href="https://paran-math.vercel.app/">학부모 페이지</a>에서 보실 수 있습니다.</p>
      <p style="margin-top:8px;color:#9aa3b8">© 파란수학학원 몰입관${d.expiresAt ? ` · ${esc(String(d.expiresAt).slice(0, 10))}까지 열람 가능` : ''}</p></footer>
  </main>`, { og });
}

// 🧭 진단 결과(수학 불안 측정·학습 유형 진단) — 몰입관 웹앱 진단/분석 도구에서 보낸 사본 (kind: 'diagnosis')
function renderDiagnosis(d, og) {
  const bar = (b) => { const col = b.tone ? tone(b.tone) : C.navy; const pct = Math.max(0, Math.min(100, Number(b.pct) || 0)); return `<div class="score"><div class="top"><b>${esc(b.label)}</b><span class="n" style="color:${col}">${pct}%</span></div>
    <div class="bar"><i style="width:${pct}%;background:${col}"></i></div>${b.sub ? `<div class="m">${esc(b.sub)}</div>` : ''}</div>`; };
  const extra = (list) => (list || []).map((s) => section(s.title || '', `${s.rows?.length ? `<dl class="ex">${s.rows.map(([k, v, t]) => `<dt style="color:${t ? tone(t) : C.navy}">${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}${(s.paragraphs || []).map((p, i) => `<p class="t"${s.rows?.length && i === 0 ? ' style="margin-top:12px"' : ''}>${esc(p)}</p>`).join('')}`)).join('');
  return page(`<header><div class="wrap">
    <div class="brand"><img src="/logo-icon.png?v=3" alt=""><div><b>파란수학학원 <span>몰입관</span></b><small>진단 결과 안내</small></div></div>
    <h1>${esc(d.studentName)} <span>학생</span></h1><p class="sub">${esc(d.title || '진단 결과')}${d.dateLabel ? ` · ${esc(d.dateLabel)}` : ''}</p></div></header>
  <main class="wrap">
    <div class="tiles">${(d.tiles || []).map((t) => `<div class="tile"><div class="l">${esc(t.label)}</div><div class="v" style="color:${tone(t.tone)}">${esc(t.value)}</div>${t.sub ? `<div class="s">${esc(t.sub)}</div>` : ''}</div>`).join('')}</div>
    ${extra(d.before)}
    ${d.bars?.length ? section(d.barsTitle || '영역별 결과', d.bars.map(bar).join('')) : ''}
    ${d.tips?.length ? `<section class="words"><h2>${esc(d.tipsTitle || '도움말')}</h2>${d.tips.map((t) => `<p><i style="background:${C.gold}"></i>${esc(t)}</p>`).join('')}</section>` : ''}
    ${extra(d.after)}
    ${d.answers?.length ? section('문항별 응답', `${d.answersNote ? `<p class="times" style="margin-bottom:6px">${esc(d.answersNote)}</p>` : ''}<dl class="qa">${d.answers.map((a) => `<dt>${esc(a.n)}. ${esc(a.text)}</dt><dd>${esc(a.value)}점</dd>`).join('')}</dl>`) : ''}
    <footer><p>이 결과는 학생이 직접 응답한 내용을 바탕으로 한 학습 지도 참고 자료입니다.</p>
      <p>궁금하신 점은 학원으로 문의해 주세요. <a href="https://paran-math.vercel.app/">파란수학학원 몰입관</a></p>
      <p style="margin-top:8px;color:#9aa3b8">© 파란수학학원 몰입관${d.expiresAt ? ` · ${esc(String(d.expiresAt).slice(0, 10))}까지 열람 가능` : ''}</p></footer>
  </main>`, { og, title: `${d.title || '진단 결과'} | 파란수학학원 몰입관` });
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const send = (p) => res.status(p.status).send(p.html);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(errorPage('잘못된 요청입니다.', 405));
  const token = String(req.query?.token || '');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return send(errorPage('보고서를 찾을 수 없습니다. 주소가 정확한지 확인해 주세요.', 404));
  // 🖼️ 링크 미리보기 그림 — /api/ri/{token} (카카오톡 등이 og:image 로 가져간다)
  if (req.query?.img) {
    try {
      const { db } = admin();
      const s = await db.doc(`academies/default/shared/${token}__og`).get();
      const data = s.exists ? s.data() : null;
      if (!data?.data || (data.expiresAt && data.expiresAt < new Date().toISOString())) { res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.status(404).send('not found'); }
      res.setHeader('Content-Type', data.type || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.status(200).send(Buffer.from(data.data, 'base64'));
    } catch (e) { console.error('api/ri:', e.message); res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.status(503).send('unavailable'); }
  }
  try {
    const { db } = admin();
    const snap = await db.doc(`academies/default/shared/${token}`).get();
    if (!snap.exists) return send(errorPage('보고서를 찾을 수 없습니다. 주소가 정확한지 확인해 주세요.', 404));
    const raw = snap.data().value;
    const d = typeof raw === 'string' ? JSON.parse(raw) : null;
    if (!d) return send(errorPage('보고서를 열 수 없습니다. 학원으로 문의해 주세요.', 404));
    if (d.expiresAt && d.expiresAt < new Date().toISOString()) return send(errorPage('열람 기간이 지난 보고서입니다. 학부모 페이지에서 확인하시거나 학원으로 문의해 주세요.', 410));
    const meta = snap.data();
    const og = { title: meta.ogTitle || `${d.studentName} 학생 수업 안내`, description: meta.ogDescription || '선생님이 수업 시간에 직접 기록한 정밀 보고서입니다.',
      image: meta.ogVer ? `https://paran-math.vercel.app/api/ri/${token}?v=${meta.ogVer}` : '' };
    if (d.kind === 'diagnosis') return send(renderDiagnosis(d, og));
    return send(render(d, og));
  } catch (e) {
    console.error('api/r:', e.message);
    return send(errorPage('보고서를 불러오지 못했습니다. 잠시 후 다시 열어 주세요.', 503));
  }
}
