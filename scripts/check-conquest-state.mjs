// 🔁 오답 정복 — 현재 데이터 상태 점검 (통계 설계용, 읽기 전용)
//   · 재시험 채점(conquests)이 실제로 시작됐는가
//   · 주간/월간 통계에 지금 넣으면 무엇이 나오는가
//   · 보고서 문서 크기 (원장 화면에서 전 학생 로드 시 비용)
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
const wk = kst(Date.now() - 7 * 86400000);
const mo = kst(Date.now() - 30 * 86400000);
const sessionTests = (s) => [
  ...(s.testType ? [{ testType: s.testType, testAnswers: s.testAnswers, testScope: s.testScope }] : []),
  ...(s.tests || []),
];

const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const students = [];
snap.forEach(d => { const s = d.data(); if (s.status !== 'withdrawn' && s.status !== 'transferred') students.push(s); });

console.log(`════ 🔁 오답 정복 데이터 상태 (오늘 ${today}) ════\n`);
let totalBytes = 0, withConquests = 0, totalAttempts = 0;
let wkNew = 0, moNew = 0, teachers = {};
const rows = [];
for (const s of students) {
  const d = await getDoc(doc(db, 'storage', `paran__report__${s.name}`));
  if (!d.exists()) continue;
  const raw = d.data().value;
  totalBytes += (typeof raw === 'string' ? raw.length : 0);
  let rd; try { rd = JSON.parse(raw); } catch { continue; }
  const conq = Array.isArray(rd.conquests) ? rd.conquests : [];
  const atts = conq.reduce((n, c) => n + (c.attempts || []).length, 0);
  if (conq.length) withConquests++;
  totalAttempts += atts;
  let w = 0, m = 0, tot = 0;
  (rd.sessions || []).forEach(x => sessionTests(x).forEach(t => {
    if (!TYPES.includes(t.testType)) return;
    const c = (t.testAnswers || []).filter(a => a === false).length;
    tot += c;
    if (x.date >= wk) w += c;
    if (x.date >= mo) m += c;
  }));
  wkNew += w; moNew += m;
  teachers[s.teacherId || '(미배정)'] = (teachers[s.teacherId || '(미배정)'] || 0) + 1;
  rows.push({ name: s.name, cls: s.className || '-', kb: Math.round((typeof raw === 'string' ? raw.length : 0) / 1024), conq: conq.length, atts, w, m, tot });
}
rows.sort((a, b) => b.m - a.m);
console.log('  학생   반          보고서  재시험채점  이번주새오답  30일새오답  누적오답');
rows.slice(0, 12).forEach(r => console.log(
  `  ${r.name.padEnd(5)} ${r.cls.padEnd(9)} ${String(r.kb).padStart(4)}KB ${String(r.atts).padStart(8)}회 ${String(r.w).padStart(10)}개 ${String(r.m).padStart(9)}개 ${String(r.tot).padStart(8)}개`));
console.log(`  … 외 ${Math.max(0, rows.length - 12)}명`);

console.log('\n━━━ 요약 ━━━');
console.log(`  보고서가 있는 학생: ${rows.length}명 · 담당 선생님 ${Object.keys(teachers).length}명`);
console.log(`  재시험 채점 기록이 있는 학생: ${withConquests}명 · 총 재시험 시도 ${totalAttempts}회`);
console.log(`  이번 주 새 오답 ${wkNew}개 · 최근 30일 ${moNew}개`);
console.log(`  보고서 총 용량: ${(totalBytes / 1024 / 1024).toFixed(1)}MB (평균 ${Math.round(totalBytes / rows.length / 1024)}KB/명)`);
console.log(`\n  ⚠️ 원장 화면에서 전 학생 통계를 내려면 위 ${rows.length}개 문서를 모두 읽어야 함`);
process.exit(0);
