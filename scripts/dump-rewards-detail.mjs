import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const NAME = process.argv[2];
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' }, 'rw');
const db = getFirestore(app);
const kst = (iso) => iso ? new Date(iso).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '-';
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
let st; snap.forEach(d => { if (d.data().name === NAME) st = d.data(); });
const blob = JSON.parse((await getDoc(doc(db, 'storage', 'paran__students'))).data().value).find(s => s.name === NAME);
for (const [label, t] of [['A 학생문서', st.tower || {}], ['D 명부블롭', blob?.tower || {}]]) {
  console.log(`\n══ ${label} ══ 현재 ${t.currentFloor} · 최고 ${t.highestFloor} · lastUpdated ${kst(t.lastUpdated)}`);
  console.log('claimed:', JSON.stringify(t.claimedMilestones), '· 선택대기(picks):', JSON.stringify(t.pendingMilestonePicks));
  (t.rewards || []).forEach(r => console.log(`  ${String(r.earnedFromMilestone).padStart(3)}층 ${String(r.typeName).padEnd(12)} ${String(r.status).padEnd(9)} id=${r.id} · 획득 ${kst(r.earnedAt)} · 사용 ${kst(r.usedAt)} · 복원 ${kst(r.restoredAt)}`));
  console.log('ledger:', (t.usedMilestones || []).map(u => `${u.m}층(${u.typeName}) used ${kst(u.usedAt)}${u.revokedAt ? ' revoked ' + kst(u.revokedAt) : ''}`).join(' | '));
}
const C = JSON.parse((await getDoc(doc(db, 'storage', 'paran__ticket-requests'))).data().value).filter(r => r.studentName === NAME && (r.requestedAt || '') >= '2026-09-18');
console.log('\n══ 오늘 신청 (글로벌) ══'); C.forEach(r => console.log(`  ${r.id} rewardId=${r.rewardId} ${r.rewardName} floorCost=${r.floorCost} ${r.status} 신청 ${kst(r.requestedAt)} 처리 ${kst(r.resolvedAt)} note=${r.resolvedNote || ''}`));
process.exit(0);
