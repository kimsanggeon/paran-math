// 퇴원 상태가 A(학생 문서)·D(명부 blob)에서 어떻게 다른지 (읽기 전용)
import { initializeApp } from 'firebase/app';
import { getFirestore, doc, getDoc, collection, getDocs } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const A = {}; (await getDocs(collection(db, 'academies', 'default', 'students'))).forEach(d => { const s = d.data(); A[s.name] = { status: s.status || 'active', id: d.id, upd: s.updatedAt || s.withdrawnAt || '' }; });
const blob = await getDoc(doc(db, 'storage', 'paran__students')); const D = {}; JSON.parse(blob.data().value).forEach(s => { D[s.name] = s.status || 'active'; });
console.log('A 퇴원/전원:', Object.entries(A).filter(([, v]) => v.status !== 'active').map(([n, v]) => `${n}(${v.status})`).join(', '));
console.log('D 퇴원/전원:', Object.entries(D).filter(([, v]) => v !== 'active').map(([n, v]) => `${n}(${v})`).join(', '));
Object.keys({ ...A, ...D }).forEach(n => { if ((A[n]?.status || '-') !== (D[n] || '-')) console.log('불일치', n, 'A=', A[n]?.status, 'D=', D[n]); });
process.exit(0);
