# -*- coding: utf-8 -*-
"""
파란수학학원 몰입관 전략 보고서 2종 생성 (워드 .doc)
  ① 프랜차이즈 도입 안내 — 다른 학원 원장 대상 (B2B)
  ② 학부모 안내 — 학부모 대상 (B2C)

핵심 컨셉: "설명할 수 있어야, 아는 것이다"
수치는 2026년 1학기 기말 RT → 2학기 중간 RT 실측 비교(316명) 기준.
다음 학기에는 아래 DATA 상수만 갱신하면 같은 문서가 다시 나온다.

실행: python scripts/make-strategy-docs.py
"""
import io, os, datetime

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'docs')
os.makedirs(OUT, exist_ok=True)
today = datetime.date.today().strftime('%Y년 %m월 %d일')
stamp = datetime.date.today().strftime('%Y%m%d')

# ─────────────────────────────────────────────────────────
# 실측 데이터 (2026-1학기 기말 → 2026-2학기 중간, 316명 매칭)
# ─────────────────────────────────────────────────────────
D = dict(
    matched=316, teams=5, n=28,
    prev='2026년 1학기 기말 RT', cur='2026년 2학기 중간 RT',
    # 순위(백분위) 변화
    dp_us=18.5, dp_2nd=3.1, dp_others=-0.8, dp_all=0.9,
    # 점수 변화
    ds_us=17.2, ds_others=1.6, ds_all=3.0,
    # 성적이 오른 학생 비율(%)
    up_us=75.0, up_others=49.3, up_all=51.6,
    n_others=288,
    # 학년별 백분위 변화 (몰입관, 전체)
    grades=[('중1', 16.0, 0.8), ('중2', 20.9, 1.9), ('중3', 23.4, -0.1)],
    # 논서술형 점수 변화 (팀명, 값)
    essay=[('파란수학 몰입관', 13.8), ('2위 팀', 1.7), ('3위 팀', -0.9), ('4위 팀', -1.3), ('5위 팀', -11.3)],
    # 절대 점수 (학년, 몰입관, 전체)
    absolute=[('중1', 60.7, 65.8), ('중2', 63.8, 70.2), ('중3', 57.0, 68.7)],
    # 한계
    down=7, big_drop='30등 → 70등', up20p=13, up20s=15, newbies=9,
)


def sg(v, unit=''):
    """부호 붙인 숫자"""
    return ('+' if v > 0 else '−' if v < 0 else '') + f'{abs(v):g}{unit}'


def cl(v):
    return 'up' if v > 0 else ('dn' if v < 0 else '')


STYLE = """
@page { margin: 1.6cm 1.5cm; }
body { font-family:'Pretendard','Malgun Gothic','맑은 고딕',sans-serif; color:#111827; line-height:1.62; font-size:10.5pt; letter-spacing:-0.1pt; }

.cover { border:1.6pt solid #1e3a8a; padding:26pt 22pt; margin:0 0 16pt; background:#f8fafc; }
.cover .kicker { color:#2563eb; font-size:9.5pt; font-weight:800; letter-spacing:2pt; margin:0 0 10pt; }
.cover h1 { color:#0f172a; font-size:23pt; font-weight:800; margin:0 0 8pt; border:0; padding:0; line-height:1.32; }
.cover .concept { display:inline-block; background:#1e3a8a; color:#fff; font-size:13pt; font-weight:800; padding:7pt 14pt; margin:6pt 0 12pt; }
.cover .meta { color:#64748b; font-size:9.5pt; margin:0; }

h1 { color:#1e3a8a; font-size:17pt; font-weight:800; margin:0 0 4pt; padding-bottom:6pt; border-bottom:1.2pt solid #1e3a8a; }
h2 { font-size:13pt; font-weight:800; margin:20pt 0 8pt; padding:6pt 10pt; background:#eff6ff; border-left:4pt solid #2563eb; color:#1e3a8a; }
h2.warn { background:#fffbeb; border-left-color:#d97706; color:#92400e; }
h2.ok { background:#f0fdf4; border-left-color:#059669; color:#065f46; }
h3 { font-size:11.5pt; font-weight:800; color:#0f172a; margin:14pt 0 5pt; }
p { margin:6pt 0; }

.lead { font-size:11.5pt; color:#334155; line-height:1.72; margin:8pt 0 12pt; }
.box { border:0.7pt solid #cbd5e1; background:#f8fafc; padding:10pt 13pt; margin:8pt 0 11pt; }
.box b { color:#1e3a8a; }
.quote { border-left:4pt solid #fbbf24; background:#fffbeb; padding:10pt 14pt; margin:10pt 0; font-size:11.5pt; font-weight:700; color:#78350f; }
.warnbox { border:0.9pt solid #fca5a5; background:#fef2f2; padding:10pt 13pt; margin:8pt 0 11pt; }
.warnbox b { color:#991b1b; }
.okbox { border:0.9pt solid #86efac; background:#f0fdf4; padding:10pt 13pt; margin:8pt 0 11pt; }
.okbox b { color:#065f46; }

table { width:100%; border-collapse:collapse; margin:8pt 0 10pt; }
th { background:#1e3a8a; color:#fff; font-size:9.5pt; font-weight:700; padding:7pt 5pt; border:0.5pt solid #1e3a8a; text-align:center; }
td { padding:6pt 7pt; border:0.5pt solid #cbd5e1; font-size:10pt; vertical-align:top; }
td.c { text-align:center; }
tr.hi td { background:#fef3c7; font-weight:700; }
tr.alt td { background:#f8fafc; }
.up { color:#047857; font-weight:700; } .dn { color:#b91c1c; font-weight:700; }

ul, ol { margin:6pt 0 10pt; padding-left:20pt; }
li { margin:4pt 0; }

.step { border:0.7pt solid #cbd5e1; border-left:4pt solid #2563eb; padding:9pt 13pt; margin:7pt 0; }
.step .no { color:#2563eb; font-weight:800; font-size:9.5pt; }
.step b { color:#0f172a; }

.note { font-size:9pt; color:#6b7280; margin:4pt 0 10pt; }
.foot { margin-top:22pt; padding-top:9pt; border-top:0.7pt solid #cbd5e1; color:#94a3b8; font-size:8.5pt; text-align:center; }
.pagebreak { page-break-before:always; }
"""


