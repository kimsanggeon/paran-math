// ========== 🏫 몰입관 랜딩 — 하위 메뉴 구역 (본관·고등관 홈페이지와 같은 구성) ==========
//   · 글: 이 앱의 「🌐 랜딩 페이지 편집」 → 「🏫 학원 소개·커리큘럼」 탭 (lc 의 mj_* 키)
//   · 원장 사진 · 갤러리 · 공지사항 · 학사 일정 · 가정통신문 · 주소/전화/운영시간 · 상담 신청:
//     파란수학 홈페이지(paranmath.com) 관리자 화면과 같은 저장소(Supabase)를 씁니다 — 관 = 몰입관(flow)
import React, { useEffect, useMemo, useRef, useState } from 'react';

const SB_URL = 'https://tgarbugfoomxvxuhtjjw.supabase.co';
const SB_KEY = 'sb_publishable_rEwoLQXJd6k0n_9frXmjnw_f3COZ30L'; // 공개용(publishable) 키 — 읽기와 상담 신청만 가능
const REST = SB_URL + '/rest/v1';
const STORAGE = SB_URL + '/storage/v1/object/public/site-images/';
const HOME = 'https://paranmath.com';
const HALL = '몰입관';
const hallFilter = `hall=in.(${encodeURIComponent(HALL)},${encodeURIComponent('전체')})`;
const sb = (path) => fetch(REST + path, { headers: { apikey: SB_KEY } }).then(r => (r.ok ? r.json() : [])).catch(() => []);
const srcOf = it => it.src || STORAGE + it.path; // 기본 사진(사이트 안 파일) 또는 올린 사진
const isImg = v => typeof v === 'string' && v.startsWith(STORAGE) && /^[A-Za-z0-9/._-]+$/.test(v.slice(STORAGE.length));

// 기본 문구 — DEFAULT_LANDING 에 합쳐져 랜딩 편집 화면에서 고칠 수 있습니다
export const MOLIP_DEFAULTS = {
  mj_nav1: '학원 소개', mj_nav2: '커리큘럼', mj_nav3: '공지사항',
  mj_sub1: '학원장 인사말', mj_sub2: '몰입 수업 방식', mj_sub3: '갤러리', mj_sub4: '오시는 길',
  mj_sub5: '몰입 시스템', mj_sub6: '중등 커리큘럼', mj_sub7: '프로그램', mj_sub8: '성과',
  mj_sub9: '공지사항', mj_sub10: '학사 일정', mj_sub11: '가정통신문',

  mj_gr_badge: 'GREETING',
  mj_gr_h2: '스스로 깊이 생각하는 시간,\n몰입관이 지켜 드리겠습니다',
  mj_gr_body: '안녕하세요. 파란수학 몰입관을 찾아 주셔서 감사합니다.\n\n몰입관은 자극을 줄인 공간에서 학생이 한 문제를 스스로 깊이 생각하며 푸는 관리형 몰입수업을 운영합니다. 수업 3시간 동안 있었던 일은 모두 기록되어, 학부모님께서 아이의 공부 과정을 그대로 확인하실 수 있습니다.\n\n점수만이 아니라 참여와 끈기까지 인정받는 곳, 아이가 스스로 공부하는 힘을 기르는 곳이 되겠습니다.',
  mj_gr_role: '파란수학 몰입관 원장', mj_gr_name: '원장 이름',

  mj_ga_badge: 'GALLERY', mj_ga_h2: '몰입관의 공간과 수업',
  mj_ga_desc: '몰입 학습 공간과 수업 모습을 사진으로 만나 보세요.', mj_ga_empty: '갤러리 사진을 준비하고 있습니다.',
  // 기본 사진(public/gallery/molip/m01~m10.webp)의 설명 — 사진 탭에 사진을 올리면 그 사진으로 바뀝니다
  mj_gs_c1: '파란수학학원 몰입관 입구',
  mj_gs_c2: '자극을 줄인 몰입 학습 공간',
  mj_gs_c3: '한 문제를 스스로 끝까지 생각합니다',
  mj_gs_c4: '수업 3시간이 그 자리에서 기록됩니다',
  mj_gs_c5: '막히는 순간, 바로 질문하고 해결합니다',
  mj_gs_c6: '틀린 문제는 끝까지 따라갑니다',
  mj_gs_c7: '노력이 층수로 쌓이는 몰입의 탑',
  mj_gs_c8: '오늘 수업이 학부모님 손안에 도착합니다',
  mj_gs_c9: '기록을 근거로 상담합니다',
  mj_gs_c10: '끈기도 실력입니다 — 마일스톤 보상',
  mj_ga_notice: '※ 이미지는 연출 예시입니다.', // 슬라이드 아래 안내 — 비우면 숨김

  mj_rd_badge: 'CURRICULUM', mj_rd_h2: '중등 몰입 커리큘럼',
  mj_rd_desc: '중학교 1~3학년, 현행 내신을 단단히 다지고 몰입 훈련으로 고등 수학을 준비합니다.',
  mj_rd_h1: '학년', mj_rd_h2c: '현행 과정', mj_rd_h3: '몰입 · 심화 과정', mj_rd_h4: '핵심 목표',
  mj_rd_r1_c1: '중1', mj_rd_r1_c2: '1학년 개념 · 유형 완성', mj_rd_r1_c3: '심화 문제 몰입 풀이', mj_rd_r1_c4: '스스로 푸는 습관 · 내신 기초',
  mj_rd_r2_c1: '중2', mj_rd_r2_c2: '2학년 개념 · 유형 완성', mj_rd_r2_c3: '함수 · 도형 심화 몰입', mj_rd_r2_c4: '취약 유형 정복 · 내신 상위권',
  mj_rd_r3_c1: '중3', mj_rd_r3_c2: '3학년 개념 · 심화', mj_rd_r3_c3: '고1 공통수학 준비', mj_rd_r3_c4: '내신 마무리 · 고등 수학 연결',
  mj_rd_r4_c1: '', mj_rd_r4_c2: '', mj_rd_r4_c3: '', mj_rd_r4_c4: '',
  mj_rd_r5_c1: '', mj_rd_r5_c2: '', mj_rd_r5_c3: '', mj_rd_r5_c4: '',
  mj_rd_note: '※ 학년별 진도는 입학테스트와 상담 결과에 따라 학생마다 조정됩니다.',

  mj_nt_badge: 'NOTICE', mj_nt_h2: '몰입관 공지사항', mj_nt_empty: '등록된 공지사항이 없습니다.',
  mj_cal_badge: 'CALENDAR', mj_cal_h2: '학사 일정', mj_cal_desc: '설명회, 입학테스트, 시험 대비, 휴강 등 몰입관 일정을 달력으로 확인하세요.',
  mj_lt_badge: 'LETTERS', mj_lt_h2: '가정통신문', mj_lt_empty: '등록된 가정통신문이 없습니다.',
  mj_lo_badge: 'LOCATION', mj_lo_h2: '몰입관 오시는 길', mj_lo_traffic: '교통편과 주차 안내 입력 예정',

  mj_cs_badge: 'CONSULTING', mj_cs_h2: '우리 아이에게 맞는 공부,\n상담으로 확인하세요',
  mj_cs_desc: '상담과 입학테스트로 아이의 현재 위치를 확인하고, 몰입관 수업이 맞는지 함께 살펴봅니다.',
};

