// 🔧 장정후 CT면제권 데이터 정정
//   증상: 보상 배열 유실(7/13 15:47 stale 저장) → 자동복구가 전부 available 재발급
//        → used 기록 소실 → rewardSpent 0 → 층수 74로 부활
//   정정: ① 재발급된 CT면제권을 used로 복원 (7/13 15:44 사용 신청과 매칭)
//        ② 층수 재계산·저장 (75.2 - 60 = 15층, highestFloor 75)
//        ③ 글로벌 신청함의 stale 중복(7/10) 제거, 7/13 건만 pending 유지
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
const NAME = '장정후';
const DRY = process.argv.includes('--dry');
// 재발급으로 id가 계속 바뀌므로 60층 CT면제권을 동적으로 탐색
const CT_MILESTONE = 60;
const KEEP_QUEUE_ID = 'MR-1783957499152-9bfht';   // 7/13 사용 신청 (유지)
const DROP_QUEUE_ID = 'MR-1783685656847-3shtu';   // 7/10 stale 중복 (제거)
const USED_AT = '2026-07-13T15:44:58.972Z';

const loadReport = async (name) => {
  const r = await getDoc(doc(db, 'storage', 'paran__report__' + name));
  if (r.exists()) { const v = r.data().value; if (v) return typeof v === 'string' ? JSON.parse(v) : v; }
  return null;
};

