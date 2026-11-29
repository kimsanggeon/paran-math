// 🗑️ 오답노트에서 '시험 출처' 오답만 삭제 (원장 승인: 2026-09-08)
//   시험 오답은 '오답 정복' 메뉴가 전담하므로 오답노트에서는 제거한다.
//   ⚠️ 교재·숙제 오답은 절대 건드리지 않는다. 삭제 전 백업 파일을 남긴다.
//   실행: node scripts/delete-test-wrongnotes.mjs [--apply]
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc, setDoc } from 'firebase/firestore';
import fs from 'node:fs';

const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
});
const db = getFirestore(app);
const APPLY = process.argv.includes('--apply');
const STAMP = new Date().toISOString().slice(0, 10).replace(/-/g, '');

const isTestNote = (n) => !!n && (
  n.textbook === '시험' || n.source === 'test' ||
  (typeof n.id === 'string' && (n.id.startsWith('test_') || n.id.startsWith('cl_test_')))
);
const readBlob = async (k) => {
  const d = await getDoc(doc(db, 'storage', k));
  if (!d.exists()) return null;
  const v = d.data()?.value;
  try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; }
};

console.log(`═══ 🗑️ 시험 출처 오답 삭제 ${APPLY ? '(적용)' : '(DRY RUN)'} ═══\n`);

const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const all = [];
snap.forEach(d => all.push({ docId: d.id, ...d.data() }));

// ── 백업 ──
const backup = { at: new Date().toISOString(), students: {}, bank: null };
all.forEach(s => {
  const t = (s.wrongNotes || []).filter(isTestNote);
  if (t.length) backup.students[s.name] = t;
});
const bank = await readBlob('paran__wrongProblems');
const bankList = Array.isArray(bank) ? bank : [];
backup.bank = bankList.filter(isTestNote);

const backupPath = `backup-test-wrongnotes-${STAMP}.json`;
if (APPLY) {
  fs.writeFileSync(backupPath, JSON.stringify(backup, null, 1), 'utf8');
  console.log(`💾 백업 저장: ${backupPath} (학생 ${Object.keys(backup.students).length}명 · 은행 ${backup.bank.length}건)\n`);
}

// ── A) students 컬렉션 ──
let aDel = 0, aKeep = 0, aDocs = 0;
for (const s of all) {
  const notes = Array.isArray(s.wrongNotes) ? s.wrongNotes : [];
  const kept = notes.filter(n => !isTestNote(n));
  const del = notes.length - kept.length;
  if (!del) { aKeep += kept.length; continue; }
  aDel += del; aKeep += kept.length; aDocs++;
  console.log(`  ${s.name.padEnd(5)} 시험오답 ${String(del).padStart(4)}개 삭제 · 교재/숙제 ${String(kept.length).padStart(4)}개 보존`);
  if (APPLY) {
    const { docId, ...rest } = s;
    await setDoc(doc(db, 'academies', 'default', 'students', s.docId),
      { ...rest, wrongNotes: kept, updatedAt: new Date().toISOString() });
  }
}
console.log(`\n  A 학생 명부: ${aDocs}명 문서에서 ${aDel}개 삭제 · ${aKeep}개 보존`);

// ── B) 학생앱 미러 ──
let bDel = 0;
for (const s of all) {
  const mirror = await readBlob(`paran__wrongbank__${s.name}`);
  if (!Array.isArray(mirror)) continue;
  const kept = mirror.filter(n => !isTestNote(n));
  if (kept.length === mirror.length) continue;
  bDel += mirror.length - kept.length;
  if (APPLY) await setDoc(doc(db, 'storage', `paran__wrongbank__${s.name}`), { value: JSON.stringify(kept) });
}
console.log(`  B 학생앱 미러: ${bDel}개 삭제`);

// ── C) 전역 오답 은행 ──
const bankKept = bankList.filter(n => !isTestNote(n));
const cDel = bankList.length - bankKept.length;
if (APPLY && cDel > 0) await setDoc(doc(db, 'storage', 'paran__wrongProblems'), { value: JSON.stringify(bankKept) });
console.log(`  C 전역 오답 은행: ${cDel}개 삭제 · ${bankKept.length}개 보존`);

console.log(`\n  총 삭제 ${aDel + bDel + cDel}개`);
if (!APPLY) console.log('\n(DRY RUN — 저장하지 않았습니다. --apply 로 실행하세요.)');
else console.log(`\n✨ 완료 — 되돌리려면 ${backupPath} 사용`);
process.exit(0);
