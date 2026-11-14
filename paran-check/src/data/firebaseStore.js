// Firebase(Firestore) 저장소 — 몰입관 웹앱과 같은 프로젝트를 공유합니다.
import { initializeApp, getApps } from 'firebase/app';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  collection, doc, getDoc, getDocs, query, where, onSnapshot, setDoc, addDoc, updateDoc, deleteDoc,
  writeBatch, serverTimestamp, increment, arrayUnion, deleteField,
} from 'firebase/firestore';
import { getAuth, signInWithCustomToken, signOut as fbSignOut, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
import { mergeContent, mergeRecordIntoReport } from '../lib/content.js';
import { computeBacklog, carryPlan } from '../lib/logic.js';
import { firebaseConfig, ACADEMY_ID, PATHS, lessonCheckId, ROSTER_BLOB_DOC, LAUNCH_DATE, AUTH_API, USE_EMULATORS } from '../config/integration.js';

// 서버에서 마지막으로 받은 수업체크 기록 (문서 id → record) — 저장할 때 수업 내용·숙제 목록을 합치는 데 쓴다
const remoteRecords = {};

// 🔑 로그인 — 몰입관 웹앱과 같은 선생님 계정(이름 + 비밀번호).
//    비밀번호는 몰입관 서버(/api/auth/login)가 확인하고 Firebase 로그인 토큰을 준다.
//    Firestore 보안 규칙은 이 토큰의 role(teacher·director)로 쓰기 권한을 판단한다.
//    (예전에는 teachers 문서의 평문 비밀번호를 이 기기로 내려받아 비교했다)
const STAFF_ROLES = ['teacher', 'director', 'superadmin'];
try { localStorage.removeItem('paran:check:session'); } catch { /* 옛 세션(비밀번호 확인 없이 저장된 값) 정리 */ }

export function createFirebaseStore() {
  const app = getApps()[0] || initializeApp(firebaseConfig);
  // 오프라인 저장 — 인터넷이 끊겨도 체크가 계속되고, 연결되면 자동으로 올라갑니다.
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  const auth = getAuth(app);
  if (USE_EMULATORS) {
    connectFirestoreEmulator(db, '127.0.0.1', 8085);
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }
  const col = (p) => collection(db, ...p(ACADEMY_ID));
  const ref = (p, id) => doc(db, ...p(ACADEMY_ID), id);

  // currentUser.uid = 선생님 id (반 담당·기록자 표시에 쓰던 값 그대로) — Firebase uid(t_…)와 다르다
  let currentUser;
  const listeners = new Set();
  const emit = () => listeners.forEach((cb) => cb(currentUser));
  onAuthStateChanged(auth, async (u) => {
    if (!u) { currentUser = null; emit(); return; }
    try {
      const { claims } = await u.getIdTokenResult();
      if (!STAFF_ROLES.includes(claims.role)) { await fbSignOut(auth); return; } // 학생·학부모 토큰은 수업체크 불가
      currentUser = { uid: claims.tid || u.uid, name: claims.nm || '', role: claims.role, academyId: ACADEMY_ID };
    } catch {
      currentUser = null;
    }
    emit();
  });

  return {
    mode: 'firebase',
    // 선생님 목록 — 로그인 화면의 이름 선택에 사용 (이름·id만, 로그인 전에도 서버에서 받는다)
    async listTeachers() {
      const res = await fetch(`${AUTH_API}/api/auth/teachers`);
      if (!res.ok) throw new Error('teachers');
      return (await res.json()).teachers || [];
    },
    onAuth(cb) {
      listeners.add(cb);
      if (currentUser !== undefined) cb(currentUser); // 확인이 끝났으면 바로, 아니면 확인 뒤 호출
      return () => listeners.delete(cb);
    },
    async signIn(name, pw) {
      let res;
      try {
        res = await fetch(`${AUTH_API}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind: 'teacher', name: String(name).trim(), password: String(pw).trim() }),
        });
      } catch {
        throw new Error('로그인 서버에 연결할 수 없습니다. 인터넷 연결을 확인해 주세요.');
      }
      const body = await res.json().catch(() => ({}));
      if (res.status === 429) throw new Error(`비밀번호를 여러 번 틀려 잠시 잠겼습니다. ${Math.ceil((body.retryAfterSec || 900) / 60)}분 뒤에 다시 시도해 주세요.`);
      if (res.status !== 200 || !body.token) {
        throw new Error(res.status === 401 ? '비밀번호가 맞지 않습니다. 몰입관 웹앱의 선생님 비밀번호를 입력하세요.' : `로그인 서버 오류 (${res.status})`);
      }
      await signInWithCustomToken(auth, body.token); // → onAuthStateChanged 가 currentUser 를 채운다
    },
    async signOut() {
      await fbSignOut(auth);
    },

    // 반·학생 목록 실시간 구독
    // 📌 학생 명부는 몰입관 웹앱이 유지하는 '가벼운 명부'(storage/paran__students, 218KB) 한 문서에서 읽는다.
    //    학생 원본 문서(academies/default/students)는 오답노트까지 들어 있어 전부 2.46MB라
    //    태블릿에서 매번 받기엔 무겁고, 수업체크가 그 문서에 쓰면 몰입관 웹앱의 저장과 부딪힌다.
    //    → 여기서는 읽기만 하고, 반 배정은 아래처럼 classes 문서의 studentIds에만 기록한다.
    subscribeRoster(cb) {
      let classes = null;
      let students = null;
      // 학생 순서 = 반 문서 studentIds 배열의 순서 (반 편성에서 ▲▼로 바꾼 순서가 수업 화면에도 그대로)
      // 같은 학생이 명부에 두 번 들어 있어도 한 번만 (몰입관 웹앱 명부 블롭에 중복이 생긴 적이 있다 — 2026-10-07)
      const uniq = (list) => { const seen = new Set(); return list.filter((s) => { const k = String(s?.id ?? ''); if (!k || seen.has(k)) return false; seen.add(k); return true; }); };
      const withClassId = (list, cls) => uniq(list).map((s) => {
        const owner = cls.find((c) => (c.studentIds || []).some((x) => String(x) === String(s.id)));
        const pos = owner ? (owner.studentIds || []).findIndex((x) => String(x) === String(s.id)) : 9999;
        return { ...s, classId: owner ? owner.id : null, classPos: pos };
      }).sort((a, b) => a.classPos - b.classPos || String(a.name).localeCompare(b.name, 'ko'));
      // 🛡️ 명부 블롭에 없는 학생 보강 (2026-10-14): 옛 기기가 블롭을 덮어 반 문서 studentIds 의 학생이 명부에서 빠지는 일이 있었다.
      //    반에 배정됐는데 블롭에 없는 id 는 학생 문서에서 이름·학년만 따로 읽어 채운다 (몇 명뿐이라 가볍다).
      const extra = new Map(); // id → { id, name, grade, homeClass, teacherId }
      let fetching = null;
      const push = () => {
        if (!classes || !students) return;
        const have = new Set(students.map((s) => s.id));
        const missing = [...new Set(classes.flatMap((c) => (c.studentIds || []).map(String)))].filter((id) => !have.has(id) && !extra.has(id));
        if (missing.length && !fetching) {
          fetching = Promise.all(missing.map(async (id) => {
            try { const d = await getDoc(ref(PATHS.students, id)); const v = d.exists() ? d.data() : null;
              if (v && v.name && v.status !== 'withdrawn' && v.status !== 'transferred') extra.set(id, { id, name: v.name, grade: v.grade || v.schoolGrade || '', homeClass: v.className || '', teacherId: v.teacherId || '' });
              else extra.set(id, null);
            } catch { extra.set(id, null); }
          })).then(() => { fetching = null; push(); });
        }
        const filled = [...students, ...[...extra.values()].filter((x) => x && !have.has(x.id))];
        cb({ classes, students: withClassId(filled, classes) });
      };
      const unsubC = onSnapshot(col(PATHS.classes), (snap) => {
        classes = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.name).localeCompare(b.name, 'ko'));
        push();
      });
      const unsubS = onSnapshot(doc(db, 'storage', ROSTER_BLOB_DOC), (snap) => {
        let list = [];
        try {
          const v = snap.data()?.value;
          list = typeof v === 'string' ? JSON.parse(v) : (v || []);
        } catch { list = []; }
        students = (Array.isArray(list) ? list : [])
          .filter((s) => s && s.name && s.status !== 'withdrawn' && s.status !== 'transferred')
          .map((s) => ({
            id: String(s.id),
            name: s.name,
            grade: s.grade || s.schoolGrade || '',
            homeClass: s.className || '', // 몰입관 웹앱의 반 이름 (참고용)
            teacherId: s.teacherId || '',
          }))
          .sort((a, b) => String(a.name).localeCompare(b.name, 'ko'));
        push();
      });
      return () => { unsubC(); unsubS(); };
    },

    // 같은 반을 여러 기기(원장·강사 태블릿)에서 동시에 열어도 실시간 동기화
    subscribeChecks({ date, classId }, cb) {
      const q = query(col(PATHS.lessonChecks), where('date', '==', date), where('classId', '==', classId));
      return onSnapshot(q, (snap) => {
        const map = {};
        snap.forEach((d) => { const v = d.data(); map[v.studentId] = v.record; remoteRecords[d.id] = v.record; });
        cb(map, { fromCache: snap.metadata.fromCache, pending: snap.metadata.hasPendingWrites });
      });
    },

    // 학생별 누적 집계 — 같은 반의 기간 내 기록 합계 (보충 시간, 오답노트 작성·풀이 개수, 수업 수)
    // 필요한 인덱스: lessonChecks (classId ASC, date DESC)
    // ⚠️ classId + date 두 조건을 같이 걸면 Firestore 복합 인덱스가 필요해 오류가 났다
    //    (index 미생성 → 보충 누적·오답노트 누적이 전부 비어 보임). classId 하나로만 받아
    //    날짜는 여기서 거른다 — 한 반의 기록은 수백 건 수준이라 충분히 가볍다.
    subscribeTotals({ classId, since, date }, cb) {
      const q = query(col(PATHS.lessonChecks), where('classId', '==', classId));
      return onSnapshot(q, (snap) => {
        const map = {};
        // 🎫 지난 수업에서 체크한 '다음 숙제·오답노트 면제' — 학생별로 오늘(date) 이전 가장 최근 기록을 찾는다
        //    📌 예고는 지난 기록 전부에서 모은다 (항목마다 날짜가 달라 여러 수업 뒤의 예고도 살아 있어야 한다 — 2026-10-21)
        const lastBefore = {}; const prevRows = {};
        snap.forEach((d) => {
          const v = d.data();
          if (!date || String(v.date || '') >= String(date)) return;
          if (!v.summary?.attendance) return; // 출결 없는 빈 기록은 수업으로 치지 않는다
          (prevRows[v.studentId] = prevRows[v.studentId] || []).push({ date: String(v.date), record: v.record });
          const cur = lastBefore[v.studentId];
          if (!cur || String(v.date) > cur.date) lastBefore[v.studentId] = { date: String(v.date), hw: !!v.summary?.nextHomeworkExempt, wn: !!v.summary?.nextWrongNoteExempt, skipWn: !!v.summary?.nextSkipWrongNote, skipEssay: !!v.summary?.nextSkipEssay };
        });
        Object.entries(lastBefore).forEach(([sid, c]) => { c.plan = carryPlan(prevRows[sid], String(date)); });
        // 정식 시행일 이전(연습) 기록은 누적에서 제외 → 시행일에 모두 0에서 시작
        const from = String(since || '') > LAUNCH_DATE ? String(since) : LAUNCH_DATE;
        const bucket = (sid) => map[sid] || (map[sid] = { penaltyMin: 0, solveDone: 0, solveTotal: 0, writeDone: 0, lessons: 0, wn: [], wnBacklog: 0, wnBacklogMin: 0 });
        snap.forEach((d) => {
          const v = d.data();
          // 📓 오답노트 날짜별 현황 (시행일 이후 전체 — 안 푼 개수 누적·현황표에 사용). 오늘 기록은 화면의 최신값을 쓰므로 뺀다
          if (String(v.date || '') >= LAUNCH_DATE && v.summary?.attendance && String(v.date) !== String(date)) {
            const w = v.summary?.wrongNoteWrite || {}, s = v.summary?.wrongNoteSolve || {};
            bucket(v.studentId).wn.push({ date: String(v.date), writeTotal: Number(w.total) || 0, writeDone: Number(w.done) || 0, solveTotal: Number(s.total) || 0, solveDone: Number(s.done) || 0,
              backlogMin: Number(v.summary?.wrongNoteBacklog?.min) || 0, backlogCount: Number(v.summary?.wrongNoteBacklog?.count) || 0, adjust: Number(v.summary?.wrongNoteAdjust) || 0, wrongNote: v.summary?.wrongNote || null, penaltyMin: Number(v.summary?.penaltyMin) || 0 });
          }
          if (String(v.date || '') < from) return;
          const t = bucket(v.studentId);
          t.penaltyMin += v.summary?.penaltyMin || 0;
          t.solveDone += Math.min(v.summary?.wrongNoteSolve?.done || 0, v.summary?.wrongNoteSolve?.total || Infinity) || 0;
          t.solveTotal += v.summary?.wrongNoteSolve?.total || 0;
          t.writeDone += Math.min(v.summary?.wrongNoteWrite?.done || 0, v.summary?.wrongNoteWrite?.total || Infinity) || 0;
          if (v.summary?.attendance && !v.summary?.testOnly) t.lessons += 1; // 🧪 시험만 적은 날·빈 기록은 수업 횟수에서 뺀다
        });
        Object.values(map).forEach((t) => {
          t.wn.sort((a, b) => a.date.localeCompare(b.date));
          t.wnBacklog = computeBacklog(t.wn, String(date)).prior; // 지난 수업까지 밀린 개수 (오늘 제외)
          t.wnBacklogMin = t.wn.filter((x) => x.date >= from).reduce((s, x) => s + x.backlogMin, 0); // 최근 8주 오답노트 누적 보충(분)
        });
        Object.entries(lastBefore).forEach(([sid, c]) => {
          if (!c.hw && !c.wn && !c.plan && !c.skipWn && !c.skipEssay) return;
          const t = bucket(sid);
          t.carry = { homework: c.hw, wrongNote: c.wn, skipWrongNote: c.skipWn, skipEssay: c.skipEssay, from: c.date, plan: c.plan };
        });
        cb(map);
      });
    },

    // 🎫 면제권 — 수업체크는 '사용 기록'만 학생 문서에 남긴다 (tower.lessonCheckExemptions.{id}).
    //    실제 장수 차감·보상 사용 처리·탑 면제 적용은 몰입관 웹앱이 다음에 열릴 때 정식 절차로 한다
    //    (settleLessonCheckExemptions). 면제권 4개 채널을 여기서 직접 고치면 예전 '유령 신청' 문제가 재발한다.
    //    id = LC-hw-{숙제를 낸 날} / LC-wn-{…} → 같은 숙제에 두 번 눌러도 한 장만 쓴다.
    // 조건은 몰입관 웹앱에서 학생이 직접 쓸 때와 같다:
    //   · 숙제 면제권은 한 달 2번까지 (보유 면제권 신청 + 탑 보상 사용 + 수업체크 사용 합산, 선생님 선물은 제외)
    //   · 탑 보상을 쓰는 경우 차감 층수(숙제 30 · 오답노트 20)가 현재 층수보다 크면 사용할 수 없다
    async exemptBalance(studentId) {
      const snap = await getDoc(ref(PATHS.students, String(studentId)));
      if (!snap.exists()) throw new Error('몰입관 웹앱에서 학생을 찾지 못했습니다');
      const tw = snap.data().tower || {};
      const uses = tw.lessonCheckExemptions || {};
      const settled = tw.lessonCheckSettled || {};
      const open = Object.values(uses).filter((u) => u && !settled[u.id] && !u.gift); // 아직 웹앱이 차감하지 않은 사용 (선물 제외)
      const availList = (type) => (tw.rewards || []).filter((x) => x && x.type === type && x.status === 'available');
      const ym = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 7);
      const nowYm = ym(Date.now());
      const openHw = open.filter((u) => u.type === 'homework');
      // 이번 달 숙제 면제 사용 횟수
      let monthHw = 0;
      (tw.rewards || []).forEach((x) => { if (x?.status === 'used' && x.usedAt && x.type === 'homework-exempt' && ym(x.usedAt) === nowYm) monthHw += 1; });
      (tw.ticketRequests || []).forEach((x) => {
        if (!x || x.status === 'denied' || x.status === 'cancelled' || x.type !== 'homework' || x.gift || x.viaReward) return;
        if (x.requestedAt && ym(x.requestedAt) === nowYm) monthHw += 1;
      });
      openHw.forEach((u) => { if (u.usedAt && ym(u.usedAt) === nowYm) monthHw += 1; });
      const ticketsLeft = Math.max(0, (Number(tw.tickets?.homework) || 0) - openHw.length);
      return {
        homework: ticketsLeft + Math.max(0, availList('homework-exempt').length - Math.max(0, openHw.length - (Number(tw.tickets?.homework) || 0))),
        wrongnote: availList('wrongnote-exempt').length - open.filter((u) => u.type === 'wrongnote').length,
        tickets: Number(tw.tickets?.homework) || 0, ticketsLeft,
        hwReward: availList('homework-exempt')[0] || null, wnReward: availList('wrongnote-exempt')[0] || null,
        monthHw, monthLimit: 2, floor: Number(tw.currentFloor) || 0,
        uses, settled,
      };
    },
    async useExemption(student, { type, date, scope, lessonDate, partial = false, assignmentIds = [], gift = false, reason = '' }) {
      const id = `LC-${type === 'homework' ? 'hw' : 'wn'}-${date}`;
      const bal = await this.exemptBalance(student.id);
      if (bal.uses[id]) return { id, already: true, gift: !!bal.uses[id].gift }; // 같은 숙제에 이미 사용 기록이 있다 → 추가 차감 없음
      const fail = (msg) => { const e = new Error(msg); e.canGift = type === 'homework'; return e; };
      if (!gift) {
        if (type === 'homework') {
          if (bal.monthHw >= bal.monthLimit) throw fail(`🗓️ ${student.name} 학생은 이번 달 숙제 면제권을 이미 ${bal.monthHw}번 썼습니다.\n숙제 면제권은 한 달에 ${bal.monthLimit}번까지만 쓸 수 있습니다.`);
          if (bal.homework <= 0) throw fail(`${student.name} 학생은 쓸 수 있는 숙제 면제권이 없습니다.\n(보유 면제권 ${bal.tickets}장 · 탑 보상 숙제 면제권 없음)`);
          if (bal.ticketsLeft <= 0) { // 탑 보상을 쓰게 되는 경우 — 층수 조건
            const cost = Number(bal.hwReward?.floorCost) || 30;
            if (cost > bal.floor + 0.001) throw fail(`${student.name} 학생은 보유 면제권이 없어 탑 보상 숙제 면제권을 써야 하는데,\n사용 시 -${cost}층이 차감됩니다. 현재 ${bal.floor}층이라 층수가 부족합니다.`);
          }
        } else {
          if (bal.wrongnote <= 0) throw fail(`${student.name} 학생은 쓸 수 있는 오답노트 면제권(탑 20층 보상)이 없습니다.`);
          const cost = Number(bal.wnReward?.floorCost) || 20;
          if (cost > bal.floor + 0.001) throw fail(`오답노트 면제권은 사용 시 -${cost}층이 차감됩니다.\n${student.name} 학생은 현재 ${bal.floor}층이라 층수가 부족합니다.`);
        }
      } else if (!String(reason).trim()) {
        throw new Error('선생님 선물 면제권은 사유를 적어야 합니다.');
      }
      await updateDoc(ref(PATHS.students, String(student.id)), {
        [`tower.lessonCheckExemptions.${id}`]: {
          id, type, date, scope, lessonDate: lessonDate || '', partial: !!partial, assignmentIds: (assignmentIds || []).map(String),
          usedAt: new Date().toISOString(), by: currentUser?.name || '',
          ...(gift ? { gift: true, reason: String(reason).trim() } : {}),
        },
      });
      return { id, already: false, gift: !!gift };
    },
    async cancelExemption(student, { type, date }) {
      const id = `LC-${type === 'homework' ? 'hw' : 'wn'}-${date}`;
      const bal = await this.exemptBalance(student.id);
      if (!bal.uses[id]) return { id, removed: false };
      if (bal.settled[id] && !bal.uses[id].gift) throw new Error('이 면제권은 이미 몰입관 웹앱에서 차감 처리됐습니다.\n되돌리려면 몰입관 웹앱에서 원장님이 면제권을 다시 지급해 주세요.');
      await updateDoc(ref(PATHS.students, String(student.id)), { [`tower.lessonCheckExemptions.${id}`]: deleteField() });
      return { id, removed: true };
    },

    // 📄 학부모 공개 링크용 보고서 사본 — academies/{id}/shared/{token} (주소를 아는 사람만 열람, 목록 조회 불가)
    //   preview: { base64, title, description } — 링크 미리보기(카카오톡 카드)용 그림과 글. 그림은 {token}__og 문서에 따로 둔다.
    async saveShare(token, payload, preview = null) {
      await setDoc(ref((a) => ['academies', a, 'shared'], token), {
        value: JSON.stringify(payload), studentName: payload.studentName, date: payload.date,
        createdAt: payload.createdAt, expiresAt: payload.expiresAt, by: currentUser?.name || '',
        ...(preview ? { ogTitle: preview.title || '', ogDescription: preview.description || '', ogVer: Date.now() } : {}),
      });
      if (preview?.base64) {
        await setDoc(ref((a) => ['academies', a, 'shared'], `${token}__og`), { data: preview.base64, type: 'image/jpeg', expiresAt: payload.expiresAt, createdAt: payload.createdAt });
      }
    },

    // 🎌 학원 휴원일(몰입관 웹앱 원장 화면에서 관리) — storage/paran__academy-closures
    subscribeClosures(cb) {
      return onSnapshot(doc(db, 'storage', 'paran__academy-closures'), (snap) => {
        try { const v = snap.exists() ? snap.data().value : null; cb(v ? JSON.parse(v) : []); } catch { cb([]); }
      }, () => cb([]));
    },

    // 예외 지정 저장 — 몰입관 웹앱 원장 화면과 같은 문서·같은 형식 ([{ date, name, open? }])
    //   저장 직전에 서버 목록을 다시 읽어 그 날짜 한 건만 바꾼다 (다른 날짜를 덮어쓰지 않는다)
    async setDayOverride(date, entry) {
      const ref0 = doc(db, 'storage', 'paran__academy-closures');
      const snap = await getDoc(ref0);
      let list = [];
      try { const v = snap.exists() ? snap.data().value : null; list = v ? JSON.parse(v) : []; } catch { list = []; }
      const next = [...list.filter((x) => x && x.date !== date), ...(entry ? [{ date, ...entry, by: currentUser?.name || '' }] : [])];
      await setDoc(ref0, { key: 'paran:academy-closures', value: JSON.stringify(next), updatedAt: new Date().toISOString() });
    },

    subscribeMakeups(cb) {
      return onSnapshot(col(PATHS.makeups), (snap) => {
        const map = {}; const wn = {};
        snap.forEach((d) => { map[d.id] = d.data().clearedMin || 0; wn[d.id] = d.data().wnClearedMin || 0; });
        cb(map, wn);
      });
    },

    // 보충을 마친 시간을 누적 차감 기록으로 남깁니다 (기록 자체는 지우지 않음)
    // type: 'done'(보충 수업을 마침) | 'waive'(특별한 사정으로 선생님이 감면 — 사유 필수)
    //   clearedMin = 완료+감면 합계 (남은 보충 = 누적 − clearedMin). 몰입관 웹앱도 같은 문서를 같은 방식으로 쓴다.
    //   tag 'wrongnote': 📓 오답노트 누적 보충을 실시한 것 — wnClearedMin 에도 더해 '오답노트 보충 남음'이 줄어든다 (2026-10-19)
    async clearMakeup(studentId, minutes, type = 'done', reason = '', tag = '') {
      const m = Math.max(0, Math.round(Number(minutes) || 0));
      if (!m) return;
      await setDoc(ref(PATHS.makeups, studentId), {
        clearedMin: increment(m),
        [type === 'waive' ? 'waivedMin' : 'doneMin']: increment(m),
        ...(tag === 'wrongnote' ? { wnClearedMin: increment(m) } : {}),
        history: arrayUnion({ at: new Date().toISOString(), min: m, type, reason: reason || '', by: currentUser?.name || '', app: 'check', ...(tag ? { tag } : {}) }),
        lastClearedAt: serverTimestamp(),
        teacherUid: currentUser?.uid || null,
      }, { merge: true });
    },

    async saveCheck({ date, classId, className, student, record: localRecord, flags, summary }) {
      const id = lessonCheckId(date, classId, student.id);
      // 📖 수업 내용·숙제는 몰입관 웹앱에서도 고칠 수 있다 — 서버에 있는 목록과 항목별로 합쳐서 저장한다 (덮어쓰기 방지)
      const record = mergeContent(localRecord, remoteRecords[id]);
      await setDoc(ref(PATHS.lessonChecks, id), {
        schemaVersion: 2,
        academyId: ACADEMY_ID,
        date,
        classId,
        className: className || '',
        studentId: student.id,
        studentName: student.name,
        teacherUid: currentUser?.uid || null,
        record, // 체크 원본 (src/config/checkItems.js emptyRecord 구조)
        flags, // ['hw','phone',...] — 몰입관 웹앱/학부모 화면에서 바로 사용
        summary, // { attendance, homework, process, focus, accuracyPct, blankTest, positive, negative }
        updatedAt: serverTimestamp(),
      }, {
        // ⚠️ merge:true 는 record 안의 맵(scores·tests·counts…)을 '키 단위로 합쳐' 서버에 남아 있는 키를 지우지 못한다.
        //    그래서 수업체크에서 지운 시험 점수가 서버에는 그대로 남아 '지웠는데 다시 나타나는' 일이 있었다 (2026-10-19 손지우·박건영 일일테스트).
        //    mergeFields 는 적은 필드를 통째로 바꾸고(지운 키도 사라진다) 다른 필드(movedFrom 등)는 건드리지 않는다 (2026-10-23).
        mergeFields: ['schemaVersion', 'academyId', 'date', 'classId', 'className', 'studentId', 'studentName', 'teacherUid', 'record', 'flags', 'summary', 'updatedAt'],
      });
      // 🏰 질문·설명발표 층수 보너스를 몰입관 웹앱 탑에 반영 —
      //    이 학생의 수업체크 전체를 합산해 학생 문서의 tower.lessonCheckBonus 한 필드만 갱신한다.
      //    (dotted path updateDoc이라 다른 필드는 건드리지 않음. 저장 실패는 체크 저장을 막지 않는다)
      try { await syncTowerBonus(student.id); } catch (e) { console.warn('탑 보너스 반영 지연:', e?.message || e); }
    },

    // 📅 기록을 다른 날짜로 옮긴다 — 날짜를 잘못 고른 채 체크했을 때.
    //    문서 id 에 날짜가 들어 있어 새 문서를 만들고 옛 문서를 지운다 (지울 권한이 없으면 옛 문서를 '체크 없음'으로 비운다).
    //    옮긴 날짜에 이미 기록이 있는 학생은 건너뛴다 (덮어쓰지 않는다). 반환: { moved:[이름], skipped:[이름] }
    async moveChecks({ classId, from, to, studentIds = null, makeEmpty }) {
      if (!from || !to || from === to) return { moved: [], skipped: [] };
      const snap = await getDocs(query(col(PATHS.lessonChecks), where('date', '==', from), where('classId', '==', classId)));
      const moved = [], skipped = [], ids = new Set();
      for (const d of snap.docs) {
        const v = d.data();
        if (studentIds && !studentIds.includes(v.studentId)) continue;
        const newRef = ref(PATHS.lessonChecks, lessonCheckId(to, classId, v.studentId));
        if ((await getDoc(newRef)).exists()) { skipped.push(v.studentName); continue; }
        await setDoc(newRef, { ...v, date: to, movedFrom: from, movedAt: serverTimestamp(), movedBy: currentUser?.name || '', updatedAt: serverTimestamp() });
        try { await deleteDoc(d.ref); }
        catch { const e = makeEmpty ? makeEmpty() : { record: {}, flags: [], summary: {} }; await updateDoc(d.ref, { ...e, movedTo: to, emptiedAt: serverTimestamp(), updatedAt: serverTimestamp() }); }
        moved.push(v.studentName); ids.add(v.studentId);
      }
      // 🏰 날짜별 탑 보너스·시험 기록을 다시 맞춘다
      for (const sid of ids) { try { await syncTowerBonus(sid); } catch (e) { console.warn('탑 보너스 반영 지연:', e?.message || e); } }
      return { moved, skipped };
    },

    // 🧹 정식 시행일 이전(연습) 기록을 모두 '체크 없음' 상태로 비운다 (문서는 남기고 record·flags·summary만 비움)
    //    · 삭제는 보안 규칙상 원장·최고관리자만 가능하므로, 선생님도 쓸 수 있는 '비우기'로 처리한다
    //    · 화면에서 비운 기록(record.attendance.status == null)은 몰입관 웹앱·생존 섬에서 '수업 없음'으로 본다
    async emptyPracticeChecks(makeEmpty) {
      const snap = await getDocs(query(col(PATHS.lessonChecks), where('date', '<', LAUNCH_DATE)));
      const docs = []; snap.forEach((d) => docs.push(d));
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => {
          const { record, flags, summary } = makeEmpty();
          batch.update(d.ref, { record, flags, summary, emptiedAt: serverTimestamp(), emptiedBy: currentUser?.uid || null, updatedAt: serverTimestamp() });
        });
        await batch.commit();
      }
      return docs.length;
    },

    // 📤 기록 → 보고서 회차 (저장 직후) — 보고서를 다시 읽어 그 회차만 항목별로 합쳐 쓴다. 보고서가 없는 학생은 건너뛴다.
    async syncReportContent(studentName, date, record) {
      const rep = await readReport(studentName);
      if (!rep) return false;
      const next = mergeRecordIntoReport(rep.data, date, record);
      if (!next) return false;
      const value = JSON.stringify(next); const now = new Date().toISOString(); const name = String(studentName).trim();
      await Promise.all([
        setDoc(doc(db, 'storage', `paran__report__${name}`), { key: `paran:report:${name}`, value, updatedAt: now }),
        setDoc(doc(db, 'storage', `report__${name}`), { key: `report:${name}`, value, updatedAt: now }),
      ]);
      return true;
    },

    // ── 📚 몰입관 과제 연동 ─────────────────────
    //   학습 보고서는 storage/paran__report__{이름} 문서의 value(JSON 문자열)에 들어 있다.
    //   수업일(date) 이전 회차 중 과제가 있는 최근 2개 회차를 돌려준다.
    async loadAssignments(studentName, date) {
      const rep = await readReport(studentName);
      if (!rep) return [];
      const out = [];
      (rep.data.sessions || []).forEach((s, idx) => {
        const list = (s.assignments || []).filter((a) => a && (a.textbook || a.customTextbook || a.pages));
        if (!list.length) return;
        if (date && s.date && String(s.date) > String(date)) return;
        out.push({ key: `${idx}|${s.sessionNumber ?? ''}|${s.date ?? ''}`, idx, sessionNumber: s.sessionNumber, date: s.date, assignments: list });
      });
      return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.idx - a.idx).slice(0, 2);
    },

    // 실시간 구독판 — 몰입관 웹앱에서 과제를 고치면 바로 반영
    subscribeAssignments(studentName, date, cb) {
      const name = String(studentName).trim();
      return onSnapshot(doc(db, 'storage', `paran__report__${name}`), (snap) => {
        try {
          const v = snap.exists() ? snap.data().value : null;
          const data = v ? (typeof v === 'string' ? JSON.parse(v) : v) : null;
          cb(groupsOf(data, date));
        } catch (e) { cb([], e?.message || '과제를 읽지 못했습니다'); }
      }, (e) => cb([], e?.message || '과제를 읽지 못했습니다'));
    },

    // 🔁 학습 보고서 전체 실시간 구독 (오답 테스트용) — 몰입관 웹앱에서 채점하면 바로 반영
    subscribeReport(studentName, cb) {
      const name = String(studentName).trim();
      return onSnapshot(doc(db, 'storage', `paran__report__${name}`), (snap) => {
        try { const v = snap.exists() ? snap.data().value : null; const d = v ? (typeof v === 'string' ? JSON.parse(v) : v) : null; cb(d?.sessions ? d : null); }
        catch { cb(null); }
      }, () => cb(null));
    },

    // 🔁 오답 정복 채점 저장 — 저장 직전 보고서를 다시 읽고 conquests[]만 바꿔 쓴다
    async saveConquestResults(studentName, mutate) {
      const rep = await readReport(studentName);
      if (!rep) throw new Error('학습 보고서를 찾지 못했습니다');
      const data = { ...rep.data, conquests: mutate(rep.data) };
      const value = JSON.stringify(data);
      const now = new Date().toISOString();
      const name = String(studentName).trim();
      await Promise.all([
        setDoc(doc(db, 'storage', `paran__report__${name}`), { key: `paran:report:${name}`, value, updatedAt: now }),
        setDoc(doc(db, 'storage', `report__${name}`), { key: `report:${name}`, value, updatedAt: now }),
      ]);
    },

    // 과제 여러 건을 한 번에 수정 — { [assignmentId]: patch }. 저장 직전에 보고서를 다시 읽어 그 과제들만 바꿔 쓴다.
    async updateAssignments(studentName, group, patches) {
      if (!Object.keys(patches).length) return;
      const rep = await readReport(studentName);
      if (!rep) throw new Error('학습 보고서를 찾지 못했습니다');
      const sessions = rep.data.sessions || [];
      let si = group.idx;
      const same = (s) => s && String(s.sessionNumber ?? '') === String(group.sessionNumber ?? '') && String(s.date ?? '') === String(group.date ?? '');
      if (!same(sessions[si])) si = sessions.findIndex(same); // 그 사이 회차가 추가·삭제된 경우
      if (si < 0) throw new Error('과제를 찾지 못했습니다 — 몰입관 웹앱에서 바뀐 것 같습니다.');
      const now = new Date().toISOString();
      let hit = 0;
      (sessions[si].assignments || []).forEach((a) => {
        const p = patches[String(a.id)];
        if (p) {
          Object.assign(a, p, { checkedBy: currentUser?.name || '', checkedAt: now });
          // 교재·범위를 고쳤으면 수업 내용·숙제 연동용 시각도 올린다 (웹앱이 저장할 때 수업체크 숙제 목록에 반영)
          if (['textbook', 'customTextbook', 'grade', 'semester', 'pages'].some((k) => k in p)) a.lcAt = Date.now();
          hit += 1;
        }
      });
      if (!hit) throw new Error('과제를 찾지 못했습니다 — 몰입관 웹앱에서 바뀐 것 같습니다.');
      const value = JSON.stringify(rep.data);
      const name = String(studentName).trim();
      // 몰입관 웹앱은 두 키(paran:report: / report:)를 같이 쓴다 — 둘 다 맞춰 둔다.
      await Promise.all([
        setDoc(doc(db, 'storage', `paran__report__${name}`), { key: `paran:report:${name}`, value, updatedAt: now }),
        setDoc(doc(db, 'storage', `report__${name}`), { key: `report:${name}`, value, updatedAt: now }),
      ]);
    },

    // (구) 과제 한 건만 수정
    async updateAssignment(studentName, group, assignmentId, patch) {
      const rep = await readReport(studentName);
      if (!rep) throw new Error('학습 보고서를 찾지 못했습니다');
      const sessions = rep.data.sessions || [];
      let si = group.idx;
      const same = (s) => s && String(s.sessionNumber ?? '') === String(group.sessionNumber ?? '') && String(s.date ?? '') === String(group.date ?? '');
      if (!same(sessions[si])) si = sessions.findIndex(same); // 그 사이 회차가 추가·삭제된 경우
      const a = si >= 0 ? (sessions[si].assignments || []).find((x) => String(x.id) === String(assignmentId)) : null;
      if (!a) throw new Error('과제를 찾지 못했습니다 — 몰입관 웹앱에서 바뀐 것 같습니다. 다시 열어 주세요.');
      Object.assign(a, patch, { checkedBy: currentUser?.name || '', checkedAt: new Date().toISOString() });
      const value = JSON.stringify(rep.data);
      const now = new Date().toISOString();
      const name = String(studentName).trim();
      // 몰입관 웹앱은 두 키(paran:report: / report:)를 같이 쓴다 — 둘 다 맞춰 둔다.
      await Promise.all([
        setDoc(doc(db, 'storage', `paran__report__${name}`), { key: `paran:report:${name}`, value, updatedAt: now }),
        setDoc(doc(db, 'storage', `report__${name}`), { key: `report:${name}`, value, updatedAt: now }),
      ]);
    },

    // ── 반 편성 ───────────────────────────────
    // ⚠️ 학생 명부(이름·학년·등록·삭제)의 주인은 몰입관 웹앱이다.
    //    수업체크는 '어느 반에 넣을지'만 classes 문서의 studentIds에 기록하고,
    //    학생 원본 문서(academies/default/students)에는 절대 쓰지 않는다.
    async createClass(data) {
      const d = await addDoc(col(PATHS.classes), {
        ...data,
        studentIds: [],
        academyId: ACADEMY_ID,
        // 담당 선생님 — 반 편성 폼에서 고른 선생님(원장은 다른 선생님 반도 만들 수 있음), 없으면 로그인한 선생님
        teacherUid: data.teacherUid || currentUser?.uid || null,
        teacherName: data.teacherName || currentUser?.name || '',
        createdAt: serverTimestamp(),
      });
      return d.id;
    },
    updateClass: (id, patch) => updateDoc(ref(PATHS.classes, id), patch),
    // 반 순서 저장 — 주어진 id 순서대로 order를 0,1,2…로 다시 매긴다 (상단 탭·반 편성 목록 공통)
    async reorderClasses(orderedIds) {
      const batch = writeBatch(db);
      orderedIds.forEach((id, i) => batch.update(ref(PATHS.classes, id), { order: i }));
      await batch.commit();
    },

    // 반을 지우면 그 반에 있던 학생은 자동으로 '미배정'이 된다 (학생 문서는 건드리지 않음).
    async deleteClass(id) {
      await deleteDoc(ref(PATHS.classes, id));
    },

    // 반 안의 학생 순서 저장 — studentIds 배열을 주어진 순서로 교체
    reorderStudents: (classId, orderedIds) => updateDoc(ref(PATHS.classes, classId), { studentIds: orderedIds.map(String) }),

    // 반에 학생 넣기 — 몰입관 웹앱에 이미 있는 학생만 이름으로 찾아 배정한다.
    async createStudents(classId, list) {
      const snap = await getDoc(doc(db, 'storage', ROSTER_BLOB_DOC));
      let roster = [];
      try {
        const v = snap.data()?.value;
        roster = typeof v === 'string' ? JSON.parse(v) : (v || []);
      } catch { roster = []; }
      const found = [];
      const missing = [];
      for (const st of list) {
        const hit = (Array.isArray(roster) ? roster : []).find(
          (r) => r && String(r.name).trim() === String(st.name).trim() && r.status !== 'withdrawn' && r.status !== 'transferred',
        );
        if (hit) found.push(String(hit.id)); else missing.push(st.name);
      }
      if (found.length) await assignToClass(found, classId);
      if (missing.length) {
        throw new Error(`몰입관 웹앱에 없는 학생이라 건너뛰었어요: ${missing.join(', ')}\n먼저 몰입관 웹앱 › 학생 관리에서 등록해 주세요.`);
      }
      return found;
    },

    async updateStudent(id, patch) {
      if (!('classId' in patch)) {
        throw new Error('학생 이름·학년은 몰입관 웹앱 › 학생 관리에서 수정해 주세요. (여기서는 반 배정만 바꿉니다)');
      }
      await assignToClass([String(id)], patch.classId || null);
    },

    // '삭제'는 반에서 빼는 것까지만 — 몰입관 웹앱의 학생 데이터는 그대로 둔다.
    async deleteStudent(id) {
      await assignToClass([String(id)], null);
    },
  };

  // 수업일 이전 회차 중 과제가 있는 최근 2개 회차
  function groupsOf(data, date) {
    const out = [];
    (data?.sessions || []).forEach((s, idx) => {
      const list = (s.assignments || []).filter((a) => a && (a.textbook || a.customTextbook || a.pages));
      if (!list.length) return;
      // 오늘 수업에서 '새로 내는' 과제는 검사 대상이 아니다 — 수업일보다 앞선 회차의 과제만
      if (date && s.date && String(s.date) >= String(date)) return;
      out.push({ key: `${idx}|${s.sessionNumber ?? ''}|${s.date ?? ''}`, idx, sessionNumber: s.sessionNumber, date: s.date, assignments: list });
    });
    return out.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.idx - a.idx).slice(0, 2);
  }

  async function readReport(studentName) {
    const name = String(studentName).trim();
    for (const id of [`paran__report__${name}`, `report__${name}`]) {
      const snap = await getDoc(doc(db, 'storage', id));
      const v = snap.exists() ? snap.data().value : null;
      if (!v) continue;
      try { const data = typeof v === 'string' ? JSON.parse(v) : v; if (data?.sessions) return { data }; } catch { /* 다음 키 */ }
    }
    return null;
  }

  // 🏰 학생의 lessonChecks 전체에서 summary.towerFloorBonus 를 합산 → students/{id}.tower.lessonCheckBonus
  async function syncTowerBonus(studentId) {
    const q = query(col(PATHS.lessonChecks), where('studentId', '==', String(studentId)));
    const snap = await getDocs(q);
    let floors = 0; let lessons = 0;
    const byDate = {}; // 📅 날짜별 — 몰입관 웹앱 '층수 변화 일지'에 "질문 n회 +0.6" 으로 표시
    // 🧪 날짜별 테스트 결과 — 몰입관 웹앱이 몰입의 탑 시험 점수(통과 +0.5/+1/+2, 미통과 −0.7/−1)와 보고서 채점판에 쓴다
    const testsByDate = {};
    const TOWER_TESTS = ['daily', 'weekly', 'monthly', 'achievement'];
    snap.forEach((d) => {
      const v = d.data(); if (String(v.date || '') < LAUNCH_DATE) return;
      const ss = v.summary?.scoreSummary || {};
      const list = TOWER_TESTS.filter((k) => ss[k]?.total > 0).map((k) => ({
        k, label: ss[k].label || k, total: Number(ss[k].total) || 0, correct: Number(ss[k].correct) || 0,
        score: Number(ss[k].score) || 0, difficulty: ss[k].difficulty || null, result: ss[k].result || null,
        testDate: ss[k].date || v.date,
      }));
      if (list.length) testsByDate[v.date] = list;
      const f = Math.round((Number(v.summary?.towerFloorBonus) || 0) * 10) / 10;
      floors += f; lessons += 1;
      if (f) byDate[v.date] = { floors: f, question: Number(v.summary?.counts?.question) || 0, explain: Number(v.summary?.counts?.explain) || 0 };
    });
    floors = Math.round(floors * 10) / 10;
    await updateDoc(ref(PATHS.students, String(studentId)), {
      'tower.lessonCheckBonus': floors,
      'tower.lessonCheckBonusMeta': { lessons, updatedAt: new Date().toISOString() },
      'tower.lessonCheckBonusByDate': byDate,
      'tower.lessonCheckTestsByDate': testsByDate,
    });
  }

  // 학생들을 한 반에만 속하도록 정리 (classId가 null이면 전부에서 제거 = 미배정)
  async function assignToClass(studentIds, classId) {
    const ids = studentIds.map(String);
    const snap = await getDocs(col(PATHS.classes));
    const batch = writeBatch(db);
    let changed = 0;
    snap.forEach((d) => {
      const cur = (d.data().studentIds || []).map(String);
      const keep = cur.filter((x) => !ids.includes(x));
      const next = d.id === classId ? [...keep, ...ids] : keep;
      if (next.length !== cur.length || next.some((x, i) => x !== cur[i])) {
        batch.update(d.ref, { studentIds: next });
        changed++;
      }
    });
    if (changed) await batch.commit();
  }
}
