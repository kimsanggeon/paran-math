# -*- coding: utf-8 -*-
"""
📊 회차 간 향상도 분석 — 워드 자동 생성 (재사용 스크립트)

두 회차의 구글 스프레드시트만 넣으면 통계 분석 워드 2종이 자동으로 나옵니다.
  · 내부용(실명)  — 원장님용. 학생 실명·학교·담당T·담당T별 집계 포함
  · 배포용(익명)  — 학부모 배포용. 학생은 A~Z, 타 팀은 B~E팀으로 익명 처리

[사용법]
  python scripts/analyze-improvement.py --prev=<이전회차_URL또는ID> --cur=<최근회차_URL또는ID>

[선택 옵션]
  --gid=1762952598   석차 시트의 gid (기본값: 1762952598 = RT(중등) 석차)
  --team=INT         우리 학원 팀 코드 (기본값: INT = 몰입관)
  --label="몰입관"    문서에 표기할 이름 (기본값: 몰입관)
  --prev-name="1학기 기말"  --cur-name="2학기 중간"   회차 이름
  --out=.            저장 폴더 (기본값: 현재 폴더)

[동작]
  1) 두 시트의 '석차' 탭을 CSV로 내려받아 이름+학교로 학생을 매칭
  2) 각 시트의 팀별 탭(xlsx)에서 '논서술형' 점수를 추가로 수집
  3) 백분위(석차 비율) 변화를 주 지표로 향상도 계산 — 시험 난이도 차이 상쇄
  4) 워드(.doc) 2종 생성

※ 시트는 '링크가 있는 모든 사용자에게 공개' 상태여야 내려받을 수 있습니다.
"""
import sys, os, re, csv, io, json, urllib.request, statistics as st
from datetime import datetime

# ─────────────────────────── 옵션 파싱 ───────────────────────────
def arg(name, default=None):
    for a in sys.argv[1:]:
        if a.startswith(f'--{name}='):
            return a.split('=', 1)[1]
    return default

PREV = arg('prev'); CUR = arg('cur')
GID = arg('gid', '1762952598')
TEAM = arg('team', 'INT')
LABEL = arg('label', '몰입관')
PREV_NAME = arg('prev-name', '이전 회차')
CUR_NAME = arg('cur-name', '최근 회차')
OUT = arg('out', '.')

if not PREV or not CUR:
    print(__doc__)
    sys.exit(1)

def sheet_id(s):
    m = re.search(r'/spreadsheets/d/([a-zA-Z0-9_-]+)', s)
    return m.group(1) if m else s.strip()

PREV_ID, CUR_ID = sheet_id(PREV), sheet_id(CUR)
os.makedirs(OUT, exist_ok=True)


def fetch(url, path):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=120) as r, open(path, 'wb') as f:
        f.write(r.read())
    return path


def dl(sid, tag):
    base = f'https://docs.google.com/spreadsheets/d/{sid}'
    c = fetch(f'{base}/export?format=csv&gid={GID}', os.path.join(OUT, f'_tmp_{tag}.csv'))
    x = None
    try:
        x = fetch(f'{base}/export?format=xlsx', os.path.join(OUT, f'_tmp_{tag}.xlsx'))
    except Exception as e:
        print(f'  ⚠ {tag} xlsx 내려받기 실패(논서술형 생략): {e}')
    return c, x


# ─────────────────────────── 데이터 로드 ───────────────────────────
def load_rank(path):
    """석차 시트 — 가로로 반복되는 학년 블록을 모두 읽는다."""
    rows = list(csv.reader(io.open(path, encoding='utf-8')))
    if not rows:
        return []
    hdr = rows[0]
    starts = [i for i, v in enumerate(hdr) if v.strip() == 'No.']
    if not starts:
        raise SystemExit('석차 시트 형식을 인식하지 못했습니다. --gid 값을 확인하세요.')
    out = []
    for r in rows[1:]:
        for s in starts:
            try:
                _, rank, name, score, school, grade, course, teacher, team = [r[s + k].strip() for k in range(9)]
            except IndexError:
                continue
            if not name or not score:
                continue
            try:
                sc = float(score); rk = int(rank)
            except ValueError:
                continue
            out.append(dict(rank=rk, name=name, score=sc, school=school, grade=grade,
                            course=course, teacher=teacher, team=team))
    return out


