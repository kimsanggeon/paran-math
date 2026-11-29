// 🌱 정이든 몰입의 나무 물방울 정밀 진단
//   App.jsx 자동 물주기 로직 그대로 포팅하여 "이론적 상한"을 계산, 실제 waterCount와 대조.
//   자동 물주기: 하루 1회, 최근 3세션 태도평균 → ≥4.5:3 / ≥4.0:2 / ≥3.5:1 / ≥3.0:0.5 / <3.0:0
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
const NAME = '정이든';

// 태도 평균 → 물방울 (App.jsx line 7953~7960 그대로)
function waterForAttitude(avg) {
  if (avg === null) return 1; // 태도 데이터 없을 때 기본
  if (avg >= 4.5) return 3;
  if (avg >= 4.0) return 2;
  if (avg >= 3.5) return 1;
  if (avg >= 3.0) return 0.5;
  return 0; // <3.0 (2.5 미만은 시듦, 물방울은 어차피 0)
}

// 특정 날짜 기준 "그 날짜 및 이전 세션 중 최근 3세션" 태도 평균 (App.jsx 로직: 물주는 시점의 최근 3세션)
function attitudeAvgAsOf(sessions, dateStr) {
  const upto = sessions.filter(s => (s.date || '') <= dateStr).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const recent = upto.slice(0, 3);
  const perSession = [];
  recent.forEach(sess => {
    const scores = [sess.understanding, sess.participation, sess.concentration, sess.attitude, sess.persistence]
      .filter(v => v && Number(v) > 0).map(Number);
    if (scores.length >= 3) perSession.push(scores.reduce((a, b) => a + b, 0) / scores.length);
  });
  if (perSession.length === 0) return null;
  return perSession.reduce((a, b) => a + b, 0) / perSession.length;
}

