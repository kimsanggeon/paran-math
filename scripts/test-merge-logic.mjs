// 🧪 mergeTowerOnSave 시나리오 검증 — 이번에 고친 규칙들의 회귀 테스트
//   실행: node scripts/test-merge-logic.mjs   (모두 PASS면 종료코드 0)
import { mergeTowerOnSave } from '../src/firebase.js';

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
  if (cond) { pass++; console.log(`  ✅ ${name}`); }
  else { fail++; console.log(`  ❌ ${name}${detail ? ' — ' + detail : ''}`); }
};

console.log('═══ 🧪 저장 병합 로직 시나리오 검증 ═══\n');

// ── A. 되돌림(revokedAt)이 옛 사용 기록을 이긴다 ──
{
  const incoming = { id: 1, tower: { usedMilestones: [{ m: 30, floorCost: 30, usedAt: '2026-08-25T11:00:00Z', revokedAt: '2026-08-27T00:00:00Z' }] } };
  const existing = { id: 1, tower: { usedMilestones: [{ m: 30, floorCost: 30, usedAt: '2026-08-25T11:00:00Z' }] } };
  const r = mergeTowerOnSave(incoming, existing);
  const u = r.tower.usedMilestones.find(x => x.m === 30);
  check('A. 원장의 되돌림이 stale 사용 기록에 덮이지 않음', !!u?.revokedAt);
}

// ── B. 되돌림 후 정당한 재사용(더 최신)이 이긴다 ──
{
  const incoming = { id: 1, tower: { usedMilestones: [{ m: 30, floorCost: 30, usedAt: '2026-08-28T10:00:00Z' }] } };
  const existing = { id: 1, tower: { usedMilestones: [{ m: 30, floorCost: 30, usedAt: '2026-08-25T11:00:00Z', revokedAt: '2026-08-27T00:00:00Z' }] } };
  const r = mergeTowerOnSave(incoming, existing);
  const u = r.tower.usedMilestones.find(x => x.m === 30);
  check('B. 되돌림 이후의 재사용이 기록됨 (revokedAt 없어짐)', !!u && !u.revokedAt && u.usedAt === '2026-08-28T10:00:00Z');
}

// ── C. 복원(restoredAt)된 보상이 used로 격하되지 않는다 ──
{
  const incoming = { id: 1, tower: { rewards: [{ id: 'r1', earnedFromMilestone: 30, floorCost: 30, status: 'available', usedAt: null, restoredAt: '2026-08-27T00:00:00Z' }] } };
  const existing = { id: 1, tower: { rewards: [{ id: 'r1', earnedFromMilestone: 30, floorCost: 30, status: 'used', usedAt: '2026-08-25T11:00:00Z' }] } };
  const r = mergeTowerOnSave(incoming, existing);
  const rw = r.tower.rewards.find(x => x.id === 'r1');
  check('C. 원장이 복원한 보상이 used로 되돌아가지 않음', rw?.status === 'available');
}

// ── D. 기존에만 있는 신청도 union으로 보존된다 ──
{
  const incoming = { id: 1, tower: { ticketRequests: [{ id: 'TR-a', status: 'pending' }] } };
  const existing = { id: 1, tower: { ticketRequests: [{ id: 'TR-a', status: 'pending' }, { id: 'TR-b', status: 'pending' }] } };
  const r = mergeTowerOnSave(incoming, existing);
  check('D. 낡은 목록 저장이 방금 올린 신청(TR-b)을 지우지 못함', r.tower.ticketRequests.some(x => x.id === 'TR-b'));
}

// ── E. 처리 완료(cancelled/approved)가 pending으로 격하되지 않는다 ──
{
  const incoming = { id: 1, tower: { ticketRequests: [{ id: 'TR-a', status: 'pending' }] } };
  const existing = { id: 1, tower: { ticketRequests: [{ id: 'TR-a', status: 'cancelled', resolvedAt: '2026-08-27T00:00:00Z' }] } };
  const r = mergeTowerOnSave(incoming, existing);
  check('E. 취소된 신청이 stale 저장으로 부활하지 않음', r.tower.ticketRequests.find(x => x.id === 'TR-a')?.status === 'cancelled');
}

// ── F. 근거 없는 잔액 하향은 차단된다 ──
{
  const incoming = { id: 1, tower: { tickets: { homework: 0, retest: 0 }, ticketRequests: [], rewardHistory: [] } };
  const existing = { id: 1, tower: { tickets: { homework: 2, retest: 1 }, ticketRequests: [], rewardHistory: [] } };
  const r = mergeTowerOnSave(incoming, existing);
  check('F. 신청 근거 없이 잔액이 0으로 깎이지 않음', r.tower.tickets.homework === 2 && r.tower.tickets.retest === 1);
}

// ── G. 정당한 사용(신청 추가 + 잔액 감소)은 반영된다 ──
{
  const incoming = { id: 1, tower: { tickets: { homework: 1, retest: 1 }, ticketRequests: [{ id: 'TR-a', status: 'pending' }], rewardHistory: [] } };
  const existing = { id: 1, tower: { tickets: { homework: 2, retest: 1 }, ticketRequests: [], rewardHistory: [] } };
  const r = mergeTowerOnSave(incoming, existing);
  check('G. 신청과 함께 온 잔액 차감은 그대로 반영됨', r.tower.tickets.homework === 1);
}

console.log(`\n결과: ${pass} PASS · ${fail} FAIL`);
process.exit(fail ? 1 : 0);