// calculateTowerFloor 포팅 (현행)
function calculateTowerFloor(reportData, student = {}) {
  const bd = { test: 0, checking: 0, exam: 0, homework: 0, attitude: 0, studyTime: 0, combo: 0, defense: 0, manualPoints: 0, participation: 0, grit: 0, rewardSpent: 0, mysteryBonus: 0, baselineAdjustment: 0 };
  const usedRewards = (student.tower?.rewards || []).filter(r => r.status === 'used');
  bd.rewardSpent = -usedRewards.reduce((sum, r) => sum + (Number(r.floorCost) || 0), 0);
  bd.mysteryBonus = Number(student.tower?.mysteryBonus) || 0;
  bd.baselineAdjustment = Number(student.tower?.baselineAdjustment) || 0;
  const passThreshold = reportData?.passThreshold ?? 5;
  const TOWER_START = '2026-04-01';
  const sessions = [...(reportData?.sessions || [])].filter(s => (s.date || '') >= TOWER_START).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  let cc = 0, chwm = 0;
  const unitBest = {}, scopeCnt = {};
  const appr = (student.tower?.ticketRequests || []).filter(r => r.status === 'approved');
  const hwEx = new Set(appr.filter(r => r.type === 'homework').map(r => r.sessionDate));
  const rtEx = new Set(appr.filter(r => r.type === 'retest').map(r => r.sessionDate));
  sessions.forEach(session => {
    const tests = [...(session.testType ? [{ testType: session.testType, testAnswers: session.testAnswers, difficulty: session.difficulty, checkingLevel: session.checkingLevel, testScore: session.testScore, testTotal: session.testTotal, testRank: session.testRank, testScope: session.testScope }] : []), ...(session.tests || [])];
    tests.forEach(test => {
      if (!test.testType || test.testType === '기타') return;
      const answers = test.testAnswers || []; const wrong = answers.filter(a => a === false).length; const correct = answers.filter(a => a === true).length; const total = answers.filter(a => a !== null && a !== undefined).length; const passed = total > 0 ? wrong <= passThreshold : false;
      if (test.testType === '체킹누적테스트' && passed) { const lv = test.checkingLevel || ''; if (lv === 'C') bd.checking += 1; else if (lv === 'B') bd.checking += 0.5; else bd.checking += 0.2; }
      else if (test.testType === '정기고사') { const rank = parseInt(test.testRank) || 999; if (rank <= 10) bd.exam += 10; else if (rank <= 20) bd.exam += 7; else if (rank <= 30) bd.exam += 5; else if (rank <= 50) bd.exam += 3; }
      else if (test.testType === '성취도평가') { const sc = parseFloat(test.testScore) || 0; const tt = parseFloat(test.testTotal) || 100; if ((sc / tt) * 100 >= 70) bd.exam += 2; }
      else if (total > 0) { if (passed) { if (test.difficulty === 'highest' || test.difficulty === 'high') bd.test += 2; else if (test.testType === '주간테스트') bd.test += 1; else bd.test += 0.5; } else { const ex = rtEx.has(session.date) || session.testExempt === true; if (!ex) { if (test.testType === '주간테스트') bd.defense -= 1.0; else if (test.testType === '일일테스트') bd.defense -= 0.7; } } }
      answers.forEach(a => { if (a === true) { cc++; if (cc >= 5) { bd.combo += 0.5; cc = 0; } } else if (a === false) cc = 0; });
      const isMid = test.difficulty === 'medium' || test.difficulty === 'medium-low'; const isReg = test.testType !== '체킹누적테스트' && test.testType !== '정기고사' && test.testType !== '성취도평가';
      if (total > 0 && isMid && isReg) bd.participation += 0.1;
      const scope = test.testScope || ''; if (scope && total > 0 && isMid && isReg) { const pct = Math.round((correct / total) * 100); const pb = unitBest[scope] || 0; if (pb > 0 && pct >= pb + 10) bd.grit += 0.5; unitBest[scope] = Math.max(pb, pct); scopeCnt[scope] = (scopeCnt[scope] || 0) + 1; }
    });
    const att = [session.understanding, session.participation, session.concentration, session.attitude, session.persistence].filter(v => v && v > 0);
    if (att.length >= 3) { const avg = att.reduce((s, v) => s + v, 0) / att.length; if (avg >= 4) bd.attitude += 5; else if (avg >= 3.5) bd.attitude += 2.5; else if (avg >= 3) {} else if (avg > 2.5) bd.defense -= 1; else bd.defense -= 2.5; }
    const sm = parseInt(session.studyTime) || 0; if (sm >= 60) bd.studyTime += 0.5; else if (sm >= 30) bd.studyTime += 0.3;
  });
  Object.values(scopeCnt).forEach(c => { if (c >= 5) bd.grit += 1.5; else if (c >= 3) bd.grit += 1.0; });
  const hw = student.homework || [];
  hw.forEach(h => { if (h.completed) { bd.homework += 0.3; chwm = 0; } else if (h.dueDate && hwEx.has(h.dueDate)) { chwm = 0; } else { bd.defense -= 0.5; chwm++; if (chwm >= 2) bd.defense -= 1.0; } });
  const rhw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7 * 86400000));
  if (rhw.length >= 2 && rhw.every(h => h.completed)) bd.homework += 1;
  bd.manualPoints = student.tower?.manualPoints || 0;
  if (student.tower?.defenseOverride !== undefined && student.tower?.defenseOverride !== null) bd.defense = Number(student.tower.defenseOverride) || 0;
  else if (student.tower?.manualDefense !== undefined && student.tower?.manualDefense !== null) bd.defense += Number(student.tower.manualDefense) || 0;
  const sum = bd.test + bd.checking + bd.exam + bd.homework + bd.attitude + bd.studyTime + bd.combo + bd.defense + bd.manualPoints + bd.participation + bd.grit + bd.rewardSpent + bd.mysteryBonus + bd.baselineAdjustment;
  const floor = Math.max(0, Math.round(sum * 2) / 2);
  return { floor, bd, sum };
}

