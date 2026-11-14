// 🛠️ 2026-09-12 몰입의 탑·나무 소실 복구
//   원인: loadStudentsFromFirebase 의 '옛 단일 문서 자동 마이그레이션'이 3월 23일 명부(27명, tower 없음)를
//         현재 학생 문서 위에 덮어씀. (문서 updatedAt 00:59Z·01:04Z 묶음)
//   복구 원천: ① 통합 블롭 storage/paran__students (병합 보호로 tower 대부분 보존)
//             ② 일일 스냅샷 paran__tower-snapshot__2026-09-11 (highestFloor·manualPoints·rewardHistory·claimedMilestones)
//             ③ 현재 A 문서에 남은 최신 결정(면제권 처리·사용 원장)은 mergeTowerOnSave 로 얹는다
//   기본은 드라이런. --apply 를 붙여야 실제로 쓴다. 쓰기 전 backup-wiped-towers-<시각>.json 에 원본을 남긴다.
import { mergeTowerOnSave } from '../src/firebase.js';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import fs from 'fs';

const APPLY = process.argv.includes('--apply');
const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
}, 'restore');
const db = getFirestore(app);
const readStorage = async (k) => { const d = await getDoc(doc(db, 'storage', k)); return d.exists() ? d.data() : null; };
const parse = (v) => { try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; } };

console.log(`════ 🛠️ 몰입의 탑·나무 복구 (${APPLY ? '⚠️ 실제 적용' : '드라이런'}) ════\n`);

// ── 원천 로드 ──
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const A = []; snap.forEach(d => A.push({ docId: d.id, data: d.data() }));
const blobDoc = await readStorage('paran__students');
const blob = parse(blobDoc?.value) || [];
const B = new Map(blob.map(s => [s.name, s]));
const snap11 = parse((await readStorage('paran__tower-snapshot__2026-09-11'))?.value) || [];
const S = new Map(snap11.map(s => [s.name, s]));
const legacy = await getDoc(doc(db, 'academies', 'default', 'data', 'students'));
const legacyNames = new Set(legacy.exists() ? (legacy.data().students || []).map(s => s.name) : []);
console.log(`A 문서 ${A.length}건 · 블롭 ${blob.length}명 · 09-11 스냅샷 ${snap11.length}명 · 옛 문서 ${legacyNames.size}명\n`);

const DERIVED = ['currentFloor', 'breakdown', 'lastUpdated', 'defenseStatus', 'milestones'];
const plan = [];
for (const { docId, data } of A) {
  if (data.status === 'withdrawn' || data.status === 'transferred') continue;
  const aT = data.tower || {};
  const bT = B.get(data.name)?.tower || {};
  const sn = S.get(data.name);
  const aHi = Number(aT.highestFloor) || 0, bHi = Number(bT.highestFloor) || 0, sHi = Number(sn?.floor) || 0;
  const aWater = Number(aT.tree?.waterCount) || 0, bWater = Number(bT.tree?.waterCount) || 0;
  const refHi = Math.max(bHi, sHi);
  const damaged = legacyNames.has(data.name) && (aHi < refHi - 0.01 || aWater < bWater - 0.01 || Object.keys(aT).length < 3);
  if (!damaged) continue;
  if (refHi <= 0 && bWater <= 0) { console.log(`· ${data.name}: 복구할 원천 없음(블롭·스냅샷에 탑 기록 없음) — 건너뜀`); continue; }

  // ① 블롭 tower 를 바탕으로 ② 스냅샷의 값을 보강
  const restored = { ...bT };
  restored.highestFloor = refHi;
  if (sn) {
    if ((Number(restored.manualPoints) || 0) < (Number(sn.manualPoints) || 0)) {
      restored.manualPoints = Number(sn.manualPoints) || 0;
      if (restored.pointBalance === undefined) restored.pointBalance = restored.manualPoints;
    }
    if ((sn.rewardHistory || []).length > (restored.rewardHistory || []).length) restored.rewardHistory = sn.rewardHistory;
    restored.claimedMilestones = [...new Set([...(restored.claimedMilestones || []), ...(sn.claimedMilestones || [])])];
  }
  // ③ 현재 A 문서의 최신 결정을 얹되, 파생값(현재층·breakdown 등)은 다음 로그인 때 재계산되므로 A의 0 값을 쓰지 않는다
  const aOverlay = { ...aT }; DERIVED.forEach(k => delete aOverlay[k]);
  const mergedTower = mergeTowerOnSave({ tower: aOverlay }, { tower: restored }).tower;
  const final = { ...restored, ...mergedTower };
  DERIVED.forEach(k => { if (restored[k] !== undefined) final[k] = restored[k]; });
  if (final.currentFloor === undefined) final.currentFloor = final.highestFloor;
  Object.keys(final).forEach(k => { if (final[k] === undefined) delete final[k]; });

  plan.push({ docId, name: data.name, before: aT, after: final });
  console.log(`● ${data.name}`);
  console.log(`    A: 최고 ${aHi} · 물 ${aWater} · 키 ${Object.keys(aT).length}  →  복구: 최고 ${final.highestFloor} · 물 ${final.tree?.waterCount ?? 0} · 정원 ${final.tree?.gardenCount || 0} · 포인트 ${final.manualPoints ?? 0} · 보상 ${(final.rewards || []).length} · 면제권 ${JSON.stringify(final.tickets || {})} · 키 ${Object.keys(final).length}`);
}
console.log(`\n복구 대상: ${plan.length}명`);

