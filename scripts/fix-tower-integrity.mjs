// 🏰 탑 데이터 정합화 (2026-10-30)
//   ① 보유 면제권(tickets)을 상한 2장으로 맞춘다 (강화 정책: 종류별 2장 — 7월 상한 도입 전 중복 수령분 정리)
//   ② 같은 마일스톤·같은 종류의 탑 보상(rewards)이 두 번 들어간 것을 하나로 (used 가 있으면 used 를 남긴다) — 중복이 있으면 한 번 더 쓸 수 있었다
//   node scripts/fix-tower-integrity.mjs [--apply]
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, updateDoc, doc, getDoc, setDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const APPLY = process.argv.includes('--apply'); const CAP = 2;
const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
let n = 0; const blobPatch = {};
for (const d of snap.docs) {
  const s = d.data(); const t = s.tower || {}; const notes = []; const patch = {};
  const tk = { ...(t.tickets || {}) }; let tkChanged = false;
  ['homework', 'retest', 'passEase'].forEach((k) => { const v = Number(tk[k]) || 0; if (v > CAP) { notes.push(`면제권 ${k} ${v} → ${CAP}`); tk[k] = CAP; tkChanged = true; } if (v < 0) { tk[k] = 0; tkChanged = true; notes.push(`면제권 ${k} 음수 → 0`); } });
  if (tkChanged) patch['tower.tickets'] = tk;
  const rw = t.rewards || []; const seen = new Map(); const out = [];
  rw.forEach((r) => { const key = `${r.earnedFromMilestone}|${r.type}`; const prev = seen.get(key); if (prev === undefined) { seen.set(key, out.length); out.push(r); return; } if (r.status === 'used' && out[prev].status !== 'used') out[prev] = r; notes.push(`보상 중복 제거 ${key} (${r.status})`); });
  if (out.length !== rw.length) patch['tower.rewards'] = out;
  if (!notes.length) continue; n++;
  console.log(`== ${s.name}: ${notes.join(' · ')}`);
  if (APPLY) { await updateDoc(d.ref, patch); blobPatch[s.name] = { tickets: tkChanged ? tk : undefined, rewards: out.length !== rw.length ? out : undefined }; }
}
if (APPLY && Object.keys(blobPatch).length) {
  // 학생 앱이 읽는 명부 블롭에도 같은 값을 반영 (문서와 블롭이 다르면 다음 저장 때 되살아난다)
  const ref = doc(db, 'storage', 'paran__students'); const b = await getDoc(ref);
  if (b.exists()) { const list = JSON.parse(b.data().value); const arr = Array.isArray(list) ? list : list.students || [];
    arr.forEach((x) => { const p = blobPatch[x.name]; if (!p) return; x.tower = x.tower || {}; if (p.tickets) x.tower.tickets = p.tickets; if (p.rewards) x.tower.rewards = p.rewards; });
    await setDoc(ref, { ...b.data(), value: JSON.stringify(list), updatedAt: new Date().toISOString() }); console.log('블롭 반영');
  }
}
console.log(`${n}명`, APPLY ? '✅ 저장' : '(미리보기 — --apply)');
process.exit(0);