def load_essay(path):
    """팀별 탭에서 논서술형 점수 수집 (없으면 빈 dict)."""
    if not path:
        return {}
    try:
        from openpyxl import load_workbook
    except ImportError:
        print('  ⚠ openpyxl 미설치 — 논서술형 생략 (pip install openpyxl)')
        return {}
    out = {}
    try:
        wb = load_workbook(path, read_only=True, data_only=True)
        for name in wb.sheetnames:
            try:
                rows = list(wb[name].iter_rows(values_only=True))
            except Exception:
                continue
            if not rows or not rows[0]:
                continue
            hdr = [str(c).strip() if c else '' for c in rows[0]]
            ix = {h: i for i, h in enumerate(hdr)}
            if '학생명' not in ix or '논서술형' not in ix:
                continue
            for r in rows[1:]:
                try:
                    nm = r[ix['학생명']]; v = r[ix['논서술형']]
                    if not nm or v is None:
                        continue
                    sch = r[ix.get('학교', 3)]
                    out[(str(nm).strip(), str(sch).strip())] = float(v)
                except Exception:
                    pass
        wb.close()
    except Exception as e:
        print(f'  ⚠ 논서술형 수집 실패: {e}')
    return out


print(f'▶ 이전 회차({PREV_NAME}) 내려받는 중… {PREV_ID}')
pc, px = dl(PREV_ID, 'prev')
print(f'▶ 최근 회차({CUR_NAME}) 내려받는 중… {CUR_ID}')
cc, cx = dl(CUR_ID, 'cur')

prev, cur = load_rank(pc), load_rank(cc)
ep, ec = load_essay(px), load_essay(cx)
print(f'  이전 {len(prev)}명 · 최근 {len(cur)}명 · 논서술형 {len(ep)}/{len(ec)}건')


# ─────────────────────────── 매칭 & 계산 ───────────────────────────
def by_grade(rs):
    d = {}
    for r in rs:
        d.setdefault(r['grade'], []).append(r)
    return d

pg, cg = by_grade(prev), by_grade(cur)
key = lambda r: (r['name'], r['school'])
pmap = {key(r): r for r in prev}

M = []
for r in cur:
    p = pmap.get(key(r))
    if not p:
        continue
    p0 = p['rank'] / len(pg[p['grade']]) * 100
    p1 = r['rank'] / len(cg[r['grade']]) * 100
    a, b = ep.get(key(r)), ec.get(key(r))
    M.append(dict(name=r['name'], school=r['school'], grade=r['grade'], team=r['team'],
                  teacher=r['teacher'], s0=p['score'], s1=r['score'],
                  ds=round(r['score'] - p['score'], 1),
                  r0=p['rank'], r1=r['rank'], n0=len(pg[p['grade']]), n1=len(cg[r['grade']]),
                  dp=round(p0 - p1, 1),
                  ns0=a, ns1=b, dns=(round(b - a, 1) if (a is not None and b is not None) else None)))

if not M:
    raise SystemExit('두 회차에서 매칭된 학생이 없습니다. 이름/학교 표기가 다른지 확인하세요.')

OURS = [m for m in M if m['team'] == TEAM]
if not OURS:
    raise SystemExit(f"팀 코드 '{TEAM}' 학생을 찾지 못했습니다. --team 값을 확인하세요.")
print(f'  매칭 {len(M)}명 · {LABEL}({TEAM}) {len(OURS)}명')

mean = lambda v: round(st.mean(v), 1) if v else None

teams = []
for t in sorted({m['team'] for m in M}):
    v = [m for m in M if m['team'] == t]
    nsv = [m['dns'] for m in v if m['dns'] is not None]
    up = len([m for m in v if m['dp'] > 0])
    teams.append(dict(team=t, n=len(v), s0=mean([m['s0'] for m in v]), s1=mean([m['s1'] for m in v]),
                      ds=mean([m['ds'] for m in v]), dp=mean([m['dp'] for m in v]),
                      up=up, uprate=round(up / len(v) * 100, 1),
                      ns0=mean([m['ns0'] for m in v if m['ns0'] is not None]),
                      ns1=mean([m['ns1'] for m in v if m['ns1'] is not None]),
                      dns=mean(nsv) if nsv else None))
