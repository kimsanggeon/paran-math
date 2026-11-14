// 🧹 회차 '숙제 면제' 플래그 정리 — 만점이 아닌데(면제권 승인·수동 사유도 없는데) 켜져 있는 자동 면제를 끈다.
//    원인: 시험 여러 개인 회차에서 첫 답만 맞은 순간(1/1=100%) 켜진 자동 면제가 해제되지 않던 버그.
//    기본 드라이런 · --apply 로 실제 적용 (적용 전 backup-homework-exempt-<시각>.json 저장)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, setDoc, collection, getDocs } from 'firebase/firestore';
import fs from 'fs';
const APPLY = process.argv.includes('--apply');
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' });
const db = getFirestore(app);
const pct = (t) => {
  const a = t.testAnswers || []; const c = a.filter(x => x != null); const ok = a.filter(x => x === true).length;
  if (t.testScore && t.testTotal && Number(t.testTotal) > 0) return Math.round(Number(t.testScore) / Number(t.testTotal) * 100);
  return c.length ? Math.round(ok / c.length * 100) : null;
};
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
const names = []; st.forEach(d => { const s = d.data(); if (s.status !== 'withdrawn' && s.status !== 'transferred') names.push(s.name); });
let totalFix = 0; const backup = {}; const plan = [];
for (const name of names) {
  for (const key of [`paran__report__${name}`, `report__${name}`]) {
    const d = await getDoc(doc(db, 'storage', key)); if (!d.exists()) continue;
    const data = d.data(); const r = JSON.parse(data.value); let n = 0;
    const sessions = (r.sessions || []).map(s => {
      if (s.homeworkExempt !== true) return s;
      const reason = String(s.homeworkExemptReason || '');
      if (/면제권/.test(reason) || reason === '✋ 선생님 수동 면제') return s;
      if ((s.date || '') >= '2026-09-10') return s; // 최근 회차는 선생님 수동 체크일 수 있어 건드리지 않음
      const tests = [...(s.testType ? [s] : []), ...(s.tests || [])];
      const perfect = tests.some(t => pct(t) === 100);
      if (perfect) return s;
      n++;
      return { ...s, homeworkExempt: false, homeworkExemptReason: '', _autoExempt: false };
    });
    if (!n) continue;
    totalFix += n; plan.push({ key, n, data: { ...data, value: JSON.stringify({ ...r, sessions }) } }); backup[key] = data;
    console.log(`${key}: ${n}건 해제 (전체 ${r.sessions.length}회차)`);
  }
}
console.log(`\n합계 ${totalFix}건 · 문서 ${plan.length}개`);
if (!APPLY) { console.log('드라이런 — 적용은 --apply'); process.exit(0); }
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
fs.writeFileSync(`backup-homework-exempt-${stamp}.json`, JSON.stringify(backup));
for (const p of plan) { await setDoc(doc(db, 'storage', p.key), { ...p.data, updatedAt: new Date().toISOString() }); console.log('  ✅', p.key); }
console.log('완료 · 백업:', `backup-homework-exempt-${stamp}.json`);
process.exit(0);