def head(title):
    return (f'<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">'
            f'<title>{title}</title><style>{STYLE}</style></head><body>')


# =========================================================
# ① 프랜차이즈 도입 안내 (B2B)
# =========================================================
def build_franchise():
    grade_rows = ''.join(
        f'<tr class="{"alt" if i%2 else ""}"><td class="c"><b>{g}</b></td>'
        f'<td class="c up">{sg(a,"p")}</td><td class="c">{sg(b,"p")}</td>'
        f'<td class="c"><b>{round(a-b,1):g}p</b></td></tr>'
        for i, (g, a, b) in enumerate(D['grades']))

    essay_rows = ''.join(
        f'<tr class="{"hi" if i==0 else ("alt" if i%2 else "")}"><td>{t}</td>'
        f'<td class="c {cl(v)}">{sg(v,"점")}</td></tr>'
        for i, (t, v) in enumerate(D['essay']))

    abs_rows = ''.join(
        f'<tr class="{"alt" if i%2 else ""}"><td class="c"><b>{g}</b></td>'
        f'<td class="c">{u:g}점</td><td class="c">{a:g}점</td>'
        f'<td class="c dn">{sg(round(u-a,1),"점")}</td></tr>'
        for i, (g, u, a) in enumerate(D['absolute']))

    return head('몰입관 프랜차이즈 도입 안내') + f"""
<div class="cover">
  <p class="kicker">FRANCHISE PROPOSAL</p>
  <h1>파란수학학원 몰입관<br/>프랜차이즈 도입 안내</h1>
  <div class="concept">설명할 수 있어야, 아는 것이다</div>
  <p class="meta">학원 운영자용 전략 보고서 · 작성일 {today}<br/>
  수록 데이터: {D['prev']} → {D['cur']} 실측 비교 ({D['matched']}명)</p>
</div>

<h2>1. 한 장 요약</h2>
<p class="lead">몰입관은 <b>수학이 두려운 학생</b>을 <b>자기 풀이를 설명할 수 있는 학생</b>으로 바꾸는 모델입니다.
한 학기 실측 결과 {D['teams']}개 팀 중 향상도 1위였고, 특히 <b>논서술형에서 유일하게 큰 폭으로 올랐습니다.</b></p>

<table>
<tr><th>구분</th><th>몰입관 ({D['n']}명)</th><th>다른 {D['teams']-1}개 팀 ({D['n_others']}명)</th><th>전체 ({D['matched']}명)</th></tr>
<tr><td><b>순위(백분위) 변화</b></td><td class="c up">{sg(D['dp_us'],'p')}</td><td class="c dn">{sg(D['dp_others'],'p')}</td><td class="c">{sg(D['dp_all'],'p')}</td></tr>
<tr class="alt"><td><b>평균 점수 변화</b></td><td class="c up">{sg(D['ds_us'],'점')}</td><td class="c">{sg(D['ds_others'],'점')}</td><td class="c">{sg(D['ds_all'],'점')}</td></tr>
<tr><td><b>성적이 오른 학생</b></td><td class="c up">{D['up_us']:g}%</td><td class="c">{D['up_others']:g}%</td><td class="c">{D['up_all']:g}%</td></tr>
<tr class="alt"><td><b>논서술형 점수 변화</b></td><td class="c up">{sg(D['essay'][0][1],'점')}</td><td class="c" colspan="2">2위 팀 {sg(D['essay'][1][1],'점')} · 나머지 3개 팀은 하락</td></tr>
</table>

<div class="box">
<b>도입하시면 받는 것은 세 가지입니다.</b><br/>
① <b>수업 방법</b> — 설명하게 만드는 교육 루틴(백지 개념 테스트, 부분점수 채점판, 오답 설명 재시험)<br/>
② <b>학생 동기 시스템</b> — 몰입의 탑·나무·숲으로 매일의 노력을 눈에 보이게 만드는 앱<br/>
③ <b>운영·마케팅 도구</b> — 학습 보고서 자동 생성, 수업 준비 노트, 학부모 리포트, 블로그, 성과 분석 자동화
</div>

<h2>2. 왜 지금인가</h2>
<h3>시험의 축이 옮겨가고 있습니다</h3>
<p>국가교육위원회가 <b>수능에 서술·논술형 문항을 도입하는 방안</b>을 검토하고 있습니다.
2028 대입 개편과 맞물려 평가의 무게중심이 <b>답을 고르는 능력에서 과정을 설명하는 능력으로</b> 이동하는 중입니다.</p>

<p>그런데 대부분의 학원은 아직 <b>객관식 정답률을 올리는 훈련</b>에 최적화되어 있습니다.
문제 풀이량, 진도 속도, 선행 학년으로 경쟁합니다. 이 축에서는 규모가 큰 학원이 이깁니다.</p>

<div class="quote">중소 학원이 대형 학원과 같은 축에서 싸우면 이길 수 없습니다.<br/>축을 바꿔야 이깁니다.</div>

<h3>학부모의 불안은 이미 옮겨갔습니다</h3>
<p>"우리 아이가 답은 맞히는데 왜 그런지는 설명을 못 한다"는 말은 상담에서 가장 자주 나오는 말 중 하나입니다.
학부모는 이 문제를 인식하고 있지만, <b>그것을 해결해 준다고 증거를 대며 말하는 학원은 거의 없습니다.</b>
이 빈자리가 몰입관 모델의 시장입니다.</p>

<div class="pagebreak"></div>

<h2>3. 몰입관 모델의 구조</h2>
<p class="lead">하나의 컨셉 아래 세 개 층이 맞물려 돌아갑니다. 이 중 하나만 떼어 도입하면 작동하지 않습니다.</p>

<table>
<tr><th style="width:16%">층</th><th style="width:26%">무엇인가</th><th>구성 요소</th></tr>
<tr><td class="c"><b>컨셉</b><br/><span class="note">무엇을 파는가</span></td>
    <td><b>설명할 수 있어야<br/>아는 것이다</b></td>
    <td>학부모에게 전달하는 단 하나의 약속. 모든 수업·상담·홍보 문구가 여기서 갈라져 나옵니다.</td></tr>
<tr class="alt"><td class="c"><b>운영체제</b><br/><span class="note">어떻게 버티게 하는가</span></td>
    <td><b>몰입</b><br/>(탑 · 나무 · 숲)</td>
    <td>설명하게 하는 수업은 학생에게 괴롭습니다. 오늘 해낸 것이 <b>탑의 층수</b>로 쌓이고, <b>나무</b>가 자라고, <b>숲 친구</b>가 모이니까 버팁니다. 보상 장치가 아니라 <b>설명 훈련의 지지대</b>입니다.</td></tr>
<tr><td class="c"><b>증거</b><br/><span class="note">무엇으로 증명하는가</span></td>
    <td><b>향상도</b><br/>(매 학기 실측)</td>
    <td>같은 시험을 본 전체 학생 안에서 우리 학생의 위치가 얼마나 올라갔는지를 백분위로 계산해 공개합니다. 난이도 차이가 상쇄되어 <b>반박이 어렵습니다.</b></td></tr>
</table>

<h3>왜 '점수'가 아니라 '순위 변화'로 증명하는가</h3>
<div class="box">
두 시험은 범위도 난이도도 다릅니다. 점수만 비교하면 <b>"이번 시험이 쉬웠나 보다"</b>로 끝납니다.<br/><br/>
그래서 <b>같은 시험을 본 전체 학생 안에서의 위치</b>를 봅니다. 석차를 백분율로 바꾼 것이 백분위입니다.
100명 중 85등이던 학생이 23등이 되면, 시험이 어려웠든 쉬웠든 <b>실력이 올라간 것</b>입니다.<br/><br/>
이 계산은 <b>스프레드시트 두 개(이전 시험·이번 시험)를 넣으면 문서가 자동으로 나오는 스크립트</b>로 제공됩니다.
가맹 학원은 매 학기 같은 형식의 성과 보고서를 자동으로 얻습니다.
</div>

<h2>4. 검증된 성과</h2>
<h3>4-1. 학년별 순위 변화 — 전 학년에서 앞섰습니다</h3>
<table>
<tr><th>학년</th><th>몰입관</th><th>전체 학생</th><th>차이</th></tr>
{grade_rows}
</table>
<p class="note">특히 <b>중3</b>입니다. 고입을 앞두고 모두가 학습량을 늘려 순위를 올리기 가장 어려운 시기에,
전체가 제자리({sg(D['grades'][2][2],'p')})일 때 몰입관 중3은 <b>{sg(D['grades'][2][1],'p')}</b> 올랐습니다.</p>

<h3>4-2. 논서술형 — 이 모델의 핵심 증거</h3>
<table>
<tr><th>팀</th><th>논서술형 점수 변화</th></tr>
{essay_rows}
</table>
<div class="okbox">
<b>총점 향상보다 이 숫자가 중요합니다.</b> 총점은 "시험이 쉬웠다"로 반박될 수 있지만,
<b>같은 시험에서 다른 팀이 모두 떨어질 때 혼자 올라간 영역</b>은 지도 방법의 차이 말고는 설명할 방법이 없습니다.
논서술형은 풀이 과정을 직접 써야 하는 영역이고, 몰입관이 정확히 그것을 훈련시킵니다.
</div>

<div class="pagebreak"></div>

<h2 class="warn">5. 정직하게 밝히는 한계</h2>
<p class="lead">이 부분을 숨기지 않는 것이 이 모델의 핵심 자산입니다. 도입하실 원장님께도 먼저 말씀드립니다.</p>

<h3>절대 점수는 아직 평균 이하입니다</h3>
<table>
<tr><th>학년</th><th>몰입관 평균</th><th>전체 평균</th><th>차이</th></tr>
{abs_rows}
</table>
<div class="warnbox">
<b>상위 10~30% 구간에는 아직 몰입관 학생이 없습니다.</b>
몰입관은 "수학이 두렵다"는 학생이 찾아오는 곳이라 시작점이 낮습니다.
그 자리에서 한 학기 만에 순위를 크게 끌어올린 것이 이번 결과입니다.<br/><br/>
<b>{D['n']}명 중 {D['down']}명은 순위가 내려갔습니다.</b> 한 학생은 {D['big_drop']}으로 크게 떨어졌습니다.
최근 등록한 {D['newbies']}명은 비교 대상이 아닙니다. 한 번의 향상이 실력의 완성도 아닙니다.
</div>
<p><b>그래서 이 모델은 "최상위권을 만드는 학원"으로 포지셔닝하지 않습니다.</b>
"수학이 두려운 아이를 설명할 수 있는 아이로 바꾼다"가 정확하고, 실제 등록 학생층과 맞고, 데이터가 뒷받침합니다.
광고가 아니라 <b>보고</b>로 말할 수 있는 자리를 지키는 것이 장기적으로 가장 강한 차별점입니다.</p>

<h2>6. 도입 시 제공되는 것</h2>

<h3>6-1. 수업 시스템 — 설명하게 만드는 루틴</h3>
<table>
<tr><th style="width:26%">도구</th><th>내용</th></tr>
<tr><td><b>종합 개념 테스트</b></td><td>백지에 개념을 직접 쓰게 합니다. 문제를 푸는 것이 아니라 <b>개념을 설명하게</b> 해서 구멍을 드러냅니다.</td></tr>
<tr class="alt"><td><b>서술형 채점판</b></td><td>문항마다 부분점수를 매기는 루브릭. 이해한 만큼만 인정하므로 학생이 <b>어디까지 알고 어디서 막혔는지</b>가 그대로 보입니다.</td></tr>
<tr><td><b>일일테스트</b></td><td>매 수업 확인. 통과/미통과가 그날의 탑 층수에 즉시 반영됩니다.</td></tr>
<tr class="alt"><td><b>오답 설명 재시험</b></td><td>틀린 문제를 다시 푸는 것이 아니라 <b>왜 틀렸는지 말로 설명</b>하게 한 뒤 재시험합니다.</td></tr>
<tr><td><b>페널티 루틴</b></td><td>일일테스트 3회 미통과 → 추가 30문제, 5회 → 보충. 원장 승인 후 적용됩니다.</td></tr>
<tr class="alt"><td><b>월말테스트</b></td><td>객관식(100점) + 서술형(50점)을 100점으로 환산. 서술형 비중을 구조적으로 강제합니다.</td></tr>
</table>

<h3>6-2. 학생 동기 시스템 — 노력을 눈에 보이게</h3>
<table>
<tr><th style="width:26%">장치</th><th>역할</th></tr>
<tr><td><b>몰입의 탑</b></td><td>일일테스트·개념 체크·시험·숙제·태도·학습시간·연속 달성 등 14개 항목이 <b>층수</b>로 환산됩니다. 오늘 한 일이 즉시 눈에 보입니다.</td></tr>
<tr class="alt"><td><b>마일스톤 보상</b></td><td>10·20·30층마다 보상을 직접 고릅니다(숙제 면제권, 오답노트 면제, 휴식 추가 등). 층수를 써서 교환하는 구조라 <b>더 쌓을 이유</b>가 생깁니다.</td></tr>
<tr><td><b>몰입의 나무</b></td><td>꾸준함이 물방울로 쌓여 나무가 자랍니다. 100회를 채우면 수확하고 층수 보너스를 받습니다.</td></tr>
<tr class="alt"><td><b>몰입의 숲 · 숲 친구 도감</b></td><td>수확한 나무가 <b>학생의 성장 방식에 따라</b> 12종 캐릭터 중 하나로 변합니다. 도감을 채우면 세트 보너스를 받습니다.</td></tr>
<tr><td><b>미스터리 박스</b></td><td>수학자 카드 수집. 수학사에 자연스럽게 노출됩니다.</td></tr>
<tr class="alt"><td><b>포인트 상점 · 면제권</b></td><td>학습 특권·명예 보상으로 교환. 면제권 사용은 <b>원장 승인</b>을 거치며 월 사용 한도가 있습니다.</td></tr>
</table>
<div class="box">
<b>주의해서 전달해야 할 점.</b> 이 시스템을 "게임 시켜주는 학원"으로 소개하면 학부모가 경계합니다.
반드시 <b>"설명하는 훈련은 힘들기 때문에, 그것을 버티게 하는 장치"</b>로 설명하십시오. 순서가 바뀌면 신뢰를 잃습니다.
</div>

<div class="pagebreak"></div>

<h3>6-3. 운영·마케팅 도구</h3>
<table>
<tr><th style="width:26%">도구</th><th>내용</th></tr>
<tr><td><b>학습 보고서</b></td><td>세션별 기록이 자동으로 보고서가 되고, 탑 층수·페널티·면제 처리까지 연동됩니다.</td></tr>
<tr class="alt"><td><b>수업 준비 노트</b></td><td>학생별 준비 사항을 화면에서 입력·저장하고 <b>워드로 내려받아</b> 수업에 들고 갑니다.</td></tr>
<tr><td><b>학부모 리포트</b></td><td>부모님이 앱에서 아이의 탑·나무·보고서를 직접 봅니다. 상담 전화의 상당수가 줄어듭니다.</td></tr>
<tr class="alt"><td><b>성과 분석 자동화</b></td><td>시험 결과 스프레드시트 2개를 넣으면 <b>내부용(실명)·배포용(익명) 보고서가 자동 생성</b>됩니다. 매 학기 반복 가능합니다.</td></tr>
<tr><td><b>블로그 시스템</b></td><td>검색 노출을 위한 사전 렌더링이 적용된 블로그. 표지 이미지·통계 표·모바일 최적화가 포함됩니다.</td></tr>
<tr class="alt"><td><b>앱(PWA)</b></td><td>설치형 웹앱. 학생·학부모·선생님 화면이 분리되어 있고 알림을 보냅니다.</td></tr>
</table>

<h2>7. 도입 절차</h2>
<div class="step"><span class="no">STEP 1 · 1~2주</span><br/><b>진단과 합의</b><br/>
현재 학원의 수업 루틴·학생 구성·학부모 커뮤니케이션을 점검하고, 어느 반부터 적용할지 정합니다.
전면 도입보다 <b>한 반 시범 운영</b>을 권장합니다.</div>

<div class="step"><span class="no">STEP 2 · 2~3주</span><br/><b>수업 시스템 이식</b><br/>
백지 개념 테스트 문항 세트와 서술형 채점 루브릭을 학원 교재에 맞춰 조정합니다.
선생님 대상 채점 기준 통일 연수를 진행합니다. <b>이 단계가 품질을 좌우합니다.</b></div>

<div class="step"><span class="no">STEP 3 · 1~2주</span><br/><b>앱 세팅과 데이터 이관</b><br/>
학생 명단·반 편성·초기 층수 기준선을 설정합니다. 선생님 입력 교육을 진행합니다.
입력이 성실하지 않으면 층수가 왜곡되어 학생 신뢰가 무너지므로, 이 부분을 가장 엄격히 다룹니다.</div>

<div class="step"><span class="no">STEP 4 · 지속</span><br/><b>학부모 커뮤니케이션 개시</b><br/>
컨셉 안내문 배포, 첫 학습 보고서 발송, 블로그 개설. 그리고 <b>한 학기 뒤 첫 향상도 보고서를 공개</b>합니다.
이 첫 공개가 학원의 신뢰도를 결정합니다.</div>

<h2 class="warn">8. 가맹 학원이 지켜야 할 원칙</h2>
<p>이 모델의 가치는 <b>숫자를 정직하게 공개한다</b>는 신뢰에서 나옵니다. 한 곳이 이를 어기면 전체가 손상됩니다.</p>
<ol>
<li><b>좋은 숫자만 공개하지 않습니다.</b> 향상도를 공개할 때는 반드시 하락한 학생 수와 절대 점수 수준을 함께 밝힙니다.</li>
<li><b>"최상위권 보장" 류의 문구를 쓰지 않습니다.</b> 검증되지 않은 약속은 이 모델의 근간을 무너뜨립니다.</li>
<li><b>설명 중심 수업을 유지합니다.</b> 진도 압박으로 백지 개념 테스트와 서술형 채점을 생략하면 논서술형 성과가 나오지 않습니다.</li>
<li><b>데이터를 성실히 입력합니다.</b> 탑 층수는 입력 데이터로 계산됩니다. 입력이 부실하면 학생이 시스템을 신뢰하지 않습니다.</li>
<li><b>보상 시스템을 앞세워 홍보하지 않습니다.</b> 컨셉은 '설명'이고, 몰입 시스템은 그것을 지탱하는 수단입니다.</li>
</ol>

<h2>9. 예상 질문</h2>
<div class="box"><b>Q. 우리 학원은 상위권 학생이 많습니다. 맞을까요?</b><br/>
맞습니다. 다만 <b>기대 효과가 다릅니다.</b> 몰입관의 검증 데이터는 하위권 출발 학생 기준입니다.
상위권에서는 순위 상승 폭이 작을 수밖에 없고, 대신 <b>논서술형 대비</b>와 <b>이탈 방지</b>에서 효과를 보게 됩니다.
공개하실 성과 지표도 향상도가 아니라 논서술형 점수로 잡으시는 것이 정확합니다.</div>

<div class="box"><b>Q. 선생님들이 채점 부담을 견딜 수 있을까요?</b><br/>
서술형 채점은 객관식보다 시간이 걸립니다. 루브릭으로 기준을 고정해 시간을 줄이지만 <b>0이 되지는 않습니다.</b>
한 반 시범 운영을 권장하는 이유가 이것입니다. 감당 가능한 범위를 먼저 확인하십시오.</div>

<div class="box"><b>Q. 성과가 안 나오면요?</b><br/>
한 학기 만에 논서술형이 오르지 않는 경우가 있습니다. 대부분 <b>백지 개념 테스트를 건너뛰었거나 채점 기준이 선생님마다 달랐을 때</b>입니다.
향상도 분석 스크립트가 학년별·선생님별로 나누어 보여주므로 원인을 특정할 수 있습니다.</div>

<div class="box"><b>Q. 앱은 우리 학원 이름으로 쓸 수 있나요?</b><br/>
학원명·반 구성·보상 항목은 학원별로 설정합니다. 다만 <b>탑 층수 산정 기준과 면제권 월 한도</b>는
성과 비교의 기준선이므로 임의 변경 시 학원 간 데이터 비교가 불가능해집니다.</div>

<div class="foot">© 파란수학학원 몰입관 · 프랜차이즈 도입 안내 전략 보고서 · {today}<br/>
수록 성과는 {D['prev']} → {D['cur']}를 모두 응시한 {D['matched']}명의 실제 성적 데이터 기준입니다.</div>
</body></html>"""


