// 🏫 수업체크 앱의 반(classes) 초기 구성 — 몰입관 웹앱의 className + teacherId 그대로 옮긴다.
//    · 학생 원본 문서(academies/default/students)에는 쓰지 않는다. classes 문서의 studentIds에만 기록.
//    · 이미 같은 이름의 반이 있으면 studentIds만 갱신한다 (중복 생성 없음).
//    기본 드라이런 · --apply 로 실제 생성
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';

const APPLY = process.argv.includes('--apply');
const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
}, 'seed');
const db = getFirestore(app);

const DAY_KEYS = { 월: 'mon', 화: 'tue', 수: 'wed', 목: 'thu', 금: 'fri', 토: 'sat', 일: 'sun' };

console.log(`════ 🏫 수업체크 반 구성 (${APPLY ? '⚠️ 실제 적용' : '드라이런'}) ════\n`);

const blobSnap = await getDoc(doc(db, 'storage', 'paran__students'));
const roster = JSON.parse(blobSnap.data().value).filter(
  (s) => s && s.name && s.status !== 'withdrawn' && s.status !== 'transferred',
);
const tSnap = await getDoc(doc(db, 'academies', 'default', 'data', 'teachers'));
const teacherName = new Map((tSnap.data().teachers || []).map((t) => [String(t.id), t.name]));

// (반 이름, 담당 선생님)별로 묶기
const groups = new Map();
for (const s of roster) {
  const cls = (s.className || '').trim();
  if (!cls) continue;
  const key = `${cls}|${s.teacherId || ''}`;
  if (!groups.has(key)) groups.set(key, { className: cls, teacherId: s.teacherId || '', students: [] });
  groups.get(key).students.push(s);
}

const existing = await getDocs(collection(db, 'academies', 'default', 'classes'));
const byName = new Map();
existing.forEach((d) => byName.set(d.data().name, { id: d.id, ...d.data() }));

const plan = [];
let order = 0;
for (const [, g] of [...groups].sort((a, b) => a[0].localeCompare(b[0], 'ko'))) {
  const tName = teacherName.get(String(g.teacherId)) || '미지정';
  const name = `${g.className} · ${tName}`;
  const grades = [...new Set(g.students.map((s) => s.grade).filter(Boolean))].sort();
  // 학생들의 수업 요일 문자열(예: '월수금')에서 가장 많이 쓰이는 것을 채택
  const schedCount = {};
  g.students.forEach((s) => { const v = (s.classSchedule || '').trim(); if (v) schedCount[v] = (schedCount[v] || 0) + 1; });
  const schedule = Object.entries(schedCount).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const days = [...schedule].map((ch) => DAY_KEYS[ch]).filter(Boolean);
  const studentIds = g.students.map((s) => String(s.id));
  plan.push({
    id: byName.get(name)?.id || null,
    name,
    grade: grades.join('·'),
    grades,
    days,
    schedule: schedule ? `${grades.join('·')} · ${[...schedule].join('·')}` : grades.join('·'),
    order: order++,
    studentIds,
    teacherUid: g.teacherId || null,
    teacherName: tName,
    academyId: 'default',
  });
  console.log(`● ${name}`);
  console.log(`    학생 ${studentIds.length}명 · 학년 ${grades.join('·') || '-'} · 요일 ${days.join('·') || '(미상)'} ${byName.has(name) ? '· 기존 반 갱신' : '· 새로 만듦'}`);
  console.log(`    ${g.students.map((s) => s.name).join(', ')}`);
}

const unassigned = roster.filter((s) => !(s.className || '').trim());
if (unassigned.length) console.log(`\n미배정(반 이름 없음) ${unassigned.length}명: ${unassigned.map((s) => s.name).join(', ')}`);
console.log(`\n반 ${plan.length}개 · 배정 학생 ${plan.reduce((n, p) => n + p.studentIds.length, 0)}명`);

if (!APPLY) { console.log('\n드라이런 종료 — 실제 적용은 --apply'); process.exit(0); }

for (const p of plan) {
  const id = p.id || `cls-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const { id: _drop, ...data } = p;
  await setDoc(doc(db, 'academies', 'default', 'classes', id), { ...data, updatedAt: new Date().toISOString() }, { merge: true });
  console.log(`  ✅ ${p.name} (${id})`);
}
console.log('\n완료 — 수업체크 앱에서 바로 반이 보입니다.');
process.exit(0);
