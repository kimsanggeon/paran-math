// Firebase 설정 및 유틸리티
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, doc, setDoc, getDoc, deleteDoc, collection, getDocs, writeBatch, query, orderBy, limit, increment } from 'firebase/firestore';

let db = null;

// ★ Firebase 설정 하드코딩 (모든 기기 자동 연결)
const FIREBASE_CONFIG = {
  apiKey:            "AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg",
  authDomain:        "paran-math.firebaseapp.com",
  projectId:         "paran-math",
  storageBucket:     "paran-math.firebasestorage.app",
  messagingSenderId: "876432468378",
  appId:             "1:876432468378:web:0d921baad20f3522293223"
};

// Firebase 설정 저장/로드
export const saveFirebaseConfig = (config) => {
  localStorage.setItem('paran:firebaseConfig', JSON.stringify(config));
};
export const loadFirebaseConfig = () => FIREBASE_CONFIG;

// Firebase 초기화
export const initializeFirebase = (config) => {
  try {
    const cfg = config || FIREBASE_CONFIG;
    let app;
    if (getApps().length > 0) {
      app = getApp();
    } else {
      app = initializeApp(cfg);
    }
    db = getFirestore(app);
    console.log('Firebase 초기화 성공:', cfg.projectId);
    return true;
  } catch (e) {
    console.error('Firebase 초기화 실패:', e.message);
    return false;
  }
};

// ★ 앱 시작 시 자동 초기화
initializeFirebase(FIREBASE_CONFIG);

export const testFirebaseConnection = async () => {
  if (!db) return { success: false, message: 'Firebase가 초기화되지 않았습니다.' };
  try {
    const testRef = doc(db, 'test', 'connection');
    await setDoc(testRef, { timestamp: new Date().toISOString(), test: true });
    const testDoc = await getDoc(testRef);
    if (testDoc.exists()) return { success: true, message: '연결 성공!' };
    return { success: false, message: '문서를 읽을 수 없습니다.' };
  } catch (e) {
    return { success: false, message: `연결 실패: ${e.message}` };
  }
};

export const isFirebaseConnected = () => db !== null;

