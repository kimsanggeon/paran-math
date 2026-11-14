// A(학생 문서) vs D(명부 블롭) tower 차이 — 학생 기기의 저장이 A에 닿고 있는지 확인 (읽기 전용)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' }, 'avd');
const db = getFirestore(app);
const kst = (iso) => iso ? new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const bd = (await getDoc(doc(db, 'storage', 'paran__students'))).data();
const D = new Map(JSON.parse(bd.value).map(s => [s.name, s]));
console.log('명부(D) 마지막 저장:', kst(bd.updatedAt), '\n');
let n = 0;
snap.forEach(d => {
  const a = d.data(); if (a.status === 'withdrawn' || a.status === 'transferred') return;
  const at = a.tower || {}, dt = D.get(a.name)?.tower || {};
  const diffs = [];
  const aR = new Set((at.rewards || []).map(r => r.id)), dR = new Set((dt.rewards || []).map(r => r.id));
  const onlyD = [...dR].filter(x => !aR.has(x)), onlyA = [...aR].filter(x => !dR.has(x));
  if (onlyD.length) diffs.push(`보상 D에만 ${onlyD.length}`); if (onlyA.length) diffs.push(`보상 A에만 ${onlyA.length}`);
  const aL = (at.usedMilestones || []).length, dL = (dt.usedMilestones || []).length; if (aL !== dL) diffs.push(`원장 A${aL}/D${dL}`);
  const aW = at.tree?.waterCount || 0, dW = dt.tree?.waterCount || 0; if (aW !== dW) diffs.push(`물 A${aW}/D${dW}`);
  const aB = at.mysteryBox?.lastOpenedDate || '', dB = dt.mysteryBox?.lastOpenedDate || ''; if (aB !== dB) diffs.push(`박스 A${aB.slice(5)}/D${dB.slice(5)}`);
  if ((at.currentFloor || 0) !== (dt.currentFloor || 0)) diffs.push(`층 A${at.currentFloor}/D${dt.currentFloor}`);
  if (diffs.length) { n++; console.log(`⚠️ ${a.name.padEnd(4)} A저장 ${kst(a.updatedAt)} · ${diffs.join(' · ')}`); }
});
console.log(`\nA≠D 학생: ${n}명`);
process.exit(0);