const NAVY = '#0f1f3d', GOLD = '#c6a969', INK = '#526078', LINE = '#e3e8f0';
const T = s => String(s ?? '');

// ───── 상단 메뉴 (컴퓨터: 마우스를 올리면 하위 메뉴 / 휴대폰: ☰ 버튼) ─────
export function MolipNav({ lc, scrolled, onParentBoard }) {
  const [open, setOpen] = useState(false);
  const [hasGallery, setHasGallery] = useState(() => typeof window !== 'undefined' && window.__molipGallery > 0);
  useEffect(() => {
    const on = e => setHasGallery(e.detail > 0);
    window.addEventListener('molip-gallery', on);
    return () => window.removeEventListener('molip-gallery', on);
  }, []);
  const groups = [
    { top: lc.mj_nav1, items: [['greeting', lc.mj_sub1], ['features', lc.mj_sub2], ['gallery', lc.mj_sub3], ['location', lc.mj_sub4]] },
    { top: lc.mj_nav2, items: [['system', lc.mj_sub5], ['curriculum', lc.mj_sub6], ['programs', lc.mj_sub7], ['proof', lc.mj_sub8]] },
    { top: lc.mj_nav3, items: [['notice', lc.mj_sub9], ['calendar', lc.mj_sub10], ['letters', lc.mj_sub11]] },
  ].map(g => ({ ...g, items: g.items.filter(([id]) => id !== 'gallery' || hasGallery) }));
  const go = (e, id) => { e.preventDefault(); setOpen(false); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); };
  const color = scrolled ? '#475569' : '#e2e8f0';
  return (
    <>
      <div className="mj-nav">
        {groups.map(g => (
          <div className="mj-dd" key={g.top}>
            <a href={'#' + g.items[0][0]} onClick={e => go(e, g.items[0][0])} className="mj-dd-top" style={{ color }}>{g.top}</a>
            <div className="mj-dd-menu">
              {g.items.map(([id, label]) => <a key={id} href={'#' + id} onClick={e => go(e, id)}>{label}</a>)}
            </div>
          </div>
        ))}
        {onParentBoard && <a href="#parent-board" onClick={e => { e.preventDefault(); onParentBoard(); }} className="mj-dd-top" style={{ color }}>학부모 게시판</a>}
        <a href="#consult" onClick={e => go(e, 'consult')} className="mj-dd-top mj-cta">상담 예약</a>
      </div>
      <button type="button" className="mj-burger" aria-label="메뉴 열기" onClick={() => setOpen(o => !o)}
        style={{ color: scrolled ? NAVY : '#fff', borderColor: scrolled ? '#cbd5e1' : 'rgba(255,255,255,0.4)' }}>☰</button>
      {open && (
        <div className="mj-panel" onClick={() => setOpen(false)}>
          <div className="mj-panel-in" onClick={e => e.stopPropagation()}>
            {groups.map(g => (
              <div key={g.top}>
                <b>{g.top}</b>
                {g.items.map(([id, label]) => <a key={id} href={'#' + id} onClick={e => go(e, id)}>{label}</a>)}
              </div>
            ))}
            {onParentBoard && (
              <div>
                <b>재원생 학부모</b>
                <a href="#parent-board" onClick={e => { e.preventDefault(); setOpen(false); onParentBoard(); }}>학부모 게시판 (로그인)</a>
              </div>
            )}
            <a href="#consult" onClick={e => go(e, 'consult')} className="mj-panel-cta">상담 예약 신청</a>
          </div>
        </div>
      )}
      <style>{NAV_CSS}</style>
    </>
  );
}

// ───── 공용 조각 ─────
function Head({ badge, h2, desc, center = true, dark = false }) {
  return (
    <div style={{ textAlign: center ? 'center' : 'left', marginBottom: 44 }}>
      <span style={{ display: 'inline-block', color: dark ? GOLD : '#a88a4a', fontSize: 12.5, fontWeight: 700, letterSpacing: '0.12em', marginBottom: 14 }}>{badge}</span>
      <h2 style={{ fontSize: 'clamp(26px, 3.8vw, 40px)', fontWeight: 800, color: dark ? '#fff' : NAVY, lineHeight: 1.3, fontFamily: "'Noto Serif KR', serif", wordBreak: 'keep-all', whiteSpace: 'pre-line' }}>{h2}</h2>
      {desc && <p style={{ color: dark ? '#b7c3da' : INK, fontSize: 15.5, maxWidth: 620, margin: center ? '14px auto 0' : '14px 0 0', lineHeight: 1.8, wordBreak: 'keep-all' }}>{desc}</p>}
    </div>
  );
}
const Sec = ({ id, bg = '#fff', children }) => (
  <section id={id} style={{ padding: '96px 24px', background: bg, scrollMarginTop: 64 }}>
    <div style={{ maxWidth: 1080, margin: '0 auto' }}>{children}</div>
  </section>
);

// ───── 학원장 인사말 (홈 상단) ─────
export function MolipGreeting({ lc }) {
  const [photo, setPhoto] = useState('');
  useEffect(() => {
    sb('/site_texts?select=value&key=eq.img.flow.director').then(r => { if (r[0] && isImg(r[0].value)) setPhoto(r[0].value); });
  }, []);
  return (
    <Sec id="greeting">
      <div className="mj-greet">
        <figure className="mj-director">
          {photo ? <img src={photo} alt="파란수학 몰입관 원장" /> : <span aria-hidden="true">Σ</span>}
          <figcaption>{lc.mj_gr_role} <b>{lc.mj_gr_name}</b></figcaption>
        </figure>
        <div>
          <Head badge={lc.mj_gr_badge} h2={lc.mj_gr_h2} center={false} />
          <p style={{ color: '#3d4a63', fontSize: 15.5, lineHeight: 1.95, whiteSpace: 'pre-line', wordBreak: 'keep-all', marginTop: -16 }}>{lc.mj_gr_body}</p>
          <p style={{ marginTop: 22, color: INK, fontSize: 14.5 }}>{lc.mj_gr_role} <b style={{ color: NAVY, fontSize: 17, fontFamily: "'Noto Serif KR', serif" }}>{lc.mj_gr_name} 드림</b></p>
        </div>
      </div>
    </Sec>
  );
}