// 스냅샷(일·주·월) 중 오늘 0층으로 덮인 것 확인
const SNAP_KEYS = ['paran__tower-snapshot__2026-09-12', 'paran__tower-snapshot__2026-09', 'paran__tower-snapshot__W2026-09-07'];
const snapFixes = [];
for (const k of SNAP_KEYS) {
  const d = await readStorage(k); const list = parse(d?.value);
  if (!Array.isArray(list)) { console.log(`스냅샷 ${k}: 없음`); continue; }
  let n = 0;
  const fixed = list.map(s => { const p = plan.find(x => x.name === s.name); if (p && (Number(s.floor) || 0) < p.after.highestFloor) { n++; return { ...s, floor: p.after.highestFloor, manualPoints: p.after.manualPoints ?? s.manualPoints, claimedMilestones: p.after.claimedMilestones || s.claimedMilestones, restoredAt: new Date().toISOString() }; } return s; });
  console.log(`스냅샷 ${k}: ${list.length}명 중 ${n}명 0층 → 복구값으로`);
  if (n) snapFixes.push({ k, fixed });
}

if (!APPLY) { console.log('\n드라이런 종료 — 실제 적용은 --apply'); process.exit(0); }

// ── 백업 ──
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const backup = { at: new Date().toISOString(), aDocs: plan.map(p => ({ docId: p.docId, name: p.name, tower: p.before })), blob: blobDoc, legacy: legacy.exists() ? legacy.data() : null, snapshots: {} };
for (const k of SNAP_KEYS) backup.snapshots[k] = await readStorage(k);
fs.writeFileSync(`backup-wiped-towers-${stamp}.json`, JSON.stringify(backup));
console.log(`\n💾 백업 저장: backup-wiped-towers-${stamp}.json`);

// ── A 문서 tower 복구 ──
for (const p of plan) {
  await updateDoc(doc(db, 'academies', 'default', 'students', p.docId), { tower: p.after, updatedAt: new Date().toISOString() });
  console.log(`  ✅ A 복구: ${p.name}`);
}
// ── 블롭도 같은 tower 로 (채널 일치) ──
const newBlob = blob.map(s => { const p = plan.find(x => x.name === s.name); return p ? { ...s, tower: p.after } : s; });
await setDoc(doc(db, 'storage', 'paran__students'), { key: 'paran:students', value: JSON.stringify(newBlob), updatedAt: new Date().toISOString() });
console.log('  ✅ 블롭 갱신');
// ── 스냅샷 복구 ──
for (const { k, fixed } of snapFixes) {
  await setDoc(doc(db, 'storage', k), { key: k.replace('paran__', 'paran:').replace('tower-snapshot__', 'tower-snapshot:'), value: JSON.stringify(fixed), updatedAt: new Date().toISOString() });
  console.log(`  ✅ 스냅샷 복구: ${k}`);
}
// ── 옛 단일 문서를 백업 키로 옮기고 원본 삭제 (다시는 마이그레이션되지 않도록) ──
if (legacy.exists()) {
  await setDoc(doc(db, 'academies', 'default', 'data', 'students_legacy_2026-03-23_backup'), { ...legacy.data(), movedAt: new Date().toISOString(), note: '2026-09-12 자동 마이그레이션 사고 후 격리' });
  await deleteDoc(doc(db, 'academies', 'default', 'data', 'students'));
  console.log('  ✅ 옛 단일 문서 → students_legacy_2026-03-23_backup 로 이동 후 원본 삭제');
}
console.log('\n완료');
process.exit(0);
