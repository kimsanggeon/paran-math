// 🔑 계정 비밀번호를 서버(authSecrets, 해시)에 직접 정한다 — 관리자 계정 최초 설정·분실 복구용
//   node scripts/auth-set-password.mjs --key=C:\keys\paran-math-sa.json --account=superadmin
//   --account = superadmin | director | directorReadonly | teacher:<선생님id> | student:<학생id> | parent:<학생id>
//   비밀번호는 화면에 보이지 않게 두 번 입력받는다 (또는 환경변수 ADMIN_PW). 콘솔·파일에 남기지 않는다.
//   관리자 계정(superadmin·director·directorReadonly)은 8자 이상.
import readline from 'node:readline';
import { db, auth } from './lib/admin-env.mjs';
import {
  uidFor, writeSecret, loadLegacyAdminPasswords, legacyTeacherPassword, findStudentById, loadLegacyStudentPw, loadTeachers,
} from '../api/_lib/accounts.js';

const arg = (process.argv.find((a) => a.startsWith('--account=')) || '').slice(10);
const fail = (m) => { console.error('⛔ ' + m); process.exit(2); };
if (!arg) fail('--account=superadmin|director|directorReadonly|teacher:<id>|student:<id>|parent:<id> 가 필요합니다');

let uid, label, legacyPlain, minLen = 4;
const [kind, id] = arg.includes(':') ? [arg.slice(0, arg.indexOf(':')), arg.slice(arg.indexOf(':') + 1)] : [arg, null];
if (['superadmin', 'director', 'directorReadonly'].includes(kind)) {
  uid = uidFor.admin(kind); label = `관리자 ${kind}`; minLen = 8;
  legacyPlain = (await loadLegacyAdminPasswords(db))[kind];
} else if (kind === 'teacher') {
  const t = (await loadTeachers(db)).find((x) => String(x.id) === String(id));
  if (!t) fail(`선생님 id "${id}"를 teachers 문서에서 찾지 못했습니다`);
  uid = uidFor.teacher(t.id); label = `선생님 ${t.name}`;
  legacyPlain = await legacyTeacherPassword(db, t.id);
} else if (kind === 'student' || kind === 'parent') {
  const st = await findStudentById(db, id);
  if (!st) fail(`학생 id "${id}"를 명부에서 찾지 못했습니다`);
  uid = kind === 'student' ? uidFor.student(st.id) : uidFor.parent(st.id);
  label = `${kind === 'student' ? '학생' : '학부모'} ${st.name}`;
  legacyPlain = (await loadLegacyStudentPw(db, st.name).catch(() => null))?.[kind === 'student' ? 'studentPassword' : 'parentPassword'];
} else fail(`알 수 없는 계정: ${arg}`);

// 화면에 표시하지 않는 입력
function askHidden(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(q)) rl.output.write(q); };
    rl.question(q, (v) => { rl.close(); process.stdout.write('\n'); resolve(v); });
  });
}

let pw = process.env.ADMIN_PW;
if (pw === undefined) {
  if (!process.stdin.isTTY) fail('터미널에서 실행하거나 환경변수 ADMIN_PW 로 비밀번호를 주세요');
  pw = await askHidden(`${label} 새 비밀번호: `);
  const again = await askHidden('한 번 더: ');
  if (pw !== again) fail('두 비밀번호가 다릅니다');
}
if (typeof pw !== 'string' || pw.length < minLen || pw.length > 64 || /[\u0000-\u001f]/.test(pw)) fail(`비밀번호는 ${minLen}~64자로 정해 주세요`);

await writeSecret(db, uid, pw, { legacyPlain, by: 'admin-script' });
await auth.revokeRefreshTokens(uid).catch(() => {}); // 기존 로그인 세션은 끊는다 (사용자 기록이 없으면 무시)
console.log(`✅ ${label} 비밀번호를 서버에 저장했습니다 (해시). 이제 새 비밀번호로 로그인하세요.`);
process.exit(0);