// ───── 사진 슬라이드 (첫 화면 바로 아래) — 4.5초마다 자동 넘김 · 마우스를 올리거나 만지면 멈춤 · 사진이 없으면 숨김 ─────
export function MolipGallery({ lc }) {
  const [items, setItems] = useState([]);
  const [idx, setIdx] = useState(0);
  const [box, setBox] = useState(-1);
  const [userStop, setUserStop] = useState(false);
  const track = useRef(null), wrap = useRef(null), idxRef = useRef(0), held = useRef(false), resume = useRef(0), visible = useRef(true), boxRef = useRef(-1);
  const reduce = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const n = items.length;
  useEffect(() => {
    sb('/gallery?select=path,caption&hall=eq.flow&order=sort.asc,created_at.desc&limit=60').then(r => {
      let list = r.filter(i => /^flow\/gallery\/[A-Za-z0-9._-]+$/.test(i.path)).slice(0, 10);
      if (!list.length) list = Array.from({ length: 10 }, (_, k) => ({ src: `/gallery/molip/m${String(k + 1).padStart(2, '0')}.webp`, cap: `mj_gs_c${k + 1}` }));
      setItems(list);
      window.__molipGallery = list.length;
      window.dispatchEvent(new CustomEvent('molip-gallery', { detail: list.length }));
    });
  }, []);
  useEffect(() => { idxRef.current = idx; }, [idx]);
  useEffect(() => { boxRef.current = box; }, [box]);
  const go = i => {
    if (!n) return;
    const k = (i + n) % n; setIdx(k);
    const t = track.current; if (t) t.scrollTo({ left: k * t.clientWidth, behavior: 'smooth' });
  };
  const pause = brief => { held.current = true; clearTimeout(resume.current); if (brief) resume.current = setTimeout(() => { held.current = false; }, 8000); };
  useEffect(() => {
    if (n < 2 || reduce || userStop) return;
    const id = setInterval(() => { if (!held.current && visible.current && !document.hidden && boxRef.current < 0) go(idxRef.current + 1); }, 4500);
    return () => clearInterval(id);
  }, [n, userStop]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!wrap.current || !('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(es => { visible.current = es[0].isIntersecting; });
    io.observe(wrap.current);
    const onResize = () => { const t = track.current; if (t) t.scrollTo({ left: idxRef.current * t.clientWidth }); };
    window.addEventListener('resize', onResize);
    return () => { io.disconnect(); window.removeEventListener('resize', onResize); };
  }, [n]);
  useEffect(() => {
    if (box < 0) return;
    const key = e => {
      if (e.key === 'Escape') setBox(-1);
      if (e.key === 'ArrowRight') setBox(i => (i + 1) % n);
      if (e.key === 'ArrowLeft') setBox(i => (i - 1 + n) % n);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [box, n]);
  const st = useRef(0);
  const onScroll = () => { clearTimeout(st.current); st.current = setTimeout(() => { const t = track.current; if (t) setIdx(Math.round(t.scrollLeft / t.clientWidth)); }, 80); };
  if (!n) return null;
  const capOf = it => (it.cap ? T(lc[it.cap]) : it.caption) || '';
  const cur = items[box];
  return (
    <Sec id="gallery" bg="#f4f6fa">
      <Head badge={lc.mj_ga_badge} h2={lc.mj_ga_h2} desc={lc.mj_ga_desc} />
      <div className="mj-slider" ref={wrap} aria-roledescription="carousel" aria-label="몰입관 사진"
        onPointerEnter={e => { if (e.pointerType === 'mouse') pause(); }} onPointerLeave={e => { if (e.pointerType === 'mouse') held.current = false; }}
        onFocus={() => pause()} onBlur={() => { held.current = false; }}>
        <div className="mj-track" ref={track} tabIndex={0} onScroll={onScroll} onTouchStart={() => pause(true)}
          onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); go(idx + 1); pause(true); } if (e.key === 'ArrowLeft') { e.preventDefault(); go(idx - 1); pause(true); } }}>
          {items.map((it, i) => (
            <figure key={it.path || it.src} className="mj-slide" aria-roledescription="slide" aria-label={`${i + 1} / ${n}`}>
              <button type="button" aria-label="크게 보기" onClick={() => { pause(true); setBox(i); }}>
                <img src={srcOf(it)} alt={capOf(it) || '파란수학 몰입관 사진'} loading={i < 2 ? 'eager' : 'lazy'} decoding="async" />
              </button>
              {capOf(it) && <figcaption>{capOf(it)}</figcaption>}
            </figure>
          ))}
        </div>
        {n > 1 && <>
          <button type="button" className="mj-snav prev" aria-label="이전 사진" onClick={() => { go(idx - 1); pause(true); }}>‹</button>
          <button type="button" className="mj-snav next" aria-label="다음 사진" onClick={() => { go(idx + 1); pause(true); }}>›</button>
          <div className="mj-sbar">
            <div className="mj-dots">
              {items.map((_, i) => <button key={i} type="button" aria-label={`${i + 1}번 사진`} aria-current={i === idx} onClick={() => { go(i); pause(true); }} />)}
            </div>
            <span className="mj-scount">{idx + 1} / {n}</span>
            {!reduce && <button type="button" className="mj-splay" aria-pressed={userStop} onClick={() => setUserStop(v => !v)}>{userStop ? '▶ 자동 넘김' : '❚❚ 멈춤'}</button>}
          </div>
        </>}
      </div>
      {T(lc.mj_ga_notice).trim() && <p className="mj-snote">{lc.mj_ga_notice}</p>}
      {cur && (
        <div className="mj-lightbox" role="dialog" onClick={e => { if (e.target === e.currentTarget) setBox(-1); }}>
          <div><img src={srcOf(cur)} alt={capOf(cur)} /><p>{capOf(cur)}</p></div>
          <button type="button" className="lb-close" onClick={() => setBox(-1)}>✕</button>
          {n > 1 && <>
            <button type="button" className="lb-prev" onClick={() => setBox(i => (i - 1 + n) % n)}>‹</button>
            <button type="button" className="lb-next" onClick={() => setBox(i => (i + 1) % n)}>›</button>
          </>}
        </div>
      )}
      <style>{SLIDER_CSS}</style>
    </Sec>
  );
}

