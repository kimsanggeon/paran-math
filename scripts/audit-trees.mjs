// 🌳 전 학생 몰입의 나무 전수 감사 (읽기 전용)
//   · 채널 A(students 컬렉션) vs D(블롭 — 학생 앱 소스) 물방울/정원 불일치
//   · 후퇴 의심: plantedAt 오래됐는데 waterCount 0, lastWateredAt 있는데 waterCount 0
//   · 100 이상인데 수확 안 됨(열매 정지), gardenCount와 garden 배열 불일치
//   · 시듦 상태(7일+ 무물주기)이면서 활동 세션은 있는 경우(자동 물주기 누락 의심)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';

const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
});
const db = getFirestore(app);
const readBlob = async (k) => {
  const d = await getDoc(doc(db, 'storage', k));
  if (!d.exists()) return null;
  const v = d.data()?.value;
  try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; }
};
const STAGES = [[100,'열매'],[75,'꽃'],[50,'큰나무'],[30,'작은나무'],[15,'어린잎'],[5,'새싹'],[0,'씨앗']];
const stageOf = (w) => (STAGES.find(([t]) => w >= t) || [0,'씨앗'])[1];
const daysSince = (iso) => iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : null;

console.log('════════ 🌳 전 학생 몰입의 나무 전수 감사 ════════\n');
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const A = [];
snap.forEach(d => { const s = d.data(); if (s.status !== 'withdrawn' && s.status !== 'transferred') A.push(s); });
const blob = await readBlob('paran__students');
const D = new Map((Array.isArray(blob) ? blob : []).map(s => [s.name, s]));

const issues = [];
const rows = [];
for (const s of A) {
  const ta = s.tower?.tree || {};
  const td = D.get(s.name)?.tower?.tree || null;
  const wa = Number(ta.waterCount) || 0, wd = td ? (Number(td.waterCount) || 0) : null;
  const ga = Number(ta.gardenCount) || 0, gd = td ? (Number(td.gardenCount) || 0) : null;
  const rep = await readBlob(`paran__report__${s.name}`);
  const sessions = Array.isArray(rep?.sessions) ? rep.sessions : [];
  const lastSession = sessions.map(x => x.date).filter(Boolean).sort().pop() || null;
  const dSinceWater = daysSince(ta.lastWateredAt);
  rows.push({ name: s.name, wa, wd, ga, gd, stage: stageOf(wa), planted: (ta.plantedAt || '').slice(0,10), lastWater: (ta.lastWateredAt || '').slice(0,10), lastSession, dSinceWater });

  if (td === null) issues.push(`${s.name}: 블롭에 tree 없음 (학생 앱에서 씨앗으로 보임!)  ← A는 ${wa}회`);
  else if (Math.abs(wa - wd) >= 0.05) issues.push(`${s.name}: 물방울 불일치 A=${wa} vs 학생앱=${wd}`);
  if (gd !== null && ga !== gd) issues.push(`${s.name}: 정원 횟수 불일치 A=${ga} vs 학생앱=${gd}`);
  if (wa === 0 && ta.plantedAt && daysSince(ta.plantedAt) > 14 && ga === 0 && ta.lastWateredAt)
    issues.push(`${s.name}: 후퇴 의심 — 심은 지 ${daysSince(ta.plantedAt)}일, 마지막 물 ${ta.lastWateredAt.slice(0,10)}인데 0회`);
  if (wa >= 100) issues.push(`${s.name}: ${wa}회 — 수확 대기(열매) 상태`);
  if (ga !== (ta.garden || []).length && (ta.garden || []).length > 0) issues.push(`${s.name}: gardenCount(${ga}) ≠ garden 배열(${(ta.garden||[]).length})`);
  if (dSinceWater !== null && dSinceWater >= 4 && lastSession && daysSince(lastSession + 'T12:00:00Z') < dSinceWater - 1)
    issues.push(`${s.name}: 자동 물주기 누락 의심 — 마지막 수업 ${lastSession}, 마지막 물 ${(ta.lastWateredAt||'').slice(0,10)}`);
}

console.log('━━━ 학생별 나무 현황 (A 기준) ━━━');
rows.sort((a, b) => b.wa - a.wa).forEach(r =>
  console.log(`  ${r.name.padEnd(5)} ${String(r.wa).padStart(6)}회 ${r.stage.padEnd(4)} 정원${r.ga}  심음 ${r.planted || '-'}  마지막물 ${r.lastWater || '-'}(${r.dSinceWater ?? '-'}일전)  마지막수업 ${r.lastSession || '-'}${r.wd !== null && Math.abs(r.wa - r.wd) >= 0.05 ? `  ⚠️앱=${r.wd}` : ''}${r.wd === null ? '  ⚠️앱에 없음' : ''}`));

console.log(`\n━━━ 이상 항목 ${issues.length}건 ━━━`);
if (!issues.length) console.log('  ✅ 없음');
else issues.forEach(i => console.log('  ⚠️ ' + i));
process.exit(0);
