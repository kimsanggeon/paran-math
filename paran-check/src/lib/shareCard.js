// 🖼️ 학부모 안내 카드 — 그날 수업을 한 장의 이미지(PNG)로 그린다. 카카오톡 등으로 공유하거나 저장한다.
//   라이브러리 없이 canvas 에 직접 그린다 (태블릿에서도 빠르고, 글꼴은 기기 기본 한글 글꼴 사용).
import {
  ATTENDANCE, HOMEWORK, HOMEWORK_PROCESS, HOMEWORK_QUALITY, ESSAY_PROCESS, WRONG_NOTE, COMMENT_CHIPS, FOCUS_LABEL, UNDERSTANDING,
  COUNTERS, START_SPEED, DONE_UNDONE, BLANK_TEST, MATERIALS,
} from '../config/checkItems.js';
import { labelOf, activeScores, scoreTotals, stageSum, stageText, penaltyMin, penaltyReasons, studyMin, prettyDate, classLabel, eventTimes, accuracyPct, solveStats, fmtSpan, lessonText, homeworkText, homeworkLines, planText, planItems, todayPlanStatus, upcomingPlan, shortDate, homeworkLabel, homeworkPercentOf, homeworkTone } from './logic.js';

export const PARENT_PAGE_URL = 'https://paran-math.vercel.app';
const NAVY = '#0f1f3d', GOLD = '#c6a969', INK = '#1b2740', MUTE = '#6b7590', LINE = '#e3e8f0', SOFT = '#f4f6fa';
const GOOD = '#2b8765', WARN = '#b97d12', BAD = '#c0443c';
const FONT = "'Pretendard','Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif";
const W = 1080, PAD = 64;

const toneColor = (t) => (t === 'good' ? GOOD : t === 'warn' ? WARN : t === 'bad' ? BAD : INK);
const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