const SLIDER_CSS = `
.mj-slider{position:relative}
.mj-track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;border-radius:22px;background:${NAVY};scrollbar-width:none;box-shadow:0 24px 60px rgba(15,31,61,.18);outline:none}
.mj-track::-webkit-scrollbar{display:none}
.mj-track:focus-visible{box-shadow:0 0 0 3px ${GOLD}}
.mj-slide{flex:0 0 100%;scroll-snap-align:start;scroll-snap-stop:always;position:relative;margin:0;aspect-ratio:16/9}
.mj-slide button{display:block;width:100%;height:100%;border:0;padding:0;background:none;cursor:zoom-in}
.mj-slide img{width:100%;height:100%;object-fit:cover;display:block}
.mj-slide figcaption{position:absolute;left:0;right:0;bottom:0;padding:56px 28px 22px;background:linear-gradient(transparent,rgba(10,22,48,.75));color:#fff;font-size:18px;font-weight:700;pointer-events:none;text-align:left}
.mj-snav{position:absolute;top:calc(50% - 22px);transform:translateY(-50%);width:50px;height:50px;border-radius:50%;border:0;background:rgba(255,255,255,.92);color:${NAVY};font-size:28px;line-height:1;cursor:pointer;box-shadow:0 8px 20px rgba(0,0,0,.18)}
.mj-snav.prev{left:18px}.mj-snav.next{right:18px}
.mj-sbar{display:flex;align-items:center;justify-content:center;gap:14px;margin-top:18px;flex-wrap:wrap}
.mj-dots{display:flex;gap:8px}
.mj-dots button{width:9px;height:9px;border-radius:5px;border:0;padding:0;background:#cbd5e1;cursor:pointer;transition:width .25s,background .25s}
.mj-dots button[aria-current="true"]{width:28px;background:${GOLD}}
.mj-scount{font-size:13px;color:#7b879c;font-variant-numeric:tabular-nums}
.mj-splay{border:1px solid ${LINE};background:#fff;color:${NAVY};border-radius:999px;font-size:12px;font-weight:700;padding:5px 12px;cursor:pointer}
.mj-snote{margin-top:10px;text-align:right;font-size:12.5px;color:#7b879c}
@media(max-width:700px){.mj-slide{aspect-ratio:4/3}.mj-track{border-radius:16px}.mj-snav{display:none}.mj-slide figcaption{font-size:14.5px;padding:40px 16px 14px}}
`;

// ───── 중등 커리큘럼 ─────
export function MolipCurriculum({ lc }) {
  const rows = [1, 2, 3, 4, 5].map(n => [1, 2, 3, 4].map(c => T(lc[`mj_rd_r${n}_c${c}`])))
    .filter(r => r.some(v => v.trim()));
  return (
    <Sec id="curriculum">
      <Head badge={lc.mj_rd_badge} h2={lc.mj_rd_h2} desc={lc.mj_rd_desc} />
      <div style={{ overflowX: 'auto', borderRadius: 16, border: '1px solid ' + LINE }}>
        <table className="mj-table">
          <thead><tr><th>{lc.mj_rd_h1}</th><th>{lc.mj_rd_h2c}</th><th>{lc.mj_rd_h3}</th><th>{lc.mj_rd_h4}</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p style={{ color: '#7b879c', fontSize: 13, marginTop: 14 }}>{lc.mj_rd_note}</p>
    </Sec>
  );
}

// ───── 공지사항 · 학사 일정 · 가정통신문 · 오시는 길 · 상담 신청 ─────
const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const dot = d => String(d || '').slice(0, 10).replace(/-/g, '.');
const noticeUrl = id => `${HOME}/notices.html#n${id}`;

function NoticeRows({ rows, empty, cat }) {
  if (!rows) return <p className="mj-empty">불러오는 중입니다…</p>;
  if (!rows.length) return <p className="mj-empty">{empty}</p>;
  return (
    <ul className="mj-list">
      {rows.map(n => (
        <li key={n.id}><a href={noticeUrl(n.id)} target="_blank" rel="noopener">
          <span className="mj-cat">{cat || n.category}</span>
          <b>{n.pinned && <em>중요</em>}{n.title}</b>
          <time>{dot(n.created_at)}</time>
        </a></li>
      ))}
    </ul>
  );
}

export function MolipNoticeSections({ lc }) {
  const [notices, setNotices] = useState(null);
  const [letters, setLetters] = useState(null);
  const [events, setEvents] = useState([]);
  const [loc, setLoc] = useState({});
  const today = useMemo(kstToday, []);
  const [ym, setYm] = useState(() => [+today.slice(0, 4), +today.slice(5, 7) - 1]);

  useEffect(() => {
    sb(`/notices?select=id,title,category,created_at,pinned&published=eq.true&${hallFilter}&category=neq.${encodeURIComponent('가정통신문')}&order=pinned.desc,created_at.desc&limit=5`).then(setNotices);
    sb(`/notices?select=id,title,created_at,pinned&published=eq.true&${hallFilter}&category=eq.${encodeURIComponent('가정통신문')}&order=pinned.desc,created_at.desc&limit=8`).then(setLetters);
    sb(`/notices?select=id,title,category,event_date&published=eq.true&${hallFilter}&event_date=not.is.null&order=event_date.asc&limit=300`).then(setEvents);
    sb('/site_texts?select=key,value&key=in.(loc.flow.addr,loc.flow.tel,loc.flow.hours)').then(r => setLoc(Object.fromEntries(r.map(x => [x.key, x.value]))));
  }, []);

  const [y, m] = ym;
  const pad = n => String(n).padStart(2, '0');
  const monthKey = `${y}-${pad(m + 1)}`;
  const inMonth = events.filter(e => String(e.event_date).startsWith(monthKey));
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay(), last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const move = d => setYm(([yy, mm]) => { mm += d; if (mm < 0) return [yy - 1, 11]; if (mm > 11) return [yy + 1, 0]; return [yy, mm]; });
  const addr = loc['loc.flow.addr'] || '주소 입력 예정';
  const hasAddr = !!loc['loc.flow.addr'];

  return (
    <>
      <Sec id="notice">
        <div className="mj-head-row">
          <Head badge={lc.mj_nt_badge} h2={lc.mj_nt_h2} center={false} />
          <a className="mj-more" href={`${HOME}/notices.html?hall=${encodeURIComponent(HALL)}`} target="_blank" rel="noopener">전체 보기 →</a>
        </div>
        <NoticeRows rows={notices} empty={lc.mj_nt_empty} />
      </Sec>

      <Sec id="calendar" bg="#f4f6fa">
        <Head badge={lc.mj_cal_badge} h2={lc.mj_cal_h2} desc={lc.mj_cal_desc} />
        <div className="mj-cal">
          <div className="mj-cal-head">
            <button type="button" onClick={() => move(-1)} aria-label="이전 달">‹</button>
            <b>{y}년 {m + 1}월</b>
            <button type="button" onClick={() => move(1)} aria-label="다음 달">›</button>
          </div>
          <div className="mj-cal-grid">
            {['일', '월', '화', '수', '목', '금', '토'].map(d => <div key={d} className="dow">{d}</div>)}
            {Array.from({ length: first }, (_, k) => <div key={'o' + k} className="day out" />)}
            {Array.from({ length: last }, (_, k) => {
              const date = `${monthKey}-${pad(k + 1)}`;
              return (
                <div key={date} className={'day' + (date === today ? ' today' : '')}>
                  <span className="n">{k + 1}</span>
                  {inMonth.filter(e => e.event_date === date).map(e => (
                    <a key={e.id} className="ev" href={noticeUrl(e.id)} target="_blank" rel="noopener" title={e.title}>{e.title}</a>
                  ))}
                </div>
              );
            })}
          </div>
          <ul className="mj-cal-list">
            {inMonth.length ? inMonth.map(e => (
              <li key={e.id}><a href={noticeUrl(e.id)} target="_blank" rel="noopener">
                <time>{String(e.event_date).slice(5).replace('-', '.')}</time><span className="mj-cat">{e.category}</span><span>{e.title}</span>
              </a></li>
            )) : <li className="mj-empty">이 달에 등록된 일정이 없습니다.</li>}
          </ul>
        </div>
      </Sec>

      <Sec id="letters">
        <div className="mj-head-row">
          <Head badge={lc.mj_lt_badge} h2={lc.mj_lt_h2} center={false} />
          <a className="mj-more" href={`${HOME}/notices.html?hall=${encodeURIComponent(HALL)}`} target="_blank" rel="noopener">전체 보기 →</a>
        </div>
        <NoticeRows rows={letters} empty={lc.mj_lt_empty} cat="가정통신문" />
      </Sec>

      <Sec id="location" bg="#f4f6fa">
        <div className="mj-loc">
          <div>
            <Head badge={lc.mj_lo_badge} h2={lc.mj_lo_h2} center={false} />
            <dl>
              <div><dt>주소</dt><dd>{addr}</dd></div>
              <div><dt>전화</dt><dd>{loc['loc.flow.tel'] || '000-000-0000'}</dd></div>
              <div><dt>운영 시간</dt><dd>{loc['loc.flow.hours'] || '운영시간 입력 예정'}</dd></div>
              <div><dt>교통 · 주차</dt><dd>{lc.mj_lo_traffic}</dd></div>
            </dl>
            {hasAddr && (
              <div className="mj-map-links">
                <a className="mj-map" href={'https://map.naver.com/p/search/' + encodeURIComponent(addr)} target="_blank" rel="noopener">네이버 지도 →</a>
                <a className="mj-map alt" href={'https://map.kakao.com/?q=' + encodeURIComponent(addr)} target="_blank" rel="noopener">카카오맵 →</a>
              </div>
            )}
          </div>
          {/* 🗺️ 지도 — 주소가 있으면 구글 지도 삽입(키 불필요), 없으면 예전 자리표시 */}
          {hasAddr ? (
            <div className="mj-loc-visual mj-loc-map">
              <iframe title="파란수학 몰입관 위치" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen
                src={'https://maps.google.com/maps?q=' + encodeURIComponent(addr) + '&z=16&hl=ko&output=embed'} />
            </div>
          ) : (
            <div className="mj-loc-visual" aria-hidden="true"><span>📍</span><b>파란수학 몰입관</b></div>
          )}
        </div>
      </Sec>
    </>
  );
}

