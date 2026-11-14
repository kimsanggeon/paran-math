// ─────────────────────────────────────────────────────────────
// 🏝️ 몰입관 생존 섬 — 학습 생존 게임으로 가는 카드 (학생·학부모 화면)
//   게임(https://paran-island.vercel.app)은 별도 사이트이며, 수업체크 기록을 읽기만 한다.
//   이 카드는 링크만 제공한다. 이름을 같이 넘겨서 게임 쪽 로그인 창에 미리 채운다.
// ─────────────────────────────────────────────────────────────
import React from 'react';

export const ISLAND_URL = 'https://paran-island.vercel.app';

const C = { navy: '#13284b', gold: '#c6a969', line: '#d9dfea', mute: '#6b7590' };

export function islandLink(student, kind = 'student') {
  const p = new URLSearchParams();
  if (student?.name) p.set('name', student.name);
  p.set('kind', kind);
  return `${ISLAND_URL}/?${p.toString()}`;
}

export default function IslandGameCard({ student, kind = 'student' }) {
  const isParent = kind === 'parent';
  return (
    <a href={islandLink(student, kind)} target="_blank" rel="noopener noreferrer"
      style={{
        display: 'flex', alignItems: 'center', gap: 14, borderRadius: 14, padding: '12px 14px', textDecoration: 'none', color: '#fff',
        background: 'linear-gradient(120deg, #182058 0%, #3d3580 55%, #6a4a86 100%)', border: '1px solid rgba(255,255,255,.18)',
        boxShadow: '0 6px 18px rgba(24,32,88,.25)',
      }}
      title="몰입관 생존 섬 열기 (새 창)">
      <span style={{ fontSize: 34, lineHeight: 1, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,.4))' }} aria-hidden="true">🏝️</span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <b style={{ display: 'block', fontSize: 15.5, letterSpacing: .2 }}>몰입관 생존 섬 <span style={{ color: C.gold }}>· 학습 생존 게임</span></b>
        <span style={{ display: 'block', fontSize: 12.5, color: 'rgba(255,255,255,.82)', marginTop: 2, lineHeight: 1.5 }}>
          {isParent
            ? '수업 체크 기록이 자녀의 섬 자원과 세계 가판대, 진로 카드가 됩니다. 학부모 계정으로도 진행을 볼 수 있어요.'
            : '오늘 수업 체크가 식량과 코인이 돼요. 섬에서 살아남고, 세계 지도에서 가게를 키우고, 진로 카드를 모아 보세요.'}
        </span>
      </span>
      <span style={{ fontSize: 12.5, fontWeight: 700, background: C.gold, color: '#3a2200', padding: '7px 12px', borderRadius: 999, whiteSpace: 'nowrap' }}>
        {isParent ? '섬 보기 →' : '섬으로 가기 →'}
      </span>
    </a>
  );
}

// 📖 안내문 링크 (카드 아래 한 줄)
export function IslandGuideLink({ kind = 'student' }) {
  return (
    <a href={`${ISLAND_URL}/guide.html#${kind}`} target="_blank" rel="noopener noreferrer"
      style={{ display: 'block', textAlign: 'right', fontSize: 12.5, color: '#4b5a85', textDecoration: 'none', marginTop: -6 }}>
      📖 생존 섬 안내문 보기 ({kind === 'parent' ? '학부모용' : '학생용'}) →
    </a>
  );
}
