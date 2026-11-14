// 수업체크 정식 시행일(2026-10-01) 이전 기록 현황 점검 (읽기 전용)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math' });
const db = getFirestore(app);
const LAUNCH = '2026-10-01';
const lc = await getDocs(collection(db, 'academies', 'default', 'lessonChecks'));
let pre = 0, post = 0; const byDate = {};
lc.forEach(d => { const v = d.data(); (v.date < LAUNCH ? pre++ : post++); byDate[v.date] = (byDate[v.date] || 0) + 1; });
console.log('lessonChecks 전체', lc.size, '| 시행 전', pre, '| 시행 후', post, byDate);
lc.forEach(d => { const v = d.data(); const s = v.summary || {}; if (s.penaltyMin || s.towerFloorBonus) console.log('  ', d.id, v.studentName, '보충', s.penaltyMin || 0, '탑', s.towerFloorBonus || 0); });
const mk = await getDocs(collection(db, 'academies', 'default', 'makeupCredits'));
console.log('makeupCredits', mk.size); mk.forEach(d => console.log('  ', d.id, d.data().clearedMin));
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
st.forEach(d => { const b = d.data().tower?.lessonCheckBonus; if (b) console.log('  탑 보너스 있음:', d.data().name, b); });
process.exit(0);
