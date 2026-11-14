// 🔧 몰입의 탑 층수 동기화 + usedMilestones 원장 백필
//   ① 저장 currentFloor를 실시간 재계산값으로 갱신 (학생 로그인 시 어차피 갱신될 값을 미리 정합화)
//      - highestFloor는 max(기존, 새 floor)로 유지 (최고 기록은 내리지 않음)
//   ② used 보상이 있는데 usedMilestones 원장이 비어있으면 백필 (향후 유실 대비 안전장치)
//   audit-tower-floors.mjs의 calculateTowerFloor를 그대로 재사용.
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

// 🏖️ 방학 기간 — 이 기간 마감 숙제는 미완료여도 벌칙 없음 (앱과 동일)
const VACATION_PERIODS = [{ start: '2026-07-29', end: '2026-08-01' }];
const isVacationDate = (d) => !!d && VACATION_PERIODS.some(v => d >= v.start && d <= v.end);

const loadReport = async (name) => {
  try {
    const r = await getDoc(doc(db, 'storage', 'paran__report__' + name));
    if (r.exists()) { const v = r.data().value; if (v) return typeof v === 'string' ? JSON.parse(v) : v; }
  } catch (e) {}
  return null;
};

function calculateTowerFloor(reportData, student = {}) {
  const bd = { test: 0, checking: 0, exam: 0, homework: 0, attitude: 0, studyTime: 0, combo: 0, defense: 0, manualPoints: 0, participation: 0, grit: 0, rewardSpent: 0, mysteryBonus: 0, treeBonus: 0, baselineAdjustment: 0 };
  const usedRewards = (student.tower?.rewards || []).filter(r => r.status === 'used');
  const usedByMilestone = new Map();
  usedRewards.forEach(r => { if (!usedByMilestone.has(r.earnedFromMilestone)) usedByMilestone.set(r.earnedFromMilestone, Number(r.floorCost) || 0); });
  (student.tower?.usedMilestones || []).forEach(u => { if (!usedByMilestone.has(u.m)) usedByMilestone.set(u.m, Number(u.floorCost) || 0); });
  bd.rewardSpent = -[...usedByMilestone.values()].reduce((sum, c) => sum + c, 0);
  bd.mysteryBonus = Number(student.tower?.mysteryBonus) || 0;
  bd.treeBonus = Number(student.tower?.treeBonus) || 0;
  bd.baselineAdjustment = Number(student.tower?.baselineAdjustment) || 0;
  const result = { floor: 0, breakdown: bd };
  if (!reportData?.sessions || reportData.sessions.length === 0) {
    const hw = student.homework || [];
    hw.filter(h => h.completed).forEach(() => { bd.homework += 0.3; });
    const recentHw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7 * 86400000));
    if (recentHw.length >= 2 && recentHw.every(h => h.completed)) bd.homework += 1;
    bd.manualPoints = student.tower?.manualPoints || 0;
    result.floor = Math.max(0, Math.round((bd.homework + bd.manualPoints + bd.rewardSpent + bd.mysteryBonus + bd.treeBonus + bd.baselineAdjustment) * 2) / 2);
    return result;
  }
  const passThreshold = reportData.passThreshold ?? 5;
  const sessions = [...reportData.sessions].filter(s => (s.date || '') >= '2026-04-01').sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  let cc = 0, chm = 0, ctf = 0;
  const unitBestPct = {}, scopeAttemptCount = {};
  const approvedTickets = (student.tower?.ticketRequests || []).filter(r => r.status === 'approved');
  const homeworkExemptDates = new Set(approvedTickets.filter(r => r.type === 'homework').map(r => r.sessionDate));
  const retestExemptDates = new Set(approvedTickets.filter(r => r.type === 'retest').map(r => r.sessionDate));
  const passEaseDates = new Set(approvedTickets.filter(r => r.type === 'pass-ease').map(r => r.sessionDate));
  sessions.forEach(session => {
    const tests = [...(session.testType ? [{ testType: session.testType, testAnswers: session.testAnswers, difficulty: session.difficulty, checkingLevel: session.checkingLevel, testScore: session.testScore, testTotal: session.testTotal, testRank: session.testRank }] : []), ...(session.tests || [])];
    tests.forEach(test => {
      if (!test.testType || test.testType === '기타') return;
      const answers = test.testAnswers || [];
      const wrong = answers.filter(a => a === false).length;
      const total = answers.filter(a => a !== null && a !== undefined).length;
      const effThreshold = (test.testType === '일일테스트' && passEaseDates.has(session.date)) ? passThreshold + 1 : passThreshold;
      const passed = total > 0 ? wrong <= effThreshold : false;
      if (test.testType === '체킹누적테스트' && passed) { const lv = test.checkingLevel || ''; if (lv === 'C') bd.checking += 1; else if (lv === 'B') bd.checking += 0.5; else bd.checking += 0.2; }
      else if (test.testType === '정기고사') { const rank = parseInt(test.testRank) || 999; if (rank <= 10) bd.exam += 10; else if (rank <= 20) bd.exam += 7; else if (rank <= 30) bd.exam += 5; else if (rank <= 50) bd.exam += 3; }
      else if (test.testType === '성취도평가') { const sc = parseFloat(test.testScore) || 0; const tt = parseFloat(test.testTotal) || 100; if ((sc / tt) * 100 >= 70) bd.exam += 2; }
      else if (test.testType === '월말테스트') { const sc = parseFloat(test.testScore) || 0; const tt = parseFloat(test.testTotal) || 0; const p = tt > 0 ? (sc / tt) * 100 : 0; if (p >= 90) bd.exam += 20; else if (p >= 80) bd.exam += 10; else if (p >= 70) bd.exam += 5; else if (p >= 60) bd.exam += 3; }
      else if (total > 0) {
        if (passed) { if (test.difficulty === 'highest' || test.difficulty === 'high') bd.test += 2; else if (test.testType === '주간테스트') bd.test += 1; else bd.test += 0.5; if (test.testType === '주간테스트' || test.testType === '일일테스트') ctf = 0; }
        else { const ex = retestExemptDates.has(session.date) || session.testExempt === true; if (!ex) { if (test.testType === '주간테스트') bd.defense -= 1.0; else if (test.testType === '일일테스트') bd.defense -= 0.7; if (test.testType === '주간테스트' || test.testType === '일일테스트') ctf++; } }
      }
      answers.forEach(a => { if (a === true) { cc++; if (cc >= 5) { bd.combo += 0.5; cc = 0; } } else if (a === false) cc = 0; });
      const isMid = test.difficulty === 'medium' || test.difficulty === 'medium-low';
      const isReg = test.testType !== '체킹누적테스트' && test.testType !== '정기고사' && test.testType !== '성취도평가' && test.testType !== '월말테스트';
      if (total > 0 && isMid && isReg) bd.participation += 0.1;
      const scope = test.testScope || '';
      if (scope && total > 0 && isMid && isReg) { const pct = Math.round((answers.filter(a => a === true).length / total) * 100); const pb = unitBestPct[scope] || 0; if (pb > 0 && pct >= pb + 10) bd.grit += 0.5; unitBestPct[scope] = Math.max(pb, pct); scopeAttemptCount[scope] = (scopeAttemptCount[scope] || 0) + 1; }
    });
    const att = [session.understanding, session.participation, session.concentration, session.attitude, session.persistence].filter(v => v && v > 0);
    if (att.length >= 3) { const avg = att.reduce((s, v) => s + v, 0) / att.length; if (avg >= 4) bd.attitude += 5; else if (avg >= 3.5) bd.attitude += 2.5; else if (avg >= 3) {} else if (avg > 2.5) bd.defense -= 1; else bd.defense -= 2.5; }
    const sm = parseInt(session.studyTime) || 0; if (sm >= 60) bd.studyTime += 0.5; else if (sm >= 30) bd.studyTime += 0.3;
  });
  const hw = student.homework || [];
  hw.forEach(h => { if (h.completed) { bd.homework += 0.3; chm = 0; } else if (h.dueDate && (homeworkExemptDates.has(h.dueDate) || isVacationDate(h.dueDate))) { chm = 0; } else { bd.defense -= 0.5; chm++; if (chm >= 2) bd.defense -= 1.0; } });
  const rhw = hw.filter(h => h.dueDate && new Date(h.dueDate) >= new Date(Date.now() - 7 * 86400000));
  if (rhw.length >= 2 && rhw.every(h => h.completed)) bd.homework += 1;
  Object.values(scopeAttemptCount).forEach(c => { if (c >= 5) bd.grit += 1.5; else if (c >= 3) bd.grit += 1.0; });
  bd.manualPoints = student.tower?.manualPoints || 0;
  if (student.tower?.defenseOverride !== undefined && student.tower?.defenseOverride !== null) bd.defense = Number(student.tower.defenseOverride) || 0;
  else if (student.tower?.manualDefense !== undefined && student.tower?.manualDefense !== null) bd.defense += Number(student.tower.manualDefense) || 0;
  result.floor = Math.max(0, Math.round((bd.test + bd.checking + bd.exam + bd.homework + bd.attitude + bd.studyTime + bd.combo + bd.defense + bd.manualPoints + bd.participation + bd.grit + bd.rewardSpent + bd.mysteryBonus + bd.treeBonus + bd.baselineAdjustment) * 2) / 2);
  return result;
}

