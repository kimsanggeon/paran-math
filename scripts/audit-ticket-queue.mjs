// 🔍 면제권 승인 큐 전수 감사
//   1) 글로벌 신청함 18건 pending의 studentId 정합성 (동명이인/오귀속 확인)
//   2) 각 pending이 채널 A(students) / B(개인문서)에 존재하는지
//   3) 잔액 차감이 실제로 반영됐는지 (신청 수 vs 잔액)
//   4) 월 사용 한도(숙제 2 / 재시험 1) 위반 여부
//   5) 해당 날짜에 실제 수업 세션이 있었는지 (학습 보고서 교차 확인)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';

const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com',
  projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378',
  appId: '1:876432468378:web:0d921baad20f3522293223',
});
const db = getFirestore(app);

const readBlob = async (key) => {
  const d = await getDoc(doc(db, 'storage', key));
  if (!d.exists()) return null;
  const v = d.data()?.value;
  try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; }
};

const main = async () => {
  const globalList = (await readBlob('paran__ticket-requests')) || [];
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const students = [];
  snap.forEach(d => students.push({ docId: d.id, ...d.data() }));
  const byId = new Map(students.map(s => [String(s.id), s]));
  const byName = new Map(students.map(s => [s.name, s]));

  console.log('════════ 🔍 면제권 승인 큐 전수 감사 ════════\n');

  // ── 1) 전체 신청함 상태 분포 ──
  const st = {};
  globalList.forEach(r => { st[r?.status || '(없음)'] = (st[r?.status || '(없음)'] || 0) + 1; });
  console.log('━━━ 글로벌 신청함 상태 분포 ━━━');
  Object.entries(st).forEach(([k, v]) => console.log(`   ${k}: ${v}건`));

  const resolved = globalList.filter(r => r?.status && r.status !== 'pending');
  const lastResolved = resolved.map(r => r.resolvedAt).filter(Boolean).sort().pop();
  console.log(`   가장 최근 처리 시각: ${lastResolved || '(없음)'}`);
  console.log(`   가장 최근 신청 시각: ${globalList.map(r => r?.requestedAt).filter(Boolean).sort().pop()}\n`);

  // ── 2) pending 전수 검증 ──
  const pending = globalList.filter(r => r?.status === 'pending');
  console.log(`━━━ pending ${pending.length}건 정합성 검증 ━━━`);
  const psCache = {};
  for (const r of pending) {
    const s = byId.get(String(r.studentId)) || byName.get(r.studentName);
    const idMatch = s ? String(s.id) === String(r.studentId) : false;
    const inA = s ? (s.tower?.ticketRequests || []).some(x => x.id === r.id) : false;
    if (!psCache[r.studentName]) psCache[r.studentName] = (await readBlob(`paran__tickets__${r.studentName}`)) || {};
    const inB = (psCache[r.studentName].ticketRequests || []).some(x => x.id === r.id);
    console.log(
      `  ${r.studentName.padEnd(4)} ${(r.source === 'milestone' ? '🏰보상' : '🎫면제').padEnd(4)} ${String(r.type).padEnd(9)}` +
      ` ${String(r.requestedAt).slice(0, 19)}` +
      ` | studentId일치=${idMatch ? 'O' : '❌'} 채널A=${inA ? 'O' : '❌'} 채널B=${inB ? 'O' : '❌'}`
    );
  }

  // ── 3) 학생별 잔액·한도 정합성 ──
  console.log('\n━━━ 신청자별 잔액 / 월 한도 정합성 ━━━');
  const names = [...new Set(pending.map(r => r.studentName))];
  for (const n of names) {
    const s = byName.get(n);
    const ps = psCache[n] || {};
    const mine = globalList.filter(r => r.studentName === n);
    const aug = mine.filter(r => (r.requestedAt || '').startsWith('2026-08') && r.source !== 'milestone');
    const hw = aug.filter(r => r.type === 'homework').length;
    const rt = aug.filter(r => r.type === 'retest').length;
    console.log(`\n  ● ${n}`);
    console.log(`     채널A 잔액: ${JSON.stringify(s?.tower?.tickets || {})}   채널B 잔액: ${JSON.stringify(ps.tickets || {})}`);
    console.log(`     채널A 신청 ${(s?.tower?.ticketRequests || []).length}건 · 채널B ${(ps.ticketRequests || []).length}건 · 글로벌 ${mine.length}건`);
    console.log(`     8월 면제권 신청: 숙제 ${hw}건 (한도 2) ${hw > 2 ? '❌ 한도 초과!' : '✅'} · 재시험 ${rt}건 (한도 1) ${rt > 1 ? '❌ 한도 초과!' : '✅'}`);
    // 신청 시각 군집
    const times = mine.filter(r => r.status === 'pending').map(r => r.requestedAt).sort();
    console.log(`     pending 신청 시각: ${times.map(t => t.slice(11, 19)).join(', ')}`);

    // 해당 날짜 수업 세션 존재 여부
    const dates = [...new Set(mine.filter(r => r.status === 'pending').map(r => r.sessionDate))];
    const rep = await readBlob(`paran__report__${n}`);
    const sessions = Array.isArray(rep?.sessions) ? rep.sessions : [];
    dates.forEach(d => {
      const found = sessions.filter(x => x.date === d);
      console.log(`     신청 날짜 ${d}: 실제 수업 세션 ${found.length}건${found.length ? ' → ' + found.map(f => `숙제=${f.homework ?? '-'}`).join(', ') : ' (세션 없음)'}`);
    });
  }

  // ── 4) 전체 학생 채널 간 잔액 불일치 ──
  console.log('\n━━━ 전체 학생 채널 A/B 잔액 불일치 스캔 ━━━');
  let mismatch = 0;
  for (const s of students) {
    const ps = await readBlob(`paran__tickets__${s.name}`);
    if (!ps?.tickets) continue;
    const a = s.tower?.tickets || {};
    const b = ps.tickets;
    const diff = ['homework', 'retest', 'passEase'].filter(k => (Number(a[k]) || 0) !== (Number(b[k]) || 0));
    if (diff.length) {
      mismatch++;
      console.log(`  ⚠️ ${s.name}: A=${JSON.stringify(a)} vs B=${JSON.stringify(b)} (불일치: ${diff.join(',')})`);
    }
  }
  if (!mismatch) console.log('  불일치 없음 ✅');

  console.log('\n════════ 감사 종료 ════════');
  process.exit(0);
};
main().catch(e => { console.error('실패:', e); process.exit(1); });