function wrap(ctx, text, maxW) {
  const out = [];
  String(text || '').split('\n').forEach((para) => {
    let line = '';
    // 한글은 공백이 드물어 글자 단위로 끊되, 공백에서 끊을 수 있으면 그쪽을 우선한다
    const words = para.split(/(\s+)/);
    words.forEach((w) => {
      if (ctx.measureText(line + w).width <= maxW) { line += w; return; }
      if (line.trim()) { out.push(line.trimEnd()); line = ''; }
      if (ctx.measureText(w).width <= maxW) { line = w.trimStart(); return; }
      [...w].forEach((ch) => { if (ctx.measureText(line + ch).width > maxW) { out.push(line); line = ch; } else line += ch; });
    });
    if (line.trim()) out.push(line.trimEnd());
  });
  return out;
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// 카드에 들어갈 내용을 먼저 정리한다 (그리기와 분리 — 높이 계산에 쓴다)
function model({ student, record: r, date, cls, makeupLeft }) {
  const absent = r.attendance.status === 'absent';
  const att = ATTENDANCE.find((a) => a.v === r.attendance.status);
  const hw = HOMEWORK.find((h) => h.v === r.homework.status);
  const scores = activeScores(r).map(({ cfg, entry }) => ({ cfg, entry, t: scoreTotals(entry, cfg) })).filter((x) => x.t.score != null);
  const top = scores[0];
  const tiles = [
    { label: '출결', value: att ? att.label + (r.attendance.status === 'late' && r.attendance.lateMin ? ` ${r.attendance.lateMin}분` : '') : '—', tone: att?.tone },
    { label: '숙제', value: r.homework.exempt ? (r.firstDay ? '첫 수업 면제' : r.homework.exemptGift ? '선물 면제' : '면제권 사용') : hw ? homeworkLabel(r.homework) : '—', tone: r.homework.exempt ? 'good' : (homeworkTone(r.homework) === 'amber' ? 'warn' : homeworkTone(r.homework)) },
    { label: '몰입도', value: r.focus ? `${r.focus} / 5` : '—', sub: r.focus ? FOCUS_LABEL[r.focus] : '', tone: r.focus >= 4 ? 'good' : r.focus === 3 ? 'ink' : r.focus ? 'warn' : 'ink' },
    { label: top ? top.cfg.label : '테스트', value: top ? `${top.t.score}점` : '—', sub: top ? `${top.cfg.scoreOnly ? (stageSum(top.entry) ? '1·2단계 합산 · 100점 만점' : '100점 만점') : `${top.t.correct}/${top.t.total}문항`}${top.entry.result === 'pass' ? ' · 통과' : top.entry.result === 'retry' ? ' · 재시험' : ''}` : '', tone: top ? (top.t.score >= 80 ? 'good' : top.t.score >= 60 ? 'warn' : 'bad') : 'ink' },
  ];
  const rows = [];
  if (!absent) {
    if (r.homework.process && !r.homework.exempt) rows.push(['풀이과정', labelOf(HOMEWORK_PROCESS, r.homework.process)]);
    if (r.homework.essay?.total > 0) rows.push(['논서술형', `${Math.min(r.homework.essay.done, r.homework.essay.total)} / ${r.homework.essay.total}개 풀이`]);
    if (r.homework.fix?.total > 0) rows.push(['오답 수정', `${Math.min(r.homework.fix.done, r.homework.fix.total)} / ${r.homework.fix.total}개 완료`]);
    if (r.wrongNoteExempt) rows.push(['오답노트', '면제권 사용']);
    else if (r.wrongNote) rows.push(['오답노트', labelOf(WRONG_NOTE, r.wrongNote) + (r.wrongNoteWrite?.total ? ` · 작성 ${Math.min(r.wrongNoteWrite.done, r.wrongNoteWrite.total)}/${r.wrongNoteWrite.total}` : '')]);
    scores.slice(1).forEach((x) => rows.push([x.cfg.label, `${x.t.score}점 (${x.t.correct}/${x.t.total})${x.entry.result === 'pass' ? ' · 통과' : x.entry.result === 'retry' ? ' · 재시험' : ''}`]));
    if (studyMin(r) > 0) rows.push(['집중 학습', `${studyMin(r)}분`]);
    { const st = solveStats(r); if (st.totalMs) rows.push(['풀이 시간', st.count ? `${st.count}문제 · 평균 ${fmtSpan(st.avgMs)}` : `총 ${fmtSpan(st.totalMs)}`]); }
    const q = (r.counts?.question || 0), e = (r.counts?.explain || 0);
    if (q || e) rows.push(['질문·발표', [q ? `질문 ${q}회` : '', e ? `설명·발표 ${e}회` : ''].filter(Boolean).join(' · ')]);
    if (r.understanding) rows.push(['이해도', labelOf(UNDERSTANDING, r.understanding)]);
    if (lessonText(r)) rows.unshift(['오늘 수업', lessonText(r)]);
  }
  const chips = COMMENT_CHIPS.filter((c) => (r.chips || []).includes(c.k));
  const comment = (r.comment || '').trim();
  const nextScope = scores.filter((x) => x.entry.result === 'pass' && x.entry.nextScope).map((x) => `다음 ${x.cfg.label}: ${x.entry.nextScope}`);
  const next = [];
  if (r.nextHomeworkExempt) next.push(r.nextHomeworkGift ? '다음 숙제 — 선생님 선물 면제로 없습니다' : '다음 숙제 — 면제권 사용으로 없습니다');
  if (r.nextSkip?.wrongNote || r.nextSkip?.essay) next.push(`다음 ${[r.nextSkip?.wrongNote && '오답노트', r.nextSkip?.essay && '논서술형'].filter(Boolean).join(' · ')} 숙제 — 이번에는 내지 않았습니다`);
  else if (homeworkText(r)) { const hl = homeworkLines(r); if (hl.length === 1) next.push(`다음 숙제 — ${homeworkText(r)}`); else { next.push('다음 숙제'); hl.forEach((x) => next.push(x)); } }
  nextScope.forEach((x) => next.push(x));
  // 📌 다가올 테스트 예정 — 날짜별 한 줄씩 (오늘 적은 예고 + 지난 수업에서 예고한 것 중 아직 안 된 날짜)
  upcomingPlan(r, date).forEach((g) => next.push(`${shortDate(g.date)} 예정 — ${g.text}`));
  { const tp = todayPlanStatus(r, date); if (tp.length) rows.push(['오늘 예정', tp.map((x) => `${x.label} ${x.done ? '실시' : '미실시'}`).join(' · ')]); }
  const pen = penaltyMin(r);
  const makeup = (makeupLeft > 0 || pen > 0) ? `남은 보충 ${makeupLeft || 0}분${pen ? ` (오늘 +${pen}분)` : ''}` : '';
  return { name: student.name, sub: `${prettyDate(date)}${cls ? ` · ${classLabel(cls)}` : ''}`, absent, tiles, rows, chips, comment, next, makeup };
}

export async function renderParentCard(input) {
  const m = model(input);
  const logo = await loadImg('/logo-icon.png');
  // 1) 높이 계산용 측정 캔버스
  const meas = document.createElement('canvas').getContext('2d');
  const inner = W - PAD * 2;
  meas.font = `500 34px ${FONT}`;
  const chipLines = m.chips.map((c) => ({ c, lines: wrap(meas, c.label, inner - 70) }));
  const commentLines = m.comment ? wrap(meas, m.comment, inner - 56) : [];
  meas.font = `600 32px ${FONT}`;
  const nextLines = m.next.map((t) => wrap(meas, t, inner - 56));
  const HEAD = 300, TILES = m.absent ? 0 : 230, ROWH = 64;
  const rowsH = m.rows.length ? 40 + m.rows.length * ROWH : 0;
  const wordH = (chipLines.length || commentLines.length)
    ? 124 + chipLines.reduce((n, x) => n + x.lines.length * 46 + 14, 0) + (commentLines.length ? commentLines.length * 46 + 20 : 0) : 0;
  const nextH = nextLines.length ? 60 + nextLines.reduce((n, l) => n + l.length * 44 + 12, 0) : 0;
  const mkH = m.makeup ? 96 : 0;
  const absentH = m.absent ? 150 : 0;
  const FOOT = 150;
  const H = HEAD + 40 + TILES + absentH + rowsH + wordH + nextH + mkH + FOOT;

  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';

  // 머리 — 네이비 띠
  const g = ctx.createLinearGradient(0, 0, W, HEAD); g.addColorStop(0, '#182b52'); g.addColorStop(1, NAVY);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, HEAD);
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, HEAD); ctx.clip(); // 장식 원은 머리띠 안에서만
  ctx.strokeStyle = 'rgba(198,169,105,.22)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(W - 120, HEAD / 2, 190, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(W - 120, HEAD / 2, 270, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  if (logo) { ctx.save(); ctx.filter = 'brightness(1.5) saturate(1.2)'; ctx.drawImage(logo, PAD, 52, 64, 64); ctx.restore(); }
  ctx.fillStyle = '#fff'; ctx.font = `700 30px ${FONT}`; ctx.fillText('파란수학학원', PAD + 80, 82);
  const brandW = ctx.measureText('파란수학학원').width;
  ctx.fillStyle = GOLD; ctx.font = `800 30px ${FONT}`; ctx.fillText('몰입관', PAD + 80 + brandW + 12, 82);
  ctx.fillStyle = 'rgba(230,212,168,.95)'; ctx.font = `700 24px ${FONT}`; ctx.fillText('오 늘 의  수 업  안 내', PAD + 80, 116);
  ctx.fillStyle = '#fff'; ctx.font = `800 76px ${FONT}`; ctx.fillText(m.name, PAD, 216);
  const nw = ctx.measureText(m.name).width;
  ctx.fillStyle = GOLD; ctx.font = `600 34px ${FONT}`; ctx.fillText('학생', PAD + nw + 16, 214);
  ctx.fillStyle = '#b7c3da'; ctx.font = `500 30px ${FONT}`; ctx.fillText(m.sub, PAD, 266);

  let y = HEAD + 40;
  // 핵심 4칸
  if (!m.absent) {
    const gap = 18, tw = (inner - gap * 3) / 4, th = 190;
    m.tiles.forEach((t, i) => {
      const x = PAD + i * (tw + gap);
      ctx.fillStyle = SOFT; rr(ctx, x, y, tw, th, 22); ctx.fill();
      ctx.strokeStyle = LINE; ctx.lineWidth = 2; rr(ctx, x, y, tw, th, 22); ctx.stroke();
      ctx.fillStyle = MUTE; ctx.font = `600 26px ${FONT}`; ctx.fillText(t.label, x + 22, y + 46);
      ctx.fillStyle = toneColor(t.tone);
      let fs = 46; ctx.font = `800 ${fs}px ${FONT}`;
      while (ctx.measureText(t.value).width > tw - 44 && fs > 28) { fs -= 2; ctx.font = `800 ${fs}px ${FONT}`; }
      ctx.fillText(t.value, x + 22, y + 112);
      if (t.sub) { ctx.fillStyle = MUTE; let f2 = 24; ctx.font = `500 ${f2}px ${FONT}`; while (ctx.measureText(t.sub).width > tw - 44 && f2 > 18) { f2 -= 1; ctx.font = `500 ${f2}px ${FONT}`; } ctx.fillText(t.sub, x + 22, y + 156); }
    });
    y += TILES;
  } else {
    ctx.fillStyle = '#fdecec'; rr(ctx, PAD, y, inner, 110, 20); ctx.fill();
    ctx.fillStyle = BAD; ctx.font = `800 40px ${FONT}`; ctx.fillText('오늘은 결석했습니다', PAD + 32, y + 68);
    y += absentH;
  }
  // 세부 항목
  if (m.rows.length) {
    y += 10;
    m.rows.forEach(([k, v]) => {
      ctx.fillStyle = MUTE; ctx.font = `500 30px ${FONT}`; ctx.fillText(k, PAD + 8, y + 40);
      ctx.fillStyle = INK; ctx.font = `700 30px ${FONT}`;
      let txt = v; while (ctx.measureText(txt).width > inner - 250 && txt.length > 4) txt = txt.slice(0, -2);
      ctx.fillText(txt === v ? v : txt + '…', PAD + 230, y + 40);
      ctx.strokeStyle = LINE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(PAD, y + ROWH - 4); ctx.lineTo(W - PAD, y + ROWH - 4); ctx.stroke();
      y += ROWH;
    });
    y += 30;
  }
  // 오늘의 한마디
  if (wordH) {
    const boxH = wordH - 30;
    ctx.fillStyle = '#faf6ec'; rr(ctx, PAD, y, inner, boxH, 22); ctx.fill();
    ctx.fillStyle = GOLD; ctx.fillRect(PAD, y + 20, 6, boxH - 40);
    ctx.fillStyle = '#8a6f3a'; ctx.font = `800 28px ${FONT}`; ctx.fillText('선생님의 한마디', PAD + 28, y + 52);
    let yy = y + 114;
    chipLines.forEach(({ c: chip, lines }) => {
      ctx.fillStyle = chip.sign === '+' ? GOOD : chip.sign === '-' ? WARN : NAVY;
      ctx.beginPath(); ctx.arc(PAD + 40, yy - 12, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = INK; ctx.font = `500 34px ${FONT}`;
      lines.forEach((ln) => { ctx.fillText(ln, PAD + 62, yy); yy += 46; });
      yy += 14;
    });
    if (commentLines.length) {
      yy += 6; ctx.fillStyle = INK; ctx.font = `500 34px ${FONT}`;
      commentLines.forEach((ln) => { ctx.fillText(ln, PAD + 28, yy); yy += 46; });
    }
    y += wordH;
  }
  // 다음 숙제 · 다음 시험 범위
  if (nextH) {
    ctx.fillStyle = NAVY; ctx.font = `800 28px ${FONT}`; ctx.fillText('다음 준비', PAD + 4, y + 34);
    let yy = y + 82;
    nextLines.forEach((lines) => {
      ctx.fillStyle = GOLD; ctx.fillRect(PAD + 4, yy - 28, 5, lines.length * 44 - 8);
      ctx.fillStyle = INK; ctx.font = `600 32px ${FONT}`;
      lines.forEach((ln) => { ctx.fillText(ln, PAD + 26, yy); yy += 44; });
      yy += 12;
    });
    y += nextH;
  }
  // 남은 보충
  if (mkH) {
    ctx.fillStyle = '#fff7e6'; rr(ctx, PAD, y, inner, 70, 18); ctx.fill();
    ctx.fillStyle = WARN; ctx.font = `700 30px ${FONT}`; ctx.fillText(`⏳ ${m.makeup}`, PAD + 26, y + 46);
    y += mkH;
  }
  // 아래 — 자세히 보기 안내
  const fy = H - FOOT + 20;
  ctx.fillStyle = SOFT; ctx.fillRect(0, fy, W, FOOT - 20);
  ctx.fillStyle = NAVY; ctx.font = `700 28px ${FONT}`; ctx.fillText('파란수학학원 몰입관', PAD, fy + 52); // ⚠️ 이미지에는 주소(URL)나 링크 안내를 넣지 않는다 — 링크는 메시지 글로만 보낸다
  ctx.fillStyle = MUTE; ctx.font = `500 26px ${FONT}`; ctx.fillText('관리형 몰입수업 · 오늘 수업을 선생님이 직접 기록했습니다', PAD, fy + 94);

  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  return { blob, url: URL.createObjectURL(blob), width: W, height: H, fileName: `${m.name}_수업안내_${input.date}.png` };
}


