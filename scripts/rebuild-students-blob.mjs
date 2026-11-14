// 📌 학생 명부 블롭(storage/paran__students)을 학생 문서(academies/default/students) 기준으로 다시 만든다.
//   2026-10-14: 옛 id 를 가진 기기가 저장하면서 8명이 옛 id 로, 신입 1명이 누락돼 수업체크 반 명단에서 사라졌다.
//   블롭 항목 형식은 지금 블롭의 같은 id 항목을 그대로 쓰고, 없으면 문서에서 같은 키만 뽑아 만든다.
//   실행: node scripts/rebuild-students-blob.mjs --apply
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply');
const KEYS = ['id','name','grade','className','phone','parentPhone','parentName','parentPassword','studentPassword','teacherId','schoolName','schoolGrade','schoolSemester','levelStage','classSchedule','shortTermGoal','longTermGoal','exp','streak','createdAt','schoolScores','tower','status','withdrawnAt'];
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
const ref = doc(db, 'storage', 'paran__students'); const bd = (await getDoc(ref)).data(); const blob = JSON.parse(bd.value); const byId = {}; blob.forEach(s => { byId[String(s.id)] = s; });
const out = []; const notes = [];
st.forEach(d => {
  const s = d.data(); if (s.status === 'transferred') { notes.push(`제외(전원): ${s.name}`); return; }
  const cur = byId[d.id];
  if (cur) { out.push({ ...cur, status: s.status || cur.status, tower: s.tower || cur.tower, className: s.className || cur.className, grade: s.grade || cur.grade }); return; }
  const e = {}; KEYS.forEach(k => { if (s[k] !== undefined) e[k] = s[k]; }); e.id = d.id; e.studentPassword = '__LOCKED__'; e.parentPassword = '__LOCKED__';
  const ghost = blob.find(x => x.name === s.name); if (ghost) { ['phone','parentPhone','parentName','schoolName','schoolGrade','schoolSemester','levelStage','classSchedule','shortTermGoal','longTermGoal','exp','streak'].forEach(k => { if (e[k] === undefined && ghost[k] !== undefined) e[k] = ghost[k]; }); e.studentPassword = ghost.studentPassword; e.parentPassword = ghost.parentPassword; }
  out.push(e); notes.push(`${ghost ? '옛 id → 문서 id' : '신규 추가'}: ${s.name} (${d.id})`);
});
console.log(`블롭 ${blob.length}명 → ${out.length}명`); notes.forEach(n => console.log('  ' + n));
if (APPLY) { await setDoc(ref, { ...bd, value: JSON.stringify(out), updatedAt: new Date().toISOString() }); console.log('✅ 저장했습니다'); } else console.log('(미리보기 — --apply)');
process.exit(0);