// 🆕 ========== tower 상태 격하 방지 병합 ==========
// 문제: 선생님/학생이 오래된(stale) students 배열로 전체 저장 시,
//       상대방이 방금 처리한 최신 상태(보상 사용, 페널티 승인, 면제권 승인, 박스 오픈)를 되돌림.
// 해법: 저장 직전 Firebase 기존 문서와 비교해 "처리 완료" 상태는 절대 미처리로 격하되지 않도록 병합.
//       (배열 항목 추가/삭제는 쓰는 쪽 의도를 존중 — 상태 격하만 차단)
const mergeTowerOnSave = (incoming, existing) => {
  if (!existing?.tower || !incoming) return incoming;
  const it = incoming.tower || {};
  const et = existing.tower;
  const merged = { ...it };
  const isTicketResolved = (s) => s === 'approved' || s === 'denied' || s === 'cancelled';

  // 1) pendingPenalties: 기존이 given/completed면 stale pending으로 격하 금지
  //    (incoming에 배열이 아예 없으면 기존 유지 — 통째 유실 차단)
  if (!Array.isArray(it.pendingPenalties) && Array.isArray(et.pendingPenalties) && et.pendingPenalties.length > 0) {
    merged.pendingPenalties = et.pendingPenalties;
  }
  if (Array.isArray(it.pendingPenalties) && Array.isArray(et.pendingPenalties)) {
    const eMap = new Map(et.pendingPenalties.map(p => [`${p.type}-${p.sessionDate}`, p]));
    merged.pendingPenalties = it.pendingPenalties.map(p => {
      const e = eMap.get(`${p.type}-${p.sessionDate}`);
      if (e && (e.status === 'given' || e.status === 'completed') && p.status === 'pending') return e;
      return p;
    });
  }
  // 2) rewards: 기존이 used면 available로 격하 금지 (보상 재사용 방지)
  //    + 오래된 기기의 stale 저장이 rewards를 통째로 지우는 것 차단:
  //      (a) incoming에 rewards가 없거나 빈 배열인데 기존에 있으면 → 기존 유지
  //      (b) 기존 used 보상이 incoming에 없으면(id 불일치·재발급 포함) → used 기록 보존.
  //          같은 마일스톤의 재발급 보상이 incoming에 있으면 그것을 used 기록으로 대체
  //          (유실→재발급→used 소실→층수 부활 버그의 근본 차단)
  if (Array.isArray(et.rewards) && et.rewards.length > 0 && (!Array.isArray(it.rewards) || it.rewards.length === 0)) {
    merged.rewards = et.rewards;
  } else if (Array.isArray(it.rewards) && Array.isArray(et.rewards)) {
    const eMap = new Map(et.rewards.map(r => [r.id, r]));
    let mergedRewards = it.rewards.map(r => {
      const e = eMap.get(r.id);
      if (e && e.status === 'used' && r.status !== 'used') return e;
      return r;
    });
    // 기존 used 보상이 incoming에 id로 존재하지 않으면 보존
    const iIds = new Set(it.rewards.map(r => r.id));
    et.rewards.filter(e => e.status === 'used' && !iIds.has(e.id)).forEach(e => {
      const sameMilestoneIdx = mergedRewards.findIndex(r => r.earnedFromMilestone === e.earnedFromMilestone && r.status !== 'used');
      if (sameMilestoneIdx >= 0) mergedRewards[sameMilestoneIdx] = e; // 재발급본을 used 원본으로 대체
      else if (!mergedRewards.some(r => r.id === e.id)) mergedRewards.push(e);
    });
    merged.rewards = mergedRewards;
  }
  // 2-b) 🆕 usedMilestones(내구 사용 원장): union 보존 — 어느 쪽에든 있는 사용 기록은 절대 유실 금지
  //      (rewards 유실→재발급→used 소실→층수 부활 버그의 최종 방어선)
  {
    const iUsed = Array.isArray(it.usedMilestones) ? it.usedMilestones : [];
    const eUsed = Array.isArray(et.usedMilestones) ? et.usedMilestones : [];
    if (iUsed.length > 0 || eUsed.length > 0) {
      const seen = new Set();
      merged.usedMilestones = [...iUsed, ...eUsed].filter(u => {
        if (!u || u.m === undefined || seen.has(u.m)) return false;
        seen.add(u.m);
        return true;
      });
    }
  }

  // 3) ticketRequests: 기존이 승인/거절/취소면 pending으로 격하 금지 (승인 부활 버그 차단)
  //    (incoming에 배열이 아예 없으면 기존 유지 — 통째 유실 차단)
  if (!Array.isArray(it.ticketRequests) && Array.isArray(et.ticketRequests) && et.ticketRequests.length > 0) {
    merged.ticketRequests = et.ticketRequests;
  }
  if (Array.isArray(it.ticketRequests) && Array.isArray(et.ticketRequests)) {
    const eMap = new Map(et.ticketRequests.map(r => [r.id, r]));
    merged.ticketRequests = it.ticketRequests.map(r => {
      const e = eMap.get(r.id);
      if (e && isTicketResolved(e.status) && !isTicketResolved(r.status)) return e;
      return r;
    });
  }
  // 4) mysteryBox: 더 최근에 연 기록 보존 (stale 저장으로 하루 1회 잠금 해제 방지)
  if (et.mysteryBox?.lastOpenedDate) {
    const eDate = et.mysteryBox.lastOpenedDate;
    const iDate = it.mysteryBox?.lastOpenedDate || '';
    if (eDate > iDate) merged.mysteryBox = et.mysteryBox;
    else if (eDate === iDate && (et.mysteryBox.totalOpens || 0) > (it.mysteryBox?.totalOpens || 0)) merged.mysteryBox = et.mysteryBox;
  }
  // 5) tree: 물주기 유실 방지 — 물방울(waterCount)은 더 큰 쪽 채택, 선물 이력·최근 물주기 보존
  //    (선생님 선물과 학생 자동물주기가 서로를 stale 저장으로 되돌리지 않도록)
  if (et.tree || it.tree) {
    const etTree = et.tree || {};
    const itTree = it.tree || {};
    const mergedTree = { ...itTree };
    // waterCount: 더 큰 값 (선물·물주기 유실 방지). 단, 정원 완성 리셋(0으로 급감)은 존중
    const etWc = Number(etTree.waterCount) || 0;
    const itWc = Number(itTree.waterCount) || 0;
    const etGarden = Number(etTree.gardenCount) || 0;
    const itGarden = Number(itTree.gardenCount) || 0;
    if (itGarden > etGarden) {
      // 정원 완성으로 리셋된 경우 incoming 존중 (새 씨앗)
    } else {
      mergedTree.waterCount = Math.max(etWc, itWc);
    }
    // giftHistory: 더 긴 쪽 보존 (선물 이력 유실 방지)
    if ((etTree.giftHistory?.length || 0) > (itTree.giftHistory?.length || 0)) {
      mergedTree.giftHistory = etTree.giftHistory;
    }
    // lastWateredAt: 더 최근
    if (etTree.lastWateredAt && (!itTree.lastWateredAt || etTree.lastWateredAt > itTree.lastWateredAt)) {
      mergedTree.lastWateredAt = etTree.lastWateredAt;
    }
    // plantedAt·gardenCount 보존
    mergedTree.plantedAt = itTree.plantedAt || etTree.plantedAt;
    mergedTree.gardenCount = Math.max(etGarden, itGarden);
    // 🆕 undefined 필드 제거 — Firebase setDoc은 undefined 값을 거부함
    Object.keys(mergedTree).forEach(k => { if (mergedTree[k] === undefined) delete mergedTree[k]; });
    merged.tree = mergedTree;
  }
  // 6) 🆕 층수 요동 방지 — 런타임 저장은 절대 아래 값을 후퇴시키지 않음 (스크립트 직접 수정은 영향 없음)
  //    highestFloor: 최고 기록은 상승만 허용
  if (typeof et.highestFloor === 'number' && (typeof merged.highestFloor !== 'number' || et.highestFloor > merged.highestFloor)) {
    merged.highestFloor = et.highestFloor;
  }
  //    mysteryBonus: 박스 보상 누적은 증가만 (stale 저장이 보상을 되돌리는 것 차단)
  if (typeof et.mysteryBonus === 'number' && (typeof merged.mysteryBonus !== 'number' || et.mysteryBonus > merged.mysteryBonus)) {
    merged.mysteryBonus = et.mysteryBonus;
  }
  //    포인트 3종: 지급 이력(pointHistory)이 더 긴 쪽이 최신 (지급은 append-only)
  if ((et.pointHistory?.length || 0) > (merged.pointHistory?.length || 0)) {
    merged.pointHistory = et.pointHistory;
    merged.manualPoints = et.manualPoints;
    merged.pointBalance = et.pointBalance;
  }
  // 🆕 tower 최상위 undefined 필드 제거 (Firebase setDoc은 undefined 거부)
  Object.keys(merged).forEach(k => { if (merged[k] === undefined) delete merged[k]; });
  return { ...incoming, tower: merged };
};