const main = async () => {
  console.log(`========= 🌱 ${NAME} 몰입의 나무 정밀 진단 =========\n`);

  // 채널 A: students 컬렉션 (동명 문서 전수)
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const matches = [];
  snap.forEach(d => { const dt = d.data(); if (dt.name === NAME) matches.push({ docId: d.id, ...dt }); });
  if (matches.length === 0) { console.log('❌ students에 없음'); process.exit(1); }

  console.log(`동명 문서 수: ${matches.length}개`);
  matches.forEach(m => {
    const tr = m.tower?.tree || {};
    console.log(`   docId=${m.docId} · id=${m.id} · className=${m.className || '?'} · waterCount=${tr.waterCount ?? 0} · gardenCount=${tr.gardenCount ?? 0}`);
  });

  // 활동량 많은 문서 선택 (waterCount+세션 기준)
  const st = matches.slice().sort((a, b) => (b.tower?.tree?.waterCount || 0) - (a.tower?.tree?.waterCount || 0))[0];
  const t = st.tower || {};
  const tree = t.tree || {};
  console.log(`\n▶ 진단 대상 docId=${st.docId} (id=${st.id})`);

  console.log('\n━━━ 저장된 tower.tree ━━━');
  console.log(`  waterCount(물방울):     ${tree.waterCount}`);
  console.log(`  gardenCount(정원완성):  ${tree.gardenCount || 0}  → 누적 물방울 = ${(tree.gardenCount || 0) * 100 + (tree.waterCount || 0)}`);
  console.log(`  plantedAt(심은날):      ${tree.plantedAt}`);
  console.log(`  lastWateredAt(마지막물): ${tree.lastWateredAt}`);
  console.log(`  lastAttitudeAvg:        ${tree.lastAttitudeAvg}`);
  console.log(`  lastWaterAmount:        ${tree.lastWaterAmount}`);
  console.log(`  giftHistory:            ${(tree.giftHistory || []).length}건`);
  const giftSum = (tree.giftHistory || []).reduce((s, g) => s + (Number(g.amount) || 0), 0);
  (tree.giftHistory || []).forEach(g => console.log(`     • +${g.amount}방울 · ${g.reason || '(사유없음)'} · ${g.date} · from=${g.from || '?'}`));
  console.log(`  → 선생님 선물 합계:      ${giftSum}방울`);

  // 채널 B: 보고서 (자동 물주기 이론 상한 계산)
  console.log('\n━━━ 보고서 세션 기반 이론적 자동물주기 상한 ━━━');
  let report = null;
  try {
    const r = await getDoc(doc(db, 'storage', 'paran__report__' + NAME));
    if (r.exists()) { const v = r.data().value; report = typeof v === 'string' ? JSON.parse(v) : v; }
  } catch (e) {}

  let theoreticalAuto = 0;
  const TREE_START = '2026-04-01'; // 나무 도입 이후만 (탑과 동일 기준 가정)
  if (!report?.sessions?.length) {
    console.log('  보고서 세션 없음 → 자동물주기 이론 상한 = 0');
  } else {
    const sessions = report.sessions.filter(s => s?.date);
    const uniqueDates = [...new Set(sessions.map(s => s.date.slice(0, 10)))].filter(d => d >= TREE_START).sort();
    console.log(`  총 세션: ${sessions.length}개 · 고유 수업일: ${uniqueDates.length}일 (${TREE_START} 이후)`);
    console.log(`  ※ 자동물주기는 "학생이 접속한 활동일"마다 1회 → 수업일 수가 실제 상한의 근사치\n`);
    console.log(`  날짜별 태도평균 → 물방울:`);
    uniqueDates.forEach(dt => {
      const avg = attitudeAvgAsOf(sessions, dt);
      const w = waterForAttitude(avg);
      theoreticalAuto += w;
      console.log(`     ${dt}: 태도평균 ${avg === null ? '없음(기본1)' : avg.toFixed(2)} → +${w}방울`);
    });
    console.log(`  → 자동물주기 이론 상한 합계: ${Math.round(theoreticalAuto * 10) / 10}방울`);
  }

  // 종합 판정
  const actual = tree.waterCount || 0;
  const gardenCarry = (tree.gardenCount || 0) * 100; // 정원 완성으로 리셋된 누적분
  const totalActual = gardenCarry + actual;
  const theoreticalMax = giftSum + theoreticalAuto;
  console.log('\n━━━ 📊 종합 판정 ━━━');
  console.log(`  실제 누적 물방울:        ${totalActual} (현재 ${actual} + 정원 ${gardenCarry})`);
  console.log(`  이론 최대(선물+자동):    ${Math.round(theoreticalMax * 10) / 10} (선물 ${giftSum} + 자동 ${Math.round(theoreticalAuto * 10) / 10})`);
  const excess = totalActual - theoreticalMax;
  if (excess > 3) {
    console.log(`  ⚠️ 초과: +${Math.round(excess * 10) / 10}방울 — 정상 상한 초과! (미스터리박스 중복오픈/저장버그 잔재 의심)`);
  } else if (excess < -3) {
    console.log(`  ℹ️ 부족: ${Math.round(excess * 10) / 10}방울 — 학생 미접속으로 자동물주기 누락(정상, 상한은 접속 시 채워짐)`);
  } else {
    console.log(`  ✅ 정상 범위 (차이 ${Math.round(excess * 10) / 10}방울)`);
  }
  console.log(`\n  ℹ️ 미스터리 박스 water 보상도 물방울을 올립니다 (seed:3). mysteryBox 오픈 이력도 참고하세요.`);
  console.log(`     mysteryBox.lastOpened: ${t.mysteryBox?.lastOpened || '없음'} · history: ${(t.mysteryBox?.history || []).length}건`);
  const waterPicks = (t.mysteryBox?.history || []).filter(h => (h.effect || '').startsWith('water') || (h.type === 'seed'));
  console.log(`     그중 물방울 보상 픽: ${waterPicks.length}건`);
  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