teams.sort(key=lambda x: -x['dp'])

grades = []
for g in sorted({m['grade'] for m in M}):
    gi = [m for m in M if m['grade'] == g and m['team'] == TEAM]
    ga = [m for m in M if m['grade'] == g]
    go = [m for m in M if m['grade'] == g and m['team'] != TEAM]
    if not gi:
        continue
    grades.append(dict(grade=g, int_n=len(gi), all_n=len(ga),
                       int_ds=mean([m['ds'] for m in gi]), oth_ds=mean([m['ds'] for m in go]),
                       int_dp=mean([m['dp'] for m in gi]), oth_dp=mean([m['dp'] for m in go]),
                       int_up=round(len([m for m in gi if m['dp'] > 0]) / len(gi) * 100, 1),
                       all_up=round(len([m for m in ga if m['dp'] > 0]) / len(ga) * 100, 1),
                       prev_total=len(pg[g]), cur_total=len(cg[g])))

# 담당T별 (내부용)
teachers = []
for tc in sorted({m['teacher'] for m in OURS}):
    v = [m for m in OURS if m['teacher'] == tc]
    teachers.append(dict(teacher=tc, n=len(v), ds=mean([m['ds'] for m in v]), dp=mean([m['dp'] for m in v]),
                         up=len([m for m in v if m['dp'] > 0]),
                         uprate=round(len([m for m in v if m['dp'] > 0]) / len(v) * 100, 1)))
teachers.sort(key=lambda x: -x['dp'])

# 절대 수준 (최근 회차)
absolute = []
for g in sorted(cg.keys()):
    ga = cg[g]; gi = [r for r in ga if r['team'] == TEAM]
    if not gi:
        continue
    absolute.append(dict(grade=g, all_n=len(ga), int_n=len(gi),
                         all_avg=mean([r['score'] for r in ga]), int_avg=mean([r['score'] for r in gi])))

students = sorted(OURS, key=lambda x: -x['dp'])
oth = [m for m in M if m['team'] != TEAM]
summary = dict(
    n=len(OURS), up=len([m for m in OURS if m['dp'] > 0]), down=len([m for m in OURS if m['dp'] < 0]),
    big20=len([m for m in OURS if m['dp'] >= 20]), score20=len([m for m in OURS if m['ds'] >= 20]),
    maxdp=max(m['dp'] for m in OURS), maxds=max(m['ds'] for m in OURS),
    dp=mean([m['dp'] for m in OURS]), ds=mean([m['ds'] for m in OURS]),
    uprate=round(len([m for m in OURS if m['dp'] > 0]) / len(OURS) * 100, 1),
    oth_dp=mean([m['dp'] for m in oth]), oth_ds=mean([m['ds'] for m in oth]),
    oth_uprate=round(len([m for m in oth if m['dp'] > 0]) / len(oth) * 100, 1) if oth else 0,
)

# ─────────────────────────── 문서 생성 ───────────────────────────
today = datetime.now().strftime('%Y. %m. %d.')
stamp = datetime.now().strftime('%Y%m%d')
sign = lambda v: (f'+{v}' if v > 0 else f'{v}')
cls = lambda v: ('up' if v > 0 else 'dn' if v < 0 else '')
alpha = lambda i: (chr(65 + i) if i < 26 else 'A' + chr(65 + i - 26))

