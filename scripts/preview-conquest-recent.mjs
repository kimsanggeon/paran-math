// 최근 4주 기준으로 '남은 오답'이 실제 몇 개인지 확인 (기본 화면에 뜰 숫자)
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
const today = kst(Date.now());
const cut = (n) => kst(Date.now() - n * 86400000);
const readBlob = async (k) => {
  const d = await getDoc(doc(db, 'storage', k));
  if (!d.exists()) return null;
  const v = d.data()?.value;
  try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; }
};
const sessionTests = (s) => [
  ...(s.testType ? [{ testType: s.testType, testAnswers: s.testAnswers, testScope: s.testScope }] : []),
  ...(s.tests || []),
];
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const names = [];
snap.forEach(d => { const s = d.data(); if (s.status !== 'withdrawn' && s.status !== 'transferred') names.push(s.name); });

console.log(`════ 기간별 '남은 오답' 개수 (오늘 ${today}) ════\n`);
const periods = [[14, '2주'], [28, '4주'], [90, '3개월']];
const totals = { 14: 0, 28: 0, 90: 0 };
const rows = [];
for (const n of names) {
  const rd = await readBlob(`paran__report__${n}`);
  if (!rd?.sessions) continue;
  const counts = {};
  let maxTest = 0;
  periods.forEach(([d]) => { counts[d] = 0; });
  rd.sessions.forEach(s => sessionTests(s).forEach(t => {
    if (!TYPES.includes(t.testType)) return;
    const w = (t.testAnswers || []).filter(a => a === false).length;
    if (!w) return;
    periods.forEach(([d]) => { if (s.date >= cut(d)) counts[d] += w; });
    if (s.date >= cut(28) && w > maxTest) maxTest = w;
  }));
  if (!counts[90]) continue;
  periods.forEach(([d]) => { totals[d] += counts[d]; });
  rows.push({ n, ...counts, maxTest });
}
rows.sort((a, b) => b[28] - a[28]);
console.log('  학생    2주   4주(기본)  3개월   4주내 한 시험 최다오답');
rows.forEach(r => console.log(
  `  ${r.n.padEnd(5)} ${String(r[14]).padStart(4)} ${String(r[28]).padStart(8)} ${String(r[90]).padStart(7)}` +
  `        ${String(r.maxTest).padStart(3)}문제`));
console.log(`\n합계 — 2주 ${totals[14]}개 · 4주 ${totals[28]}개 · 3개월 ${totals[90]}개`);
const avg28 = rows.length ? Math.round(totals[28] / rows.length) : 0;
console.log(`학생 1명당 평균: 4주 기준 ${avg28}개`);
process.exit(0);
