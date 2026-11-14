// 🔐 비밀번호를 '학생별 개인 문서'로 옮기는 이관 스크립트
//
//   왜: 지금은 학생 목록(컬렉션 2.46MB + 명부 블롭 218KB) 안에 41가정의 비밀번호가 평문으로 실려 있고,
//       학부모 한 분이 자녀 화면을 열면 그 기기로 모든 집의 비밀번호가 함께 내려받아진다.
//   어떻게: storage/paran__pw__{이름} 문서 하나에 그 학생 것만 넣고, 목록에서는 뺀다.
//
//   ⚠️ 순서가 중요하다 (비밀번호가 사라지지 않도록 3단계로 나눔)
//     1) --phase=copy   개인 문서 생성만 (기존 데이터는 그대로 — 예전 앱도 계속 동작)
//     2) (새 코드 배포)  로그인이 개인 문서를 먼저 보도록
//     3) --phase=strip  목록(컬렉션·블롭)에서 비밀번호 제거
//   --phase=reset-default 는 학부모 비밀번호가 아직 기본값 '0000'인 학생만 새 번호로 바꾼다.
//
//   모든 단계는 --apply 없이는 아무것도 쓰지 않는다. 쓰기 전 backup-passwords-<시각>.json 저장.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import fs from 'fs';

const APPLY = process.argv.includes('--apply');
const PHASE = (process.argv.find(a => a.startsWith('--phase=')) || '--phase=copy').split('=')[1];
const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
}, 'pwmig');
const db = getFirestore(app);
const pwDocId = (name) => `paran__pw__${name}`;
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

// 기본값·연속·반복을 피한 4자리 (0000, 1234, 1111 같은 것 제외)
const BAD = new Set(['0000', '1234', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '0123', '4321', '1212']);
const newPin = () => {
  for (;;) {
    const p = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
    if (!BAD.has(p) && new Set(p).size > 1) return p;
  }
};

console.log(`════ 🔐 비밀번호 이관 — ${PHASE} 단계 (${APPLY ? '⚠️ 실제 적용' : '드라이런'}) ════\n`);

const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const students = [];
snap.forEach(d => students.push({ docId: d.id, ...d.data() }));
const active = students.filter(s => s.status !== 'withdrawn' && s.status !== 'transferred');
const blobRef = doc(db, 'storage', 'paran__students');
const blobSnap = await getDoc(blobRef);
const blobData = blobSnap.data();
const blob = JSON.parse(blobData.value);

// 현재 개인 문서 현황
const pwDocs = new Map();
for (const s of students) {
  const d = await getDoc(doc(db, 'storage', pwDocId(s.name)));
  if (d.exists()) { try { pwDocs.set(s.name, JSON.parse(d.data().value)); } catch { /* 무시 */ } }
}
console.log(`학생 ${students.length}명(재원 ${active.length}) · 개인 비밀번호 문서 ${pwDocs.size}개 존재\n`);

const backup = () => {
  const f = `backup-passwords-${stamp()}.json`;
  fs.writeFileSync(f, JSON.stringify({
    at: new Date().toISOString(),
    students: students.map(s => ({ docId: s.docId, id: s.id, name: s.name, studentPassword: s.studentPassword ?? null, parentPassword: s.parentPassword ?? null })),
    blob: blobData,
    pwDocs: [...pwDocs.entries()],
  }, null, 1));
  console.log(`💾 백업: ${f}`);
};

// ── 1단계: 개인 문서 생성 ──────────────────────────────
if (PHASE === 'copy') {
  const todo = students.filter(s => s.name && !pwDocs.has(s.name));
  todo.forEach(s => console.log(`  + ${s.name} — 학생 ${s.studentPassword ? '있음' : '없음'} · 학부모 ${s.parentPassword ? '있음' : '기본값'}`));
  console.log(`\n만들 개인 문서: ${todo.length}개 (이미 있는 ${pwDocs.size}개는 건너뜀)`);
  if (!APPLY) { console.log('\n드라이런 — 적용은 --apply'); process.exit(0); }
  backup();
  for (const s of todo) {
    await setDoc(doc(db, 'storage', pwDocId(s.name)), {
      key: `paran:pw:${s.name}`,
      value: JSON.stringify({ studentPassword: s.studentPassword || '', parentPassword: s.parentPassword || '0000', updatedAt: new Date().toISOString() }),
      updatedAt: new Date().toISOString(),
    });
    console.log(`  ✅ ${s.name}`);
  }
  console.log('\n1단계 완료 — 새 코드를 배포한 뒤 --phase=strip 을 실행하세요.');
  process.exit(0);
}

