// 🔐 몰입관 웹앱 로그인 — 비밀번호는 서버(/api/auth/login)에서 확인하고, 받은 커스텀 토큰으로
//    Firebase Authentication에 로그인한다. 보안 규칙은 이 로그인(토큰의 role·sid)으로 접근을 판단한다.
import { getApps, getApp, initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signOut, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
import { loadFirebaseConfig } from './firebase';

const app = getApps().length ? getApp() : initializeApp(loadFirebaseConfig());
export const auth = getAuth(app);
// 🧪 로컬 테스트 전용 (VITE_USE_EMULATORS=true)
if (import.meta.env?.VITE_USE_EMULATORS === 'true') connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });

// 서버가 응답하지 않을 때(배포 직후 환경변수 누락 등)만 true — 틀린 비밀번호와 구분한다
export class AuthUnavailableError extends Error {}

const MESSAGES = {
  invalid: '이름 또는 비밀번호가 올바르지 않습니다.',
  withdrawn: '퇴원 처리된 학생입니다. 로그인이 제한됩니다.',
  transferred: '관이동 처리된 학생입니다. 로그인이 제한됩니다.',
};

// kind: 'student'|'parent'|'teacher'|'director'|'director-readonly'|'superadmin'
// 성공: profile { uid, role, studentId?, teacherId?, name } / 실패: Error(message) 또는 AuthUnavailableError
export async function paranSignIn(kind, { name, teacherId, password }) {
  let res;
  try {
    res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, name, teacherId, password }),
    });
  } catch (e) {
    throw new AuthUnavailableError('서버에 연결할 수 없습니다.');
  }
  let body = {};
  try { body = await res.json(); } catch (e) {}
  if (res.status === 200 && body.token) {
    await signInWithCustomToken(auth, body.token);
    return body.profile;
  }
  if (res.status === 429) {
    const min = Math.max(1, Math.ceil((body.retryAfterSec || 900) / 60));
    throw new Error(`비밀번호를 여러 번 틀려 잠시 잠겼습니다. ${min}분 뒤에 다시 시도해 주세요.`);
  }
  if (MESSAGES[body.error]) throw new Error(MESSAGES[body.error]);
  throw new AuthUnavailableError(`로그인 서버 오류 (${res.status})`);
}

export async function paranSignOut() {
  try { await signOut(auth); } catch (e) {}
}

export const onParanAuth = (cb) => onAuthStateChanged(auth, cb);

// 선생님·원장이 비밀번호를 바꾼다 (서버가 해시로만 저장)
//   payload: { target:'students', updates:[{studentId, studentPassword?, parentPassword?}] }
//          | { target:'teacher', teacherId, password }
//          | { target:'admin', key, password, currentPassword? }
export async function setPasswordsOnServer(payload) {
  const user = auth.currentUser;
  if (!user) throw new Error('다시 로그인한 뒤 비밀번호를 바꿔 주세요.');
  const res = await fetch('/api/auth/set-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
    body: JSON.stringify(payload),
  });
  let body = {};
  try { body = await res.json(); } catch (e) {}
  if (res.ok) return body;
  if (body.error === 'wrong_current') throw new Error('현재 비밀번호가 일치하지 않습니다.');
  if (body.error === 'forbidden') throw new Error('이 비밀번호를 바꿀 권한이 없습니다.');
  if (body.error === 'unauthenticated') throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
  if (body.error === 'bad_request') throw new Error('비밀번호는 4~64자로 입력해 주세요.');
  throw new Error(`비밀번호 저장 실패 (${res.status})`);
}

// 👪 학부모 커뮤니티 — 글·비밀글·답글은 서버(/api/community)만 읽고 쓴다
//   action: 'list' | 'create' {title, content, secret} | 'reply' {id, content} | 'delete' {id}
export async function communityApi(action, payload = {}) {
  const user = auth.currentUser;
  if (!user) throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
  let res;
  try {
    res = await fetch('/api/community', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await user.getIdToken()}` },
      body: JSON.stringify({ action, ...payload }),
    });
  } catch (e) { throw new Error('서버에 연결할 수 없습니다. 잠시 뒤 다시 시도해 주세요.'); }
  let body = {};
  try { body = await res.json(); } catch (e) {}
  if (res.ok) return body;
  if (body.error === 'unauthenticated') throw new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
  if (body.error === 'forbidden') throw new Error('권한이 없습니다.');
  if (body.error === 'too_many') throw new Error('오늘은 더 쓸 수 없습니다. 내일 다시 시도해 주세요.');
  if (body.error === 'not_found') throw new Error('삭제된 글입니다.');
  if (body.error === 'bad_request') throw new Error('제목과 내용을 입력해 주세요.');
  throw new Error(`게시판 서버 오류 (${res.status})`);
}

// 로그인 화면의 선생님 목록 (이름·id만)
export async function fetchTeacherNames() {
  try {
    const res = await fetch('/api/auth/teachers');
    if (!res.ok) return null;
    const body = await res.json();
    return Array.isArray(body.teachers) ? body.teachers : null;
  } catch (e) { return null; }
}
