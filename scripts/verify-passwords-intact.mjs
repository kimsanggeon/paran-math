// ✅ "이관 전에 쓰던 비밀번호가 지금도 그대로 통하는가" — 백업본과 현재 개인 문서를 대조 (값 미출력)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc } from 'firebase/firestore';
import fs from 'fs'; import crypto from 'node:crypto';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' }, 'intact');
const db = getFirestore(app);
const h = (v) => crypto.createHash('sha256').update(String(v ?? '')).digest('hex').slice(0, 10);
const f = fs.readdirSync('.').filter(x => x.startsWith('backup-passwords-')).sort()[0]; // 가장 이른 = 이관 전
const before = JSON.parse(fs.readFileSync(f, 'utf8')).students;
console.log('대조 기준(이관 전 백업):', f, '·', before.length, '명\n');
let ok = 0, bad = 0;
for (const b of before) {
  const d = await getDoc(doc(db, 'storage', `paran__pw__${b.name}`));
  if (!d.exists()) { bad++; console.log('❌ 개인 문서 없음:', b.name); continue; }
  const v = JSON.parse(d.data().value);
  const okParent = h(v.parentPassword || '0000') === h(b.parentPassword || '0000');
  const okStudent = h(v.studentPassword || v.parentPassword || '0000') === h(b.studentPassword || b.parentPassword || '0000');
  if (okParent && okStudent) ok++;
  else { bad++; console.log(`❌ ${b.name}: 학부모 ${okParent ? 'OK' : '변경됨'} · 학생 ${okStudent ? 'OK' : '변경됨'}`); }
}
console.log(`\n그대로 ${ok}명 · 달라짐 ${bad}명`);
console.log(bad === 0 ? '✅ 기존 비밀번호가 모두 보존되었습니다 — 로그인 영향 없음' : '⚠️ 확인 필요');
process.exit(bad ? 1 : 0);
