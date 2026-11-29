// 최근 공유 보고서 토큰 3개 조회 (카톡 링크 점검용)
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const snap = await getDocs(collection(db, 'academies', 'default', 'shared'));
const rows = []; snap.forEach((d) => { if (!d.id.endsWith('__og')) { const v = d.data(); rows.push({ id: d.id, name: v.studentName, date: v.date, createdAt: v.createdAt, expiresAt: v.expiresAt, by: v.by, ogVer: v.ogVer }); } });
rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
console.log(JSON.stringify(rows.slice(0, 5), null, 1));
process.exit(0);
