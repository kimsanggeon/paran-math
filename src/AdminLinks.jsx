// ─────────────────────────────────────────────────────────────
// 🔗 원장·최고관리자 화면의 연동 도구 링크 (수업체크 앱, 생존 섬 관리자 보기)
//   두 앱 모두 별도 사이트이며 몰입관 웹앱과 같은 계정으로 로그인한다.
// ─────────────────────────────────────────────────────────────
import React from 'react';
import { PUBLIC_HOLIDAYS, CLOSURES_KEY, setClosures, noClassInfo } from './holidays';

// 🎌 공휴일·휴원일 관리 — 법정 공휴일은 자동, 학원 자체 휴원일·보강일(공휴일에 수업)은 원장이 추가
function ClosuresEditor() {
  const [list, setList] = React.useState(null);
  const [date, setDate] = React.useState('');
  const [name, setName] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { (async () => {
    try { const r = await window.storage?.get(CLOSURES_KEY, true); const v = r?.value ? JSON.parse(r.value) : []; setList(v); setClosures(v); } catch (e) { setList([]); }
  })(); }, []);
  const save = async (next) => {
    setBusy(true);
    try { await window.storage.set(CLOSURES_KEY, JSON.stringify(next), true); setList(next); setClosures(next); }
    catch (e) { alert('저장하지 못했습니다: ' + (e?.message || e)); }
    setBusy(false);
  };
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  const upcoming = Object.entries(PUBLIC_HOLIDAYS).filter(([d]) => d >= today).slice(0, 8);
  const mine = (list || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="rounded-xl border bg-white p-3" style={{ borderColor: '#d9dfea', gridColumn: '1 / -1' }}>
      <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
        <b className="text-sm" style={{ color: '#13284b' }}>🎌 공휴일 · 일요일 · 휴원일 (수업 없는 날)</b>
        <span className="text-xs" style={{ color: '#6b7590' }}>공휴일과 일요일은 자동 휴원입니다. 이 날은 숙제 벌점·나무 시듦이 없고, 수업체크는 '휴일'로 표시됩니다. 예외는 아래에서 추가하세요 (수업체크 앱에서도 지정할 수 있습니다)</span>
      </div>
      <div className="text-xs mb-2" style={{ color: '#3d4a63' }}>
        <b>다가오는 공휴일</b>{' '}
        {upcoming.map(([d, n]) => {
          const off = !noClassInfo(d);
          return <span key={d} className="inline-block mr-2" style={{ textDecoration: off ? 'line-through' : 'none', color: off ? '#94a3b8' : undefined }}>{d.slice(5).replace('-', '/')} {n}{off ? ' (수업함)' : ''}</span>;
        })}
      </div>
      {mine.length > 0 && (
        <ul className="text-xs mb-2 space-y-1">
          {mine.map(c => (
            <li key={c.date} className="flex items-center gap-2">
              <span className="px-1.5 py-0.5 rounded" style={{ background: c.open ? '#ecf8f1' : '#fdecec', color: c.open ? '#2b8765' : '#c0443c' }}>{c.open ? '수업함' : '휴원'}</span>
              <span>{c.date} {c.name}</span>
              <button type="button" disabled={busy} className="ml-auto text-red-500" onClick={() => save(mine.filter(x => x.date !== c.date))}>삭제</button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <input type="date" value={date} onChange={e => setDate(e.target.value)} className="p-1.5 border rounded" />
        <input value={name} onChange={e => setName(e.target.value)} placeholder={open ? '예: 일요일 보강, 개천절 보강' : '예: 학원 자체 휴원, 시험 기간 휴강'} className="p-1.5 border rounded flex-1 min-w-40" />
        <label className="flex items-center gap-1"><input type="checkbox" checked={open} onChange={e => setOpen(e.target.checked)} /> 공휴일·일요일이지만 수업함</label>
        <button type="button" disabled={busy || !date} className="px-3 py-1.5 rounded font-bold text-white" style={{ background: '#13284b' }}
          onClick={() => { save([...mine.filter(x => x.date !== date), { date, name: name.trim() || (open ? '보강 수업' : '학원 휴원'), ...(open ? { open: true } : {}) }]); setDate(''); setName(''); setOpen(false); }}>추가</button>
      </div>
    </div>
  );
}

const CHECK_URL = 'https://paran-check.vercel.app';
const ISLAND_ADMIN_URL = 'https://paran-island.vercel.app/admin.html';
const ISLAND_GUIDE_URL = 'https://paran-island.vercel.app/guide.html#teacher';

const Tile = ({ href, icon, title, desc, accent }) => (
  <a href={href} target="_blank" rel="noopener noreferrer"
    className="flex items-center gap-3 rounded-xl border bg-white p-3 hover:shadow-md transition-shadow"
    style={{ borderColor: '#d9dfea', borderLeft: `4px solid ${accent}`, textDecoration: 'none', color: '#13284b', minWidth: 0 }}>
    <span style={{ fontSize: 28, lineHeight: 1 }} aria-hidden="true">{icon}</span>
    <span className="min-w-0">
      <b className="block text-sm">{title}</b>
      <span className="block text-xs" style={{ color: '#6b7590' }}>{desc}</span>
    </span>
    <span className="ml-auto text-xs font-bold whitespace-nowrap" style={{ color: accent }}>열기 →</span>
  </a>
);

export default function AdminLinks({ compact = false }) {
  return (
    <div className={compact ? 'grid gap-2 sm:grid-cols-2' : 'grid gap-3 md:grid-cols-2'}>
      <Tile href={CHECK_URL} icon="🧾" title="수업체크 웹앱" accent="#c6a969"
        desc="선생님 태블릿용 수업 체크. 같은 선생님·원장 계정으로 로그인합니다." />
      <Tile href={ISLAND_ADMIN_URL} icon="🏝️" title="생존 섬 관리자 보기" accent="#3d3580"
        desc="학생별 게임 진행(섬·세계 가판대·진로 카드)을 한눈에 보고, 학생 화면 그대로 열어 봅니다." />
      <Tile href={ISLAND_GUIDE_URL} icon="📖" title="생존 섬 안내문" accent="#2b8765"
        desc="학생·학부모·선생님용 설명과 수업 체크 변환 규칙표. 인쇄해서 나눠 줄 수 있습니다." />
      <ClosuresEditor />
    </div>
  );
}