STYLE = """
@page { margin: 1.1cm 1.0cm; }
body { font-family:'Pretendard','Malgun Gothic','맑은 고딕',sans-serif; color:#111827; line-height:1.45; font-size:9.5pt; letter-spacing:-0.1pt; }
h1 { color:#1e3a8a; font-size:18pt; font-weight:800; margin:0 0 3pt; padding-bottom:5pt; border-bottom:1.2pt solid #1e3a8a; }
h1.int { color:#7f1d1d; border-bottom-color:#7f1d1d; }
.sub { color:#6b7280; font-size:9pt; margin:0 0 8pt; }
.conf { background:#7f1d1d; color:#fff; font-size:9pt; font-weight:800; padding:4pt 8pt; margin:0 0 9pt; }
h2 { font-size:11.5pt; font-weight:800; margin:11pt 0 5pt; padding:4pt 7pt; background:#eff6ff; border-left:3.5pt solid #2563eb; color:#1e3a8a; }
h2.warn { background:#fffbeb; border-left-color:#d97706; color:#92400e; }
h2.ok { background:#f0fdf4; border-left-color:#059669; color:#065f46; }
.box { border:0.6pt solid #cbd5e1; background:#f8fafc; padding:6pt 9pt; margin:4pt 0 7pt; font-size:9pt; }
.box b { color:#1e3a8a; }
table { width:100%; border-collapse:collapse; margin:3pt 0 6pt; }
th { background:#1e3a8a; color:#fff; font-size:8.5pt; font-weight:700; padding:5pt 4pt; border:0.5pt solid #1e3a8a; }
td { padding:4pt; border:0.5pt solid #cbd5e1; font-size:9pt; }
td.c { text-align:center; }
tr.hi td { background:#fef3c7; font-weight:700; }
tr.dnrow td { background:#fef2f2; }
.up { color:#047857; } .dn { color:#b91c1c; }
.note { font-size:8.5pt; color:#6b7280; margin:2pt 0 8pt; }
.kpi { width:100%; border-collapse:collapse; margin:4pt 0 8pt; }
.kpi td { border:0.6pt solid #93c5fd; background:#eff6ff; text-align:center; padding:7pt 4pt; }
.kpi .v { font-size:17pt; font-weight:800; color:#1d4ed8; display:block; }
.kpi .l { font-size:8.5pt; color:#475569; }
.foot { text-align:center; color:#6b7280; font-size:8pt; margin-top:9pt; padding-top:5pt; border-top:0.5pt solid #9ca3af; }
"""