const main = async () => {
  console.log(`========= 🔧 몰입의 탑 층수 동기화 + 원장 백필 ${DRY ? '(DRY RUN)' : '(적용)'} =========\n`);
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const students = [];
  snap.forEach(d => students.push({ docId: d.id, ...d.data() }));

  const floorFixes = [], ledgerFixes = [];
  for (const st of students) {
    const t = st.tower || {};
    const report = await loadReport(st.name);
    const calc = calculateTowerFloor(report, st);
    const saved = Number(t.currentFloor);
    let newTower = { ...t };
    let changed = false;

    // ① 층수 동기화
    if (isNaN(saved) || Math.abs(calc.floor - saved) >= 0.05) {
      newTower.currentFloor = calc.floor;
      newTower.highestFloor = Math.max(calc.floor, Number(t.highestFloor) || 0);
      newTower.breakdown = calc.breakdown;
      floorFixes.push({ name: st.name, from: saved, to: calc.floor });
      changed = true;
    }
    // ② usedMilestones 백필
    const used = (t.rewards || []).filter(r => r.status === 'used');
    if (used.length > 0 && (t.usedMilestones || []).length === 0) {
      const ledger = [];
      const seen = new Set();
      used.forEach(r => { if (!seen.has(r.earnedFromMilestone)) { seen.add(r.earnedFromMilestone); ledger.push({ m: r.earnedFromMilestone, floorCost: Number(r.floorCost) || 0, usedAt: r.usedAt || new Date().toISOString(), typeName: r.typeName || '' }); } });
      newTower.usedMilestones = ledger;
      ledgerFixes.push({ name: st.name, count: ledger.length });
      changed = true;
    }

    if (changed && !DRY) {
      Object.keys(newTower).forEach(k => { if (newTower[k] === undefined) delete newTower[k]; });
      const { docId, ...data } = st;
      await setDoc(doc(db, 'academies', 'default', 'students', docId), { ...data, tower: newTower, updatedAt: new Date().toISOString() });
    }
  }

  console.log(`━━━ ① 층수 동기화 ${floorFixes.length}건 ━━━`);
  floorFixes.sort((a, b) => Math.abs(b.to - (b.from || 0)) - Math.abs(a.to - (a.from || 0))).forEach(f => console.log(`  ${f.name.padEnd(7)} ${f.from} → ${f.to}`));
  console.log(`\n━━━ ② usedMilestones 원장 백필 ${ledgerFixes.length}건 ━━━`);
  ledgerFixes.forEach(f => console.log(`  ${f.name}: ${f.count}건 원장 생성`));
  console.log(`\n${DRY ? '(DRY RUN — 저장 안 함)' : '✨ 적용 완료'}`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
