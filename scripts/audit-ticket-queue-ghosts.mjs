// 🔎 글로벌 신청함(C)의 'pending'이 실제로는 끝난 건인지 전수 대조 — 기본 드라이런, --apply 시 C를 실제 상태로 맞춤
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';
const APPLY = process.argv.includes('--apply');
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' }, 'qa');
const db = getFirestore(app);
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const byName = new Map(); snap.forEach(d => byName.set(d.data().name, d.data()));
const cRef = doc(db, 'storage', 'paran__ticket-requests');
const cDoc = (await getDoc(cRef)).data();
const C = JSON.parse(cDoc.value);
const pend = C.filter(r => r.status === 'pending');
console.log(`글로벌 신청함 ${C.length}건 · pending ${pend.length}건 (updatedAt ${cDoc.updatedAt})\n`);
const fixes = [];
for (const r of pend) {
  const st = byName.get(r.studentName); const t = st?.tower || {};
  const a = (t.ticketRequests || []).find(x => x.id === r.id);
  let verdict = null, why = '';
  if (a && a.status !== 'pending') { verdict = a.status; why = `학생 문서에 ${a.status} (${a.resolvedAt || ''})`; }
  else if (r.source === 'milestone') {
    const ms = Number((r.reason || '').match(/(\d+)\s*층/)?.[1]);
    const rw = (t.rewards || []).find(x => x.id === r.rewardId) || (t.rewards || []).filter(x => x.earnedFromMilestone === ms).sort((x, y) => String(y.restoredAt || '').localeCompare(String(x.restoredAt || '')))[0];
    const led = (t.usedMilestones || []).find(u => u.m === ms);
    if (rw && rw.status !== 'used' && rw.restoredAt && rw.restoredAt > (r.requestedAt || '')) { verdict = 'denied'; why = `보상 ${ms}층이 신청 후 복원됨(${rw.restoredAt})`; }
    else if (led && led.revokedAt && led.revokedAt > (r.requestedAt || '')) { verdict = 'denied'; why = `사용 원장 ${ms}층 되돌림(${led.revokedAt})`; }
    else if (!rw && !led) { verdict = 'denied'; why = '보상·원장 기록 모두 없음(유령)'; }
  }
  console.log(`${verdict ? '⚠️' : '  '} ${r.studentName} ${r.id} ${r.type} ${r.sessionDate || ''} — ${verdict ? '→ ' + verdict + ' · ' + why : '진짜 대기 중'}`);
  if (verdict) fixes.push({ id: r.id, status: verdict, resolvedAt: a?.resolvedAt || new Date().toISOString(), resolvedNote: a?.resolvedNote || `자동 정리: ${why}` });
}
console.log(`\n정리 대상 ${fixes.length}건`);
if (!APPLY) { console.log('드라이런 — 적용은 --apply'); process.exit(0); }
const fm = new Map(fixes.map(f => [f.id, f]));
const next = C.map(r => fm.has(r.id) ? { ...r, ...fm.get(r.id) } : r);
await setDoc(cRef, { ...cDoc, value: JSON.stringify(next), updatedAt: new Date().toISOString() });
console.log('✅ 글로벌 신청함 갱신 완료');
process.exit(0);