// ── 기본값 '0000' 학부모 비밀번호 교체 ────────────────────
if (PHASE === 'reset-default') {
  const targets = active.filter(s => {
    const cur = pwDocs.get(s.name)?.parentPassword ?? s.parentPassword;
    return String(cur || '0000') === '0000';
  });
  console.log(`학부모 비밀번호가 기본값 '0000'인 재원생: ${targets.length}명`);
  targets.forEach(s => console.log(`  · ${s.name}`));
  if (!targets.length) { console.log('\n바꿀 대상 없음'); process.exit(0); }
  if (!APPLY) { console.log('\n드라이런 — 적용은 --apply'); process.exit(0); }
  backup();
  const issued = [];
  for (const s of targets) {
    const pin = newPin();
    const cur = pwDocs.get(s.name) || {};
    await setDoc(doc(db, 'storage', pwDocId(s.name)), {
      key: `paran:pw:${s.name}`,
      value: JSON.stringify({ studentPassword: cur.studentPassword || s.studentPassword || '', parentPassword: pin, updatedAt: new Date().toISOString() }),
      updatedAt: new Date().toISOString(),
    });
    // 아직 컬렉션에 비밀번호가 남아 있는 단계라면 그쪽도 함께 맞춰 둔다 (strip 전 로그인 호환)
    if (s.parentPassword !== undefined) {
      await updateDoc(doc(db, 'academies', 'default', 'students', s.docId), { parentPassword: pin });
    }
    issued.push({ name: s.name, className: s.className || '', parentPhone: s.parentPhone || '', newPassword: pin });
    console.log(`  ✅ ${s.name}`);
  }
  const f = `새-학부모-비밀번호-${stamp().slice(0, 10)}.json`;
  fs.writeFileSync(f, JSON.stringify(issued, null, 1));
  console.log(`\n📋 새 비밀번호 목록: ${f}`);
  console.log('   ⚠️ 이 ' + issued.length + '가정은 지금 로그인할 수 없습니다. 반드시 개별 안내해 주세요.');
  process.exit(0);
}

// ── 3단계: 목록에서 비밀번호 제거 ───────────────────────
if (PHASE === 'strip') {
  const missing = students.filter(s => s.name && !pwDocs.has(s.name));
  if (missing.length) {
    console.log(`❌ 개인 문서가 없는 학생 ${missing.length}명: ${missing.map(s => s.name).join(', ')}`);
    console.log('   먼저 --phase=copy --apply 를 실행하세요. (지금 제거하면 비밀번호가 사라집니다)');
    process.exit(1);
  }
  const colTargets = students.filter(s => s.studentPassword !== undefined || s.parentPassword !== undefined);
  const blobTargets = blob.filter(s => s.studentPassword !== undefined || s.parentPassword !== undefined);
  console.log(`컬렉션에서 제거할 문서: ${colTargets.length}건`);
  console.log(`명부 블롭에서 제거할 항목: ${blobTargets.length}건 (현재 ${(JSON.stringify(blobData).length / 1024).toFixed(0)}KB)`);
  if (!APPLY) { console.log('\n드라이런 — 적용은 --apply'); process.exit(0); }
  backup();
  for (const s of colTargets) {
    await updateDoc(doc(db, 'academies', 'default', 'students', s.docId), {
      studentPassword: deleteField(), parentPassword: deleteField(), updatedAt: new Date().toISOString(),
    });
    console.log(`  ✅ 컬렉션 ${s.name}`);
  }
  const cleanedBlob = blob.map(({ studentPassword, parentPassword, ...rest }) => rest);
  await setDoc(blobRef, { ...blobData, value: JSON.stringify(cleanedBlob), updatedAt: new Date().toISOString() });
  console.log(`  ✅ 명부 블롭 → ${(JSON.stringify(cleanedBlob).length / 1024).toFixed(0)}KB`);
  console.log('\n3단계 완료 — 이제 목록 어디에도 비밀번호가 없습니다.');
  process.exit(0);
}

console.log('알 수 없는 단계:', PHASE);
process.exit(1);
