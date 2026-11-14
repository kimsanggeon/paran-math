// 259건 wrong note 가진 학생 + 6월 11일 데이터 추적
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

const main = async () => {
  // 1) wrongProblems bank에서 학생별 카운트
  const ref = doc(db, 'storage', 'paran__wrongProblems');
  const snap = await getDoc(ref);
  if (!snap.exists()) { console.log('bank 문서 없음'); return; }
  const data = snap.data();
  const v = data.value || data.data;
  const arr = typeof v === 'string' ? JSON.parse(v) : v;

  const byStudent = {};
  arr.forEach(p => {
    const sid = p.studentId || 'unknown';
    if (!byStudent[sid]) byStudent[sid] = { count: 0, name: undefined, latest: '' };
    byStudent[sid].count++;
    const ca = String(p.createdAt || '');
    if (ca > byStudent[sid].latest) byStudent[sid].latest = ca;
    if (!byStudent[sid].name && p.studentName) byStudent[sid].name = p.studentName;
  });

  console.log('=== wrong bank 학생별 카운트 (상위 10명) ===');
  const top = Object.entries(byStudent).sort((a, b) => b[1].count - a[1].count).slice(0, 10);
  top.forEach(([sid, info]) => {
    console.log('  ', info.count, '건 |', info.name || sid, '| 최근 createdAt:', info.latest.slice(0, 10));
  });

  // 2) 259건 가진 학생들 (스크린샷의 카운트와 매칭)
  console.log('\n=== 259건 또는 그 근처(±5) 학생 ===');
  Object.entries(byStudent).forEach(([sid, info]) => {
    if (Math.abs(info.count - 259) <= 10) {
      console.log('  ', info.count, '건 |', info.name || sid, '| 최근:', info.latest.slice(0, 10));
    }
  });

  // 3) 모든 storage 문서에서 wrongbank 패턴 찾기
  console.log('\n=== paran__wrongbank__* 문서 (학생별 오답 저장) ===');
  const storageSnap = await getDocs(collection(db, 'storage'));
  const wrongBankDocs = [];
  storageSnap.forEach(d => {
    if (d.id.startsWith('paran__wrongbank__')) {
      wrongBankDocs.push(d.id);
      const dd = d.data();
      const vv = dd.value;
      if (vv) {
        try {
          const list = typeof vv === 'string' ? JSON.parse(vv) : vv;
          if (Array.isArray(list) && list.length > 0) {
            const latest = list.reduce((m, x) => {
              const c = String(x.createdAt || '');
              return c > m ? c : m;
            }, '');
            if (latest.slice(0, 7) >= '2026-05') {
              console.log('  🎯', d.id, '— 총', list.length, '건, 최근:', latest);
            }
          }
        } catch (e) {}
      }
    }
  });
  console.log('총 paran__wrongbank__* 문서:', wrongBankDocs.length);

  // 4) 5월/6월에 새 세션이 있는 학생들의 report 점검
  console.log('\n=== 학습 보고서에서 5/6월 이후 세션 + 오답 검색 ===');
  const reportSnap = await getDocs(collection(db, 'academies', 'default', 'reports'));
  reportSnap.forEach(d => {
    const data = d.data();
    const sessions = data.sessions || [];
    const recentSessions = sessions.filter(s => s.date && s.date >= '2026-05-01');
    if (recentSessions.length > 0) {
      const wrongCount = recentSessions.reduce((sum, s) => {
        const ps = (s.problemSets || []).reduce((a, p) => a + (p.wrongProblemsList || []).length, 0);
        const asg = (s.assignments || []).reduce((a, p) => a + (p.wrongProblemsList || []).length, 0);
        const tests = (s.tests || []).reduce((a, t) => a + ((t.testAnswers || []).filter(x => x === false).length), 0);
        return sum + ps + asg + tests;
      }, 0);
      const lastDate = recentSessions[recentSessions.length - 1]?.date;
      if (wrongCount > 0 || lastDate >= '2026-06-01') {
        console.log('  ', d.id, '— 5/6월 세션', recentSessions.length, '개, 오답', wrongCount, '건, 마지막', lastDate);
      }
    }
  });

  process.exit(0);
};
main().catch(e => { console.error(e); process.exit(1); });
