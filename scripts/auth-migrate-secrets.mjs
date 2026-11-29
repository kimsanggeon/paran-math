// 🔐 평문 비밀번호 → 해시(authSecrets) 일괄 이전  (비밀번호 값은 절대 출력하지 않음)
//   node scripts/auth-migrate-secrets.mjs --key=키.json            ← 점검만 (기본)
//   node scripts/auth-migrate-secrets.mjs --key=키.json --apply    ← 실제 기록
//
// · 옛 평문은 지우지 않는다 (옛 버전 앱이 계속 로그인할 수 있도록). 지우는 건 auth-strip-legacy.mjs.
// · 이미 해시가 있고 그 해시가 현재 평문과 짝이 맞으면(지문 일치) 건너뛴다 — 여러 번 돌려도 안전.
// · 비밀번호 문서는 있는데 값이 비어 옛 앱이 '0000'을 받아 주던 학부모 계정은 '0000' 해시를 만들고
//   defaultPin 표시를 남긴다 (정리 후에도 같은 비밀번호로 들어올 수 있도록 · 원장이 바꿔 주어야 할 목록).
import { db, APPLY } from './lib/admin-env.mjs';
import {
  loadRoster, loadLegacyStudentPw, loadTeachers, loadLegacyAdminPasswords, loadSecret,
  resolveCredential, writeSecret, uidFor,
} from '../api/_lib/accounts.js';

const LOCK = String.fromCharCode(0);
const real = (v) => typeof v === 'string' && v !== '' && !v.startsWith(LOCK);
const plan = []; // { uid, label, plain, legacyPlain, meta }
const report = { students: 0, noPwDoc: [], defaultPin: [], alreadyHashed: 0, adminMissing: [], teachers: 0 };

async function consider(uid, label, legacyPlain, meta) {
  const secret = await loadSecret(db, uid);
  const cred = resolveCredential(secret, legacyPlain);
  if (cred?.type === 'hash') { report.alreadyHashed++; return; }
  if (!real(legacyPlain)) return;
  plan.push({ uid, label, plain: legacyPlain, legacyPlain, meta });
}

const roster = await loadRoster(db);
for (const st of roster) {
  if (st.status === 'withdrawn' || st.status === 'transferred') continue;
  report.students++;
  const sid = String(st.id);
  const pw = await loadLegacyStudentPw(db, st.name).catch(() => null);
  if (!pw) { report.noPwDoc.push(st.name); continue; }
  await consider(uidFor.student(sid), `학생 ${st.name}`, pw.studentPassword, { studentId: sid });
  if (real(pw.parentPassword) && pw.parentPassword !== '0000') {
    await consider(uidFor.parent(sid), `학부모 ${st.name}`, pw.parentPassword, { studentId: sid });
  } else {
    // 옛 규칙: parentPassword || '0000'
    report.defaultPin.push(st.name);
    const secret = await loadSecret(db, uidFor.parent(sid));
    if (!secret?.hash || (real(pw.parentPassword) && resolveCredential(secret, pw.parentPassword)?.type !== 'hash')) {
      plan.push({ uid: uidFor.parent(sid), label: `학부모 ${st.name} (기본 0000)`, plain: '0000', legacyPlain: pw.parentPassword, meta: { studentId: sid, defaultPin: true } });
    }
  }
}

const teachers = await loadTeachers(db);
report.teachers = teachers.length;
for (const t of teachers) await consider(uidFor.teacher(t.id), `선생님 ${t.name}`, t.password, {});

const adminPw = await loadLegacyAdminPasswords(db);
for (const key of ['superadmin', 'director', 'directorReadonly']) {
  if (!real(adminPw[key]) && !(await loadSecret(db, uidFor.admin(key)))?.hash) report.adminMissing.push(key);
  await consider(uidFor.admin(key), `관리자 ${key}`, adminPw[key], {});
}

console.log('════ 🔐 비밀번호 해시 이전 ' + (APPLY ? '(실제 기록)' : '(점검만 — --apply 로 기록)') + ' ════');
console.log(`재원생 ${report.students}명 · 선생님 ${report.teachers}명 · 이미 해시 완료 ${report.alreadyHashed}계정`);
console.log(`이번에 해시로 옮길 계정: ${plan.length}개`);
plan.forEach((p) => console.log(`   · ${p.label}`));
if (report.noPwDoc.length) console.log(`⚠️ 비밀번호 문서가 없어 로그인 불가인 재원생 ${report.noPwDoc.length}명: ${report.noPwDoc.join(', ')}`);
if (report.defaultPin.length) console.log(`⚠️ 학부모 비밀번호가 기본값 0000인 학생 ${report.defaultPin.length}명 (원장님이 바꿔 주세요): ${report.defaultPin.join(', ')}`);
if (report.adminMissing.length) console.log(`⚠️ 비밀번호가 저장되지 않아 로그인할 수 없게 되는 관리자 계정: ${report.adminMissing.join(', ')} (옛 앱은 하드코딩 기본값을 받아 줬음)`);

if (APPLY) {
  for (const p of plan) await writeSecret(db, p.uid, p.plain, { legacyPlain: p.legacyPlain, by: 'migrate-script', meta: p.meta });
  console.log(`✅ ${plan.length}개 계정 해시 기록 완료`);
}
process.exit(0);
