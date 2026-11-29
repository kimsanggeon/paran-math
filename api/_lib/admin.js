// 🔐 Firebase Admin SDK — 서버(Vercel 함수)와 관리 스크립트에서만 쓴다.
//    보안 규칙을 우회하므로 절대 브라우저 코드(src/)에서 import 하지 않는다.
//    자격 증명: 환경변수 FIREBASE_SERVICE_ACCOUNT = 서비스 계정 JSON (원문 또는 base64)
//    (에뮬레이터 테스트: FIRESTORE_EMULATOR_HOST 가 있으면 자격 증명 없이 연결)
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

export const PROJECT_ID = 'paran-math';

function loadServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT 환경변수가 없습니다');
  const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  const sa = JSON.parse(text);
  if (sa.project_id !== PROJECT_ID) throw new Error(`서비스 계정 프로젝트가 다릅니다: ${sa.project_id}`);
  return sa;
}

let cached = null;
export function admin() {
  if (cached) return cached;
  const emulated = !!process.env.FIRESTORE_EMULATOR_HOST;
  const app = getApps()[0] || initializeApp(emulated
    ? { projectId: PROJECT_ID }
    : { credential: cert(loadServiceAccount()), projectId: PROJECT_ID });
  const db = getFirestore(app);
  // 🌐 gRPC 대신 REST 로 Firestore 에 접근 — 2026-10-19 gRPC 경로가 'RESOURCE_EXHAUSTED: Quota exceeded' 로 전부 거절되어
  //    로그인·공유 보고서가 503 이 났다 (클라이언트 SDK(REST)는 정상). 서버리스에서는 REST 가 콜드스타트도 빠르다.
  //    (에뮬레이터에서는 REST 쿼리가 구글 자격 증명을 찾다 실패하므로 gRPC 그대로 둔다)
  if (!emulated) { try { db.settings({ preferRest: true }); } catch { /* 이미 설정된 경우 */ } }
  cached = { db, auth: getAuth(app) };
  return cached;
}
