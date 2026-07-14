// 👻 면제권 승인 큐 유령 신청 진단
//   - 파란데모(존재하지 않아야 할 학생)의 신청
//   - 장정후 등 실제 학생의 "하지 않은" 신청(중복/재발급 흔적)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';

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

const main = async () => {
  console.log('========= 👻 면제권 승인 큐 유령 신청 진단 =========\n');

  // 1) 실제 학생 목록
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const students = [];
  snap.forEach(d => students.push({ docId: d.id, ...d.data() }));
  const nameSet = new Set(students.map(s => s.name));
  console.log(`실제 학생 수: ${students.length}명`);
  console.log(`파란데모 존재?: ${nameSet.has('파란데모') ? '⚠️ 있음' : '✅ 없음(유령)'}`);

  // 2) 글로벌 신청함
  const g = await getDoc(doc(db, 'storage', 'paran__ticket-requests'));
  const queue = g.exists() ? JSON.parse(g.data().value || '[]') : [];
  console.log(`\n글로벌 신청함 총 ${queue.length}건`);

  const pending = queue.filter(r => r.status === 'pending' || !r.status);
  console.log(`  그중 pending(대기): ${pending.length}건\n`);

  // 3) 유령/문제 신청 분류
  const ghostStudent = pending.filter(r => !nameSet.has(r.studentName));
  console.log('━━━ 🚫 존재하지 않는 학생의 신청 (유령) ━━━');
  if (ghostStudent.length === 0) console.log('  없음');
  else ghostStudent.forEach(r => console.log(`  ${r.studentName} · ${r.rewardName || r.type} · ${r.requestedAt} · id=${r.id}`));

  // 4) 학생별 pending 중복 (같은 마일스톤/보상 여러 건)
  console.log('\n━━━ 🔁 학생별 pending 신청 (중복 탐지) ━━━');
  const byStudent = {};
  pending.forEach(r => { (byStudent[r.studentName] = byStudent[r.studentName] || []).push(r); });
  Object.entries(byStudent).sort((a, b) => b[1].length - a[1].length).forEach(([name, list]) => {
    const isGhost = !nameSet.has(name);
    console.log(`  ${name}${isGhost ? ' 👻유령' : ''}: ${list.length}건`);
    // 같은 rewardName 중복
    const cnt = {};
    list.forEach(r => { const k = r.rewardName || r.type; cnt[k] = (cnt[k] || 0) + 1; });
    Object.entries(cnt).filter(([, c]) => c > 1).forEach(([k, c]) => console.log(`     ⚠️ "${k}" ${c}건 중복`));
    list.forEach(r => console.log(`       - ${r.rewardName || r.type} (floorCost ${r.floorCost}) · ${r.requestedAt} · rewardId=${r.rewardId || '-'} · id=${r.id}`));
  });

  // 5) 장정후 집중 분석 — 실제 보상 상태와 대조
  console.log('\n━━━ 🎯 장정후 신청 vs 실제 보상 상태 ━━━');
  const jjh = students.find(s => s.name === '장정후');
  if (jjh) {
    const rewards = jjh.tower?.rewards || [];
    console.log(`  장정후 보상: ${rewards.map(r => `${r.earnedFromMilestone}층/${r.status}`).join(', ')}`);
    console.log(`  usedMilestones: ${JSON.stringify(jjh.tower?.usedMilestones || [])}`);
    const jjhPending = pending.filter(r => r.studentName === '장정후');
    console.log(`  장정후 pending 신청 ${jjhPending.length}건:`);
    jjhPending.forEach(r => {
      // 신청의 rewardId가 현재 보상 배열에 실존하는지
      const exists = rewards.some(rw => rw.id === r.rewardId);
      const ms = r.reason?.match(/(\d+)층/)?.[1];
      const rewardForMs = rewards.find(rw => rw.earnedFromMilestone === Number(ms));
      console.log(`    - ${r.rewardName} · ${ms}층 · rewardId=${r.rewardId}`);
      console.log(`        rewardId 실존?: ${exists ? '✅' : '❌ (재발급으로 id 불일치 → 유령화)'} · 해당 마일스톤 보상 상태: ${rewardForMs?.status || '없음'}`);
    });
  }
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
