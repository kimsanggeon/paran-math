// ─────────────────────────────────────────────────────────────
// 몰입관 웹앱 연동 설정
// 기존 몰입관 웹앱(같은 Firebase 프로젝트)의 컬렉션 구조에 맞춰 경로만 바꾸세요.
// ─────────────────────────────────────────────────────────────

// 몰입관 웹앱은 academies/default 아래에 학생·반을 두고 있으므로 기본값을 'default'로 맞춘다.
export const ACADEMY_ID = import.meta.env?.VITE_ACADEMY_ID || 'default';
export const ACADEMY_NAME = '파란수학학원 몰입관';

// 기존 앱이 학생을 top-level `students`에 두고 있다면 PATHS.students = () => ['students'] 처럼 수정
export const PATHS = {
  classes: (a) => ['academies', a, 'classes'],
  students: (a) => ['academies', a, 'students'],
  lessonChecks: (a) => ['academies', a, 'lessonChecks'],
  makeups: (a) => ['academies', a, 'makeupCredits'], // 보충 이수(차감) 기록
};

// 학생 문서에서 반을 가리키는 필드명 (지금은 사용하지 않음 — 반 배정은 classes.studentIds에 기록)
export const STUDENT_CLASS_FIELD = 'classId';

// 몰입관 웹앱이 유지하는 '가벼운 학생 명부' 문서 (window.storage의 'paran:students' 키)
//   · 이름·학년·반·퇴원여부만 들어 있어 218KB (학생 원본 컬렉션은 오답노트 포함 2.46MB)
//   · 수업체크는 이 문서를 읽기만 한다.
export const ROSTER_BLOB_DOC = 'paran__students';

// 📅 수업체크 정식 시행일 — 이 날짜 이전 기록은 '연습'으로 취급한다.
//   · 누적 보충·오답노트 누적·몰입의 탑 보너스 계산에서 제외 (모두 0에서 시작)
//   · 학생·학부모 화면(몰입관 웹앱 src/firebase.js의 LESSON_CHECK_LAUNCH)에도 나타나지 않는다.
export const LAUNCH_DATE = '2026-10-01';

export const lessonCheckId = (date, classId, studentId) => `${date}_${classId}_${studentId}`;

// 몰입관 웹앱(src/firebase.js)과 같은 프로젝트 설정.
// Firebase 웹 설정값은 공개되어도 되는 값이며(접근 제어는 보안 규칙이 담당), 몰입관 웹앱도 같은 방식이다.
// 환경변수를 주면 그쪽이 우선한다.
export const firebaseConfig = {
  apiKey: import.meta.env?.VITE_FIREBASE_API_KEY || 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: import.meta.env?.VITE_FIREBASE_AUTH_DOMAIN || 'paran-math.firebaseapp.com',
  projectId: import.meta.env?.VITE_FIREBASE_PROJECT_ID || 'paran-math',
  storageBucket: import.meta.env?.VITE_FIREBASE_STORAGE_BUCKET || 'paran-math.firebasestorage.app',
  messagingSenderId: import.meta.env?.VITE_FIREBASE_MESSAGING_SENDER_ID || '876432468378',
  appId: import.meta.env?.VITE_FIREBASE_APP_ID || '1:876432468378:web:0d921baad20f3522293223',
};

// 선생님 명단 문서 (이름·id — 비밀번호는 서버에만 있다)
export const TEACHERS_DOC = (a) => ['academies', a, 'data', 'teachers'];

// 🔐 로그인 서버 — 몰입관 웹앱의 /api/auth/* (이름+비밀번호 확인 → Firebase 커스텀 토큰)
export const AUTH_API = import.meta.env?.VITE_AUTH_API || 'https://paran-math.vercel.app';
// 🧪 로컬 에뮬레이터 테스트 (VITE_USE_EMULATORS=true 일 때만)
export const USE_EMULATORS = import.meta.env?.VITE_USE_EMULATORS === 'true';

export const hasFirebase = !!firebaseConfig.apiKey && import.meta.env?.VITE_FORCE_DEMO !== 'true';