// ───── 📅 주요 일정 위젯 (본관·고등관 홈페이지와 같은 규칙) ─────
//   · paranmath.com 관리자 ‘소식 · 설명회’ 글 중 관 = 몰입관 또는 전체
//   · 분류가 이벤트·설명회·입학테스트이거나 일정 날짜가 있는 글, 지난 일정은 빼고 가까운 순 3개
//   · 위젯 이름·버튼 글은 최고 관리자가 paranmath.com 에서 정한 글(widget.*)을 함께 씀
//   · 아주 넓은 화면(1820px 이상)은 펼친 채로, 그 밖에는 오른쪽 가장자리 탭(휴대폰은 왼쪽 아래 버튼)
const EVENT_CATS = ['이벤트', '설명회', '입학테스트'];
export function MolipEventWidget() {
  const [events, setEvents] = useState([]);
  const [txt, setTxt] = useState({ title: '📅 주요 일정', tab: '📅 주요 일정', more: '일정 전체 보기 →' });
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const today = kstToday();
    sb(`/notices?select=id,category,title,event_date,pinned,created_at&published=eq.true&${hallFilter}&order=pinned.desc,created_at.desc&limit=40`).then(rows => {
      const list = rows.filter(n => (EVENT_CATS.includes(n.category) || n.event_date) && (!n.event_date || n.event_date >= today))
        .sort((a, b) => ((a.event_date || '9999') < (b.event_date || '9999') ? -1 : 1)).slice(0, 3);
      setEvents(list);
      let closed = false;
      try { closed = sessionStorage.getItem('molip-ew-closed') === '1'; } catch (e) {}
      setOpen(window.matchMedia('(min-width: 1820px)').matches && !closed);
    });
    sb('/site_texts?select=key,value&key=in.(widget.title,widget.tab,widget.more)').then(r => {
      const m = Object.fromEntries(r.map(x => [x.key, x.value]));
      setTxt(t => ({ title: m['widget.title'] || t.title, tab: m['widget.tab'] || t.tab, more: m['widget.more'] || t.more }));
    });
  }, []);
  if (!events.length) return null;
  const close = () => { setOpen(false); try { sessionStorage.setItem('molip-ew-closed', '1'); } catch (e) {} };
  const show = () => { setOpen(true); try { sessionStorage.removeItem('molip-ew-closed'); } catch (e) {} };
  return (
    <>
      {open ? (
        <aside className="mj-ew" aria-label="주요 일정">
          <div className="mj-ew-head"><b>{txt.title}</b><button type="button" onClick={close} aria-label="닫기">✕</button></div>
          {events.map(n => (
            <a key={n.id} className="mj-ew-item" href={noticeUrl(n.id)} target="_blank" rel="noopener">
              <span className="mj-cat">{n.category}</span>
              <b>{n.title}</b>
              {n.event_date && <span className="mj-ew-date">📅 {dot(n.event_date)}</span>}
            </a>
          ))}
          <a className="mj-ew-more" href={`${HOME}/notices.html?hall=${encodeURIComponent(HALL)}`} target="_blank" rel="noopener">{txt.more}</a>
        </aside>
      ) : (
        <button type="button" className="mj-ew-open" onClick={show}>{txt.tab}<i>{events.length}</i></button>
      )}
      <style>{EW_CSS}</style>
    </>
  );
}
const EW_CSS = `
.mj-ew{position:fixed;right:16px;top:150px;z-index:90;width:280px;background:#fff;border-radius:18px;border:1px solid ${LINE};box-shadow:0 24px 50px -20px rgba(15,31,61,.5);overflow:hidden;animation:mjEwIn .5s ease both;font-family:'Noto Sans KR',sans-serif}
@keyframes mjEwIn{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}
.mj-ew-head{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;background:${NAVY};color:#fff}
.mj-ew-head b{font-size:15px}
.mj-ew-head button{border:0;background:rgba(255,255,255,.15);color:#fff;width:28px;height:28px;border-radius:50%;cursor:pointer;font-size:13px}
.mj-ew-item{display:grid;gap:4px;padding:14px 16px;border-bottom:1px solid ${LINE};text-decoration:none;color:${NAVY};transition:background .2s}
.mj-ew-item:hover{background:#f4f6fa}
.mj-ew-item .mj-cat{justify-self:start}
.mj-ew-item b{font-size:14.5px;line-height:1.4}
.mj-ew-date{font-size:12.5px;color:#c0443c;font-weight:800}
.mj-ew-more{display:block;padding:12px 16px;font-size:13.5px;font-weight:800;color:#a88a4a;text-align:right;text-decoration:none}
.mj-ew-open{position:fixed;right:0;top:150px;z-index:90;border:0;cursor:pointer;display:flex;align-items:center;gap:6px;padding:12px 14px 12px 18px;border-radius:999px 0 0 999px;background:${GOLD};color:${NAVY};font:800 14px 'Noto Sans KR',sans-serif;box-shadow:0 12px 26px -12px rgba(0,0,0,.45)}
.mj-ew-open i{font-style:normal;background:${NAVY};color:#fff;border-radius:999px;padding:1px 7px;font-size:12px}
@media(min-width:1820px){.mj-ew-open{right:22px;border-radius:999px;padding:11px 16px}.mj-ew{right:22px}}
@media(max-width:560px){.mj-ew{top:auto;bottom:90px;right:16px;width:min(320px,calc(100vw - 32px))}.mj-ew-open{top:auto;bottom:22px;right:auto;left:16px;border-radius:999px;padding:11px 16px}}
`;