// ⚡ 변경 감지용 안정 직렬화 — 키 순서에 무관하게 비교하고, 매번 달라지는 updatedAt은 제외.
//    (Firestore 반환 객체와 로컬 객체의 키 순서가 달라도 내용이 같으면 같은 문자열이 되도록)
const stableKey = (obj) => {
  const norm = (v) => {
    if (v === undefined) return null;
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(norm);
    const out = {};
    Object.keys(v).sort().forEach(k => {
      if (k === 'updatedAt') return; // 저장 시각은 비교에서 제외
      out[k] = norm(v[k]);
    });
    return out;
  };
  try { return JSON.stringify(norm(obj)); } catch (e) { return Math.random().toString(); } // 비교 불가 시 항상 저장
};

// ========== 학생 데이터 (개별 문서 저장 - 1MB 제한 해결) ==========
export const saveStudentsToFirebase = async (students, academyId = 'default') => {
  if (!db) return false;
  try {
    const studentsCol = collection(db, 'academies', academyId, 'students');

    // ★ 기존 문서에서 이름→docId 매핑 (중복 방지용)
    const existingSnap = await getDocs(studentsCol);
    const existingByName = {};
    const existingById = {};
    existingSnap.forEach(d => {
      const data = d.data();
      existingById[d.id] = data;
      if (data.name) {
        if (!existingByName[data.name]) existingByName[data.name] = [];
        existingByName[data.name].push(d.id);
      }
    });

    // ★ 이름 중복 정리: 같은 이름의 기존 문서가 여러 개면 첫 번째만 유지
    const batch = writeBatch(db);
    let batchCount = 0;
    Object.entries(existingByName).forEach(([name, docIds]) => {
      if (docIds.length > 1) {
        // 첫 번째만 유지, 나머지 삭제
        for (let i = 1; i < docIds.length; i++) {
          batch.delete(doc(db, 'academies', academyId, 'students', docIds[i]));
          batchCount++;
        }
      }
    });
    if (batchCount > 0) await batch.commit();

    // ★ 각 학생을 개별 문서로 저장 (기존 문서 ID 재사용, 이름 기준)
    const savedNames = new Set();
    let written = 0, skipped = 0;
    await Promise.all(students.map(student => {
      if (savedNames.has(student.name)) return Promise.resolve(); // 같은 이름 스킵
      savedNames.add(student.name);
      // 기존에 같은 이름의 문서가 있으면 그 docId 사용, 없으면 student.id
      const existingDocId = existingByName[student.name]?.[0];
      const docId = existingDocId || String(student.id);
      // 🆕 tower 상태 격하 방지 병합 — stale 배열이 최신 처리 상태를 되돌리지 않도록
      const existingData = existingDocId ? existingById[existingDocId] : null;
      const toSave = mergeTowerOnSave(student, existingData);
      const payload = { ...toSave, id: student.id }; // 원래 ID 유지
      // ⚡ 변경 없는 학생은 쓰기 생략 — Firestore 무료 쓰기 할당량(일 20,000건) 보호.
      //    기존에는 누가 무엇을 하든 전체 학생(수십 명)을 매번 덮어써 쓰기가 수십 배 증폭됐고,
      //    할당량이 소진되면 쓰기가 RESOURCE_EXHAUSTED로 거부→무한 재시도되어 저장이 멈추고,
      //    뒤늦게 flush된 stale 쓰기가 최신 데이터를 되돌리는 손상까지 유발했음.
      if (existingData && stableKey(existingData) === stableKey(payload)) { skipped++; return Promise.resolve(); }
      written++;
      return setDoc(doc(db, 'academies', academyId, 'students', docId), {
        ...payload,
        updatedAt: new Date().toISOString()
      });
    }));
    if (written > 0 || skipped > 0) console.log(`💾 학생 저장: 변경 ${written}명 기록 · ${skipped}명 생략(쓰기 절약)`);

    return true;
  } catch (e) {
    console.error('학생 저장 실패:', e);
    return false;
  }
};