// 🔗 공개 링크용 토큰 — 추측할 수 없는 무작위 24자
export function makeShareToken() {
  const a = new Uint8Array(18); crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// /api/r/ — 서버가 완성된 보고서 페이지를 직접 준다. (/r/ 로 보내면, 몰입관 웹앱을 연 적 있는 기기는 캐시된 옛 화면(랜딩)이 먼저 떴다)
export const shareUrl = (token) => `${PARENT_PAGE_URL}/api/r/${token}`;

// 📄 정밀 보고서 사본 — 몰입관 웹앱의 /r/{token} 페이지가 그대로 그린다 (이 학생·이 날짜의 내용만 담는다)
export function buildSharePayload({ student, record: r, date, cls, makeupLeft, cum, teacherName }) {
  const m = model({ student, record: r, date, cls, makeupLeft });
  const tones = (list, v) => list.find((x) => x.v === v)?.tone || 'ink';
  const arrival = [], live = [], wrap = [];
  if (!m.absent) {
    if (r.firstDay) arrival.push(['첫 수업', '🌱 처음 등록한 학생의 첫 수업 — 지난 숙제·오답노트 검사 없음', 'good']);
    else if (r.homework.exempt) arrival.push(['숙제', r.homework.exemptGift ? '🎁 선생님 선물 면제' : '🎫 숙제 면제권 사용', 'good']);
    else if (r.homework.status) { const hp = homeworkPercentOf(r.homework); arrival.push(['숙제', homeworkLabel(r.homework) + (hp && hp < 100 ? ` (${100 - hp}% 안 함)` : ''), homeworkTone(r.homework) === 'amber' ? 'warn' : homeworkTone(r.homework)]); }
    if (r.homework.process && !r.homework.exempt) arrival.push(['풀이과정', labelOf(HOMEWORK_PROCESS, r.homework.process), tones(HOMEWORK_PROCESS, r.homework.process)]);
    if (r.homework.essay?.total > 0) arrival.push(['논서술형', `${Math.min(r.homework.essay.done, r.homework.essay.total)} / ${r.homework.essay.total}개 풀이${r.homework.essay.process ? ` · ${labelOf(ESSAY_PROCESS, r.homework.essay.process)}` : ''}`, tones(ESSAY_PROCESS, r.homework.essay.process)]);
    const q = HOMEWORK_QUALITY.filter((x) => r.homework.quality?.[x.k]).map((x) => x.label);
    if (q.length) arrival.push(['숙제 확인', `${q.join(' · ')} 확인`, 'good']);
    if (r.skipped?.wrongNote) arrival.push(['오답노트', '지난 수업에 숙제를 내지 않아 검사 없음', 'ink']);
    else if (r.wrongNoteExempt && !r.firstDay) arrival.push(['오답노트', '🎫 오답노트 면제권 사용', 'good']);
    if (r.skipped?.essay) arrival.push(['논서술형', '지난 수업에 숙제를 내지 않아 검사 없음', 'ink']);
    else if (r.wrongNote) arrival.push(['오답노트', labelOf(WRONG_NOTE, r.wrongNote), tones(WRONG_NOTE, r.wrongNote)]);
    if (r.wrongNoteWrite?.total > 0) arrival.push(['오답노트 작성', `${Math.min(r.wrongNoteWrite.done, r.wrongNoteWrite.total)} / ${r.wrongNoteWrite.total}개`]);
    if ((r.materialsMissing || []).length) arrival.push(['준비물', `${r.materialsMissing.map((k) => labelOf(MATERIALS.map((x) => ({ v: x.k, label: x.label })), k)).join(' · ')} 미지참`, 'warn']);

    if (r.focus) live.push(['몰입도', `${r.focus} / 5 · ${FOCUS_LABEL[r.focus]}`, r.focus >= 4 ? 'good' : r.focus === 3 ? 'ink' : 'warn']);
    if (r.startSpeed) live.push(['착수', labelOf(START_SPEED, r.startSpeed), tones(START_SPEED, r.startSpeed)]);
    if (studyMin(r) > 0) live.push(['집중 학습 시간', `${studyMin(r)}분`]);
    { const st = solveStats(r); if (st.totalMs) live.push(['문제 풀이 시간', `총 ${fmtSpan(st.totalMs)}${st.count ? ` · ${st.count}문제 · 문제당 평균 ${fmtSpan(st.avgMs)}` : ''}`]); }
    const pct = accuracyPct(r);
    if (pct != null) live.push(['문제풀이', `${r.accuracy.solved}문항 중 ${Math.min(r.accuracy.correct, r.accuracy.solved)}문항 정답 (${pct}%)`, pct >= 75 ? 'good' : pct >= 60 ? 'warn' : 'bad']);
    if (r.homework.fix?.total > 0) live.push(['숙제 오답 수정', `${Math.min(r.homework.fix.done, r.homework.fix.total)} / ${r.homework.fix.total}개 완료${r.homework.fix.doneAt ? ` · ${r.homework.fix.doneAt}` : ''}`, r.homework.fix.done >= r.homework.fix.total ? 'good' : 'warn']);
    if (r.wrongNoteSolve?.total > 0) live.push(['오답노트 다시 풀기', `${Math.min(r.wrongNoteSolve.done, r.wrongNoteSolve.total)} / ${r.wrongNoteSolve.total}개`]);
    [['conceptNote', '개념노트'], ['blankNote', '백지테스트(수업 중)']].forEach(([k, label]) => {
      const held = r[`${k}Held`], scope = (r[`${k}Scope`] || '').trim();
      if (held === false) { live.push([label, '오늘 실시하지 않음', 'ink']); return; }
      if (r[k] || scope || held === true) live.push([label, [scope, r[k] ? labelOf(DONE_UNDONE, r[k]) : '실시'].filter(Boolean).join(' · '), r[k] ? tones(DONE_UNDONE, r[k]) : 'ink']);
    });
    const pos = COUNTERS.filter((c) => c.sign === '+' && (r.counts?.[c.k] || 0) > 0).map((c) => `${c.label} ${r.counts[c.k]}회`);
    if (pos.length) live.push(['질문·발표', pos.join(' · '), 'good']);
    const neg = COUNTERS.filter((c) => c.sign === '-' && (r.counts?.[c.k] || 0) > 0).map((c) => `${c.label} ${r.counts[c.k]}회`);
    if (neg.length) live.push(['수업 태도', neg.join(' · '), 'warn']);

    if (lessonText(r)) wrap.push(['오늘 수업', lessonText(r), 'ink']);
    if (r.blankTest) wrap.push(['백지 테스트', labelOf(BLANK_TEST, r.blankTest), tones(BLANK_TEST, r.blankTest)]);
    if (r.understanding) wrap.push(['이해도', labelOf(UNDERSTANDING, r.understanding), tones(UNDERSTANDING, r.understanding)]);
    const pen = penaltyMin(r);
    if (pen) wrap.push(['오늘 보충', `+${pen}분 (${penaltyReasons(r).map((x) => `${x.label} ${x.min}분`).join(', ')})`, 'warn']);
  }
  const scores = activeScores(r).map(({ cfg, entry }) => ({ cfg, entry, t: scoreTotals(entry, cfg) })).filter((x) => x.t.score != null)
    .map((x) => ({ label: x.cfg.label, score: x.t.score, total: x.t.total, correct: x.t.correct, scoreOnly: !!x.cfg.scoreOnly, stageText: stageText(x.entry), difficulty: x.entry.difficulty || '',
      result: x.entry.result || '', scope: (x.entry.scope || '').trim(), nextScope: x.entry.result === 'pass' ? (x.entry.nextScope || '') : '', date: x.entry.date || '', sourceDate: x.entry.sourceDate || '' }));
  // 학부모 보고서에는 '몇 시에'가 아니라 '몇 회'만 내보낸다 (누른 시각은 선생님 화면에서만 본다)
  const times = COUNTERS.filter((c) => c.sign === 'n' && (r.counts?.[c.k] || 0) > 0).map((c) => `${c.label} ${r.counts[c.k]}회`);
  const cumulative = [];
  if (cum) {
    if (cum.lessons) cumulative.push(['수업 기록', `${cum.lessons}회`]);
    if (cum.writeDone || cum.solveTotal) cumulative.push(['오답노트', `작성 ${cum.writeDone || 0}개 · 다시 풀기 ${cum.solveDone || 0}/${cum.solveTotal || 0}개`]);
    if (cum.penaltyMin) cumulative.push(['보충 누적', `${cum.penaltyMin}분 (남은 보충 ${makeupLeft || 0}분)`, makeupLeft >= 60 ? 'bad' : 'ink']);
    // 📓 안 푼 개수 누적 (지난 수업까지 + 오늘) — 20개마다 보충 30분
    const wnNow = Math.max(0, (cum.wnBacklog || 0) + (r.attendance?.status && r.attendance.status !== 'absent' ? ((r.wrongNoteSolve?.total || 0) - (r.wrongNoteSolve?.done || 0) - (Number(r.wrongNoteBacklogAdjust?.n) || 0)) : 0));
    if (wnNow > 0 || r.wrongNoteBacklog?.min) cumulative.push(['오답노트 밀림', `${wnNow}개 (20개가 되면 보충 30분)${r.wrongNoteBacklog?.min ? ` · 오늘 +${r.wrongNoteBacklog.min}분 부과` : ''}`, wnNow >= 20 ? 'bad' : wnNow >= 15 ? 'warn' : 'ink']);
  }
  const now = new Date();
  return {
    v: 1, studentName: student.name, date, dateLabel: prettyDate(date), classLabel: cls ? classLabel(cls) : '', teacherName: teacherName || cls?.teacherName || '',
    absent: m.absent, tiles: m.tiles.map((t) => ({ label: t.label, value: t.value, sub: t.sub || '', tone: t.tone || 'ink' })),
    words: { chips: m.chips.map((c) => ({ label: c.label, sign: c.sign })), comment: m.comment },
    arrival, live, wrap, scores, times, next: m.next, makeup: m.makeup, cumulative,
    createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + 60 * 86400000).toISOString(), // 60일 뒤 만료
  };
}


