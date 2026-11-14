// 📋 '오늘 할 일' — 최근 시험 1개 기준으로 다시 시뮬레이션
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
const sessionTests = (s) => [
  ...(s.testType ? [{ testType: s.testType, customTestName: s.customTestName, testAnswers: s.testAnswers, testScope: s.testScope }] : []),
  ...(s.tests || []),
];
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const students = [];
snap.forEach(d => { const s = d.data(); if (s.status !== 'withdrawn' && s.status !== 'transferred') students.push(s); });
const byTeacher = {};
students.forEach(s => { (byTeacher[s.teacherId || '(미배정)'] ||= []).push(s); });

console.log(`════ 📋 '오늘 할 일' — 최근 시험 기준 (${today}) ════\n`);
let sizes = [];
for (const [tid, list] of Object.entries(byTeacher)) {
  const rows = [];
  for (const s of list) {
    const d = await getDoc(doc(db, 'storage', `paran__report__${s.name}`));
    if (!d.exists()) continue;
    let rd; try { rd = JSON.parse(d.data().value); } catch { continue; }
    const open = [];
    (rd.sessions || []).forEach(x => {
      if (!x.date || x.date < cutoff) return;
      sessionTests(x).forEach(t => {
        if (!TYPES.includes(t.testType)) return;
        (t.testAnswers || []).forEach((a, i) => {
          if (a === false) open.push({ date: x.date, testName: t.customTestName || t.testType, no: i + 1 });
        });
      });
    });
    if (!open.length) { rows.push({ s, none: true }); continue; }
    const latestDate = open.map(c => c.date).sort().pop();
    const latestName = open.find(c => c.date === latestDate).testName;
    const items = open.filter(c => c.date === latestDate && c.testName === latestName);
    rows.push({ s, latestDate, latestName, n: items.length, backlog: open.length - items.length });
    sizes.push(items.length);
  }
  const need = rows.filter(r => !r.none).sort((a, b) => b.latestDate.localeCompare(a.latestDate) || b.n - a.n);
  console.log(`━━━ 담당 ${tid.slice(-6)} — 학생 ${list.length}명 ━━━`);
  need.slice(0, 12).forEach(r => console.log(
    `   ${r.s.name.padEnd(4)} ${r.latestDate.slice(5)} ${r.latestName.padEnd(6)}에서 ${String(r.n).padStart(2)}문제` +
    `   (${r.s.className || '-'} · 이전 누적 ${r.backlog}개)`));
  if (need.length > 12) console.log(`   … 외 ${need.length - 12}명`);
  console.log('');
}
sizes.sort((a, b) => a - b);
console.log('━━━ 재시험지 한 장의 크기 ━━━');
console.log(`  최소 ${sizes[0]}문제 · 중앙값 ${sizes[Math.floor(sizes.length / 2)]}문제 · 최대 ${sizes[sizes.length - 1]}문제 (학생 ${sizes.length}명)`);
console.log(`  → 예전 방식(4주 전체)이면 학생당 44~108문제였음`);
process.exit(0);
