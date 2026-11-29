// 🔐 비밀번호 해시 — scrypt (Node 내장). 저장 형식: scrypt$N$r$p$salt(b64)$hash(b64)
import { scryptSync, randomBytes, timingSafeEqual, createHash } from 'node:crypto';

const N = 16384, R = 8, P = 1, KEYLEN = 32;

export function hashPassword(plain) {
  const salt = randomBytes(16);
  const hash = scryptSync(String(plain), salt, KEYLEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export function verifyPassword(plain, stored) {
  if (typeof stored !== 'string') return false;
  const [algo, n, r, p, saltB64, hashB64] = stored.split('$');
  if (algo !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = scryptSync(String(plain), Buffer.from(saltB64, 'base64'), expected.length, { N: +n, r: +r, p: +p });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// 평문끼리의 상수 시간 비교 (옛 평문 비밀번호 확인용)
export function plainEquals(a, b) {
  const x = createHash('sha256').update(String(a)).digest();
  const y = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(x, y);
}

// 옛 평문 값의 '지문' — 해시를 만든 뒤 옛 앱이 평문을 바꿨는지 알아보는 용도.
// 해시(scrypt)와 같은 솔트를 섞어 계정마다 다르게 만든다.
export function legacyFingerprint(plain, hashString) {
  const salt = typeof hashString === 'string' ? hashString.split('$')[4] || '' : '';
  return createHash('sha256').update(`paran-legacy-fp:${salt}:${plain}`).digest('base64');
}
