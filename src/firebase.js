// Firebase 설정 및 유틸리티
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, connectFirestoreEmulator, onSnapshot, doc, setDoc, getDoc, deleteDoc, updateDoc, deleteField, runTransaction, collection, getDocs, writeBatch, query, where, orderBy, limit, increment, arrayUnion } from 'firebase/firestore';
import { mergeStale, createVersionBook } from './staleMerge';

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
    // 🧪 로컬 테스트 전용 (VITE_USE_EMULATORS=true 로 dev 서버를 켤 때만) — 운영 빌드에는 영향 없음
    if (import.meta.env?.VITE_USE_EMULATORS === 'true' && !window.__paranEmu) {
      window.__paranEmu = true;
      connectFirestoreEmulator(db, '127.0.0.1', 8085);
    }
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
// 🚪 퇴원·전원 상태 보호 — 오래 열어 둔 기기(퇴원 처리 전 명부를 들고 있는 탭)가 저장하면
//    status 없는 옛 레코드가 문서를 덮어 퇴원생이 '등록'으로 되살아났다.
//    기존이 퇴원/전원이고, 새 레코드에 그보다 나중의 '복원' 표식이 없으면 기존 상태를 유지한다.
export const protectGoneStatus = (incoming, existing) => {
  if (!incoming || !existing) return incoming;
  const exGone = existing.status === 'withdrawn' || existing.status === 'transferred';
  const inGone = incoming.status === 'withdrawn' || incoming.status === 'transferred';
  if (!exGone || inGone) return incoming;
  const goneAt = String(existing.withdrawnAt || existing.transferredAt || '');
  const restoredAt = String(incoming.restoredAt || incoming.restoredFromTransferAt || '');
  if (restoredAt && restoredAt >= goneAt) return incoming; // 퇴원 이후에 정식으로 복원한 것
  const out = { ...incoming, status: existing.status };
  ['withdrawnAt', 'withdrawnReason', 'transferredAt', 'transferredTo', 'transferReason'].forEach(k => { if (existing[k] !== undefined) out[k] = existing[k]; });
  return out;
};

