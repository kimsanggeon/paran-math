// POST /api/auth/login — 이름+비밀번호를 서버에서 확인하고 Firebase 커스텀 토큰을 발급한다.
//   body: { kind: 'student'|'parent'|'teacher'|'director'|'director-readonly'|'superadmin',
//           name?(학생·학부모·수업체크 선생님), teacherId?(몰입관 선생님), password }
//   200 { token, profile }  → 클라이언트는 signInWithCustomToken(auth, token)
//   401 invalid · 403 withdrawn|transferred · 429 locked · 400 bad_request · 503 unavailable
import { admin } from '../_lib/admin.js';
import { cors, jsonBody, clientIp } from '../_lib/http.js';
import { checkLogin, writeSecret, throttleStatus, recordFailure, clearFailures } from '../_lib/accounts.js';

const KINDS = ['student', 'parent', 'teacher', 'director', 'director-readonly', 'superadmin'];

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  const { kind, name, teacherId, password } = jsonBody(req);
  if (!KINDS.includes(kind) || typeof password !== 'string') return res.status(400).json({ error: 'bad_request' });

  let db, auth;
  try { ({ db, auth } = admin()); } catch (e) {
    console.error('auth/login admin init:', e.message);
    return res.status(503).json({ error: 'unavailable' });
  }
  const ip = clientIp(req);
  try {
    const ipLock = await throttleStatus(db, 'ip', ip);
    if (ipLock.locked) return res.status(429).json({ error: 'locked', retryAfterSec: ipLock.retryAfterSec });

    // 계정 단위 잠금은 계정을 찾은 뒤에 확인 (잠겨 있으면 비밀번호가 맞아도 거절)
    const result = await checkLogin(db, { kind, name, teacherId, password });
    if (result.accountKey) {
      const acc = await throttleStatus(db, 'account', result.accountKey);
      if (acc.locked) return res.status(429).json({ error: 'locked', retryAfterSec: acc.retryAfterSec });
    }
    if (!result.ok) {
      if (result.code === 'invalid') {
        await Promise.all([
          recordFailure(db, 'ip', ip),
          result.accountKey ? recordFailure(db, 'account', result.accountKey) : null,
        ]);
        return res.status(401).json({ error: 'invalid' });
      }
      if (result.code === 'withdrawn' || result.code === 'transferred') return res.status(403).json({ error: result.code });
      return res.status(400).json({ error: 'bad_request' });
    }

    await clearFailures(db, 'account', result.accountKey);
    // 옛 평문으로 확인됐으면 해시로 옮겨 둔다 (지문을 남겨, 옛 평문이 그대로인 동안은 해시가 우선)
    if (result.migrate) {
      await writeSecret(db, result.migrate.uid, result.migrate.plain, { legacyPlain: result.migrate.legacyPlain, by: 'login-migrate' })
        .catch((e) => console.warn('auth/login migrate:', e.message));
    }
    const token = await auth.createCustomToken(result.uid, result.claims);
    return res.status(200).json({ token, profile: { uid: result.uid, ...result.profile } });
  } catch (e) {
    console.error('auth/login:', e);
    return res.status(503).json({ error: 'unavailable' });
  }
}
