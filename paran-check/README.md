# 몰입관 수업체크

파란수학학원 몰입관 강사용 수업 중 체크 웹앱 (React + Firebase + Vercel).
입실 체크 → 수업 중 → 마무리 → 리포트(학부모 안내문) 순서로 탭 몇 번에 기록합니다.

## 실행
```bash
npm install
cp .env.example .env.local   # 몰입관 웹앱과 같은 Firebase 값 입력 (비워두면 데모 모드)
npm run dev
```

## 폴더
- `src/config/checkItems.js` — 체크 항목·라벨·플래그 기준 (여기만 고치면 전체 반영)
- `src/config/integration.js` — 몰입관 웹앱 컬렉션 경로·필드명 맞추기
- `src/data/` — 저장소 (firebaseStore: Firestore 실시간 / demoStore: 브라우저 저장)
- `src/lib/logic.js` — 완료 판정, 주의 플래그, 정답률 구간, 학부모 안내문 생성
- `integration/` — 몰입관 웹앱에 복사할 파일 (학생 카드, 구독 훅, EXP 계산, 보안 규칙, 인덱스)
- `docs/연동가이드.md` — 체크 항목 설명, 데이터 구조, 연동 절차
- `public/` — PWA 설정 (manifest·서비스워커·아이콘)
- `build-demo.mjs` — Firebase 없이 단일 HTML 데모 빌드 (node build-demo.mjs, esbuild 필요)