export const loadStudentsFromFirebase = async (academyId = 'default') => {
  if (!db) return null;
  try {
    // 새 방식: 개별 문서 서브컬렉션에서 로드
    const studentsCol = collection(db, 'academies', academyId, 'students');
    const snap = await getDocs(studentsCol);
    if (!snap.empty) {
      const students = [];
      snap.forEach(d => {
        const data = d.data();
        delete data.updatedAt;
        students.push(data);
      });
      return students;
    }

    // 하위 호환: 기존 단일 문서에서 로드 (마이그레이션 전 데이터)
    const oldSnap = await getDoc(doc(db, 'academies', academyId, 'data', 'students'));
    if (oldSnap.exists() && oldSnap.data().students) {
      const oldStudents = oldSnap.data().students;
      // 자동 마이그레이션: 개별 문서로 저장
      console.log('학생 데이터 마이그레이션 시작:', oldStudents.length, '명');
      await Promise.all(oldStudents.map(student =>
        setDoc(doc(db, 'academies', academyId, 'students', String(student.id)), {
          ...student,
          updatedAt: new Date().toISOString()
        })
      ));
      console.log('학생 데이터 마이그레이션 완료');
      return oldStudents;
    }

    return null;
  } catch (e) {
    console.error('학생 로드 실패:', e);
    return null;
  }
};

// ========== 선생님 데이터 ==========
export const saveTeachersToFirebase = async (teachers, academyId = 'default') => {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'academies', academyId, 'data', 'teachers'), {
      teachers, updatedAt: new Date().toISOString()
    });
    return true;
  } catch (e) { return false; }
};

