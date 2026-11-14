# -*- coding: utf-8 -*-
"""
파란수학학원 몰입관 — 학부모님께 드리는 프로그램 안내 (워드 3페이지)
  · 개념 학습: 개념꼬리(예습) → 학원 수업(정착) → 개념꼬리(복습)의 3단 순환
  · 핵심 프로그램 6종: 개념노트 · 백지테스트 · 오답노트 · 일일테스트 · 주간테스트 · 월말테스트
  · 월말테스트는 개별 정밀 분석 보고서 발송 (주간테스트도 준비 중)
  · 테스트 오답은 스스로 풀 수 있을 때까지 끝까지 추적
실행: python scripts/make-parent-program-doc.py
"""
import io, os, datetime

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'docs')
os.makedirs(OUT, exist_ok=True)
today = datetime.date.today().strftime('%Y년 %m월 %d일')
stamp = datetime.date.today().strftime('%Y%m%d')

STYLE = """
@page { margin: 1.4cm 1.3cm; }
body { font-family:'Pretendard','Malgun Gothic','맑은 고딕',sans-serif; color:#111827; line-height:1.5; font-size:9.5pt; letter-spacing:-0.18pt; }
h1 { color:#1e3a8a; font-size:18pt; font-weight:800; margin:0 0 3pt; padding-bottom:4pt; border-bottom:1.4pt solid #1e3a8a; }
.sub { color:#64748b; font-size:8.5pt; margin:0 0 8pt; }
.lead { font-size:10pt; color:#334155; line-height:1.6; margin:6pt 0 8pt; }
h2 { font-size:12pt; font-weight:800; margin:12pt 0 5pt; padding:5pt 9pt; background:#eff6ff; border-left:4pt solid #2563eb; color:#1e3a8a; }
h2.g { background:#f0fdf4; border-left-color:#059669; color:#065f46; }
h2.o { background:#fffbeb; border-left-color:#d97706; color:#92400e; }
h3 { font-size:10pt; font-weight:800; color:#0f172a; margin:9pt 0 3pt; }
p { margin:4pt 0; }
.quote { border-left:4pt solid #fbbf24; background:#fffbeb; padding:7pt 12pt; margin:7pt 0; font-size:11pt; font-weight:800; color:#78350f; text-align:center; }
.box { border:0.7pt solid #cbd5e1; background:#f8fafc; padding:7pt 10pt; margin:5pt 0 7pt; font-size:9pt; }
.box b { color:#1e3a8a; }
.warn { border:0.9pt solid #fca5a5; background:#fef2f2; padding:7pt 10pt; margin:5pt 0 7pt; font-size:9pt; }
.warn b { color:#991b1b; }
.okbox { border:0.9pt solid #86efac; background:#f0fdf4; padding:7pt 10pt; margin:5pt 0 7pt; font-size:9pt; }
.okbox b { color:#065f46; }
table { width:100%; border-collapse:collapse; margin:5pt 0 7pt; }
th { background:#1e3a8a; color:#fff; font-size:8.5pt; font-weight:700; padding:4pt 3pt; border:0.5pt solid #1e3a8a; text-align:center; }
td { padding:4pt 6pt; border:0.5pt solid #cbd5e1; font-size:9pt; vertical-align:top; }
td.c { text-align:center; }
tr.alt td { background:#f8fafc; }
ul { margin:4pt 0 6pt; padding-left:16pt; }
li { margin:2pt 0; }
.cycle { border:0.8pt solid #93c5fd; background:#eff6ff; padding:8pt 11pt; margin:6pt 0 8pt; }
.cycle .st { font-size:9.5pt; margin:4pt 0; }
.cycle .n { display:inline-block; background:#2563eb; color:#fff; font-weight:800; padding:1pt 7pt; border-radius:8pt; font-size:8.5pt; margin-right:5pt; }
.step { border:0.7pt solid #cbd5e1; border-left:4pt solid #2563eb; padding:5pt 10pt; margin:4pt 0; font-size:9pt; }
.note { font-size:8pt; color:#6b7280; margin:2pt 0 6pt; }
.foot { margin-top:12pt; padding-top:6pt; border-top:0.7pt solid #cbd5e1; color:#94a3b8; font-size:7.5pt; text-align:center; }
.pb { page-break-before:always; }
"""

HTML = f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<title>파란수학학원 몰입관 프로그램 안내</title><style>{STYLE}</style></head><body>

<h1>파란수학학원 몰입관<br/>학부모님께 드리는 프로그램 안내</h1>
<p class="sub">저희가 아이와 무엇을 하고 있는지 · {today}</p>

<div class="quote">"설명할 수 있어야, 아는 것이다"</div>

