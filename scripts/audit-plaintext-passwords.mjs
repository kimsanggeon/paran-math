// 🔐 학생별 비밀번호 저장 위치·형태 점검 (값은 출력하지 않음)
//   - 개인 문서(paran__pw__{이름}) / 학생 원본 문서 / 명부 블롭 에 각각 평문이 있는지
//   - 옛 버전 앱(업데이트 안 된 기기)이 비밀번호를 목록에 되살렸는지
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' }, 'plain');
const db = getFirestore(app);
// 해시(bcrypt·sha256 등)로 저장됐다면 이런 형태 — 4자리 숫자는 평문으로 판정
const PW_LOCKED = String.fromCharCode(0) + 'locked:password-moved-to-paran-pw-docs';
const isReal = (v) => v !== undefined && v !== null && v !== PW_LOCKED; // 잠금값은 비밀번호가 아님
const looksHashed = (v) => /^\$2[aby]\$|^[a-f0-9]{64}$|^[A-Za-z0-9+/]{40,}={0,2}$/.test(String(v || ''));

const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const blob = JSON.parse((await getDoc(doc(db, 'storage', 'paran__students'))).data().value);
const blobByName = new Map(blob.map(s => [s.name, s]));

const rows = [];
for (const d of snap.docs) {
  const s = d.data();
  const pd = await getDoc(doc(db, 'storage', `paran__pw__${s.name}`));
  const v = pd.exists() ? JSON.parse(pd.data().value) : null;
  const b = blobByName.get(s.name);
  rows.push({
    name: s.name,
    active: s.status !== 'withdrawn' && s.status !== 'transferred',
    status: s.status || '재원',
    className: s.className || '',
    pwDoc: !!v,
    pwDocPlain: v ? !looksHashed(v.parentPassword) : false,
    hasStudentPw: !!(v && v.studentPassword),
    inCollection: isReal(s.parentPassword) || isReal(s.studentPassword),
    inBlob: !!(b && (isReal(b.parentPassword) || isReal(b.studentPassword))),
    locked: s.parentPassword === PW_LOCKED,
  });
}
rows.sort((a, b) => (b.active - a.active) || a.className.localeCompare(b.className, 'ko') || a.name.localeCompare(b.name, 'ko'));

const act = rows.filter(r => r.active), gone = rows.filter(r => !r.active);
console.log(`학생 문서 ${rows.length}건 (재원 ${act.length} · 퇴원/전원 ${gone.length})\n`);
console.log('── 평문 비밀번호 보관 위치 ──');
console.log(`  개인 문서(paran__pw__)에 평문: ${rows.filter(r => r.pwDocPlain).length}명`);
console.log(`  학생 원본 문서에 진짜 비번:   ${rows.filter(r => r.inCollection).length}명`);
console.log(`  명부 블롭에 진짜 비번:        ${rows.filter(r => r.inBlob).length}명`);
console.log(`  목록 칸이 잠금값(옛 앱 차단): ${rows.filter(r => r.locked).length}명`);
console.log(`  해시로 저장된 학생:           ${rows.filter(r => r.pwDoc && !r.pwDocPlain).length}명\n`);

let cur = null;
for (const r of act) {
  if (r.className !== cur) { cur = r.className; console.log(`[${cur || '반 없음'}]`); }
  const where = [r.pwDocPlain && '개인문서', r.inCollection && '⚠️원본문서', r.inBlob && '⚠️명부'].filter(Boolean).join('·');
  console.log(`  ${r.name.padEnd(4)}  평문 · ${where}${r.hasStudentPw ? '' : ' (학생 비번 없음→학부모 것으로 로그인)'}`);
}
if (gone.length) {
  console.log('\n[퇴원·전원 — 로그인은 막혀 있으나 비밀번호는 남아 있음]');
  gone.forEach(r => console.log(`  ${r.name.padEnd(4)}  ${r.status} · ${r.pwDocPlain ? '평문 · 개인문서' : '없음'}`));
}

const t = await getDoc(doc(db, 'academies', 'default', 'data', 'teachers'));
const teachers = t.exists() ? (t.data().teachers || []) : [];
console.log(`\n[선생님] ${teachers.map(x => `${x.name} — 평문 · 선생님 문서`).join(' / ')}`);
process.exit(0);
