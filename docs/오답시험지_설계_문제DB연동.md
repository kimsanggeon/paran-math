# 오답 시험지 만들기 — 설계 (문제 DB 연동 4단계)

> 작성 2026-11-14. 1~3단계(서버 통로 `api/problembank.js`, 교재 학기 `term`, 연결 결과 `bank` 필드)는 구현됨.
> 이 문서는 4단계 "오답 시험지 만들기"의 설계와, 그에 필요한 **문제 DB 쪽 함수 목록**이다.

## 1. 지금 저장되는 데이터 (오답 노트 항목 하나)

```js
{
  textbook, customTextbook, page, problemNumber,   // 기존
  grade, semester, unit, type /* 오답 원인 */, conquered, ...
  term: 'M1-2',            // 새로: 교재 학년·학기 (오답 추가 창에서 선택, 기본값 = 학생 학년 + 현재 학기)
  bank: {                  // 새로: 문제 DB 연결 결과 ('🧩 문제 DB 와 연결' 버튼)
    status,                //   연결됨 / 교재없음 / 쪽미등록 / 번호없음 / 번호해석실패
    term, termGuessed,     //   맞출 때 쓴 학기, 추정했는지 (term 없고 grade·semester도 없을 때 기록 월로 추정)
    textbookId, itemId, typeId, typeName, difficulty,
    misconceptions: [{ id, name, wrong }],
    matchedAt
  }
}
```

- 정답·문제 본문은 학생 문서에 **저장하지 않는다** (학생·학부모가 읽는 문서이므로). 정답은 시험지를 만들 때 서버에서 받아 강사용 출력에만 쓴다.
- 문제 DB 로는 교재명·학기·쪽·번호만 간다 (서버 `cleanNote` 가 네 칸만 골라 다시 만든다).

## 2. 화면 흐름 (오답 노트 탭 → 학생 선택 → "📄 오답 시험지")

1. 조건 고르기: 교재(여러 개), 기간(수업일/기록일 기준 시작~끝), **미정복만**(`conquered=false`, 기본 켬), 문항 수 상한.
2. 대상 오답 목록 미리보기: `bank.status` 별로 묶어 보여 준다.
   - `연결됨` → 시험지에 들어감.
   - 그 외 → "문제 DB 미등록 (쪽·번호만 출력)" 회색 표시. 재풀이 지시서에는 들어가지만 쌍둥이 문제는 못 만든다.
   - `bank` 가 없거나 오래된 항목은 먼저 자동으로 `match` 를 한 번 돌린다.
3. 출력 A — **재풀이 지시서** (학생용 + 강사용 2장)
   - 학생용: `교재 · 쪽 · 번호` 표, 유형 이름, 체크 칸. 문제 본문 없음(저작권).
   - 강사용: 같은 표 + 정답 + 오개념 꼬리표. 정답은 서버 `match` 응답의 `answer` 를 그 자리에서만 쓴다.
4. 출력 B — **쌍둥이 문제지**
   - 연결된 오답들의 `typeId` · `misconceptions[].id` 를 모아 서버에 요청 → 같은 유형·오개념을 겨냥한 **창작 문항**(사용가능만) 본문을 받는다.
   - 오답 1개당 1~2문항, 이미 이 학생에게 낸 창작 문항은 빼고(아래 '출제 이력'), 같은 문항 중복 없이.
   - 문제지(학생용) + 정답·해설(강사용). 그림은 `figure_svg` 를 그대로 넣는다.
   - **각 쌍둥이 문제 옆에 원래 틀린 문제의 위치를 표시** (원장 요청 2026-11-15):
     예) `3. (쌍둥이 · 원래 틀린 문제: 수학의 바이블 개념 p.14 6번 · 유형: 중점·삼등분점 사이의 관계식)`
     → 문제 DB 함수 ①의 응답 `key`(=오답 노트 id)로 오답 노트의 교재·쪽·번호를 찾아 붙인다. 원문은 싣지 않으므로 저작권 문제 없음.
     강사용에는 같은 표시 + 겨냥한 오개념 + 원래 문제의 정답을 함께 둔다.
   - 인쇄는 기존 오답 보고서처럼 HTML → 새 창 인쇄(A4).