<p class="lead">답은 맞히는데 왜 그런지는 말하지 못하는 아이가 많습니다.
객관식은 다섯 개 중 하나를 고르는 것이라 <b>몰라도 맞을 수 있고 찍어도 20%는 맞습니다.</b>
그래서 점수는 괜찮은데 학년이 올라가면서 갑자기 무너집니다. 쌓인 것이 아니라 <b>넘어간 것</b>이기 때문입니다.</p>
<p>저희 프로그램은 전부 <b>"넘어가지 않게 하는 것"</b> 하나를 향해 있습니다.</p>

<h2>① 개념은 세 번 만납니다 — 예습 · 수업 · 복습</h2>
<p>같은 개념을 <b>서로 다른 방식으로 세 번</b> 만나게 합니다. 한 번 배우고 지나가면 잊히기 때문입니다.</p>

<div class="cycle">
  <p class="st"><span class="n">1</span><b>미리 만나기 — 개념꼬리</b><br/>
  진도 나갈 개념을 <b>수업 전에</b> 온라인 프로그램 '개념꼬리'로 먼저 만납니다.
  아이는 낯선 개념을 혼자 더듬어 보고 옵니다. 빈손으로 수업에 오지 않습니다.</p>
  <p class="st"><span class="n">2</span><b>제대로 만나기 — 학원 수업</b><br/>
  선생님과 <b>같은 개념을 다시</b> 배웁니다. 미리 더듬어 본 아이는 "어디가 어려웠는지"를 알고 오기 때문에,
  같은 설명을 들어도 훨씬 깊이 들어갑니다.</p>
  <p class="st"><span class="n">3</span><b>다시 만나기 — 개념꼬리 복습</b><br/>
  시간이 지난 뒤 <b>개념꼬리로 돌아가 복습</b>합니다. 잊을 만할 때 다시 만나야 오래 남습니다.</p>
</div>

<h3>개념꼬리는 어떤 프로그램인가</h3>
<p>2022 개정 교육과정 중1~중3 과정의 온라인 개념 학습 프로그램입니다.
<span class="note">math-concept-tail.vercel.app</span></p>
<p>핵심 생각은 한 문장입니다. <b>수학은 단원이 아니라 생각의 사슬이다.</b>
아이들은 "이번 단원 끝났다"고 말하지만, 실제 수학은 앞의 생각이 뒤의 생각을 만듭니다.
정수와 유리수를 모르면 일차함수가 막히고, 일차함수를 모르면 이차함수가 막힙니다.</p>

<div class="box">
<b>오늘의 개념 경로</b> — 아이는 매번 세 칸을 함께 봅니다.<br/>
<b>선수 개념</b>(앞에서 배운 것 꺼내기) → <b>오늘의 개념</b>(발견하고 적용하기) → <b>다음 개념</b>(생각 확장)<br/>
지금 배우는 것이 <b>어디서 와서 어디로 가는지</b>를 늘 보게 됩니다.
</div>

<ul>
<li><b>발견 → 적용 → 전이</b> — 공식을 먼저 외우지 않습니다. 조작하고 질문에 답하며 개념을 <b>스스로 발견한 뒤</b> 기본에서 고난도까지 연결합니다.</li>
<li><b>어디서 길을 잃었는지를 봅니다</b> — 맞았는지 틀렸는지만 보지 않고, 어떤 생각에서 어긋났는지를 찾아 다음 문제의 난이도와 설명을 아이에 맞게 바꿉니다.</li>
<li><b>학습 시간을 정직하게 잽니다</b> — 화면만 켜 둔 시간은 빼고 실제로 풀고 입력한 시간만 기록합니다.</li>
</ul>

<div class="box"><b>학부모님도 가입하실 수 있습니다.</b> 개념꼬리에 학부모로 가입해 자녀를 연결하시면
<b>주간 요약</b>과 <b>개념 이해 지도</b>를 직접 보실 수 있습니다.</div>

<div class="pb"></div>

<h2 class="g">② 저희의 핵심 프로그램 여섯 가지</h2>
<p class="lead">개념을 배우는 것과 <b>아는지 확인하는 것</b>은 다른 일입니다. 저희는 여섯 가지로 확인합니다.</p>

<table>
<tr><th style="width:20%">프로그램</th><th>무엇을 하나</th></tr>
<tr><td class="c"><b>📓 개념노트</b></td>
    <td>배운 개념을 <b>자기 말로 정리해 쓰는</b> 노트입니다. 베껴 쓰는 것이 아니라 스스로 표현하게 합니다. 자기 말로 쓰지 못하면 아직 모르는 것입니다.</td></tr>
<tr class="alt"><td class="c"><b>📄 백지테스트</b></td>
    <td>아무것도 없는 <b>백지에 배운 개념을 스스로 써 내려가는</b> 시험입니다. 객관식이 없습니다. 고를 보기가 없으니 아는 만큼만 나옵니다. <b>저희가 가장 중요하게 보는 시험</b>입니다.</td></tr>