// ───── 상담 예약 신청 (파란수학 홈페이지 상담 목록으로 접수 — 관 = 몰입관) ─────
// 이번 방문에서 처음 들어온 곳 (상담 통계용, 개인정보 아님) — ?utm_source=이름 이 있으면 그 이름
function visitSource() {
  try {
    const saved = sessionStorage.getItem('molip-src');
    if (saved) return saved;
    const utm = new URLSearchParams(location.search).get('utm_source');
    let src = '직접 방문';
    if (utm) src = utm.slice(0, 40);
    else if (document.referrer) {
      const h = new URL(document.referrer).hostname.replace(/^www\./, '');
      if (h !== location.hostname) {
        src = /blog\.naver/.test(h) ? '네이버 블로그' : /naver/.test(h) ? '네이버 검색' : /google/.test(h) ? '구글 검색'
          : /kakao/.test(h) ? '카카오' : /daum/.test(h) ? '다음 검색' : /instagram/.test(h) ? '인스타그램'
          : /youtube|youtu\.be/.test(h) ? '유튜브' : /paranmath\.com$/.test(h) ? '파란수학 홈페이지' : h.slice(0, 40);
      }
    }
    sessionStorage.setItem('molip-src', src);
    return src;
  } catch (e) { return ''; }
}

export function MolipConsult({ lc }) {
  const src = useMemo(visitSource, []);
  const [f, setF] = useState({ kind: '입학 상담', parent_name: '', phone: '', grade: '중1', wish_date: '', wish_time: '', message: '', website: '' });
  const [agree, setAgree] = useState(false);
  const [msg, setMsg] = useState(['', '']);
  const [busy, setBusy] = useState(false);
  const set = k => e => setF(p => ({ ...p, [k]: e.target.value }));
  const submit = async e => {
    e.preventDefault();
    const digits = f.phone.replace(/\D/g, '');
    if (!f.parent_name.trim()) return setMsg(['학부모 성함을 입력해 주세요.', 'err']);
    if (!/^01[016789]\d{7,8}$/.test(digits)) return setMsg(['휴대전화 번호를 정확히 입력해 주세요. (예: 010-1234-5678)', 'err']);
    if (!agree) return setMsg(['개인정보 수집·이용에 동의해 주셔야 신청할 수 있습니다.', 'err']);
    const phone = digits.length === 11 ? `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}` : `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
    const reset = () => { setF(p => ({ ...p, parent_name: '', phone: '', wish_date: '', wish_time: '', message: '', website: '' })); setAgree(false); };
    if (f.website) { reset(); return setMsg(['신청이 접수되었습니다. 곧 연락드리겠습니다.', 'ok']); } // 자동 입력 로봇
    setBusy(true); setMsg(['신청을 보내는 중입니다…', '']);
    try {
      const row = {
        kind: f.kind, parent_name: f.parent_name.trim(), phone, grade: f.grade, hall: HALL,
        wish_date: f.wish_date || null, wish_time: f.wish_time || null, message: f.message.trim() || null,
        agreed: true, consent_ver: '2026-09-r3m', page: 'molip.paranmath.com', source: (src || '').slice(0, 60) || null,
      };
      const send = r => fetch(REST + '/consult_requests', {
        method: 'POST',
        headers: { apikey: SB_KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(r),
      });
      let res = await send(row);
      // 서버에 ‘유입 경로’ 칸이 아직 없으면 그 칸만 빼고 다시 보냄
      if (!res.ok && res.status === 400) {
        const e2 = await res.clone().json().catch(() => ({}));
        if (/source/.test(e2.message || '')) { delete row.source; res = await send(row); }
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.code === 'P0001' && err.message ? err.message : '신청을 보내지 못했습니다. 잠시 후 다시 시도하거나 전화로 문의해 주세요.');
      }
      reset(); setMsg(['신청이 접수되었습니다. 확인 후 빠르게 연락드리겠습니다. 감사합니다!', 'ok']);
    } catch (err) { setMsg([err.message, 'err']); }
    finally { setBusy(false); }
  };
  return (
    <section id="consult" style={{ padding: '96px 24px', background: NAVY, scrollMarginTop: 64 }}>
      <div className="mj-consult">
        <div>
          <Head badge={lc.mj_cs_badge} h2={lc.mj_cs_h2} desc={lc.mj_cs_desc} center={false} dark />
          <a href={HOME + '/diagnose.html'} target="_blank" rel="noopener" className="mj-dxlink">5분 온라인 수학 진단 해 보기 →</a>
        </div>
        <form className="mj-form" onSubmit={submit} noValidate>
          <h3>상담 예약 신청</h3>
          <div className="row2">
            <label>상담 유형<select value={f.kind} onChange={set('kind')}>{['입학 상담', '입학테스트 예약', '설명회 신청', '기타 문의'].map(o => <option key={o}>{o}</option>)}</select></label>
            <label>자녀 학년<select value={f.grade} onChange={set('grade')}>{['중1', '중2', '중3'].map(o => <option key={o}>{o}</option>)}</select></label>
          </div>
          <div className="row2">
            <label>학부모 성함<input value={f.parent_name} onChange={set('parent_name')} placeholder="홍길동" maxLength={20} autoComplete="name" /></label>
            <label>연락처<input value={f.phone} onChange={set('phone')} placeholder="010-0000-0000" maxLength={13} inputMode="tel" type="tel" autoComplete="tel" /></label>
          </div>
          <div className="row2">
            <label>희망 날짜 (선택)<input type="date" value={f.wish_date} onChange={set('wish_date')} /></label>
            <label>희망 시간 (선택)<select value={f.wish_time} onChange={set('wish_time')}><option value="">상관없음</option>{['평일 오후 2~5시', '평일 오후 5~8시', '평일 저녁 8시 이후', '토요일'].map(o => <option key={o}>{o}</option>)}</select></label>
          </div>
          <label>문의 내용 (선택)<textarea rows={3} maxLength={500} value={f.message} onChange={set('message')} placeholder="궁금하신 점이나 아이의 현재 상황을 적어 주세요" /></label>
          <div className="mj-hp" aria-hidden="true"><input tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} /></div>
          <label className="agree"><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} /> [필수] 개인정보 수집·이용에 동의합니다</label>
          <details>
            <summary>내용 보기</summary>
            <dl>
              <dt>수집 목적</dt><dd>입학 상담 및 입학테스트·설명회 일정 안내 연락</dd>
              <dt>수집 항목</dt><dd>학부모 성함, 연락처, 자녀 학년, 상담 관, 희망 일시, 문의 내용</dd>
              <dt>보유 기간</dt><dd>상담이 끝나면(등록 확정 또는 상담 종료) 즉시 파기하며, 늦어도 신청일로부터 3개월 안에 파기</dd>
              <dt>동의 거부</dt><dd>동의를 거부하실 수 있으며, 이 경우 온라인 상담 신청이 제한됩니다. 전화 상담은 가능합니다.</dd>
            </dl>
            <a href={HOME + '/privacy.html'} target="_blank" rel="noopener">개인정보처리방침 전문 보기 →</a>
          </details>
          {msg[0] && <p className={'mj-msg ' + msg[1]} role="status">{msg[0]}</p>}
          <button type="submit" disabled={busy}>상담 예약하기</button>
        </form>
      </div>
      <style>{SEC_CSS}</style>
    </section>
  );
}

const NAV_CSS = `
.mj-nav{display:none;align-items:center;gap:2px}
.mj-dd{position:relative}
.mj-dd-top{display:block;font-size:14px;font-weight:600;text-decoration:none;padding:8px 12px;white-space:nowrap}
.mj-cta{color:${GOLD} !important;font-weight:800}
.mj-dd-menu{position:absolute;top:100%;left:50%;transform:translate(-50%,6px);min-width:150px;background:#fff;border-radius:12px;box-shadow:0 14px 34px rgba(15,31,61,.18);padding:8px;display:grid;opacity:0;visibility:hidden;transition:.18s}
.mj-dd:hover .mj-dd-menu,.mj-dd:focus-within .mj-dd-menu{opacity:1;visibility:visible;transform:translate(-50%,0)}
.mj-dd-menu a{padding:9px 12px;border-radius:8px;color:${NAVY};font-size:13.5px;text-decoration:none;white-space:nowrap}
.mj-dd-menu a:hover{background:#f4f6fa}
.mj-burger{display:inline-flex;align-items:center;justify-content:center;width:36px;height:34px;border-radius:8px;border:1.5px solid;background:transparent;font-size:17px;cursor:pointer;flex-shrink:0}
.mj-panel{position:fixed;inset:64px 0 0 0;background:rgba(15,31,61,.35);z-index:99}
.mj-panel-in{background:#fff;padding:14px 20px 22px;display:grid;gap:12px;max-height:calc(100vh - 64px);overflow:auto}
.mj-panel-in>div{display:grid;gap:2px}
.mj-panel-in b{font-size:12px;color:#a88a4a;letter-spacing:.06em;margin:4px 0 2px}
.mj-panel-in a{padding:9px 4px;color:${NAVY};font-size:15px;font-weight:600;text-decoration:none;border-bottom:1px solid #f1f5f9}
.mj-panel-in .mj-panel-cta{background:${NAVY};color:#fff;border-radius:10px;text-align:center;padding:12px;border:0;margin-top:4px}
@media(min-width:900px){.mj-nav{display:flex}.mj-burger,.mj-panel{display:none !important}}
`;

const SEC_CSS = `
.mj-empty{color:#7b879c;font-size:14.5px;text-align:center;padding:28px 0}
.mj-greet{display:grid;grid-template-columns:minmax(220px,340px) 1fr;gap:56px;align-items:center}
.mj-director{margin:0;aspect-ratio:4/5;border-radius:22px;overflow:hidden;position:relative;background:linear-gradient(160deg,#24407a,${NAVY});display:flex;align-items:center;justify-content:center}
.mj-director img{width:100%;height:100%;object-fit:cover}
.mj-director>span{font-family:'Times New Roman',serif;font-style:italic;font-size:140px;color:rgba(198,169,105,.35)}
.mj-director figcaption{position:absolute;left:0;right:0;bottom:0;padding:16px 18px;background:linear-gradient(transparent,rgba(10,22,48,.85));color:#dbe3f1;font-size:13px}
.mj-director figcaption b{color:#fff;font-size:16px;margin-left:4px}
.mj-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}
.mj-gal button{position:relative;border:0;padding:0;border-radius:16px;overflow:hidden;aspect-ratio:4/3;cursor:pointer;background:#dfe5ee}
.mj-gal img{width:100%;height:100%;object-fit:cover;transition:transform .4s}
.mj-gal button:hover img{transform:scale(1.04)}
.mj-gal span{position:absolute;left:0;right:0;bottom:0;padding:10px 12px;background:linear-gradient(transparent,rgba(10,22,48,.8));color:#fff;font-size:13px;text-align:left}
.mj-lightbox{position:fixed;inset:0;z-index:300;background:rgba(5,12,28,.9);display:flex;align-items:center;justify-content:center;padding:24px}
.mj-lightbox>div{max-width:min(1100px,92vw);text-align:center}
.mj-lightbox img{max-width:100%;max-height:80vh;border-radius:12px}
.mj-lightbox p{color:#dbe3f1;margin-top:10px;font-size:14px}
.mj-lightbox button{position:absolute;background:rgba(255,255,255,.12);color:#fff;border:0;border-radius:50%;width:46px;height:46px;font-size:24px;cursor:pointer}
.mj-lightbox .lb-close{top:18px;right:18px;font-size:18px}
.mj-lightbox .lb-prev{left:14px;top:50%}.mj-lightbox .lb-next{right:14px;top:50%}
.mj-table{width:100%;border-collapse:collapse;min-width:640px;background:#fff}
.mj-table th{background:${NAVY};color:#fff;font-size:14px;padding:14px 16px;text-align:left}
.mj-table td{padding:14px 16px;border-top:1px solid ${LINE};font-size:14.5px;color:#3d4a63;word-break:keep-all}
.mj-table td:first-child{font-weight:800;color:${NAVY};white-space:nowrap}
.mj-head-row{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap}
.mj-head-row>div{margin-bottom:24px !important}
.mj-more{color:${NAVY};font-weight:700;font-size:14px;text-decoration:none;border-bottom:2px solid ${GOLD};margin-bottom:28px}
.mj-list{list-style:none;margin:0;padding:0;border-top:2px solid ${NAVY}}
.mj-list li{border-bottom:1px solid ${LINE}}
.mj-list a{display:flex;align-items:center;gap:12px;padding:15px 4px;text-decoration:none;color:${NAVY}}
.mj-list b{flex:1;min-width:0;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mj-list em{font-style:normal;font-size:11px;color:#c0443c;margin-right:6px}
.mj-list time{flex-shrink:0;font-size:12.5px;color:#94a3b8}
.mj-cat{flex-shrink:0;font-size:11.5px;font-weight:800;padding:3px 9px;border-radius:999px;background:#faf6ec;color:#a88a4a}
.mj-cal{background:#fff;border-radius:20px;border:1px solid ${LINE};padding:22px}
.mj-cal-head{display:flex;align-items:center;justify-content:center;gap:18px;margin-bottom:16px}
.mj-cal-head b{font-size:19px;color:${NAVY};min-width:130px;text-align:center}
.mj-cal-head button{width:36px;height:36px;border-radius:50%;border:1px solid ${LINE};background:#fff;font-size:18px;cursor:pointer;color:${NAVY}}
.mj-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.mj-cal-grid .dow{text-align:center;font-size:12.5px;font-weight:700;color:#7b879c;padding:6px 0}
.mj-cal-grid .dow:first-child{color:#c0443c}
.mj-cal-grid .day{min-height:84px;border-radius:10px;background:#f8fafc;padding:6px;display:flex;flex-direction:column;gap:3px;min-width:0}
.mj-cal-grid .day.out{background:transparent}
.mj-cal-grid .day.today{outline:2px solid ${GOLD}}
.mj-cal-grid .n{font-size:12.5px;font-weight:700;color:#3d4a63}
.mj-cal-grid .ev{font-size:11.5px;background:${NAVY};color:#fff;border-radius:6px;padding:2px 6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-decoration:none}
.mj-cal-list{list-style:none;margin:18px 0 0;padding:0;display:grid;gap:6px}
.mj-cal-list a{display:flex;gap:10px;align-items:center;text-decoration:none;color:${NAVY};font-size:14.5px;padding:8px 4px;border-bottom:1px solid #f1f5f9}
.mj-cal-list time{font-weight:800;min-width:44px}
.mj-loc{display:grid;grid-template-columns:1.2fr 1fr;gap:48px;align-items:center}
.mj-loc dl{margin:0;display:grid;gap:14px}
.mj-loc dl div{display:grid;grid-template-columns:96px 1fr;gap:12px;font-size:15px}
.mj-loc dt{font-weight:800;color:${NAVY}}
.mj-loc dd{margin:0;color:#3d4a63;white-space:pre-line;word-break:keep-all}
.mj-map{display:inline-block;margin-top:22px;padding:12px 20px;border-radius:10px;background:${NAVY};color:#fff;font-weight:700;font-size:14px;text-decoration:none}
.mj-loc-visual{aspect-ratio:4/3;border-radius:22px;background:linear-gradient(160deg,#24407a,${NAVY});display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#fff}
.mj-loc-visual span{font-size:52px}.mj-loc-visual b{font-size:18px;font-family:'Noto Serif KR',serif}
.mj-loc-map{overflow:hidden;background:#e8ecf3;box-shadow:0 10px 30px rgba(19,40,75,.18)}
.mj-loc-map iframe{width:100%;height:100%;border:0;display:block}
.mj-map-links{display:flex;gap:8px;flex-wrap:wrap}
.mj-map.alt{background:#fff;color:${NAVY};border:1.5px solid ${NAVY}}
.mj-consult{max-width:1080px;margin:0 auto;display:grid;grid-template-columns:1fr 1.1fr;gap:48px;align-items:start}
.mj-dxlink{display:inline-block;margin-top:-20px;padding:11px 18px;border-radius:999px;border:1px solid rgba(255,255,255,.35);color:#fff;font-weight:700;font-size:14.5px;text-decoration:none}
.mj-dxlink:hover{background:rgba(255,255,255,.1)}
.mj-form{background:#fff;border-radius:22px;padding:28px;display:grid;gap:14px;min-width:0}
.mj-form h3{font-size:20px;font-weight:800;color:${NAVY};margin:0}
.mj-form label{display:grid;gap:6px;font-size:13px;font-weight:700;color:#475569;min-width:0}
.mj-form input,.mj-form select,.mj-form textarea{width:100%;box-sizing:border-box;min-width:0;padding:11px 12px;border:1.5px solid #e2e8f0;border-radius:10px;font-size:15px;font-family:inherit;font-weight:400;color:${NAVY};background:#fff}
.mj-form .row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.mj-form .agree{display:flex;align-items:center;gap:8px;font-weight:600}
.mj-form .agree input{width:auto}
.mj-form details{font-size:13px;color:${INK};background:#f8fafc;border-radius:10px;padding:10px 12px}
.mj-form summary{cursor:pointer;font-weight:700}
.mj-form dl{margin:10px 0;display:grid;gap:4px}.mj-form dt{font-weight:700;color:${NAVY}}.mj-form dd{margin:0 0 6px}
.mj-form details a{color:#1e40af}
.mj-hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.mj-msg{margin:0;font-size:14px;color:${INK}}.mj-msg.err{color:#c0443c}.mj-msg.ok{color:#15803d;font-weight:700}
.mj-form button{padding:15px;border-radius:12px;border:0;background:${GOLD};color:${NAVY};font-weight:800;font-size:16px;cursor:pointer}
.mj-form button:disabled{opacity:.6;cursor:wait}
@media(max-width:820px){
  .mj-greet,.mj-loc,.mj-consult{grid-template-columns:1fr;gap:32px}
  .mj-director{max-width:320px;width:100%;margin:0 auto}
  .mj-cal{padding:14px 10px}.mj-cal-grid .day{min-height:58px;padding:4px}
  .mj-cal-grid .ev{font-size:0;height:6px;padding:0;border-radius:3px}
}
@media(max-width:520px){.mj-form .row2{grid-template-columns:1fr}.mj-form{padding:22px 18px}.mj-loc dl div{grid-template-columns:80px 1fr}}
`;