// 🔗 링크 미리보기 이미지 (1200×630 JPEG, base64) — 카카오톡에 링크만 보내도 이 그림이 미리보기 카드로 붙는다.
//    그래서 '이미지 + 눌리는 링크'가 메시지 하나로 전달된다. (사진으로 보낸 이미지는 눌러도 링크로 가지 않는다)
export async function renderLinkPreview(input) {
  const m = model(input);
  const logo = await loadImg('/logo-icon.png');
  const OW = 1200, OH = 630;
  const c = document.createElement('canvas'); c.width = OW; c.height = OH;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, OW, OH); g.addColorStop(0, '#182b52'); g.addColorStop(1, NAVY);
  ctx.fillStyle = g; ctx.fillRect(0, 0, OW, OH);
  ctx.strokeStyle = 'rgba(198,169,105,.22)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(OW - 110, 120, 200, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(OW - 110, 120, 290, 0, Math.PI * 2); ctx.stroke();
  ctx.textBaseline = 'alphabetic';
  if (logo) { ctx.save(); ctx.filter = 'brightness(1.5) saturate(1.2)'; ctx.drawImage(logo, 64, 50, 60, 60); ctx.restore(); }
  ctx.fillStyle = '#fff'; ctx.font = `700 30px ${FONT}`; ctx.fillText('파란수학학원', 140, 78);
  const bw = ctx.measureText('파란수학학원').width;
  ctx.fillStyle = GOLD; ctx.font = `800 30px ${FONT}`; ctx.fillText('몰입관', 140 + bw + 12, 78);
  ctx.fillStyle = 'rgba(230,212,168,.95)'; ctx.font = `700 22px ${FONT}`; ctx.fillText('오 늘 의  수 업  안 내', 140, 110);
  ctx.fillStyle = '#fff'; ctx.font = `800 84px ${FONT}`; ctx.fillText(m.name, 64, 236);
  const nw = ctx.measureText(m.name).width;
  ctx.fillStyle = GOLD; ctx.font = `600 36px ${FONT}`; ctx.fillText('학생', 64 + nw + 18, 234);
  ctx.fillStyle = '#b7c3da'; ctx.font = `500 32px ${FONT}`; ctx.fillText(m.sub, 64, 290);
  // 핵심 4칸
  if (m.absent) {
    ctx.fillStyle = '#fdecec'; rr(ctx, 64, 340, OW - 128, 150, 24); ctx.fill();
    ctx.fillStyle = BAD; ctx.font = `800 52px ${FONT}`; ctx.fillText('오늘은 결석했습니다', 100, 434);
  } else {
    const gap = 20, tw = (OW - 128 - gap * 3) / 4, th = 180, y = 334;
    m.tiles.forEach((t, i) => {
      const x = 64 + i * (tw + gap);
      ctx.fillStyle = '#fff'; rr(ctx, x, y, tw, th, 22); ctx.fill();
      ctx.fillStyle = MUTE; ctx.font = `600 26px ${FONT}`; ctx.fillText(t.label, x + 22, y + 46);
      ctx.fillStyle = toneColor(t.tone);
      let fs = 48; ctx.font = `800 ${fs}px ${FONT}`;
      while (ctx.measureText(t.value).width > tw - 44 && fs > 28) { fs -= 2; ctx.font = `800 ${fs}px ${FONT}`; }
      ctx.fillText(t.value, x + 22, y + 112);
      if (t.sub) { ctx.fillStyle = MUTE; let f2 = 24; ctx.font = `500 ${f2}px ${FONT}`; while (ctx.measureText(t.sub).width > tw - 44 && f2 > 18) { f2 -= 1; ctx.font = `500 ${f2}px ${FONT}`; } ctx.fillText(t.sub, x + 22, y + 154); }
    });
  }
  // 아래 — 누르면 열린다는 안내
  ctx.fillStyle = GOLD; rr(ctx, 64, 548, 430, 56, 28); ctx.fill();
  ctx.fillStyle = '#3a2200'; ctx.font = `800 28px ${FONT}`; ctx.fillText('눌러서 정밀 보고서 보기  ›', 96, 586);
  const first = m.chips[0]?.label || m.comment || '';
  if (first) {
    ctx.fillStyle = '#e6d4a8'; ctx.font = `500 28px ${FONT}`;
    let t = `“${first}”`; while (ctx.measureText(t).width > OW - 64 - 530 && t.length > 6) t = t.slice(0, -3) + '…”';
    ctx.fillText(t, 520, 586);
  }
  const dataUrl = c.toDataURL('image/jpeg', 0.86);
  // 미리보기 글(제목·설명) — 링크 카드의 글자 부분
  const desc = m.absent ? '오늘은 결석했습니다.' : m.tiles.filter((t) => t.value && t.value !== '—').map((t) => `${t.label} ${t.value}`).join(' · ');
  return { base64: dataUrl.split(',')[1], title: `${m.name} 학생 · ${m.sub.split(' · ')[0]} 수업 안내`, description: desc };
}