<tr><td class="c"><b>📝 오답노트</b></td>
    <td>교재와 숙제에서 틀린 문제를 모아 풀이와 <b>왜 틀렸는지</b>를 직접 적습니다. 부모님이 앱에서 확인해 주시는 흐름입니다.</td></tr>
<tr class="alt"><td class="c"><b>📌 일일테스트</b></td>
    <td>그날 배운 것을 <b>그날</b> 확인합니다. 통과하지 못하면 넘어가지 않습니다.</td></tr>
<tr><td class="c"><b>📅 주간테스트</b></td>
    <td>한 주 분량을 모아 확인합니다. 하루짜리 기억인지 진짜 실력인지 가려집니다.</td></tr>
<tr class="alt"><td class="c"><b>🏁 월말테스트</b></td>
    <td>한 달을 총정리합니다. 객관식과 <b>서술형</b>을 함께 보며, 서술형은 풀이 과정에 부분점수를 매깁니다.</td></tr>
</table>

<h3>월말테스트 — 아이 한 명을 위한 학습 분석 리포트</h3>
<p>월말테스트 뒤에는 <b>아이 한 명 한 명의 분석 리포트</b>를 만들어 보내드립니다.
점수와 등수를 알려드리는 문서가 아닙니다. 선생님이 아이의 <b>시험지에 남은 연필 풀이 흔적을 한 문항씩 읽고</b>,
어디까지 갔다가 어디서 멈췄는지를 찾아 씁니다. 여섯 부분으로 되어 있습니다.</p>

<table>
<tr><th style="width:26%">항목</th><th>담기는 내용</th></tr>
<tr><td class="c"><b>1. 성적 요약</b></td>
    <td>객관식·주관식(25문항)과 서술형(5문항)을 나누어 보여드리고 100점으로 환산합니다. 어느 쪽에서 점수가 샜는지 바로 보입니다.</td></tr>
<tr class="alt"><td class="c"><b>2. 틀린 문항 분석</b></td>
    <td>틀린 문항마다 <b>학생이 쓴 답 · 정답 · 틀린 원인</b>을 한 줄씩 적습니다. "몰라서"인지 "실수"인지 "조건을 놓쳐서"인지를 구분합니다.</td></tr>
<tr><td class="c"><b>3. 풀이에서 읽은<br/>학습 습관</b></td>
    <td><b>잘하고 있는 점</b>과 <b>보완이 필요한 점</b>을 실제 문항 번호를 들어 씁니다. 예를 들어 "호의 길이까지 정확히 구했는데 중심각으로 바꾸는 마지막 단계에서 멈췄다"처럼 적습니다.</td></tr>
<tr class="alt"><td class="c"><b>4. 서술형 분석</b></td>
    <td>다섯 문항 각각에 <b>풀이를 썼는지</b>와 왜 그 점수인지를 적습니다. 답이 맞아도 과정을 안 쓰면 점수를 잃는다는 것을 아이가 눈으로 확인하게 됩니다.</td></tr>
<tr><td class="c"><b>5. 학습 처방</b></td>
    <td>다음 한 달에 무엇을 할지 <b>우선순위를 매겨</b> 드립니다. "주 2회, 서술형 3문항씩 근거→식→답 3줄로 쓰기"처럼 실행 방법까지 구체적으로 적습니다.</td></tr>
<tr class="alt"><td class="c"><b>6. 총평</b></td>
    <td>전체를 아우르는 정리와 함께, <b>가정에서 도와주실 방법</b>을 한 가지 제안드립니다.</td></tr>
</table>

<div class="okbox">
<b>준비 중인 것 — 주간테스트 리포트.</b> 지금은 월말테스트만 개별 리포트가 나가지만,
<b>주간테스트에도 같은 분석 리포트</b>를 만들어 전달할 예정입니다.
한 달에 한 번이 아니라 <b>매주</b> 아이의 상태를 정확히 아실 수 있게 됩니다.
</div>

<div class="pb"></div>

<h2 class="o">③ 틀린 문제는 끝까지 추적합니다</h2>
<p class="lead">저희가 가장 힘주어 말씀드리고 싶은 부분입니다.
시험에서 틀린 문제를 <b>그냥 넘기지 않습니다.</b>
아이가 <b>스스로 풀 수 있을 때까지</b> 그 문제를 놓지 않고 따라갑니다.</p>

<div class="step"><b>1회차</b> — 일일테스트에서 12문제를 틀림 → <b>그 12문제만</b> 모아 다시 풂</div>
<div class="step"><b>2회차</b> — 5문제를 틀림 → <b>그 5문제만</b> 다시 풂</div>
<div class="step"><b>3회차</b> — 1문제를 틀림 → <b>그 1문제를</b> 다시 풂</div>
<div class="step"><b>정복</b> — 0문제. 이제 이 문제는 아이 것이 되었습니다.</div>

