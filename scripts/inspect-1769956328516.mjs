// 학생 1769956328516의 모든 데이터 경로 점검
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

const STUDENT_ID = '1769956328516';

const main = async () => {
  // 1) 학생 정보
  const studentSnap = await getDocs(collection(db, 'academies', 'default', 'students'));
  let myStudent = null;
  studentSnap.forEach(d => { if (d.data().id === STUDENT_ID) myStudent = d.data(); });
  if (!myStudent) { console.log('학생 없음'); return; }
  console.log('=== 학생 정보 ===');
  console.log('이름:', myStudent.name);
  console.log('학년:', myStudent.grade);
  console.log('updatedAt:', myStudent.updatedAt);
  console.log('wrongNotes 길이:', (myStudent.wrongNotes || []).length);
  if (myStudent.wrongNotes && myStudent.wrongNotes.length > 0) {
    const sorted = myStudent.wrongNotes.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    console.log('가장 최근 wrongNotes 3건:');
    sorted.slice(0, 3).forEach(n => console.log('  ', { textbook: n.textbook, page: n.page, problemNumber: n.problemNumber, sessionDate: n.sessionDate, createdAt: n.createdAt }));
  }

  // 2) 보고서 컬렉션
  console.log('\n=== academies/default/reports/' + myStudent.name + ' ===');
  try {
    const rRef = doc(db, 'academies', 'default', 'reports', myStudent.name);
    const rSnap = await getDoc(rRef);
    if (rSnap.exists()) {
      const r = rSnap.data();
      const sessions = r.sessions || [];
      console.log('총 세션:', sessions.length);
      const sorted = sessions.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      console.log('가장 최근 세션 5건:');
      sorted.slice(0, 5).forEach(s => {
        const wrongCount = (s.problemSets || []).reduce((a, p) => a + (p.wrongProblemsList || []).length, 0)
          + (s.assignments || []).reduce((a, p) => a + (p.wrongProblemsList || []).length, 0)
          + (s.tests || []).reduce((a, t) => a + ((t.testAnswers || []).filter(x => x === false).length), 0);
        console.log('   ', s.date, '— 오답', wrongCount, '건');
      });
      // 6월 세션
      const juneSessions = sessions.filter(s => s.date && s.date >= '2026-06-01');
      console.log('\n6월 세션 수:', juneSessions.length);
      juneSessions.forEach(s => {
        console.log('  6월 세션:', s.date);
        (s.problemSets || []).forEach(p => {
          if ((p.wrongProblemsList || []).length > 0) {
            console.log('    교재:', p.textbook, p.customTextbook, '— 오답', p.wrongProblemsList.length, '건');
            p.wrongProblemsList.slice(0, 3).forEach(w => console.log('       ', JSON.stringify(w)));
          }
        });
      });
    } else { console.log('보고서 없음'); }
  } catch (e) { console.log('오류:', e.message); }

  // 3) storage paran__report__{name}
  console.log('\n=== storage paran__report__' + myStudent.name + ' ===');
  try {
    const sRef = doc(db, 'storage', 'paran__report__' + myStudent.name);
    const sSnap = await getDoc(sRef);
    if (sSnap.exists()) {
      const r = JSON.parse(sSnap.data().value || '{}');
      const sessions = r.sessions || [];
      console.log('총 세션:', sessions.length);
      const sorted = sessions.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      console.log('가장 최근 세션 5건:');
      sorted.slice(0, 5).forEach(s => {
        const wrongCount = (s.problemSets || []).reduce((a, p) => a + (p.wrongProblemsList || []).length, 0);
        console.log('   ', s.date, '— problemSets 오답', wrongCount, '건');
      });
    } else { console.log('storage 보고서 없음'); }
  } catch (e) { console.log('오류:', e.message); }

  // 4) storage paran__wrongbank__{name}
  console.log('\n=== storage paran__wrongbank__' + myStudent.name + ' ===');
  try {
    const wRef = doc(db, 'storage', 'paran__wrongbank__' + myStudent.name);
    const wSnap = await getDoc(wRef);
    if (wSnap.exists()) {
      const list = JSON.parse(wSnap.data().value || '[]');
      console.log('총 항목:', list.length);
      const sorted = list.slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      console.log('가장 최근 3건:');
      sorted.slice(0, 3).forEach(n => console.log('  ', { textbook: n.textbook, page: n.page, problemNumber: n.problemNumber, sessionDate: n.sessionDate, createdAt: n.createdAt }));
    } else { console.log('wrongbank 없음'); }
  } catch (e) { console.log('오류:', e.message); }

  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
