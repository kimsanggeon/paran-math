// 🧹 면제권 승인 큐 유령/중복/데모 신청 일괄 정리
//   규칙(마일스톤 신청): 그 보상이 현재 'used'거나 usedMilestones에 기록된 경우에만 유효.
//     - 보상이 available로 되돌아갔거나(유실) 재발급으로 사라진 신청 → 삭제(유령)
//     - 같은 학생+같은 층 pending 중복 → 최신 1건만 유지
//     - 데모 계정(파란데모/데모반/9990001) 신청 → 삭제
//   숙제/재시험(비마일스톤) 신청은 건드리지 않음.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com',
  projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378',
  appId: '1:876432468378:web:0d921baad20f3522293223',
};
const app = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(app);
const DRY = process.argv.includes('--dry');

const isDemo = (st, name) => (name === '파란데모') || (!!st && (String(st.id) === '9990001' || st.className === '데모반'));

const main = async () => {
  console.log(`========= 🧹 유령/중복/데모 신청 정리 ${DRY ? '(DRY RUN)' : '(적용)'} =========\n`);
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const byName = new Map();
  snap.forEach(d => byName.set(d.data().name, { docId: d.id, ...d.data() }));

  const g = await getDoc(doc(db, 'storage', 'paran__ticket-requests'));
  const queue = g.exists() ? JSON.parse(g.data().value || '[]') : [];
  console.log(`원본 큐: ${queue.length}건 (pending ${queue.filter(r => r.status === 'pending').length}건)\n`);

  const milestoneValid = (r, st) => {
    if (!st || !st.tower) return false;
    const rewards = st.tower.rewards || [];
    const byId = rewards.find(rw => rw.id === r.rewardId);
    if (byId) return byId.status === 'used';
    const ms = Number((r.reason || '').match(/(\d+)\s*층/)?.[1]);
    if (ms) {
      const sameMs = rewards.find(rw => rw.earnedFromMilestone === ms);
      if (sameMs) return sameMs.status === 'used';
      if ((st.tower.usedMilestones || []).some(u => u.m === ms)) return true;
    }
    return false;
  };

  const removed = [];
  const seen = new Set();
  const cleaned = queue.filter(r => {
    // 비마일스톤(숙제/재시험)·이미 처리된(resolved) 건은 그대로 유지
    if (r.source !== 'milestone') return true;
    if (r.status !== 'pending') return true;
    const st = byName.get(r.studentName);
    if (isDemo(st, r.studentName)) { removed.push([r, '데모 계정']); return false; }
    if (!milestoneValid(r, st)) { removed.push([r, '유령(보상 미사용/소실)']); return false; }
    const ms = Number((r.reason || '').match(/(\d+)\s*층/)?.[1]);
    const key = `${r.studentId || st?.id}:${ms || r.rewardId}`;
    if (seen.has(key)) { removed.push([r, '중복']); return false; }
    seen.add(key);
    return true;
  });

  console.log(`삭제 대상 ${removed.length}건:`);
  const byReason = {};
  removed.forEach(([r, why]) => { (byReason[why] = byReason[why] || []).push(r); });
  Object.entries(byReason).forEach(([why, list]) => {
    console.log(`  [${why}] ${list.length}건`);
    list.forEach(r => console.log(`     - ${r.studentName} · ${r.rewardName || r.type} · ${r.requestedAt}`));
  });
  console.log(`\n정리 후 큐: ${cleaned.length}건 (pending ${cleaned.filter(r => r.status === 'pending').length}건)`);

  if (DRY) { console.log('\n(DRY RUN — 저장 안 함)'); process.exit(0); }
  if (removed.length === 0) { console.log('\n변경 없음'); process.exit(0); }
  await setDoc(doc(db, 'storage', 'paran__ticket-requests'), { key: 'paran:ticket-requests', value: JSON.stringify(cleaned), updatedAt: new Date().toISOString() });
  console.log('\n✨ 적용 완료');
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