<div class="box">
<b>두 가지 장치를 두었습니다.</b><br/>
<b>· 한 번 맞힌 것으로는 정복이 아닙니다.</b> <b>연속 두 번</b> 맞혀야 합니다. 한 번은 찍어서 맞을 수 있기 때문입니다.<br/>
<b>· 정복하고 7일 뒤에 한 번 더 확인합니다.</b> 그때 틀리면 처음으로 돌아갑니다.
"그때는 알았는데 지금은 모른다"를 걸러내기 위해서입니다.
</div>

<p>통과하지 못한 아이는 그냥 지나가지 않습니다. 틀린 문제를 다시 푸는 데서 그치지 않고
<b>왜 틀렸는지 말로 설명</b>하게 한 뒤 재시험을 봅니다. 일일테스트를 세 번 통과하지 못하면 30문제를 더 풀고,
다섯 번 통과하지 못하면 따로 시간을 내어 보충합니다.</p>
<p class="note">※ 추가 문제와 보충은 원장 확인을 거쳐 적용되며, 학원 방학 기간에는 적용되지 않습니다.</p>

<h2>④ 아이가 지치지 않게 하는 장치</h2>
<p>솔직히 말씀드리면 <b>설명하게 하고 틀린 것을 다시 풀게 하는 수업은 아이에게 괴롭습니다.</b>
그래서 버티게 하는 장치를 앱에 만들었습니다.</p>
<table>
<tr><th style="width:22%">장치</th><th>아이가 경험하는 것</th></tr>
<tr><td class="c"><b>🏰 몰입의 탑</b></td><td>오늘 한 노력이 <b>층수</b>로 쌓입니다. 시험·숙제·수업 태도·공부 시간이 모두 반영되고, 10층마다 보상을 직접 고릅니다.</td></tr>
<tr class="alt"><td class="c"><b>🌱 나무와 숲</b></td><td>꾸준히 오면 나무가 자라고, 다 키우면 <b>아이가 자라온 방식에 따라</b> 서로 다른 캐릭터가 태어납니다. 열두 종을 모읍니다.</td></tr>
<tr><td class="c"><b>📦 미스터리 박스</b></td><td>하루 한 번 열어 수학자 카드를 모읍니다. 수학사를 자연스럽게 접합니다.</td></tr>
<tr class="alt"><td class="c"><b>🎫 면제권</b></td><td>모은 층수로 숙제·재시험을 면제받습니다. <b>숙제는 월 2회, 재시험은 월 1회</b>까지만 쓸 수 있고 선생님 승인을 거칩니다.</td></tr>
</table>
<div class="warn"><b>오해하지 말아 주십시오.</b> 게임을 시켜드리는 것이 아닙니다.
보상은 <b>공부한 결과로만</b> 얻어집니다. 저희의 본체는 <b>설명하게 하는 수업</b>이고,
이 장치들은 그 힘든 과정을 아이가 포기하지 않도록 붙잡아 주는 <b>지지대</b>입니다.</div>

<h2>⑤ 부모님이 앱에서 보시는 것</h2>
<p>휴대폰 홈 화면에 앱을 설치하시면 <b>학습 보고서</b>(수업마다 무엇을 했고 어디서 막혔는지),
<b>성적 그래프와 성장 리포트</b>, <b>단원별 마스터리 맵</b>(어느 단원이 튼튼하고 어디가 약한지),
<b>취약점 분석</b>(틀린 이유를 개념·계산·해석·전략·조건·시간·단위·기타 여덟 가지로 분류),
<b>자습 시간</b>, 아이가 보는 <b>몰입의 탑과 나무</b>를 언제든 보실 수 있습니다.
담당 선생님께 바로 메시지도 보내실 수 있습니다.</p>

<p class="lead">저희는 아이가 <b>지금 몇 등인지보다, 한 학기 뒤에 몇 등이 되어 있을지</b>를 봅니다.
시작이 늦어도 괜찮습니다.</p>

<div class="box" style="text-align:center;font-size:9.5pt;">
가정에서 한 가지만 도와주십시오.<br/>
<b>"답이 뭐였어?"</b> 대신 <b>"어떻게 풀었는지 말해 볼래?"</b>라고 물어봐 주세요.<br/>
저희가 학원에서 하는 일과 정확히 같은 일입니다.
</div>

<p>궁금한 점은 언제든 앱의 '선생님께'로 물어봐 주십시오.</p>

<div class="foot">© 파란수학학원 몰입관 · 학부모님께 드리는 프로그램 안내 · {today}</div>
</body></html>"""

path = os.path.join(OUT, f'몰입관_학부모_프로그램안내_{stamp}.doc')
io.open(path, 'w', encoding='utf-8').write('﻿' + HTML)
print('생성:', path)