def build(internal: bool) -> str:
    # 타 팀 표기 — 배포용은 익명
    others = [t['team'] for t in teams if t['team'] != TEAM]
    anon = {t: f'{chr(66 + i)}팀' for i, t in enumerate(others)}
    tname = (lambda t: (f'{LABEL}({t})' if t == TEAM else t)) if internal \
        else (lambda t: (LABEL if t == TEAM else anon.get(t, t)))

    team_rows = ''.join(
        f'<tr class="{"hi" if t["team"]==TEAM else ""}"><td class="c">{i+1}</td><td>{tname(t["team"])}</td>'
        f'<td class="c">{t["n"]}명</td><td class="c">{t["s0"]} → {t["s1"]}</td>'
        f'<td class="c {cls(t["ds"])}"><b>{sign(t["ds"])}점</b></td>'
        f'<td class="c {cls(t["dp"])}"><b>{sign(t["dp"])}p</b></td>'
        f'<td class="c">{t["up"]}명 ({t["uprate"]}%)</td>'
        f'<td class="c {cls(t["dns"] or 0)}">{"—" if t["dns"] is None else sign(t["dns"])+"점"}</td></tr>'
        for i, t in enumerate(teams))

    grade_rows = ''.join(
        f'<tr><td class="c"><b>중{g["grade"]}</b></td><td class="c">{g["prev_total"]} → {g["cur_total"]}명</td>'
        f'<td class="c">{g["int_n"]}명</td>'
        f'<td class="c {cls(g["int_ds"])}"><b>{sign(g["int_ds"])}점</b></td><td class="c">{sign(g["oth_ds"])}점</td>'
        f'<td class="c {cls(g["int_dp"])}"><b>{sign(g["int_dp"])}p</b></td><td class="c">{sign(g["oth_dp"])}p</td>'
        f'<td class="c"><b>{g["int_up"]}%</b></td><td class="c">{g["all_up"]}%</td></tr>'
        for g in grades)

    ess = [t for t in teams if t['dns'] is not None]
    ess.sort(key=lambda x: -x['dns'])
    ess_rows = ''.join(
        f'<tr class="{"hi" if t["team"]==TEAM else ""}"><td>{tname(t["team"])}</td><td class="c">{t["n"]}명</td>'
        f'<td class="c">{t["ns0"]}점</td><td class="c">{t["ns1"]}점</td>'
        f'<td class="c {cls(t["dns"])}"><b>{sign(t["dns"])}점</b></td></tr>' for t in ess)

    if internal:
        stu_head = '<tr><th>순번</th><th>학년</th><th>이름</th><th>학교</th><th>담당T</th><th>점수 (이전 → 최근)</th><th>점수변화</th><th>석차</th><th>순위변화</th><th>논서술형</th></tr>'
        stu_rows = ''.join(
            f'<tr class="{"" if s["dp"]>0 else "dnrow"}"><td class="c">{i+1}</td><td class="c">중{s["grade"]}</td>'
            f'<td class="c"><b>{s["name"]}</b></td><td class="c">{s["school"]}</td><td class="c">{s["teacher"]}</td>'
            f'<td class="c">{s["s0"]} → {s["s1"]}</td><td class="c {cls(s["ds"])}"><b>{sign(s["ds"])}</b></td>'
            f'<td class="c">{s["r0"]}/{s["n0"]} → {s["r1"]}/{s["n1"]}</td>'
            f'<td class="c {cls(s["dp"])}"><b>{sign(s["dp"])}p</b></td>'
            f'<td class="c {"" if s["dns"] is None else cls(s["dns"])}">{"—" if s["dns"] is None else sign(s["dns"])}</td></tr>'
            for i, s in enumerate(students))
    else:
        stu_head = '<tr><th>순번</th><th>학년</th><th>학생</th><th>점수 (이전 → 최근)</th><th>점수변화</th><th>석차 (전체 중)</th><th>순위변화</th><th>논서술형</th></tr>'
        stu_rows = ''.join(
            f'<tr class="{"" if s["dp"]>0 else "dnrow"}"><td class="c">{i+1}</td><td class="c">중{s["grade"]}</td>'
            f'<td class="c">{alpha(i)}</td><td class="c">{s["s0"]} → {s["s1"]}</td>'
            f'<td class="c {cls(s["ds"])}"><b>{sign(s["ds"])}</b></td>'
            f'<td class="c">{s["r0"]}/{s["n0"]}위 → {s["r1"]}/{s["n1"]}위</td>'
            f'<td class="c {cls(s["dp"])}"><b>{sign(s["dp"])}p</b></td>'
            f'<td class="c {"" if s["dns"] is None else cls(s["dns"])}">{"—" if s["dns"] is None else sign(s["dns"])}</td></tr>'
            for i, s in enumerate(students))

    abs_rows = ''.join(
        f'<tr><td class="c"><b>중{a["grade"]}</b></td><td class="c">{a["all_n"]}명</td><td class="c">{a["int_n"]}명</td>'
        f'<td class="c">{a["all_avg"]}점</td><td class="c">{a["int_avg"]}점</td>'
        f'<td class="c {cls(round(a["int_avg"]-a["all_avg"],1))}"><b>{sign(round(a["int_avg"]-a["all_avg"],1))}점</b></td></tr>'
        for a in absolute)

    teacher_block = ''
    if internal and len(teachers) > 1:
        rows = ''.join(
            f'<tr><td class="c"><b>{t["teacher"]}</b></td><td class="c">{t["n"]}명</td>'
            f'<td class="c {cls(t["ds"])}"><b>{sign(t["ds"])}점</b></td>'
            f'<td class="c {cls(t["dp"])}"><b>{sign(t["dp"])}p</b></td>'
            f'<td class="c">{t["up"]}명 ({t["uprate"]}%)</td></tr>' for t in teachers)
        teacher_block = f'''
<h2 class="warn">담당 선생님별 향상도 (내부 참고)</h2>
<table><tr><th>담당T</th><th>담당 인원</th><th>점수 변화</th><th>순위 변화</th><th>성적 오른 학생</th></tr>{rows}</table>
<p class="note">※ 담당 학생의 출발점(기존 성적대)이 다르므로 단순 비교는 주의가 필요합니다. 지도 방향 참고용입니다.</p>'''

    g3 = next((g for g in grades if g['grade'] == '3'), None)
    g3_note = ''
    if g3:
        g3_note = (f'<div class="box"><b>가장 눈에 띄는 것은 중3입니다.</b> 전체 학생의 순위가 평균 '
                   f'{sign(g3["oth_dp"])}p였는데, {LABEL} 중3은 <b>{sign(g3["int_dp"])}p</b> 올랐습니다. '
                   f'고입을 앞두고 다들 학습량을 늘리는 시기라 순위를 올리기가 가장 어려운 학년입니다.</div>')

    head = (f'<h1 class="int">📊 {LABEL} — 한 학기 향상도 분석 <span style="font-size:11pt;">[내부용]</span></h1>'
            if internal else f'<h1>📊 {LABEL} — 한 학기 향상도 분석</h1>')
    conf = ('<div class="conf">⚠ 대외비 — 학생 실명·학교·담당 선생님 정보가 포함되어 있습니다. 외부 배포 금지</div>'
            if internal else '')
    anon_note = '' if internal else '<p class="note">※ 다른 팀은 B~E팀으로, 학생은 A·B·C…로 익명 처리했습니다.</p>'

    return f"""<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>{LABEL} 향상도 분석</title><style>{STYLE}</style></head><body>
{head}
<p class="sub">{PREV_NAME} → {CUR_NAME} 비교 · 작성일 {today}</p>
{conf}

<h2>1. 이 분석은 무엇인가</h2>
<div class="box">
전체 학생이 같은 시험을 두 번 봤습니다. <b>{PREV_NAME}</b>과 <b>{CUR_NAME}</b>입니다.
두 시험을 <b>모두 응시한 {len(M)}명</b>을 이름과 학교로 한 명씩 짝지어, 그사이 성적이 어떻게 달라졌는지 계산했습니다.
그중 {LABEL} 학생은 <b>{summary['n']}명</b>입니다.
</div>

<h2>2. 왜 '점수'가 아니라 '순위 변화'로 보는가</h2>
<div class="box">
두 시험은 <b>범위도 난이도도 다릅니다.</b> 점수만 비교하면 "이번 시험이 쉬웠나 보다"로 끝나 버립니다.<br/><br/>
그래서 <b>같은 시험을 본 전체 학생 안에서 내 위치가 얼마나 올라갔는지</b>를 봅니다.
석차를 백분율로 바꾼 것을 <b>백분위</b>라고 합니다. 100명 중 20등이면 상위 20%, 즉 백분위 20입니다.<br/><br/>
<b>'+18p 상승'이란?</b> 100명 중 <b>85등(상위 85%)</b>이던 학생이 <b>67등(상위 67%)</b>이 되면 18p 올라간 것입니다.
숫자가 클수록 더 많이 치고 올라갔다는 뜻이며, 시험 난이도가 달라져도 <b>공정하게 비교</b>됩니다.
</div>

<h2 class="ok">3. 핵심 결과 요약</h2>
<table class="kpi"><tr>
  <td><span class="v">{sign(summary['dp'])}p</span><span class="l">{LABEL} 순위 상승<br/>(그 외 {sign(summary['oth_dp'])}p)</span></td>
  <td><span class="v">{sign(summary['ds'])}점</span><span class="l">{LABEL} 점수 상승<br/>(그 외 {sign(summary['oth_ds'])}점)</span></td>
  <td><span class="v">{summary['uprate']}%</span><span class="l">성적이 오른 학생<br/>(그 외 {summary['oth_uprate']}%)</span></td>
  <td><span class="v">{[t['team'] for t in teams].index(TEAM)+1}위</span><span class="l">{len(teams)}개 팀 중<br/>향상도 순위</span></td>
</tr></table>

<h2>4. 팀별 향상도 비교 (전체 {len(M)}명)</h2>
<table><tr><th>순위</th><th>팀</th><th>인원</th><th>평균 점수<br/>(이전 → 최근)</th><th>점수 변화</th><th>순위 변화<br/>(백분위)</th><th>성적 오른 학생</th><th>논서술형</th></tr>{team_rows}</table>
<p class="note">※ 순위 변화가 <b>+</b>이면 등수가 올라간 것, <b>−</b>이면 내려간 것입니다.</p>
{anon_note}

<h2>5. 학년별 상세</h2>
<table><tr><th>학년</th><th>응시 인원<br/>(이전 → 최근)</th><th>{LABEL}<br/>인원</th><th>점수변화<br/>{LABEL}</th><th>점수변화<br/>그 외</th><th>순위변화<br/>{LABEL}</th><th>순위변화<br/>그 외</th><th>오른 비율<br/>{LABEL}</th><th>오른 비율<br/>전체</th></tr>{grade_rows}</table>
{g3_note}

<h2>6. 논서술형 — 풀이 과정을 쓰는 문제</h2>
<table><tr><th>팀</th><th>인원</th><th>이전</th><th>최근</th><th>변화</th></tr>{ess_rows}</table>
<div class="box">
논서술형은 답만 쓰는 게 아니라 <b>풀이 과정을 직접 서술</b>하는 영역입니다.
수능에 서술·논술형 도입이 검토되는 흐름과 직접 맞닿아 있는 지표입니다.
</div>
{teacher_block}

<h2>7. {LABEL} 학생 개별 향상 ({summary['n']}명{'' if internal else ' · 익명'})</h2>
<table>{stu_head}{stu_rows}</table>
<p class="note">※ 붉은 배경은 순위가 내려간 학생입니다.</p>
<div class="box">
순위가 오른 학생 <b>{summary['up']}명</b> / 내려간 학생 <b>{summary['down']}명</b><br/>
순위를 <b>20p 이상</b> 끌어올린 학생 <b>{summary['big20']}명</b> · 점수를 <b>20점 이상</b> 올린 학생 <b>{summary['score20']}명</b><br/>
최대 상승 폭 <b>{sign(summary['maxdp'])}p</b> · 최대 점수 상승 <b>{sign(summary['maxds'])}점</b>
</div>

<h2 class="warn">8. 함께 보아야 할 사실 (절대 수준)</h2>
<table><tr><th>학년</th><th>전체 응시</th><th>{LABEL}</th><th>전체 평균</th><th>{LABEL} 평균</th><th>차이</th></tr>{abs_rows}</table>
<div class="box">
<b>향상도와 절대 점수는 다른 이야기입니다.</b> 향상 폭이 크더라도 절대 점수는 아직 전체 평균에 못 미칠 수 있습니다.
출발점이 낮았기 때문입니다.<br/><br/>
<b>한계도 분명히 기록합니다.</b> ① 두 시험을 모두 본 {summary['n']}명 기준이며, 최근 등록 학생은 비교 대상이 아닙니다.
② {summary['down']}명은 순위가 내려갔습니다. ③ 한 번의 향상이 실력의 완성은 아니며, 다음 회차까지 이어져야 의미가 있습니다.
</div>

<div class="foot">© 파란수학학원 몰입관 · 실제 시험 성적 데이터 기반 · {today}</div>
</body></html>"""