export const loadTeachersFromFirebase = async (academyId = 'default') => {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'academies', academyId, 'data', 'teachers'));
    return snap.exists() ? snap.data().teachers : null;
  } catch (e) { return null; }
};

// ========== 학습 보고서 ==========
export const saveReportToFirebase = async (studentName, reportData, academyId = 'default') => {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'academies', academyId, 'reports', studentName), {
      ...reportData, studentName, updatedAt: new Date().toISOString()
    });
    return true;
  } catch (e) { return false; }
};

export const loadReportFromFirebase = async (studentName, academyId = 'default') => {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'academies', academyId, 'reports', studentName));
    if (!snap.exists()) return null;
    const data = snap.data();
    delete data.studentName; delete data.updatedAt;
    return data;
  } catch (e) { return null; }
};

// ========== 메시지 ==========
export const saveMessagesToFirebase = async (studentName, messages, academyId = 'default') => {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'academies', academyId, 'messages', studentName), {
      messages, updatedAt: new Date().toISOString()
    });
    return true;
  } catch (e) { return false; }
};

export const loadMessagesFromFirebase = async (studentName, academyId = 'default') => {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'academies', academyId, 'messages', studentName));
    return snap.exists() ? snap.data().messages : null;
  } catch (e) { return null; }
};

// ========== 설정 데이터 ==========
export const saveSettingsToFirebase = async (settings, academyId = 'default') => {
  if (!db) return false;
  try {
    await setDoc(doc(db, 'academies', academyId, 'data', 'settings'), {
      ...settings, updatedAt: new Date().toISOString()
    });
    return true;
  } catch (e) { return false; }
};

export const loadSettingsFromFirebase = async (academyId = 'default') => {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'academies', academyId, 'data', 'settings'));
    return snap.exists() ? snap.data() : null;
  } catch (e) { return null; }
};

// ========== 📝 블로그 (학부모 대상 교육 콘텐츠) ==========
// 컬렉션: academies/{academyId}/blog/{slug}
// post = { slug, title, summary, content, coverImage, tags, author, publishedAt, updatedAt, status: 'published'|'draft' }

