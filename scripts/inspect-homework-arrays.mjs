import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs } from 'firebase/firestore';
const app = initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', authDomain: 'paran-math.firebaseapp.com', projectId: 'paran-math', storageBucket: 'paran-math.firebasestorage.app', messagingSenderId: '876432468378', appId: '1:876432468378:web:0d921baad20f3522293223' });
const db = getFirestore(app);
const st = await getDocs(collection(db, 'academies', 'default', 'students'));
let withHw = 0;
st.forEach(d => { const s = d.data(); if (s.status === 'withdrawn' || s.status === 'transferred') return; const hw = s.homework || []; if (hw.length) { withHw++; console.log(`${s.name}: 숙제 ${hw.length}건 · 미완료 ${hw.filter(h => !h.completed).length} · 최근 ${hw.slice(-3).map(h => h.dueDate + (h.completed ? 'O' : 'X')).join(' ')}`); } });
console.log('homework 배열 있는 학생:', withHw);
process.exit(0);