export const mergeTowerOnSave = (incoming, existing) => {
  if (!existing?.tower || !incoming) return protectGoneStatus(incoming, existing);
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
      // 🆕 선생님이 삭제(dismissed)한 벌칙도 옛 기기의 '대기'로 되살아나지 않게 보호
      if (e && (e.status === 'given' || e.status === 'completed' || e.status === 'dismissed') && p.status === 'pending') return e;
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
    // 🆕 원장이 명시적으로 복원한 보상(restoredAt)은 used로 되돌리지 않는다.
    //    복원 시각이 사용 시각보다 나중이면 '거절'이 최신 결정이므로 그대로 둔다.
    const restoreWins = (inc, exi) =>
      !!inc?.restoredAt && String(inc.restoredAt) > String(exi?.usedAt || '');
    let mergedRewards = it.rewards.map(r => {
      const e = eMap.get(r.id);
      if (e && e.status === 'used' && r.status !== 'used' && !restoreWins(r, e)) return e;
      return r;
    });
    // 기존 used 보상이 incoming에 id로 존재하지 않으면 보존 (단, 복원된 보상은 제외)
    const iIds = new Set(it.rewards.map(r => r.id));
    const restoredIds = new Set(it.rewards.filter(r => r.restoredAt).map(r => r.id));
    et.rewards.filter(e => e.status === 'used' && !iIds.has(e.id) && !restoredIds.has(e.id)).forEach(e => {
      // 🆕 복원된 보상(restoredAt)은 '재발급본'이 아니라 원장의 최신 결정이므로 대체 대상에서 제외
      const sameMilestoneIdx = mergedRewards.findIndex(r =>
        r.earnedFromMilestone === e.earnedFromMilestone && r.status !== 'used' && !r.restoredAt);
      if (sameMilestoneIdx >= 0) mergedRewards[sameMilestoneIdx] = e; // 재발급본을 used 원본으로 대체
      else if (!mergedRewards.some(r => r.id === e.id)) mergedRewards.push(e);
    });
    // 🆕 '미사용' 보상도 보존 — 앱에는 보상을 지우는 기능이 없다(사용·복원만 있다).
    //    예전엔 incoming에 없으면 그대로 사라져서, 학생이 방금 고른 70층+ 보상이 다른 기기의
    //    낡은 저장 한 번에 지워지고 → 다시 고르고 → 다시 사용 신청하는 일이 반복됐다 (9/19 장정후 80층).
    //    단, 같은 마일스톤·같은 종류가 incoming에 이미 있으면 재발급본이므로 중복으로 넣지 않는다.
    et.rewards.filter(e => e && e.id && e.status !== 'used' && !iIds.has(e.id)).forEach(e => {
      const dupe = mergedRewards.some(r => r.earnedFromMilestone === e.earnedFromMilestone && r.type === e.type);
      if (!dupe) mergedRewards.push(e);
    });
    merged.rewards = mergedRewards;
  }
  // 2-b) 🆕 usedMilestones(내구 사용 원장): union 보존 — 어느 쪽에든 있는 사용 기록은 절대 유실 금지
  //      (rewards 유실→재발급→used 소실→층수 부활 버그의 최종 방어선)
  {
    const iUsed = Array.isArray(it.usedMilestones) ? it.usedMilestones : [];
    const eUsed = Array.isArray(et.usedMilestones) ? et.usedMilestones : [];
    if (iUsed.length > 0 || eUsed.length > 0) {
      // 🆕 같은 마일스톤이 양쪽에 있으면 '나중에 내려진 결정'을 채택한다.
      //    사용(usedAt)과 되돌림(revokedAt)을 시각으로 비교 — 예전엔 무조건 먼저 만난 쪽을
      //    남겨서, 원장이 거절해 지운 사용 기록이 다른 기기의 저장 한 번에 되살아났다.
      const decidedAt = (u) => String(u?.revokedAt || u?.usedAt || '');
      const byM = new Map();
      [...iUsed, ...eUsed].forEach(u => {
        if (!u || u.m === undefined) return;
        const prev = byM.get(u.m);
        if (!prev || decidedAt(u) > decidedAt(prev)) byM.set(u.m, u);
      });
      merged.usedMilestones = [...byM.values()];
    }
  }

  // 3) ticketRequests: 기존이 승인/거절/취소면 pending으로 격하 금지 (승인 부활 버그 차단)
  //    (incoming에 배열이 아예 없으면 기존 유지 — 통째 유실 차단)
  if (!Array.isArray(it.ticketRequests) && Array.isArray(et.ticketRequests) && et.ticketRequests.length > 0) {
    merged.ticketRequests = et.ticketRequests;
  }
  if (Array.isArray(it.ticketRequests) && Array.isArray(et.ticketRequests)) {
    const eMap = new Map(et.ticketRequests.map(r => [r.id, r]));
    const mapped = it.ticketRequests.map(r => {
      const e = eMap.get(r.id);
      if (e && isTicketResolved(e.status) && !isTicketResolved(r.status)) return e;
      return r;
    });
    // 🆕 union — incoming에 없는 기존 신청도 보존한다.
    //    예전엔 incoming으로 통째 교체해서, 다른 화면(보상 사용·포인트 흡수 등)의 저장이
    //    낡은 목록을 들고 오면 방금 올린 사용 신청이 students 컬렉션에서 지워졌다.
    //    그러면 아래 10)의 '근거 동일(길이 그대로)' 판정이 성립해 차감했던 보유 장수까지
    //    원복되고, 학생 화면엔 신청도 차감도 안 보여 "안 눌렸다"며 다시 신청하게 된다.
    //    (실제로 8/25 정지윤 10건·장정후 1건의 중복 신청이 이 경로로 쌓였다)
    //    ※ 신청 취소는 배열에서 빼지 않고 status:'cancelled'로 남기므로 부활하지 않는다.
    const iIds = new Set(it.ticketRequests.map(r => r && r.id));
    const keepFromExisting = et.ticketRequests.filter(r => r && r.id && !iIds.has(r.id));
    merged.ticketRequests = keepFromExisting.length ? [...mapped, ...keepFromExisting] : mapped;
  }
  // 4) mysteryBox: 오픈 기록은 최신/최대 채택 + 🆕 수학자 카드 수집은 union 보존
  //    (예전엔 박스를 통째로 교체해, 옛 캐시 기기가 저장하면 모아둔 카드가 사라졌다.
  //     카드는 한 번 뽑으면 없어지지 않으므로 합집합이 항상 안전하다)
  {
    const eb = et.mysteryBox, ib = it.mysteryBox;
    if (eb || ib) {
      const eCards = Array.isArray(eb?.collection?.cards) ? eb.collection.cards : [];
      const iCards = Array.isArray(ib?.collection?.cards) ? ib.collection.cards : [];
      // 같은 수학자를 여러 장 뽑을 수 있어 id+획득시각으로 식별해 합집합
      const seen = new Set();
      const unionCards = [...eCards, ...iCards].filter(c => {
        if (!c || c.id === undefined) return false;
        const k = `${c.id}__${c.gotAt || ''}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      const eDate = eb?.lastOpenedDate || '';
      const iDate = ib?.lastOpenedDate || '';
      const latestDate = eDate > iDate ? eDate : iDate;
      merged.mysteryBox = {
        ...(eb || {}),
        ...(ib || {}),
        totalOpens: Math.max(Number(eb?.totalOpens) || 0, Number(ib?.totalOpens) || 0),
        collection: { cards: unionCards },
        // 세트 완성 보너스 지급 플래그는 한 번 켜지면 유지 (중복 지급·플래그 유실 차단)
        setCompleteBonusGiven: !!(eb?.setCompleteBonusGiven || ib?.setCompleteBonusGiven),
        ...(latestDate ? { lastOpenedDate: latestDate } : {}),
      };
    }
  }
  // 5) tree: 물주기 유실 방지 — 물방울(waterCount)은 더 큰 쪽 채택, 선물 이력·최근 물주기 보존
  //    (선생님 선물과 학생 자동물주기가 서로를 stale 저장으로 되돌리지 않도록)
  if (et.tree || it.tree) {
    const etTree = et.tree || {};
    const itTree = it.tree || {};
    let mergedTree = { ...itTree };
    // waterCount: 더 큰 값 (선물·물주기 유실 방지). 단, 정원 완성 리셋(0으로 급감)은 존중
    const etWc = Number(etTree.waterCount) || 0;
    const itWc = Number(itTree.waterCount) || 0;
    const etGarden = Number(etTree.gardenCount) || 0;
    const itGarden = Number(itTree.gardenCount) || 0;
    if (itGarden > etGarden) {
      // 정원 완성으로 리셋된 경우 incoming 존중 (새 씨앗)
    } else if (etGarden > itGarden) {
      // 🆕 기존 쪽이 더 최근에 수확한 상태 — incoming은 수확 '이전'의 낡은 나무다.
      //    예전엔 여기서도 waterCount를 max로 잡아, 수확으로 2가 된 나무가 옛 기기의 100으로
      //    되살아났고 학생이 '수확하기'를 한 번 더 눌러 정원·숲 친구·층수 보너스를 이중으로 받았다.
      //    나무의 성장 상태(물방울·주기·심은 날·정원)는 통째로 기존 것을 쓴다.
      mergedTree = {
        ...itTree, ...etTree,
        ...(itTree.forcedWilt !== undefined ? { forcedWilt: itTree.forcedWilt } : {}), // 선생님 시듦/회복은 쓰는 쪽 의도 존중
      };
    } else {
      mergedTree.waterCount = Math.max(etWc, itWc);
      // 🆕 주기 기록(cycle: 스스로/선물/박스 물 · 최악 시듦)은 물이 더 많은 쪽이 더 최근이다.
      //    (incoming이 낡은 쪽이면 cycle도 낡아, 수확 때 숲 친구 판정 근거가 줄어든다)
      if (etWc > itWc && etTree.cycle) mergedTree.cycle = etTree.cycle;
    }
    // giftHistory: 더 긴 쪽 보존 (선물 이력 유실 방지)
    if ((etTree.giftHistory?.length || 0) > (mergedTree.giftHistory?.length || 0)) {
      mergedTree.giftHistory = etTree.giftHistory;
    }
    // lastWateredAt: 더 최근
    if (etTree.lastWateredAt && (!mergedTree.lastWateredAt || etTree.lastWateredAt > mergedTree.lastWateredAt)) {
      mergedTree.lastWateredAt = etTree.lastWateredAt;
    }
    // plantedAt·gardenCount 보존
    mergedTree.plantedAt = mergedTree.plantedAt || etTree.plantedAt;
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
  //    🆕 lessonCheckBonus: 수업체크 앱(질문·설명발표 0.3층)이 학생 문서에 직접 쓰는 값 — 몰입관 웹앱의
  //       낡은 저장이 지우지 못하게 큰 값 유지. (수업체크가 매번 전체 합산으로 다시 쓰므로 감소는 그쪽이 맡는다)
  if (typeof et.lessonCheckBonus === 'number' && (typeof merged.lessonCheckBonus !== 'number' || et.lessonCheckBonus > merged.lessonCheckBonus)) {
    merged.lessonCheckBonus = et.lessonCheckBonus;
    if (et.lessonCheckBonusMeta && !merged.lessonCheckBonusMeta) merged.lessonCheckBonusMeta = et.lessonCheckBonusMeta;
  }
  //    🆕 bonusLog(층수 변화 일지: 박스·나무): append-only → id 기준 union
  if (Array.isArray(et.bonusLog) || Array.isArray(it.bonusLog)) {
    const seen = new Set(); const out = [];
    [...(et.bonusLog || []), ...(it.bonusLog || [])].forEach(x => { const k = x?.id || `${x?.date}|${x?.amount}|${x?.reason}`; if (!seen.has(k)) { seen.add(k); out.push(x); } });
    merged.bonusLog = out.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }
  //    🆕 lessonCheckBonusByDate: 수업체크 앱만 쓰는 날짜별 맵 — 몰입관 웹앱 저장은 기존 값을 그대로 둔다
  if (et.lessonCheckBonusByDate && typeof et.lessonCheckBonusByDate === 'object') {
    merged.lessonCheckBonusByDate = { ...(it.lessonCheckBonusByDate || {}), ...et.lessonCheckBonusByDate };
  }
  //    🎫 lessonCheckExemptions: 수업체크 앱만 쓰는 면제권 사용 기록 — 기존(서버) 값을 그대로 둔다
  //       (수업체크에서 취소하면 서버에서 지워지므로, 몰입관 웹앱의 낡은 사본으로 되살리지 않는다)
  if (et.lessonCheckExemptions && typeof et.lessonCheckExemptions === 'object') merged.lessonCheckExemptions = et.lessonCheckExemptions;
  else if ('lessonCheckExemptions' in merged && !et.lessonCheckExemptions) delete merged.lessonCheckExemptions;
  //    🎫 lessonCheckSettled: 몰입관 웹앱이 차감을 마친 기록 — 한 번 정산하면 되돌리지 않는다 (합집합)
  if (et.lessonCheckSettled || it.lessonCheckSettled) merged.lessonCheckSettled = { ...(et.lessonCheckSettled || {}), ...(it.lessonCheckSettled || {}) };
  //    🆕 lessonCheckTestsByDate: 수업체크 앱만 쓰는 날짜별 테스트 결과 — 같은 규칙
  if (et.lessonCheckTestsByDate && typeof et.lessonCheckTestsByDate === 'object') {
    merged.lessonCheckTestsByDate = { ...(it.lessonCheckTestsByDate || {}), ...et.lessonCheckTestsByDate };
  }
  //    🆕 treeBonus: 나무 완성(100회) 누적 보너스도 증가만 — 완성 보상이 stale 저장에 지워지지 않도록
  if (typeof et.treeBonus === 'number' && (typeof merged.treeBonus !== 'number' || et.treeBonus > merged.treeBonus)) {
    merged.treeBonus = et.treeBonus;
  }
  //    🆕 forest(몰입의 숲 도감): 친구는 한 번 얻으면 없어지지 않으므로 id 기준 union 보존.
  //       (수학자 카드에서 겪은 유실을 반복하지 않도록 처음부터 합집합 병합)
  {
    const ef = et.forest, iF = it.forest;
    if (ef || iF) {
      const eFriends = Array.isArray(ef?.friends) ? ef.friends : [];
      const iFriends = Array.isArray(iF?.friends) ? iF.friends : [];
      const byId = new Map();
      [...eFriends, ...iFriends].forEach(f => {
        if (!f || !f.id) return;
        const prev = byId.get(f.id);
        if (!prev) { byId.set(f.id, { ...f }); return; }
        byId.set(f.id, {
          ...prev, ...f,
          holo: !!(prev.holo || f.holo),
          dupCount: Math.max(Number(prev.dupCount) || 0, Number(f.dupCount) || 0),
          nickname: (f.nickname || prev.nickname || ''),
          gotAt: (prev.gotAt && f.gotAt) ? (prev.gotAt < f.gotAt ? prev.gotAt : f.gotAt) : (prev.gotAt || f.gotAt),
        });
      });
      merged.forest = {
        ...(ef || {}), ...(iF || {}),
        friends: [...byId.values()],
        setCompleteBonusGiven: !!(ef?.setCompleteBonusGiven || iF?.setCompleteBonusGiven),
        // 수호자 배치는 학생의 최근 선택(incoming)을 존중하되, 없으면 기존 유지
        guardianId: (iF && 'guardianId' in iF) ? iF.guardianId : (ef?.guardianId ?? null),
      };
    }
  }
  //    🆕 gardenCount(정원 완성 횟수)는 명예 기록 — 후퇴 금지
  if (et.tree && typeof et.tree.gardenCount === 'number') {
    const eGc = et.tree.gardenCount;
    const mGc = Number(merged.tree?.gardenCount) || 0;
    if (eGc > mGc) merged.tree = { ...(merged.tree || {}), gardenCount: eGc, garden: et.tree.garden || merged.tree?.garden || [], waterCount: Number(et.tree.waterCount) || 0, ...(et.tree.cycle ? { cycle: et.tree.cycle } : {}) };
  }
  //    포인트 3종: 지급 이력(pointHistory)이 더 긴 쪽이 최신 (지급은 append-only)
  if ((et.pointHistory?.length || 0) > (merged.pointHistory?.length || 0)) {
    merged.pointHistory = et.pointHistory;
    merged.manualPoints = et.manualPoints;
    merged.pointBalance = et.pointBalance;
  }
  // 7) 🆕 claimedMilestones: 단조 증가(마일스톤 수령은 취소 없음) → union 보존.
  //    (보유 면제권 30/60/90 + 탑 보상 10/20/… 두 체계가 공유하는 배열이라 유실 시 재수령/오지급 유발)
  {
    const ic = Array.isArray(it.claimedMilestones) ? it.claimedMilestones : [];
    const ec = Array.isArray(et.claimedMilestones) ? et.claimedMilestones : [];
    if (ic.length || ec.length) merged.claimedMilestones = [...new Set([...ic, ...ec])];
  }
  // 8) 🆕 rewardHistory: append-only 지급/사용 로그 → 통째 유실 방지 (더 긴 쪽 보존).
  //    (stale 기기가 빈 배열로 덮어 이력이 사라지는 것 차단 — 잔액 재구성의 근거가 됨)
  if ((et.rewardHistory?.length || 0) > (merged.rewardHistory?.length || 0)) {
    merged.rewardHistory = et.rewardHistory;
  }
  // 9) 🆕 tickets(보유 면제권 카운터): incoming에 객체가 아예 없으면 기존 유지 (통째 유실 차단).
  //    ※ 값 자체(+지급/−사용)는 정당한 증감이 모두 있어 단순 병합 불가 — 객체 소실만 방어.
  if ((!it.tickets || typeof it.tickets !== 'object') && et.tickets && typeof et.tickets === 'object') {
    merged.tickets = et.tickets;
  }
  // 10) 🆕 tickets 하향 방지 — 같은 지급/사용 근거(rewardHistory·ticketRequests 길이)가 그대로인데
  //     카운터만 줄어든 저장은 stale 기기의 되돌림으로 보고 기존값 유지.
  //     (정당한 사용은 ticketRequests가 함께 늘고, 정당한 지급은 rewardHistory가 함께 늘어 통과됨)
  //     ※ rewardHistory 자체는 옛 정책·중복 기록이 섞여 '잔액 근거'로는 쓰지 않는다(과다 지급 위험).
  if (et.tickets && typeof et.tickets === 'object' && merged.tickets && typeof merged.tickets === 'object') {
    const sameEvidence =
      (Array.isArray(merged.rewardHistory) ? merged.rewardHistory.length : 0) <= (Array.isArray(et.rewardHistory) ? et.rewardHistory.length : 0) &&
      (Array.isArray(merged.ticketRequests) ? merged.ticketRequests.length : 0) <= (Array.isArray(et.ticketRequests) ? et.ticketRequests.length : 0);
    if (sameEvidence) {
      merged.tickets = {
        ...merged.tickets,
        homework: Math.max(Number(merged.tickets.homework) || 0, Number(et.tickets.homework) || 0),
        retest: Math.max(Number(merged.tickets.retest) || 0, Number(et.tickets.retest) || 0),
        ...(et.tickets.passEase !== undefined || merged.tickets.passEase !== undefined
          ? { passEase: Math.max(Number(merged.tickets.passEase) || 0, Number(et.tickets.passEase) || 0) }
          : {}),
      };
    }
  }
  // 🆕 tower 최상위 undefined 필드 제거 (Firebase setDoc은 undefined 거부)
  Object.keys(merged).forEach(k => { if (merged[k] === undefined) delete merged[k]; });
  return protectGoneStatus({ ...incoming, tower: merged }, existing);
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
// 🆕 같은 기기의 저장은 '한 줄로' 처리한다.
//    저장 한 번이 [전체 읽기 → 병합 → 쓰기]라 수 초가 걸리는데, 학생이 '보상 선택' 5초 뒤 '사용'을 누르면
//    두 저장이 동시에 돌다가 먼저 시작한(=낡은) 저장이 나중에 도착해 새 저장을 덮어썼다.
//    앞 저장이 끝난 뒤 다음 저장을 시작하면, 뒤 저장은 앞 저장 결과를 읽고 병합하므로 순서가 보장된다.
let __saveChain = Promise.resolve();
// 🛡️ 새 앱 표시 — Firestore 규칙(firestore.rules freshStudentWrite)이 이 값 이상인 저장만 받는다.
//    옛 앱(이 표시 없음)의 통째 저장은 서버가 거부한다. 규칙의 숫자와 함께만 올린다.
export const CLIENT_VER = 20261116; // 20261115 판은 판 표시 없는 옛 저장본으로 덮어쓰는 구멍이 있어 서버에서 차단
// 🛡️ 학생별 '판' 기록 (읽어 온 판·이 기기가 쓴 판의 내용) — src/staleMerge.js
const __versions = createVersionBook(6);
const cloneData = (v) => { try { return structuredClone(v); } catch (e) { return JSON.parse(JSON.stringify(v)); } };
export const saveStudentsToFirebase = (students, academyId = 'default') => {
  const run = () => saveStudentsToFirebaseNow(students, academyId);
  const p = __saveChain.then(run, run);
  __saveChain = p.catch(() => {});
  return p;
};
const saveStudentsToFirebaseNow = async (students, academyId = 'default') => {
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
    const mergedNames = [], blockedNames = [];
    await Promise.all(students.map(student => {
      if (savedNames.has(student.name)) return Promise.resolve(); // 같은 이름 스킵
      savedNames.add(student.name);
      // 기존에 같은 이름의 문서가 있으면 그 docId 사용, 없으면 student.id
      const existingDocId = existingByName[student.name]?.[0];
      const docId = existingDocId || String(student.id);
      const existingData = existingDocId ? existingById[existingDocId] : null;
      const { _v: myLoadedV, ...mine } = student;
      // 🛡️ 낡은 화면 덮어쓰기 방지 (2026-11-15) — 서버본이 이 화면이 읽어 온 판보다 새로우면
      //    이 화면이 바꾼 칸만 서버본 위에 얹는다. 무엇을 바꿨는지 알 수 없으면 이 학생은 쓰지 않는다.
      const myV = myLoadedV ? __versions.effective(student.id, myLoadedV) : null;
      const serverV = existingData?.updatedAt || null;
      let source = mine, conflict = false;
      // 🛡️ 2026-11-15 22:49: 한 달 넘게 안 연 기기가 '판 표시(_v)가 없는 옛 기기 저장본'으로 시작해 35명을 한 달 전 값으로 덮어썼다.
      //    판 표시가 없는 내용은 이미 있는 학생 문서를 덮어쓰지 못한다 (새 학생 등록만 허용).
      if (existingData && serverV && !myLoadedV) { blockedNames.push(student.name); return Promise.resolve(); }
      if (existingData && serverV && myV && serverV !== myV) {
        const base = __versions.base(student.id, myV);
        if (!base) { blockedNames.push(student.name); return Promise.resolve(); }
        const { merged } = mergeStale(existingData, base, mine);
        if (!merged) { skipped++; return Promise.resolve(); }
        source = merged; conflict = true;
      }
      // 🆕 tower 상태 격하 방지 병합 — stale 배열이 최신 처리 상태를 되돌리지 않도록
      const toSave = mergeTowerOnSave(source, existingData);
      const payload = { ...toSave, id: student.id, clientVer: CLIENT_VER }; // 원래 ID 유지 + 새 앱 표시
      delete payload._v;
      // ⚡ 변경 없는 학생은 쓰기 생략 — Firestore 무료 쓰기 할당량(일 20,000건) 보호.
      //    기존에는 누가 무엇을 하든 전체 학생(수십 명)을 매번 덮어써 쓰기가 수십 배 증폭됐고,
      //    할당량이 소진되면 쓰기가 RESOURCE_EXHAUSTED로 거부→무한 재시도되어 저장이 멈추고,
      //    뒤늦게 flush된 stale 쓰기가 최신 데이터를 되돌리는 손상까지 유발했음.
      if (existingData && stableKey(existingData) === stableKey(payload)) { skipped++; return Promise.resolve(); }
      written++;
      const newV = new Date().toISOString();
      return setDoc(doc(db, 'academies', academyId, 'students', docId), {
        ...payload,
        updatedAt: newV
      }).then(() => {
        // 정상 저장이면 '이 화면의 판 → 새 판'을 이어 둔다. 병합 저장은 잇지 않는다(화면이 여전히 낡았으므로).
        if (conflict) mergedNames.push(student.name);
        else __versions.wrote(student.id, myV, newV, cloneData(mine));
      });
    }));
    if (written > 0 || skipped > 0) console.log(`💾 학생 저장: 변경 ${written}명 기록 · ${skipped}명 생략(쓰기 절약)`);
    if (mergedNames.length) console.warn(`🛡️ 다른 기기가 먼저 바꾼 학생 ${mergedNames.length}명 — 이 화면에서 고친 칸만 저장: ${mergedNames.join(', ')}`);
    if (blockedNames.length) console.warn(`🛡️ 다른 기기가 먼저 바꾼 학생 ${blockedNames.length}명 — 낡은 화면이라 저장하지 않음: ${blockedNames.join(', ')}`);
    if ((mergedNames.length || blockedNames.length) && typeof window !== 'undefined' && !window.__staleSaveWarned) {
      window.__staleSaveWarned = true;
      try {
        alert(blockedNames.length
          ? `다른 기기에서 먼저 바뀐 학생이 있어, 이 화면의 오래된 내용으로 덮어쓰지 않았습니다: ${blockedNames.join(', ')}\n화면을 새로고침한 뒤 다시 저장해 주세요.`
          : `다른 기기에서 먼저 바뀐 학생(${mergedNames.join(', ')})은 이 화면에서 고친 부분만 저장했습니다.\n새로고침하면 최신 내용이 보입니다.`);
      } catch (e) { /* 알림 실패는 무시 */ }
    }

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
        const v = data.updatedAt || null;
        delete data.updatedAt;
        // 🛡️ 이 학생 내용이 서버의 어느 판인지 표시하고, 그 판의 내용을 기억한다 (낡은 화면 덮어쓰기 방지용)
        if (v) { __versions.remember(data.id ?? d.id, v, cloneData(data)); data._v = v; }
        students.push(data);
      });
      return students;
    }

    // 🚫 옛 단일 문서(academies/default/data/students, 2026-03-23판) 자동 마이그레이션 제거.
    //    개별 문서 컬렉션이 일시적으로 비어 보이면(네트워크·권한 순간 오류) 3월 명부를
    //    현재 문서 위에 그대로 덮어써서, 2026-09-12 오전 학생 22명의 몰입의 탑·나무가 통째로
    //    사라졌다. 컬렉션이 비어 있으면 '없음'으로 돌려주고 절대 쓰지 않는다.
    //    (옛 문서는 scripts/restore-wiped-towers.mjs 가 백업 키로 옮겨 두었다)
    console.warn('학생 컬렉션이 비어 있음 — 옛 단일 문서로 되돌리지 않고 로컬 캐시를 사용합니다.');
    return null;
  } catch (e) {
    console.error('학생 로드 실패:', e);
    return null;
  }
};

// ========== 선생님 데이터 ==========
// 🔐 비밀번호는 서버(authSecrets, 해시)에만 저장한다 — 화면이 가진 password 칸은 절대 문서에 쓰지 않는다.
//    전환기에는 문서에 옛 평문 비밀번호가 남아 있을 수 있어(옛 버전 앱 로그인용) 그 값은 그대로 보존한다.
//    (scripts/auth-strip-legacy.mjs 가 정리하면 문서에서 password 칸이 모두 사라진다)
export const saveTeachersToFirebase = async (teachers, academyId = 'default') => {
  if (!db) return false;
  try {
    const ref = doc(db, 'academies', academyId, 'data', 'teachers');
    let serverPw = new Map();
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) serverPw = new Map((snap.data().teachers || []).filter(t => t && t.password !== undefined).map(t => [String(t.id), t.password]));
    } catch (e) { /* 못 읽으면 보존할 옛 값 없이 저장 */ }
    const clean = teachers.map(({ password, ...t }) => (serverPw.has(String(t.id)) ? { ...t, password: serverPw.get(String(t.id)) } : t));
    await setDoc(ref, { teachers: clean, updatedAt: new Date().toISOString() });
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

// ========== 🧾 수업체크 기록 읽기 (강사용 수업체크 앱이 쓴 것) ==========
//   별도 앱(https://paran-check.vercel.app)이 academies/{id}/lessonChecks 에 저장한다.
//   여기서는 학생·학부모 화면에 보여주기 위해 '읽기만' 한다.
//   ⚠️ orderBy를 쓰지 않는다 — (studentId, date) 복합 인덱스를 만들지 않아도 되도록
//      studentId 단일 조건으로만 가져와 클라이언트에서 정렬한다. (학생당 문서 수가 적음)
// 📅 수업체크 정식 시행일 — paran-check/src/config/integration.js 의 LAUNCH_DATE 와 같은 값으로 유지
export const LESSON_CHECK_LAUNCH = '2026-10-01';
// 📓 오답노트 '안 푼 개수 누적' 시행일 — paran-check/src/config/checkItems.js WN_BACKLOG_START 와 같은 값 (20개마다 보충 30분)
export const WN_BACKLOG_START = '2026-10-19';
export const WN_BACKLOG_LIMIT = 20;
export const WN_BACKLOG_PENALTY = 30;

// 🆔 앱 학생 id → 학생 문서 id (2026-10-31)
//   학생 8명(박서연·이윤채·장재혁·황서진·박지호·강보경·오수연·방채원)은 명부 블롭의 id(2026-03-24 재발급)와
//   Firestore 학생 문서 id가 다르다. saveStudents 는 이름으로 기존 문서를 재사용하므로 문서 id는 옛 값 그대로이고,
//   수업체크 앱은 반 문서 studentIds(=문서 id)로 학생을 알아 lessonChecks·makeupCredits·학생 문서를 모두 문서 id로 쓴다.
//   → 몰입관 웹앱이 student.id 로 그 컬렉션을 읽으면 0건이 되어 테스트 기록·학부모 수업체크·보충 현황이 비었다.
//   여기서 한 번 풀어 캐시한다: 문서 {id} 가 있으면 그대로, 없으면 students 에서 필드 id == studentId 인 문서를 찾는다.
const studentDocIdCache = new Map();
export const resolveStudentDocId = async (studentId, academyId = 'default') => {
  const key = `${academyId}/${studentId}`;
  if (studentDocIdCache.has(key)) return studentDocIdCache.get(key);
  let out = String(studentId);
  try {
    const d = await getDoc(doc(db, 'academies', academyId, 'students', String(studentId)));
    if (!d.exists()) {
      const q = await getDocs(query(collection(db, 'academies', academyId, 'students'), where('id', '==', String(studentId))));
      if (!q.empty) { out = q.docs[0].id; console.log(`🆔 학생 id 매핑: ${studentId} → 문서 ${out}`); }
    }
  } catch (e) { console.log('학생 문서 id 조회 실패(원래 id 사용):', e?.message || e); }
  studentDocIdCache.set(key, out);
  return out;
};

// 📖 학습 보고서의 학습 내용·과제 → 수업체크 기록 (양방향 연동의 '웹앱 → 수업체크' 쪽)
//   그 날짜의 수업체크 기록이 있을 때만, record.lessons / homeworks / contentDeleted 세 필드만 항목별로 합쳐 쓴다.
//   (기록이 없으면 만들지 않는다 — 수업하지 않은 날에 유령 기록이 생기면 안 된다)
export const pushLessonContentToCheck = async (studentId, entries, merge, academyId = 'default') => {
  if (!db || !studentId || !Array.isArray(entries) || !entries.length) return 0;
  const sid = await resolveStudentDocId(studentId, academyId);
  const snap = await getDocs(query(collection(db, 'academies', academyId, 'lessonChecks'), where('studentId', '==', sid)));
  const byDate = new Map();
  snap.forEach((d) => { byDate.set(String(d.data().date), d.ref); });
  let n = 0;
  for (const { date, lists } of entries) {
    const target = byDate.get(String(date));
    if (!target) continue; // 그 날짜 수업체크 기록이 없으면 만들지 않는다
    await runTransaction(db, async (tx) => {
      const cur = await tx.get(target);
      if (!cur.exists()) return;
      const rec = cur.data().record || {};
      const base = merge.read(rec);
      const a = merge.items(base.lessons, lists.lessons, base.deleted, lists.deleted);
      const b = merge.items(base.homeworks, lists.homeworks, base.deleted, lists.deleted);
      const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, kk) => { o[kk] = x[kk]; return o; }, {}) : x);
      const sameC = canon(a.items) === canon(rec.lessons || []) && canon(b.items) === canon(rec.homeworks || []) && canon(a.del) === canon(rec.contentDeleted || {});
      // 🧪 보고서 시험 → 수업체크 scores (merge.scores 가 있을 때)
      const scores = merge.scores ? merge.scores(rec.scores || {}, lists.scores || {}) : null;
      const sameS = !scores || canon(scores) === canon(rec.scores || {});
      // 📌 다음 수업 예고 — 보고서 쪽이 더 나중에 고쳐졌을 때만
      const pp = lists.plan; const rp = rec.nextPlan || null;
      const planPush = pp && (!rp || (pp.at || 0) > (Number(rp.at) || 0)) ? { date: pp.date, items: pp.items, at: pp.at } : null;
      if (sameC && sameS && !planPush) return;
      // 🎫 다음 숙제를 면제한 날은 숙제 목록을 건드리지 않는다
      tx.update(target, {
        ...(sameC ? {} : { 'record.lessons': a.items, ...(base.exempt ? {} : { 'record.homeworks': b.items }), 'record.contentDeleted': a.del }),
        ...(sameS ? {} : { 'record.scores': scores }),
        ...(planPush ? { 'record.nextPlan': planPush } : {}),
      });
      n += 1;
    });
  }
  return n;
};

// 🎫 숙제 면제권 사용 기록 — 수업체크 앱(firebaseStore.useExemption)과 같은 규칙·같은 문서.
//   학생 문서 tower.lessonCheckExemptions.{LC-hw-과제를 낸 날} 에 '사용 기록'만 남긴다.
//   실제 장수 차감은 App.jsx settleLessonCheckExemptions 가 다음 불러오기 때 한다 (같은 날 과제는 몇 개를 면제해도 1장).
const hwExemptBalance = async (studentId, academyId) => {
  const snap = await getDoc(doc(db, 'academies', academyId, 'students', await resolveStudentDocId(studentId, academyId)));
  if (!snap.exists()) throw new Error('학생 정보를 찾지 못했습니다');
  const tw = snap.data().tower || {};
  const uses = tw.lessonCheckExemptions || {};
  const settled = tw.lessonCheckSettled || {};
  const ym = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 7);
  const nowYm = ym(Date.now());
  const openHw = Object.values(uses).filter((u) => u && !settled[u.id] && !u.gift && u.type === 'homework');
  const rewards = (tw.rewards || []).filter((x) => x && x.type === 'homework-exempt' && x.status === 'available');
  let monthHw = 0;
  (tw.rewards || []).forEach((x) => { if (x?.status === 'used' && x.usedAt && x.type === 'homework-exempt' && ym(x.usedAt) === nowYm) monthHw += 1; });
  (tw.ticketRequests || []).forEach((x) => {
    if (!x || x.status === 'denied' || x.status === 'cancelled' || x.type !== 'homework' || x.gift || x.viaReward) return;
    if (x.requestedAt && ym(x.requestedAt) === nowYm) monthHw += 1;
  });
  openHw.forEach((u) => { if (u.usedAt && ym(u.usedAt) === nowYm) monthHw += 1; });
  const tickets = Number(tw.tickets?.homework) || 0;
  const ticketsLeft = Math.max(0, tickets - openHw.length);
  return {
    homework: ticketsLeft + Math.max(0, rewards.length - Math.max(0, openHw.length - tickets)),
    tickets, ticketsLeft, hwReward: rewards[0] || null, monthHw, monthLimit: 2, floor: Number(tw.currentFloor) || 0, uses, settled,
  };
};
// 반환 { id, already, gift }. 조건이 안 되면 e.canGift=true 인 오류를 던진다 (선생님 선물로 다시 시도 가능).
export const useHomeworkExemption = async (student, { date, lessonDate = '', assignmentIds = [], gift = false, reason = '', by = '' }, academyId = 'default') => {
  if (!db || !student?.id) throw new Error('서버에 연결되지 않았습니다');
  const id = `LC-hw-${date}`;
  const bal = await hwExemptBalance(student.id, academyId);
  if (bal.uses[id]) return { id, already: true, gift: !!bal.uses[id].gift };
  const fail = (msg) => { const e = new Error(msg); e.canGift = true; return e; };
  if (!gift) {
    if (bal.monthHw >= bal.monthLimit) throw fail(`🗓️ ${student.name} 학생은 이번 달 숙제 면제권을 이미 ${bal.monthHw}번 썼습니다.\n숙제 면제권은 한 달에 ${bal.monthLimit}번까지만 쓸 수 있습니다.`);
    if (bal.homework <= 0) throw fail(`${student.name} 학생은 쓸 수 있는 숙제 면제권이 없습니다.\n(보유 면제권 ${bal.tickets}장 · 탑 보상 숙제 면제권 없음)`);
    if (bal.ticketsLeft <= 0) {
      const cost = Number(bal.hwReward?.floorCost) || 30;
      if (cost > bal.floor + 0.001) throw fail(`${student.name} 학생은 보유 면제권이 없어 탑 보상 숙제 면제권을 써야 하는데,\n사용 시 -${cost}층이 차감됩니다. 현재 ${bal.floor}층이라 층수가 부족합니다.`);
    }
  } else if (!String(reason).trim()) {
    throw new Error('선생님 선물 면제권은 사유를 적어야 합니다.');
  }
  await updateDoc(doc(db, 'academies', academyId, 'students', await resolveStudentDocId(student.id, academyId)), {
    [`tower.lessonCheckExemptions.${id}`]: {
      id, type: 'homework', date, scope: 'partial', lessonDate, partial: true, assignmentIds: (assignmentIds || []).map(String),
      usedAt: new Date().toISOString(), by, app: 'main',
      ...(gift ? { gift: true, reason: String(reason).trim() } : {}),
    },
  });
  return { id, already: false, gift: !!gift };
};
export const cancelHomeworkExemption = async (student, date, academyId = 'default') => {
  if (!db || !student?.id) throw new Error('서버에 연결되지 않았습니다');
  const id = `LC-hw-${date}`;
  const bal = await hwExemptBalance(student.id, academyId);
  if (!bal.uses[id]) return { id, removed: false };
  if (bal.settled[id] && !bal.uses[id].gift) throw new Error('이 면제권은 이미 차감 처리됐습니다.\n되돌리려면 원장님이 면제권을 다시 지급해 주세요.');
  await updateDoc(doc(db, 'academies', academyId, 'students', await resolveStudentDocId(student.id, academyId)), { [`tower.lessonCheckExemptions.${id}`]: deleteField() });
  return { id, removed: true };
};
// ⏳ 보충 완료·감면 기록 — 수업체크 앱(clearMakeup)과 같은 문서·같은 형식
//   type: 'done' 보충 수업을 마침 | 'waive' 특별한 사정으로 감면(사유 필수)
export const recordMakeupCredit = async (studentId, minutes, type = 'done', reason = '', by = '', academyId = 'default') => {
  if (!db || !studentId) return false;
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  if (!m) return false;
  await setDoc(doc(db, 'academies', academyId, 'makeupCredits', await resolveStudentDocId(studentId, academyId)), {
    clearedMin: increment(m),
    [type === 'waive' ? 'waivedMin' : 'doneMin']: increment(m),
    history: arrayUnion({ at: new Date().toISOString(), min: m, type, reason: reason || '', by: by || '', app: 'main' }),
    lastClearedAt: new Date().toISOString(),
  }, { merge: true });
  return true;
};

// ⏳ 누적 보충 시간 — 수업체크 앱과 같은 규칙: 최근 56일(시행일 이후) 보충 합계 − 보충 완료(makeupCredits)
export const loadMakeupStatus = async (studentId, academyId = 'default') => {
  if (!db || !studentId) return null;
  try {
    const kst = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
    const since56 = kst(Date.now() - 56 * 86400000);
    const since = since56 > LESSON_CHECK_LAUNCH ? since56 : LESSON_CHECK_LAUNCH;
    const sid = await resolveStudentDocId(studentId, academyId);
    const snap = await getDocs(query(collection(db, 'academies', academyId, 'lessonChecks'), where('studentId', '==', sid)));
    let total = 0; const items = [];
    // 📓 오답노트 누적 (시행일 이후 전체) — 작성·다시 풀기 개수 + 날짜별 현황(rows) + 밀림 누적(backlog)
    const wn = { write: 0, writeTotal: 0, solve: 0, solveTotal: 0, lessons: 0, rows: [], backlog: 0, backlogMin: 0 };
    snap.forEach(d => {
      const v = d.data();
      if (String(v.date || '') >= LESSON_CHECK_LAUNCH && v.summary?.attendance) {
        const w = v.summary?.wrongNoteWrite || {}, s = v.summary?.wrongNoteSolve || {};
        wn.write += Math.min(Number(w.done) || 0, Number(w.total) || Infinity); wn.writeTotal += Number(w.total) || 0;
        wn.solve += Math.min(Number(s.done) || 0, Number(s.total) || Infinity); wn.solveTotal += Number(s.total) || 0;
        wn.lessons += 1;
        wn.rows.push({ date: String(v.date), writeTotal: Number(w.total) || 0, writeDone: Number(w.done) || 0, solveTotal: Number(s.total) || 0, solveDone: Number(s.done) || 0,
          backlogMin: Number(v.summary?.wrongNoteBacklog?.min) || 0, backlogCount: Number(v.summary?.wrongNoteBacklog?.count) || 0, adjust: Number(v.summary?.wrongNoteAdjust) || 0, wrongNote: v.summary?.wrongNote || null, absent: v.summary?.attendance === 'absent' });
      }
      if (String(v.date || '') < since) return;
      const m = Number(v.summary?.penaltyMin) || 0;
      if (m) { total += m; items.push({ date: v.date, min: m }); }
    });
    const cd = await getDoc(doc(db, 'academies', academyId, 'makeupCredits', sid));
    const c = cd.exists() ? cd.data() : {};
    const cleared = Number(c.clearedMin) || 0;
    const waived = Number(c.waivedMin) || 0;
    const done = Number(c.doneMin) || Math.max(0, cleared - waived);
    const history = (Array.isArray(c.history) ? c.history : []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
    // 📓 밀림 누적 — 수업체크 앱(computeBacklog/buildWrongNoteRows)과 같은 규칙: WN_BACKLOG_START 부터, 보충이 붙은 날 다음부터 0
    wn.rows.sort((a, b) => a.date.localeCompare(b.date));
    let run = 0;
    wn.rows.forEach(x => {
      if (x.date < WN_BACKLOG_START || x.absent) { x.backlog = null; return; }
      run = Math.max(0, run + (x.solveTotal - x.solveDone) - (x.adjust || 0));
      x.backlog = x.backlogMin > 0 ? (x.backlogCount || run) : run;
      wn.backlogMin += x.backlogMin;
      if (x.backlogMin > 0) run = 0;
    });
    wn.backlog = run; wn.rows.reverse();
    wn.cleared = Number(c.wnClearedMin) || 0;
    return { total, cleared, done, waived, history, left: Math.max(0, total - cleared), items: items.sort((a, b) => b.date.localeCompare(a.date)), since, wn };
  } catch (e) { console.log('보충 시간 로드 오류(무시):', e?.message || e); return null; }
};

// includePractice: 선생님 화면(학습 보고서)에서는 시행일 이전 연습 기록도 보여 준다 (학생·학부모 화면은 제외 유지)
// 실시간 구독판 — 학습 보고서 편집 화면용. 보고서를 열어 둔 채 수업체크에서 고쳐도 바로 반영된다. 반환: 구독 해제 함수
export const subscribeLessonChecksFor = (studentId, cb, academyId = 'default') => {
  if (!db || !studentId) { cb([]); return () => {}; }
  let unsub = null; let stopped = false;
  resolveStudentDocId(studentId, academyId).then((sid) => {
    if (stopped) return;
    const q = query(collection(db, 'academies', academyId, 'lessonChecks'), where('studentId', '==', sid));
    unsub = onSnapshot(q, (snap) => {
      const rows = [];
      snap.forEach(d => rows.push({ id: d.id, ...d.data() }));
      cb(rows.sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))));
    }, (e) => { console.log('수업체크 구독 오류:', e?.message || e); cb([]); });
  });
  return () => { stopped = true; if (unsub) unsub(); };
};

export const loadLessonChecksFor = async (studentId, days = 7, academyId = 'default', { includePractice = false } = {}) => {
  if (!db || !studentId) return [];
  try {
    const q = query(
      collection(db, 'academies', academyId, 'lessonChecks'),
      where('studentId', '==', await resolveStudentDocId(studentId, academyId)),
    );
    const snap = await getDocs(q);
    const rows = [];
    snap.forEach(d => rows.push({ id: d.id, ...d.data() }));
    return rows
      .filter(r => includePractice || String(r.date || '') >= LESSON_CHECK_LAUNCH) // 정식 시행 전(연습) 기록은 학생·학부모에게 보이지 않는다
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
      .slice(0, days);
  } catch (e) {
    console.log('수업체크 기록 로드 오류(무시):', e?.message || e);
    return [];
  }
};


// ========== 🌐 랜딩 페이지 문구 (공개 문서) + 편집 권한 ==========
//   · academies/default/public/landing      — 누구나 읽기(로그인 전 방문자도 봐야 함), 원장·지정 선생님만 쓰기
//   · academies/default/data/landingEditors — { teacherIds: ['teacher_…'], uids: ['t_teacher_…'], names: [...] } 원장만 쓰기
//   (보안 규칙: firestore.rules 의 /public/{docId} 블록 참고)
export const loadLandingFromFirebase = async (academyId = 'default') => {
  if (!db) return null;
  try {
    const snap = await getDoc(doc(db, 'academies', academyId, 'public', 'landing'));
    if (!snap.exists()) return null;
    const v = snap.data().value;
    return typeof v === 'string' ? JSON.parse(v) : (v || null);
  } catch (e) { return null; }
};
export const saveLandingToFirebase = async (content, by = '', academyId = 'default') => {
  if (!db) throw new Error('서버에 연결되지 않았습니다');
  await setDoc(doc(db, 'academies', academyId, 'public', 'landing'), {
    value: JSON.stringify(content || {}), updatedAt: new Date().toISOString(), updatedBy: by || '',
  });
  return true;
};
export const loadLandingEditors = async (academyId = 'default') => {
  if (!db) return { teacherIds: [], names: [] };
  try {
    const snap = await getDoc(doc(db, 'academies', academyId, 'data', 'landingEditors'));
    const d = snap.exists() ? snap.data() : {};
    return { teacherIds: Array.isArray(d.teacherIds) ? d.teacherIds : [], names: Array.isArray(d.names) ? d.names : [] };
  } catch (e) { return { teacherIds: [], names: [] }; }
};
export const saveLandingEditors = async (teachers, academyId = 'default') => {
  if (!db) throw new Error('서버에 연결되지 않았습니다');
  const list = (teachers || []).filter(t => t && t.id);
  await setDoc(doc(db, 'academies', academyId, 'data', 'landingEditors'), {
    teacherIds: list.map(t => String(t.id)),
    uids: list.map(t => `t_${t.id}`), // 로그인 서버가 발급하는 선생님 uid 형식 — 보안 규칙이 이 목록을 본다
    names: list.map(t => t.name || ''),
    updatedAt: new Date().toISOString(),
  });
  return true;
};


// ========== 📄 수업 정밀 보고서 공개 링크 ==========
//   academies/default/shared/{token} — 수업체크 앱이 만든 '그날 수업 사본'. 주소(token)를 아는 사람만 get 가능.
export const loadSharedLessonReport = async (token, academyId = 'default') => {
  if (!db || !token || !/^[A-Za-z0-9_-]{16,64}$/.test(String(token))) return null;
  try {
    const snap = await getDoc(doc(db, 'academies', academyId, 'shared', String(token)));
    if (!snap.exists()) return null;
    const v = snap.data().value;
    return typeof v === 'string' ? JSON.parse(v) : null;
  } catch (e) { console.log('공유 보고서 로드 오류:', e?.message || e); return null; }
};
// 🧭 진단 결과(수학 불안·학습 유형) 학부모 공개 링크 — 같은 shared/{token} 에 사본을 둔다 (/api/r/{token} 이 그린다)
export const saveSharedDoc = async (token, payload, meta = {}, academyId = 'default') => {
  if (!db) throw new Error('서버에 연결되지 않았습니다');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(String(token))) throw new Error('링크 주소를 만들지 못했습니다');
  await setDoc(doc(db, 'academies', academyId, 'shared', String(token)), {
    value: JSON.stringify(payload), studentName: payload.studentName || '', date: String(payload.createdAt || '').slice(0, 10),
    createdAt: payload.createdAt, expiresAt: payload.expiresAt, by: meta.by || '',
    ogTitle: meta.ogTitle || '', ogDescription: meta.ogDescription || '',
  });
  return true;
};
