// 수업체크 앱의 subscribeRoster 로직을 그대로 흉내 내어 반·학생이 제대로 묶이는지 검증 (읽기 전용)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' }, 'verify');
const db = getFirestore(app);
const blob = await getDoc(doc(db, 'storage', 'paran__students'));
const students = JSON.parse(blob.data().value)
  .filter(s => s && s.name && s.status !== 'withdrawn' && s.status !== 'transferred')
  .map(s => ({ id: String(s.id), name: s.name, grade: s.grade || '' }));
const cs = await getDocs(collection(db, 'academies', 'default', 'classes'));
const classes = cs.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b)=>(a.order??0)-(b.order??0));
const withClassId = students.map(s => {
  const owner = classes.find(c => (c.studentIds || []).some(x => String(x) === String(s.id)));
  return { ...s, classId: owner ? owner.id : null };
});
console.log('명부 크기:', (JSON.stringify(blob.data()).length/1024).toFixed(0), 'KB · 재원생', students.length, '명 · 반', classes.length, '개\n');
let dup = 0;
for (const c of classes) {
  const inClass = withClassId.filter(s => s.classId === c.id);
  console.log(`● ${c.name}  [${c.grade}] ${inClass.length}명 — ${inClass.map(s=>s.name).join(', ')}`);
  const ghost = (c.studentIds||[]).filter(id => !students.some(s => s.id === String(id)));
  if (ghost.length) console.log('   ⚠️ 명부에 없는 id:', ghost.join(','));
}
const unassigned = withClassId.filter(s => !s.classId);
console.log('\n미배정:', unassigned.length ? unassigned.map(s=>s.name).join(', ') : '없음');
// 한 학생이 두 반에 들어가 있지 않은지
for (const s of students) { const n = classes.filter(c => (c.studentIds||[]).some(x=>String(x)===s.id)).length; if (n>1) { dup++; console.log('⚠️ 중복 배정:', s.name, n, '개 반'); } }
console.log('중복 배정:', dup ? dup+'명 ⚠️' : '없음 ✅');
process.exit(0);