5. 출제 이력: 학생 문서에 `twinSheets: [{ id, createdAt, creativeIds: [...], noteIds: [...] }]` 를 남긴다 (학생 정보는 몰입관에만). 다음 시험지 때 같은 창작 문항을 피하는 데 쓴다.
6. 채점 결과(선택): 쌍둥이 문항을 맞히면 원래 오답의 `reviewHistory` 에 성공 1회로 넣는다 → 기존 복습·정복 흐름을 그대로 탄다.

## 3. 몰입관 쪽 작업 (다음 세션)

- `api/problembank.js` 에 `action: 'twins'` 추가 → 아래 문제 DB 함수 ① 호출. 응답은 강사 계정에만.
- 새 컴포넌트 `src/WrongNoteExamSheet.jsx` (App.jsx 에는 버튼·모달 연결 몇 줄만).
- 기존 `textbook: '시험'`, `autoImported` 흐름은 건드리지 않는다.

## 4. 문제 DB 쪽에 필요한 함수 (문제 DB 세션에 요청할 목록)

모두 `security definer`, 호출 허용은 `match_wrong_notes` 와 같게 (원장 / `service_role` / DB 직접 접속). 학생 정보는 받지 않는다.

| # | 함수 (제안 이름) | 입력 | 출력 | 용도 |
|---|---|---|---|---|
| ① | `analysis.twin_problems(p_targets jsonb, p_exclude bigint[], p_per_target int default 1)` | `[{"key":"노트id","type_id":"…","misconception_ids":["…"],"difficulty":2}]` | `key, creative_id, match_kind(오개념일치/유형일치/단원일치), format, stem_latex, choices, figure_svg, answer, solution_latex, difficulty` | 쌍둥이 문제지 본문. **review_status='사용가능'만**, `p_exclude`(이미 낸 문항) 제외, 오개념 일치 > 유형 일치 > 같은 단원 순으로 고른다. 한 시험지 안에서 같은 문항 중복 금지. |
| ② | `analysis.twin_coverage(p_targets jsonb)` | ①과 같은 `type_id`·`misconception_ids` 목록 | `key, available_count` | 시험지 만들기 전 미리보기 — "이 오답은 쌍둥이 문제가 아직 없음" 표시, 창작 우선순위 파악. |
| ③ | `analysis.answers_for_items(p_item_ids bigint[])` | 연결된 `item_id` 목록 | `item_id, answer` | 강사용 정답지. (지금은 `match_wrong_notes` 를 다시 불러도 되므로 **선택 사항**) |
| ④ | `analysis.creative_demand()` (또는 보고용 뷰) | 없음 (몰입관이 `typeId`·오개념별 **건수만** 넘기는 `p_counts jsonb` 형태도 가능) | `type_id, misconception_id, wrong_count, available_count` | 어떤 유형·오개념에 창작 문항이 부족한지 → 창작 우선순위. 학생 식별 정보 없이 건수만. **선택 사항** |

추가 확인 요청:
- 창작 문항 ↔ 유형·오개념 연결표가 어느 테이블인지 (`creative.lineage` / `analysis.item_*` 중) 확인 후 ①에서 사용.
- `analysis` 스키마가 Data API 노출 목록에 들어 있어야 함 (`match_wrong_notes` 와 같음).
- 새 교재 색인 등록 우선순위(분석 문서 기준): 바이블 개념 M1-1 → 쎈 M1-1 → 쎈 M3-1 → 바이블 M2-1. 지금은 바이블 M1-2 만 있어 실제 오답 대부분이 `교재없음` 으로 나온다.
