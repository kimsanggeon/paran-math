// 📋 '오늘 할 일' 화면이 실제로 무엇을 보여줄지 시뮬레이션 (앱과 동일한 계산, 읽기 전용)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
});
const db = getFirestore(app);
const TYPES = ['일일테스트', '주간테스트', '월말테스트'];
const kst = (d) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
const addDays = (s, n) => kst(new Date(s + 'T03:00:00Z').getTime() + n * 86400000);
const today = kst(Date.now());
const cutoff = addDays(today, -28);
const WIN = 2, VERIFY = 7;
const sessionTests = (s) => [
  ...(s.testType ? [{ testType: s.testType, customTestName: s.customTestName, testAnswers: s.testAnswers, testErrorTypes: s.testErrorTypes, testScope: s.testScope }] : []),
  ...(s.tests || []),
];
const status = (attempts) => {
  let streak = 0;
  for (let i = attempts.length - 1; i >= 0; i--) { if (attempts[i].result === 'right') streak++; else break; }
  if (streak < WIN) return { status: 'open' };
  const idx = attempts.length - streak + (WIN - 1);
  const at = attempts[idx]?.date || attempts[attempts.length - 1].date;
  const due = addDays(at, VERIFY);
  const verified = attempts.some(a => a.date > at);
  return { status: (!verified && today >= due) ? 'verify' : 'conquered', conqueredAt: at };
};
const cardsOf = (rd) => {
  const stored = new Map((rd.conquests || []).map(c => [c.key, c]));
  const out = [];
  (rd.sessions || []).forEach(s => {
    if (!s?.date) return;
    sessionTests(s).forEach((t, ti) => {
      if (!TYPES.includes(t.testType)) return;
      (t.testAnswers || []).forEach((a, i) => {
        if (a !== false) return;
        const key = `${s.date}|${ti}|${t.testType}|${i + 1}`;
        const rec = stored.get(key);
        const attempts = [{ round: 1, date: s.date, result: 'wrong' }, ...((rec?.attempts || []))];
        out.push({ key, date: s.date, testName: t.customTestName || t.testType, no: i + 1, ...status(attempts) });
      });
    });
  });
  return out;
};

const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const students = [];
snap.forEach(d => { const s = d.data(); if (s.status !== 'withdrawn' && s.status !== 'transferred') students.push(s); });
const byTeacher = {};
students.forEach(s => { (byTeacher[s.teacherId || '(미배정)'] ||= []).push(s); });

console.log(`════ 📋 '오늘 할 일' 화면 시뮬레이션 (${today}) ════\n`);
for (const [tid, list] of Object.entries(byTeacher)) {
  const rows = [];
  for (const s of list) {
    const d = await getDoc(doc(db, 'storage', `paran__report__${s.name}`));
    if (!d.exists()) { rows.push({ s, missing: true }); continue; }
    let rd; try { rd = JSON.parse(d.data().value); } catch { rows.push({ s, missing: true }); continue; }
    const cards = cardsOf(rd).filter(c => c.date >= cutoff);
    const open = cards.filter(c => c.status === 'open');
    const ver = cards.filter(c => c.status === 'verify');
    const att = (rd.conquests || []).flatMap(c => (c.attempts || []).map(a => a.date)).sort();
    rows.push({ s, open: open.length, verify: ver.length,
      latest: open.length ? open.map(c => c.date).sort().pop() : null,
      lastGraded: att.length ? att[att.length - 1] : null });
  }
  const need = rows.filter(r => !r.missing && r.open > 0).sort((a, b) => b.open - a.open);
  const ver = rows.filter(r => !r.missing && r.verify > 0);
  const clear = rows.filter(r => !r.missing && !r.open && !r.verify);
  console.log(`━━━ 담당 ${tid} — 학생 ${list.length}명 ━━━`);
  console.log(`  요약: 재시험 필요 ${need.length}명 · 확인 문제 ${ver.length}명 · 할 일 없음 ${clear.length}명\n`);
  console.log(`  🔴 재시험지 뽑아야 할 학생 (${need.length})`);
  need.slice(0, 10).forEach(r => console.log(
    `     ${r.s.name.padEnd(4)} ${(r.s.className || '-').padEnd(8)} ${String(r.open).padStart(3)}문제  최근 ${r.latest ? r.latest.slice(5) : '-'}` +
    `   ${r.lastGraded ? '마지막 채점 ' + r.lastGraded.slice(5) : '아직 재시험 기록 없음'}`));
  if (need.length > 10) console.log(`     … 외 ${need.length - 10}명`);
  console.log(`  🔔 확인 문제 (${ver.length})${ver.length ? ' — ' + ver.map(r => r.s.name).join(', ') : ''}`);
  console.log(`  ✅ 할 일 없음 (${clear.length})${clear.length ? ' — ' + clear.map(r => r.s.name).join(', ') : ''}\n`);
}
process.exit(0);
