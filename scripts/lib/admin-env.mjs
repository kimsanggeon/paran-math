// 관리 스크립트용 Admin SDK 연결 — 서비스 계정 키 파일 경로를 받는다 (값은 출력하지 않음)
//   node scripts/xxx.mjs --key=C:\경로\paran-math-service-account.json
//   또는 환경변수 GOOGLE_APPLICATION_CREDENTIALS / FIREBASE_SERVICE_ACCOUNT
//   ⚠️ 키 파일은 OneDrive·저장소 밖에 두세요.
import { readFileSync } from 'node:fs';

const arg = process.argv.find((a) => a.startsWith('--key='));
const keyPath = arg ? arg.slice(6) : process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!process.env.FIREBASE_SERVICE_ACCOUNT && !process.env.FIRESTORE_EMULATOR_HOST) {
  if (!keyPath) {
    console.error('서비스 계정 키가 필요합니다: --key=경로.json (또는 GOOGLE_APPLICATION_CREDENTIALS)');
    process.exit(2);
  }
  process.env.FIREBASE_SERVICE_ACCOUNT = readFileSync(keyPath, 'utf8');
}
const { admin } = await import('../../api/_lib/admin.js');
export const { db, auth } = admin();
export const APPLY = process.argv.includes('--apply');
