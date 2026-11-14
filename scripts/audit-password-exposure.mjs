// 🔐 비밀번호 노출 실태 점검 (읽기 전용 · 실제 비밀번호는 출력하지 않음)
//   "로그인하지 않은 상태"에서 어디까지 읽히는지 그대로 재현한다.
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, collection, getDocs } from 'firebase/firestore';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' }, 'pwaudit');
const db = getFirestore(app);
const mask = (v) => { const s = String(v ?? ''); return s ? `${s.length}자리/${/^\d+$/.test(s) ? '숫자만' : '영숫자'}` : '(빈값)'; };

console.log('════ 🔐 비밀번호 노출 점검 (로그인 없이 접근) ════\n');

// ① 선생님
const t = await getDoc(doc(db, 'academies', 'default', 'data', 'teachers'));
const teachers = t.exists() ? (t.data().teachers || []) : [];
console.log(`① 선생님 계정 — academies/default/data/teachers ... ${t.exists() ? '읽힘 ⚠️' : '막힘'}`);
teachers.forEach(x => console.log(`     ${x.name}: 비밀번호 ${mask(x.password)}`));

// ② 통합 명부 블롭 (학생 앱·학부모 앱·수업체크 앱이 모두 받는 문서)
const b = await getDoc(doc(db, 'storage', 'paran__students'));
const blob = b.exists() ? JSON.parse(b.data().value) : [];
const hasSt = blob.filter(s => s.studentPassword);
const hasPa = blob.filter(s => s.parentPassword);
const defaultPa = blob.filter(s => String(s.parentPassword) === '0000');
console.log(`\n② 통합 학생 명부 — storage/paran__students (${(JSON.stringify(b.data()).length/1024).toFixed(0)}KB) ... ${b.exists() ? '읽힘 ⚠️' : '막힘'}`);
console.log(`     학생 ${blob.length}명 · 학생 비밀번호 ${hasSt.length}건 · 학부모 비밀번호 ${hasPa.length}건`);
console.log(`     학부모 비밀번호가 기본값 '0000'인 학생: ${defaultPa.length}명`);
const lens = {}; hasSt.forEach(s => { const k = mask(s.studentPassword); lens[k] = (lens[k]||0)+1; });
console.log(`     학생 비밀번호 형태:`, Object.entries(lens).map(([k,v])=>`${k} ${v}명`).join(' · '));

// ③ 학생 원본 문서
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
let withPw = 0; st.forEach(d => { if (d.data().studentPassword || d.data().parentPassword) withPw++; });
console.log(`\n③ 학생 원본 문서 — academies/default/students ... 읽힘 ⚠️ (${st.size}건 중 비밀번호 보유 ${withPw}건)`);

// ④ 같은 비밀번호를 여러 사람이 쓰는지 (재사용 위험 — 값은 해시로만 비교)
const crypto = await import('node:crypto');
const h = (v) => crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 8);
const counts = {}; blob.forEach(s => { if (s.studentPassword) { const k = h(s.studentPassword); counts[k] = (counts[k]||0)+1; } });
const shared = Object.values(counts).filter(n => n > 1);
console.log(`\n④ 같은 비밀번호를 쓰는 학생 묶음: ${shared.length}개 (가장 많이 겹친 수: ${shared.length ? Math.max(...shared) : 0}명)`);
process.exit(0);