const main = async () => {
  console.log(`========= 🔧 ${NAME} CT면제권 정정 ${DRY ? '(DRY RUN)' : '(적용)'} =========\n`);
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  let st = null;
  snap.forEach(d => { if (d.data().name === NAME) st = { docId: d.id, ...d.data() }; });
  if (!st) { console.log('❌ 학생 없음'); process.exit(1); }
  const t = st.tower || {};

  // ① CT 보상 used 복원 (60층 마일스톤 보상을 동적 탐색)
  const ctTarget = (t.rewards || []).find(r => r.earnedFromMilestone === CT_MILESTONE);
  if (!ctTarget) { console.log(`❌ ${CT_MILESTONE}층 CT 보상 없음 — 중단`); process.exit(1); }
  if (ctTarget.status === 'used') { console.log('ℹ️ 이미 used 상태 — 층수만 재계산'); }
  const rewards = (t.rewards || []).map(r => r.id === ctTarget.id
    ? { ...r, status: 'used', usedAt: USED_AT, usedSessionDate: USED_AT.slice(0, 10) }
    : r);
  const ct = rewards.find(r => r.id === ctTarget.id);
  console.log(`① CT면제권 used 복원: ${ct.typeName} (-${ct.floorCost}층) usedAt=${USED_AT}`);

  // ② 층수 재계산
  const report = await loadReport(NAME);
  const stFixed = { ...st, tower: { ...t, rewards } };
  const result = calculateTowerFloor(report, stFixed);
  const preUseFloor = Math.max(0, Math.round((result.sum + 60) * 2) / 2); // 사용 전 층수(참고)
  const newHighest = Math.max(preUseFloor, Number(t.highestFloor) || 0);
  console.log(`② 층수: currentFloor ${t.currentFloor} → ${result.floor} (raw ${result.sum.toFixed(1)}) · highestFloor ${t.highestFloor} → ${newHighest}`);
  console.log(`   bd:`, Object.entries(result.bd).filter(([, v]) => Math.abs(v) > 0.001).map(([k, v]) => `${k}=${Math.round(v * 10) / 10}`).join(', '));

  // ③ 글로벌 신청함 — 중복 제거 + 원장님 승인 반영 (승인이 유실됐으므로 approved로 확정)
  const gDoc = await getDoc(doc(db, 'storage', 'paran__ticket-requests'));
  let queue = gDoc.exists() ? JSON.parse(gDoc.data().value || '[]') : [];
  const before = queue.length;
  queue = queue.filter(q => q.id !== DROP_QUEUE_ID);
  queue = queue.map(q => q.id === KEEP_QUEUE_ID && q.status === 'pending'
    ? { ...q, status: 'approved', resolvedAt: new Date().toISOString(), resolvedNote: '원장 승인 (데이터 정정으로 확정)' }
    : q);
  const kept = queue.find(q => q.id === KEEP_QUEUE_ID);
  console.log(`③ 신청함: ${before}건 → ${queue.length}건 (유지: ${kept ? KEEP_QUEUE_ID + ' [' + kept.status + ']' : '⚠️ 대상 없음!'})`);

  if (DRY) { console.log('\n(DRY RUN — 변경 저장 안 함)'); process.exit(0); }

  // 저장 (🆕 내구 사용 원장 usedMilestones 포함 — 재유실돼도 새 코드가 used로 자동 복구)
  const ledger = [...(t.usedMilestones || []).filter(u => u.m !== CT_MILESTONE),
    { m: CT_MILESTONE, floorCost: 60, usedAt: USED_AT, typeName: 'CT 면제권' }];
  const newTower = {
    ...t,
    rewards,
    usedMilestones: ledger,
    currentFloor: result.floor,
    highestFloor: newHighest,
    breakdown: result.bd,
    lastUpdated: new Date().toISOString(),
  };
  Object.keys(newTower).forEach(k => { if (newTower[k] === undefined) delete newTower[k]; });
  const { docId, ...data } = st;
  await setDoc(doc(db, 'academies', 'default', 'students', docId), { ...data, tower: newTower, updatedAt: new Date().toISOString() });
  await setDoc(doc(db, 'storage', 'paran__ticket-requests'), { key: 'paran:ticket-requests', value: JSON.stringify(queue), updatedAt: new Date().toISOString() });
  console.log('\n✨ 적용 완료');
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
