// 🔁 실제 학생 데이터로 '오답 정복' 카드가 몇 개나 잡히는지 미리보기 (읽기 전용)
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
const readBlob = async (k) => {
  const d = await getDoc(doc(db, 'storage', k));
  if (!d.exists()) return null;
  const v = d.data()?.value;
  try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; }
};
const sessionTests = (s) => [
  ...(s.testType ? [{ testType: s.testType, customTestName: s.customTestName, testAnswers: s.testAnswers, testErrorTypes: s.testErrorTypes, testScope: s.testScope }] : []),
  ...(s.tests || []),
];

const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const names = [];
snap.forEach(d => { const s = d.data(); if (s.status !== 'withdrawn' && s.status !== 'transferred') names.push(s.name); });

console.log('════ 🔁 오답 정복 — 실제 데이터 미리보기 ════\n');
const rows = [];
let totalWrong = 0, totalGraded = 0, noErrType = 0;
for (const n of names) {
  const rd = await readBlob(`paran__report__${n}`);
  if (!rd?.sessions) continue;
  let wrong = 0, graded = 0, blankType = 0;
  const byType = {};
  rd.sessions.forEach(s => sessionTests(s).forEach(t => {
    if (!TYPES.includes(t.testType)) return;
    const ans = t.testAnswers || [];
    if (ans.some(a => a !== null && a !== undefined)) graded++;
    ans.forEach((a, i) => {
      if (a !== false) return;
      wrong++;
      const et = (t.testErrorTypes || [])[i] || '';
      if (!et) blankType++; else byType[et] = (byType[et] || 0) + 1;
    });
  }));
  if (!graded) continue;
  totalWrong += wrong; totalGraded += graded; noErrType += blankType;
  rows.push({ name: n, wrong, graded, blankType, top: Object.entries(byType).sort((a, b) => b[1] - a[1])[0] });
}
rows.sort((a, b) => b.wrong - a.wrong);
rows.forEach(r => console.log(
  `  ${r.name.padEnd(5)} 채점된 시험 ${String(r.graded).padStart(3)}회 · 오답 카드 ${String(r.wrong).padStart(4)}개` +
  `  유형 미입력 ${String(r.blankType).padStart(4)}개  주요유형 ${r.top ? r.top[0] + '(' + r.top[1] + ')' : '-'}`));
console.log(`\n합계: 학생 ${rows.length}명 · 채점 시험 ${totalGraded}회 · 오답 카드 ${totalWrong}개`);
console.log(`오답 유형 미입력: ${totalWrong ? Math.round(noErrType / totalWrong * 100) : 0}% (${noErrType}개)`);
console.log(`\n※ 카드는 저장되지 않고 시험 기록에서 파생됩니다. 위 숫자가 탭에 그대로 표시됩니다.`);
process.exit(0);
