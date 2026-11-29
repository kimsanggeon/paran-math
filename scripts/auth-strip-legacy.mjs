// 🧹 옛 평문 비밀번호 삭제 — 보안 규칙 1단계 배포와 같은 날, 이전 스크립트 뒤에 실행
//   node scripts/auth-strip-legacy.mjs --key=키.json            ← 점검만 (기본)
//   node scripts/auth-strip-legacy.mjs --key=키.json --apply    ← 실제 삭제
//
// 지우는 것: storage/paran__pw__* 문서 · teachers[].password · settings.passwords
// 안전장치: 평문이 남아 있는 모든 계정이 '해시로 같은 비밀번호'를 갖고 있을 때만 진행한다.
//          하나라도 아니면 멈춘다 → 먼저 auth-migrate-secrets.mjs --apply 를 다시 실행.
import { FieldValue } from 'firebase-admin/firestore';
import { db, APPLY } from './lib/admin-env.mjs';
import { loadRoster, loadTeachers, loadLegacyAdminPasswords, loadSecret, resolveCredential, uidFor, keyToDocId } from '../api/_lib/accounts.js';

const LOCK = String.fromCharCode(0);
const real = (v) => typeof v === 'string' && v !== '' && !v.startsWith(LOCK);
const problems = [];
const ok = async (uid, legacy, label) => {
  if (!real(legacy)) return;
  const cred = resolveCredential(await loadSecret(db, uid), legacy);
  if (cred?.type !== 'hash') problems.push(label);
};

// 1) 학생·학부모 — 명부에 없는 옛 문서(퇴원·개명)까지 전부
const pwDocs = (await db.collection('storage').where('__name__', '>=', 'paran__pw__').where('__name__', '<', 'paran__pw__').get()).docs;
const byDocId = new Map((await loadRoster(db)).map((s) => [keyToDocId(`paran:pw:${s.name}`), s]));
for (const d of pwDocs) {
  const st = byDocId.get(d.id);
  let v = {}; try { v = JSON.parse(d.data().value || '{}'); } catch {}
  if (!st) continue; // 명부에 없는 이름 — 로그인 대상이 아니므로 그냥 삭제
  if (st.status === 'withdrawn' || st.status === 'transferred') continue;
  await ok(uidFor.student(st.id), v.studentPassword, `학생 ${st.name}`);
  await ok(uidFor.parent(st.id), v.parentPassword, `학부모 ${st.name}`);
  if (!real(v.parentPassword) && !(await loadSecret(db, uidFor.parent(st.id)))?.hash) problems.push(`학부모 ${st.name} (기본 0000 해시 없음)`);
}
// 2) 선생님·관리자
const teachers = await loadTeachers(db);
for (const t of teachers) await ok(uidFor.teacher(t.id), t.password, `선생님 ${t.name}`);
const adminPw = await loadLegacyAdminPasswords(db);
for (const k of Object.keys(adminPw)) if (['superadmin', 'director', 'directorReadonly'].includes(k)) await ok(uidFor.admin(k), adminPw[k], `관리자 ${k}`);

console.log('════ 🧹 옛 평문 비밀번호 정리 ' + (APPLY ? '(실제 삭제)' : '(점검만 — --apply 로 삭제)') + ' ════');
console.log(`비밀번호 문서 ${pwDocs.length}개 · 선생님 비밀번호 ${teachers.filter((t) => t.password !== undefined).length}개 · 관리자 비밀번호 ${Object.keys(adminPw).length}개`);
if (problems.length) {
  console.log(`⛔ 해시가 없거나 평문과 다른 계정 ${problems.length}개 — 삭제하지 않고 멈춥니다:`);
  problems.forEach((p) => console.log('   · ' + p));
  console.log('   → node scripts/auth-migrate-secrets.mjs --key=... --apply 를 먼저 실행하세요.');
  process.exit(1);
}
console.log('✅ 모든 계정이 해시로 로그인 가능합니다.');
if (!APPLY) process.exit(0);

let n = 0;
for (let i = 0; i < pwDocs.length; i += 400) {
  const batch = db.batch();
  pwDocs.slice(i, i + 400).forEach((d) => { batch.delete(d.ref); n++; });
  await batch.commit();
}
await db.doc('academies/default/data/teachers').update({
  teachers: teachers.map(({ password, ...rest }) => rest),
  updatedAt: new Date().toISOString(),
});
await db.doc('academies/default/data/settings').update({ passwords: FieldValue.delete() }).catch(() => {});
console.log(`🗑️ 비밀번호 문서 ${n}개 삭제 · 선생님 비밀번호 칸 삭제 · 설정 비밀번호 삭제 완료`);
process.exit(0);
