// 🔍 채널 B(개인 티켓 문서)에만 존재하는 pending 신청 전수 스캔
//   원장 승인 화면은 채널 B의 ticketRequests도 병합해 표시하므로,
//   글로벌 신청함에 없는 pending도 '승인 대기'에 뜬다.
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';

const app = initializeApp({
  apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg',
  authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math',
  storageBucket: 'paran-math.firebasestorage.app',
  messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223',
});
const db = getFirestore(app);

const readBlob = async (key) => {
  const d = await getDoc(doc(db, 'storage', key));
  if (!d.exists()) return null;
  const v = d.data()?.value;
  try { return typeof v === 'string' ? JSON.parse(v) : v; } catch { return null; }
};

const globalList = (await readBlob('paran__ticket-requests')) || [];
const gById = new Map(globalList.filter(r => r?.id).map(r => [r.id, r]));

const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
const students = [];
snap.forEach(d => students.push({ docId: d.id, ...d.data() }));

console.log('═══ 🔍 원장 승인 화면에 실제로 뜨는 pending 전수 ═══\n');
let total = 0;
for (const s of students) {
  const ps = await readBlob(`paran__tickets__${s.name}`);
  const bReqs = Array.isArray(ps?.ticketRequests) ? ps.ticketRequests : [];
  const aReqs = Array.isArray(s.tower?.ticketRequests) ? s.tower.ticketRequests : [];
  // 원장 화면 병합 규칙: 채널 B가 있으면 B가 tower.ticketRequests를 덮어씀 → B 우선, 없으면 A
  const effective = bReqs.length ? bReqs : aReqs;
  const rows = [];
  effective.filter(r => r?.status === 'pending').forEach(r => {
    const g = gById.get(r.id);
    rows.push({ ...r, src: bReqs.length ? 'B' : 'A', inGlobal: !!g, gStatus: g?.status || '-' });
  });
  // 글로벌에만 있는 pending도 표시됨
  globalList.filter(r => r?.status === 'pending' && r.studentName === s.name && !effective.some(x => x.id === r.id))
    .forEach(r => rows.push({ ...r, src: 'C(글로벌 전용)', inGlobal: true, gStatus: 'pending' }));

  if (!rows.length) continue;
  total += rows.length;
  console.log(`● ${s.name}  (A잔액 ${JSON.stringify(s.tower?.tickets || {})} / B잔액 ${JSON.stringify(ps?.tickets || {})})`);
  rows.forEach(r => console.log(
    `    [${r.src}] ${String(r.type).padEnd(9)} ${String(r.requestedAt).slice(0, 19)}` +
    ` · 글로벌=${r.inGlobal ? r.gStatus : '❌없음'} · ${r.id}`
  ));
}
console.log(`\n승인 대기로 표시될 총 건수: ${total}건`);
process.exit(0);