export const saveBlogPostToFirebase = async (post, academyId = 'default') => {
  if (!db) return false;
  if (!post?.slug) return false;
  try {
    await setDoc(doc(db, 'academies', academyId, 'blog', post.slug), {
      ...post,
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (e) {
    console.error('블로그 저장 실패:', e);
    return false;
  }
};

export const loadBlogPostsFromFirebase = async (academyId = 'default', { onlyPublished = true } = {}) => {
  if (!db) return [];
  try {
    const col = collection(db, 'academies', academyId, 'blog');
    const snap = await getDocs(col);
    const posts = [];
    snap.forEach(d => {
      const data = d.data();
      if (onlyPublished && data.status === 'draft') return;
      posts.push({ ...data, slug: data.slug || d.id });
    });
    // 최신 발행 순
    posts.sort((a, b) => {
      const at = new Date(a.publishedAt || a.updatedAt || 0).getTime();
      const bt = new Date(b.publishedAt || b.updatedAt || 0).getTime();
      return bt - at;
    });
    return posts;
  } catch (e) {
    console.error('블로그 로드 실패:', e);
    return [];
  }
};

export const loadBlogPostFromFirebase = async (slug, academyId = 'default') => {
  if (!db || !slug) return null;
  try {
    const snap = await getDoc(doc(db, 'academies', academyId, 'blog', slug));
    return snap.exists() ? { ...snap.data(), slug: snap.data().slug || snap.id } : null;
  } catch (e) {
    console.error('블로그 단건 로드 실패:', e);
    return null;
  }
};

export const deleteBlogPostFromFirebase = async (slug, academyId = 'default') => {
  if (!db || !slug) return false;
  try {
    await deleteDoc(doc(db, 'academies', academyId, 'blog', slug));
    return true;
  } catch (e) {
    console.error('블로그 삭제 실패:', e);
    return false;
  }
};

// ===== 좋아요 (likeCount는 글 doc에 누적) =====
export const likeBlogPost = async (slug, academyId = 'default') => {
  if (!db || !slug) return false;
  try {
    await setDoc(doc(db, 'academies', academyId, 'blog', slug),
      { likeCount: increment(1), updatedAt: new Date().toISOString() }, { merge: true });
    return true;
  } catch (e) { console.error('좋아요 실패:', e); return false; }
};

export const unlikeBlogPost = async (slug, academyId = 'default') => {
  if (!db || !slug) return false;
  try {
    await setDoc(doc(db, 'academies', academyId, 'blog', slug),
      { likeCount: increment(-1), updatedAt: new Date().toISOString() }, { merge: true });
    return true;
  } catch (e) { console.error('좋아요 취소 실패:', e); return false; }
};

// ===== 댓글 (subcollection blog/{slug}/comments) =====
export const addBlogComment = async (slug, comment, academyId = 'default') => {
  if (!db || !slug || !comment?.content) return null;
  try {
    const id = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 8);
    await setDoc(doc(db, 'academies', academyId, 'blog', slug, 'comments', id), {
      ...comment, id, createdAt: new Date().toISOString(),
    });
    return id;
  } catch (e) { console.error('댓글 추가 실패:', e); return null; }
};

export const loadBlogComments = async (slug, academyId = 'default') => {
  if (!db || !slug) return [];
  try {
    const col = collection(db, 'academies', academyId, 'blog', slug, 'comments');
    const snap = await getDocs(col);
    const comments = [];
    snap.forEach(d => { const v = d.data(); comments.push({ ...v, id: v.id || d.id }); });
    comments.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
    return comments;
  } catch (e) { console.error('댓글 로드 실패:', e); return []; }
};

export const deleteBlogComment = async (slug, commentId, academyId = 'default') => {
  if (!db || !slug || !commentId) return false;
  try {
    await deleteDoc(doc(db, 'academies', academyId, 'blog', slug, 'comments', commentId));
    return true;
  } catch (e) { console.error('댓글 삭제 실패:', e); return false; }
};

// ========== 전체 데이터 동기화 ==========
export const uploadAllDataToFirebase = async (academyId = 'default') => {
  if (!db) return { success: false, message: 'Firebase가 연결되지 않았습니다.' };
  try {
    const studentsData = localStorage.getItem('paran:students');
    if (studentsData) await saveStudentsToFirebase(JSON.parse(studentsData), academyId);
    const keys = Object.keys(localStorage);
    for (const key of keys) {
      if (key.startsWith('report:') || key.startsWith('paran:report:')) {
        const studentName = key.replace('paran:report:', '').replace('report:', '');
        const data = JSON.parse(localStorage.getItem(key));
        if (data) await saveReportToFirebase(studentName, data, academyId);
      }
      if (key.startsWith('paran:messages:')) {
        const studentName = key.replace('paran:messages:', '');
        const data = JSON.parse(localStorage.getItem(key));
        if (data) await saveMessagesToFirebase(studentName, data, academyId);
      }
    }
    return { success: true, message: '모든 데이터가 Firebase에 업로드되었습니다.' };
  } catch (e) {
    return { success: false, message: `업로드 실패: ${e.message}` };
  }
};

export const downloadAllDataFromFirebase = async (academyId = 'default') => {
  if (!db) return { success: false, message: 'Firebase가 연결되지 않았습니다.' };
  try {
    const students = await loadStudentsFromFirebase(academyId);
    if (students) localStorage.setItem('paran:students', JSON.stringify(students));
    const reportsRef = collection(db, 'academies', academyId, 'reports');
    const reportsSnap = await getDocs(reportsRef);
    reportsSnap.forEach(d => {
      const data = d.data(); const name = d.id;
      delete data.studentName; delete data.updatedAt;
      localStorage.setItem(`report:${name}`, JSON.stringify(data));
      localStorage.setItem(`paran:report:${name}`, JSON.stringify(data));
    });
    const messagesRef = collection(db, 'academies', academyId, 'messages');
    const messagesSnap = await getDocs(messagesRef);
    messagesSnap.forEach(d => {
      localStorage.setItem(`paran:messages:${d.id}`, JSON.stringify(d.data().messages));
    });
    return { success: true, message: 'Firebase에서 모든 데이터를 다운로드했습니다.' };
  } catch (e) {
    return { success: false, message: `다운로드 실패: ${e.message}` };
  }
};