files = []
for internal in (True, False):
    tag = '내부용_실명' if internal else '배포용_익명'
    path = os.path.join(OUT, f'{LABEL}_향상도_통계분석_{tag}_{stamp}.doc')
    io.open(path, 'w', encoding='utf-8').write('﻿' + build(internal))
    files.append(path)

# 원자료(JSON)도 남겨 재분석에 활용
io.open(os.path.join(OUT, f'향상도_원자료_{stamp}.json'), 'w', encoding='utf-8').write(
    json.dumps(dict(meta=dict(prev=PREV_ID, cur=CUR_ID, matched=len(M), team=TEAM),
                    summary=summary, teams=teams, grades=grades, teachers=teachers,
                    absolute=absolute, students=students), ensure_ascii=False, indent=1))

for f in ('_tmp_prev.csv', '_tmp_cur.csv', '_tmp_prev.xlsx', '_tmp_cur.xlsx'):
    p = os.path.join(OUT, f)
    if os.path.exists(p):
        os.remove(p)

print('\n✨ 생성 완료')
for f in files:
    print(f'   · {os.path.basename(f)}  ({os.path.getsize(f)//1024}KB)')
print(f'   · 향상도_원자료_{stamp}.json')
print(f'\n   {LABEL} {summary["n"]}명 · 순위 {sign(summary["dp"])}p · 향상자 {summary["uprate"]}% · {len(teams)}팀 중 {[t["team"] for t in teams].index(TEAM)+1}위')
