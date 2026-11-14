// 🔍 오답노트에서 '시험' 출처 오답이 몇 개인지 전수 조사 (읽기 전용)
//   교재·숙제 오답은 절대 건드리지 않기 위해, 삭제 대상과 보존 대상을 분리해 센다.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
});
const db = getFirestore(app);
const readBlob = async (k) => {
  const d = await getDoc(doc(db, 'storage', k));
  if (!d.exists()) return null;
  const v = d.data()?.value;
  try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; }
};
// 시험 출처 판정 — 세 가지 표식 중 하나라도 있으면 시험 오답
const isTestNote = (n) => !!n && (
  n.textbook === '시험' || n.source === 'test' ||
  (typeof n.id === 'string' && (n.id.startsWith('test_') || n.id.startsWith('cl_test_')))
);

console.log('════ 🔍 오답노트 — 시험 출처 오답 전수 조사 ════\n');
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const students = [];
snap.forEach(d => { const s = d.data(); if (s.status !== 'withdrawn' && s.status !== 'transferred') students.push({ docId: d.id, ...s }); });

let tA = 0, kA = 0, tB = 0, kB = 0, tC = 0, kC = 0;
const rows = [];
for (const s of students) {
  const notes = Array.isArray(s.wrongNotes) ? s.wrongNotes : [];
  const test = notes.filter(isTestNote).length, keep = notes.length - test;
  tA += test; kA += keep;
  // 채널 B: 학생용 미러
  const mirror = await readBlob(`paran__wrongbank__${s.name}`);
  const mNotes = Array.isArray(mirror) ? mirror : [];
  const mTest = mNotes.filter(isTestNote).length;
  tB += mTest; kB += mNotes.length - mTest;
  if (test || mTest) rows.push({ name: s.name, test, keep, mTest, mKeep: mNotes.length - mTest });
}
// 채널 C: 전역 오답 은행
const bank = await readBlob('paran__wrongProblems');
const bankList = Array.isArray(bank) ? bank : [];
const bankTest = bankList.filter(p => isTestNote(p) || p.source === 'test' || p.textbook === '시험');
tC = bankTest.length; kC = bankList.length - tC;

rows.sort((a, b) => b.test - a.test);
console.log('  학생   [학생명부] 시험오답 / 남길것    [학생앱미러] 시험오답 / 남길것');
rows.forEach(r => console.log(
  `  ${r.name.padEnd(5)} ${String(r.test).padStart(9)} / ${String(r.keep).padStart(5)}` +
  `        ${String(r.mTest).padStart(9)} / ${String(r.mKeep).padStart(5)}`));

console.log('\n━━━ 채널별 합계 ━━━');
console.log(`  A 학생 명부(students.wrongNotes)   삭제 대상 ${tA}개 · 보존 ${kA}개`);
console.log(`  B 학생앱 미러(paran:wrongbank:이름) 삭제 대상 ${tB}개 · 보존 ${kB}개`);
console.log(`  C 전역 오답 은행(wrongProblems)     삭제 대상 ${tC}개 · 보존 ${kC}개`);
console.log(`\n  총 삭제 대상 ${tA + tB + tC}개 · 총 보존 ${kA + kB + kC}개`);

// 보존 대상 표본 — 교재 오답이 잘못 걸리지 않는지 눈으로 확인
const sample = students.flatMap(s => (s.wrongNotes || []).filter(n => !isTestNote(n)).slice(0, 1)).slice(0, 5);
console.log('\n━━━ 보존될 오답 표본 (교재·숙제여야 정상) ━━━');
sample.forEach(n => console.log(`  교재="${n.textbook}" 출처="${n.source || '-'}" id=${String(n.id).slice(0, 24)} ${n.page ? 'p.' + n.page : ''} ${n.problemNumber}번`));
const tsample = students.flatMap(s => (s.wrongNotes || []).filter(isTestNote).slice(0, 1)).slice(0, 5);
console.log('\n━━━ 삭제될 오답 표본 (모두 시험이어야 정상) ━━━');
tsample.forEach(n => console.log(`  교재="${n.textbook}" 시험명="${n.customTextbook || '-'}" 출처="${n.source || '-'}" id=${String(n.id).slice(0, 24)}`));
process.exit(0);