# =========================================================
# ② 학부모 안내 (B2C)
# =========================================================
def build_parent():
    grade_rows = ''.join(
        f'<tr class="{"alt" if i%2 else ""}"><td class="c"><b>{g}</b></td>'
        f'<td class="c up">{sg(a,"p")}</td><td class="c">{sg(b,"p")}</td></tr>'
        for i, (g, a, b) in enumerate(D['grades']))

    abs_rows = ''.join(
        f'<tr class="{"alt" if i%2 else ""}"><td class="c"><b>{g}</b></td>'
        f'<td class="c">{u:g}점</td><td class="c">{a:g}점</td></tr>'
        for i, (g, u, a) in enumerate(D['absolute']))

    return head('학부모님께 드리는 안내') + f"""
<div class="cover">
  <p class="kicker">파란수학학원 몰입관</p>
  <h1>학부모님께<br/>드리는 안내</h1>
  <div class="concept">설명할 수 있어야, 아는 것이다</div>
  <p class="meta">한 학기 결과 보고와 저희가 하는 일 · {today}</p>
</div>

<h2>먼저 드리는 약속</h2>
<p class="lead">이 글에는 저희 학생들이 잘한 숫자와 <b>아직 부족한 숫자가 함께</b> 들어 있습니다.
좋은 숫자만 보여드리면 그건 광고이지 보고가 아니기 때문입니다.
읽으시는 데 5분이면 충분하도록 짧게 정리했습니다.</p>

<h2>1. 저희가 던지는 한 가지 질문</h2>
<div class="quote">"이 문제를 왜 그렇게 푸는지, 아이가 설명할 수 있나요?"</div>
<p>답은 맞히는데 왜 그런지는 말하지 못하는 아이가 많습니다.
객관식은 다섯 개 중 하나를 고르는 것이라, <b>몰라도 맞을 수 있고 찍어도 20%는 맞습니다.</b>
소거법·역산 같은 기술로도 점수가 나옵니다.</p>
<p>그래서 시험 점수는 괜찮은데 학년이 올라가면서 갑자기 무너지는 일이 생깁니다.
쌓인 것이 아니라 <b>넘어간 것</b>이기 때문입니다.</p>

<h2>2. 그런데 시험이 바뀌고 있습니다</h2>
<p>국가교육위원회가 <b>수능에 서술·논술형 문항을 도입하는 방안</b>을 검토하고 있습니다.
2028 대입 개편과 맞물려, 평가의 축이 <b>답을 고르는 능력에서 과정을 설명하는 능력으로</b> 옮겨가는 중입니다.</p>
<div class="box">
서술·논술형은 <b>풀이 과정 자체가 점수</b>입니다.<br/>
· 답만 맞아서는 만점을 받지 못합니다.<br/>
· 부분점수가 있어 <b>이해한 만큼만</b> 인정됩니다.<br/>
· 설명하지 못하면 백지입니다.
</div>
<p>지금 초·중학생이 대학에 갈 때는 이 방식이 훨씬 큰 비중을 차지하게 됩니다.
저희가 <b>설명</b>에 집중하는 이유입니다.</p>

<h2>3. 한 학기 결과를 말씀드립니다</h2>
<p>{D['prev']}과 {D['cur']}을 <b>모두 응시한 {D['matched']}명</b>을 이름과 학교로 한 명씩 짝지어,
그사이 위치가 얼마나 달라졌는지 계산했습니다. 그중 몰입관 학생은 {D['n']}명입니다.</p>

<div class="box">
<b>왜 점수가 아니라 '순위'로 보나요?</b><br/>
두 시험은 범위도 난이도도 다릅니다. 점수만 비교하면 "이번엔 쉬웠나 보다"로 끝납니다.
그래서 <b>같은 시험을 본 {D['matched']}명 안에서 우리 아이 위치가 얼마나 올라갔는지</b>를 봅니다.
100명 중 85등이던 아이가 23등이 되면, 시험이 어려웠든 쉬웠든 <b>실력이 올라간 것</b>입니다.
</div>

<h3>3-1. 전체 결과</h3>
<table>
<tr><th>구분</th><th>몰입관 {D['n']}명</th><th>전체 {D['matched']}명</th></tr>
<tr><td><b>성적이 오른 학생 비율</b></td><td class="c up">{D['up_us']:g}%</td><td class="c">{D['up_all']:g}%</td></tr>
<tr class="alt"><td><b>순위(백분위) 변화</b></td><td class="c up">{sg(D['dp_us'],'p')}</td><td class="c">{sg(D['dp_all'],'p')}</td></tr>
<tr><td><b>평균 점수 변화</b></td><td class="c up">{sg(D['ds_us'],'점')}</td><td class="c">{sg(D['ds_all'],'점')}</td></tr>
</table>
<p><b>몰입관 학생 4명 중 3명</b>의 순위가 올랐습니다. 전체 평균은 절반 남짓이었습니다.</p>

<h3>3-2. 학년별로도 모두 앞섰습니다</h3>
<table>
<tr><th>학년</th><th>몰입관</th><th>전체 학생</th></tr>
{grade_rows}
</table>
<p class="note">특히 중3입니다. 고입을 앞두고 다들 학습량을 늘리는 시기라 순위를 올리기가 가장 어려운데,
전체가 제자리일 때 몰입관 중3은 {sg(D['grades'][2][1],'p')} 올랐습니다.</p>

<h3>3-3. 가장 의미 있는 숫자</h3>
<div class="okbox">
이 시험에는 객관식과 별도로 <b>논서술형</b> 영역이 있습니다. 풀이 과정을 직접 써야 하는 문제입니다.<br/><br/>
<b>몰입관은 {sg(D['essay'][0][1],'점')} 올랐습니다.</b> 2위 팀은 {sg(D['essay'][1][1],'점')},
나머지 세 팀은 <b>오히려 떨어졌습니다.</b><br/><br/>
저희가 이 결과를 가장 반긴 이유가 있습니다. 총점은 "시험이 쉬웠다"고 할 수 있지만,
<b>같은 시험에서 다른 팀이 다 떨어질 때 혼자 올라간 영역</b>은 다르게 설명할 방법이 없기 때문입니다.
</div>

<div class="pagebreak"></div>

<h2>4. 아이가 겪게 되는 하루</h2>
<table>
<tr><th style="width:26%">단계</th><th>무엇을 하나</th></tr>
<tr><td><b>일일테스트</b></td><td>그날 배운 것을 바로 확인합니다. 통과 여부가 그날의 기록에 남습니다.</td></tr>
<tr class="alt"><td><b>오답 설명</b></td><td>틀린 문제를 다시 푸는 데서 그치지 않고, <b>왜 틀렸는지 말로 설명</b>하게 합니다. 여기서 진짜 구멍이 드러납니다.</td></tr>
<tr><td><b>종합 개념 테스트</b></td><td>백지에 개념을 직접 쓰게 합니다. 문제를 푸는 게 아니라 <b>개념을 설명하는</b> 시험입니다.</td></tr>
<tr class="alt"><td><b>서술형 채점</b></td><td>문항마다 부분점수를 매깁니다. 이해한 만큼만 인정되므로 <b>어디까지 알고 어디서 막혔는지</b>가 그대로 보입니다.</td></tr>
<tr><td><b>재시험 · 보충</b></td><td>통과하지 못하면 다시 합니다. 넘어가지 않습니다.</td></tr>
</table>

<h2>5. 힘든 것을 버티게 하는 장치</h2>
<p>솔직히 말씀드리면, <b>설명하게 하는 수업은 아이에게 괴롭습니다.</b>
답만 쓰면 되는데 왜 과정을 써야 하냐는 저항이 반드시 옵니다. 그래서 버티게 하는 장치를 만들었습니다.</p>

<table>
<tr><th style="width:26%">장치</th><th>아이가 경험하는 것</th></tr>
<tr><td><b>몰입의 탑</b></td><td>오늘 한 노력이 <b>층수</b>로 쌓여 눈에 보입니다. 일일테스트, 숙제, 수업 태도, 공부 시간, 연속 달성까지 반영됩니다.</td></tr>
<tr class="alt"><td><b>마일스톤 보상</b></td><td>10층·20층마다 보상을 <b>직접 고릅니다.</b> 숙제 면제권, 오답노트 면제권 같은 것들입니다.</td></tr>
<tr><td><b>몰입의 나무</b></td><td>꾸준함이 물방울로 쌓여 나무가 자랍니다. 다 키우면 수확합니다.</td></tr>
<tr class="alt"><td><b>몰입의 숲</b></td><td>수확한 나무가 <b>아이가 자라온 방식에 따라</b> 서로 다른 캐릭터로 변합니다. 도감을 채우는 재미가 있습니다.</td></tr>
<tr><td><b>미스터리 박스</b></td><td>수학자 카드를 모읍니다. 수학사를 자연스럽게 접하게 됩니다.</td></tr>
</table>
<div class="box">
<b>오해하지 말아 주십시오.</b> 이것은 게임을 시켜드리는 것이 아닙니다.
저희의 본체는 <b>설명하게 하는 수업</b>이고, 이 장치들은 그 힘든 과정을 아이가 포기하지 않도록 붙잡아 주는 <b>지지대</b>입니다.
순서가 바뀌면 저희도 문제라고 생각합니다.
</div>

<h2>6. 부모님이 보시게 되는 것</h2>
<ul>
<li><b>학습 보고서</b> — 수업마다 무엇을 했고 어디서 막혔는지 기록이 남습니다.</li>
<li><b>앱</b> — 휴대폰에 설치하시면 아이의 탑 층수, 나무, 보고서를 언제든 보실 수 있습니다.</li>
<li><b>학기별 향상도 보고</b> — 이 문서처럼, 학기마다 같은 방식으로 결과를 공개합니다.</li>
</ul>

<h2 class="warn">7. 정직하게 말씀드릴 것</h2>
<h3>절대 점수는 아직 평균 이하입니다</h3>
<table>
<tr><th>학년</th><th>몰입관 평균</th><th>전체 평균</th></tr>
{abs_rows}
</table>
<div class="warnbox">
<b>상위 10~30% 구간에는 아직 저희 학생이 없습니다.</b><br/><br/>
이유는 분명합니다. 몰입관은 <b>"수학이 두렵다"는 아이들이 찾아오는 곳</b>입니다. 시작점이 낮습니다.
직전 시험에서 저희 학생 상당수는 하위권이었습니다. 그 자리에서 한 학기 만에 순위를 크게 끌어올린 것이 이번 결과입니다.<br/><br/>
<b>아직 정상에 있지는 않지만, 가장 빠르게 올라가고 있습니다.</b>
</div>
<div class="warnbox">
<b>모두가 오른 것도 아닙니다.</b> {D['n']}명 중 {D['down']}명은 순위가 내려갔습니다.
한 학생은 {D['big_drop']}으로 크게 떨어졌습니다. 저희는 이 학생들의 원인을 개별적으로 분석하고 있고,
<b>그 결과도 다음 시험 때 정직하게 공유하겠습니다.</b><br/><br/>
표본의 한계도 있습니다. 두 시험을 모두 본 {D['n']}명 기준이고, 최근 등록한 {D['newbies']}명은 비교 대상이 아닙니다.
한 번의 향상이 실력의 완성은 아닙니다. <b>다음 기말까지 이어져야 진짜입니다.</b>
</div>

<h2>8. 자주 묻는 질문</h2>
<div class="box"><b>Q. 진도가 느려지지 않나요?</b><br/>
설명하게 하는 수업은 분명 시간이 더 걸립니다. 대신 <b>다시 돌아오지 않습니다.</b>
넘어간 개념은 반드시 나중에 더 큰 시간을 요구합니다. 저희는 그 비용을 앞에서 지불하는 쪽을 택했습니다.</div>

<div class="box"><b>Q. 우리 아이는 말로 설명하는 걸 어려워합니다.</b><br/>
대부분의 아이가 처음에는 그렇습니다. 그래서 백지에 쓰는 것부터 시작해 부분점수로 <b>조금씩 인정</b>해 가며 늘립니다.
못 하는 것이 문제가 아니라, 못 하는 채로 넘어가는 것이 문제입니다.</div>

<div class="box"><b>Q. 점수가 바로 오르나요?</b><br/>
아닙니다. 위 표에서 보시듯 저희 학생들의 절대 점수는 아직 평균 이하입니다.
먼저 오르는 것은 <b>순위</b>와 <b>논서술형</b>이고, 절대 점수는 그 뒤에 따라옵니다.
바로 점수가 오른다고 말씀드리는 학원이 있다면 한 번 더 확인해 보시기를 권합니다.</div>

<div class="box"><b>Q. 보상 시스템 때문에 공부보다 게임에 빠지지 않을까요?</b><br/>
보상은 <b>공부한 결과로만</b> 얻어집니다. 일일테스트, 숙제, 태도, 공부 시간이 층수의 재료입니다.
면제권도 월 사용 한도가 있고 원장 승인을 거칩니다. 시스템만 파고들어 이득을 볼 수 있는 구조가 아닙니다.</div>

<h2 class="ok">9. 맺음</h2>
<p class="lead">숫자 하나만 기억해 주십시오. <b>{D['up_us']:g}%.</b> 몰입관 학생 4명 중 3명의 순위가 올랐습니다.</p>
<p>저희는 아이가 <b>지금 몇 등인지보다, 한 학기 뒤에 몇 등이 되어 있을지</b>를 봅니다.
시작이 늦어도 괜찮습니다. 방향이 맞고 멈추지 않으면 순위는 따라옵니다.</p>
<p>다음 기말 결과가 나오면, 이번에 오른 학생들이 그 자리를 지켰는지 그리고 떨어진 학생들이 돌아왔는지
다시 정직하게 공유하겠습니다.</p>

<div class="foot">© 파란수학학원 몰입관 · 학부모 안내 전략 보고서 · {today}<br/>
본 분석은 {D['prev']}와 {D['cur']}를 모두 응시한 {D['matched']}명의 실제 성적 데이터 기준이며,
학생 개인정보 보호를 위해 실명과 개별 점수는 공개하지 않습니다.</div>
</body></html>"""


files = [
    (f'몰입관_프랜차이즈_도입안내_전략보고서_{stamp}.doc', build_franchise()),
    (f'몰입관_학부모_안내_전략보고서_{stamp}.doc', build_parent()),
]
for name, html in files:
    path = os.path.join(OUT, name)
    io.open(path, 'w', encoding='utf-8').write('﻿' + html)
    print('생성:', path)
