// 🎫 면제권 사용·취소 — 입실 체크·마무리·몰입관 과제 패널이 함께 쓴다.
//   · 일반 사용: 몰입관 웹앱의 잔여 장수·월 한도·층수 조건을 확인하고 사용 기록을 남긴다 (store.useExemption)
//   · 🎁 선생님 선물: 아주 특별한 경우 선생님이 주는 숙제 면제권 — 학생 면제권을 차감하지 않고 한도도 보지 않는다. 사유 필수.
//   반환: { ok, gift } — ok=false 면 화면 상태를 바꾸지 않는다.
import { askText, askConfirm, notify } from './dialog.js';
const askGiftReason = async (name) => {
  const why = await askText({ title: `🎁 ${name} 학생 선물 면제권`, message: '사유를 적어 주세요 (기록에 남고 원장님이 볼 수 있습니다)', value: '' });
  if (why == null) return null;
  if (!why.trim()) { await notify('사유를 입력해야 선물 면제권을 줄 수 있습니다.'); return null; }
  return why.trim();
};

export async function requestExemption({ store, student, type, date, scope, lessonDate, partial = false, assignmentIds = [], gift = false }) {
  if (!store?.useExemption || !student) return { ok: true, gift: false }; // 데모 모드 — 기록만
  const base = { type, date, scope, lessonDate, partial, assignmentIds };
  try {
    if (gift) {
      const reason = await askGiftReason(student.name);
      if (!reason) return { ok: false };
      await store.useExemption(student, { ...base, gift: true, reason });
      return { ok: true, gift: true };
    }
    const res = await store.useExemption(student, base);
    return { ok: true, gift: !!res.gift };
  } catch (e) {
    const msg = e?.message || '면제권을 처리하지 못했습니다';
    // 숙제 면제권은 조건이 안 될 때 '선생님 선물'로 줄 수 있다 (오답노트 면제권은 선물 없음)
    if (type === 'homework' && e?.canGift) {
      if (await askConfirm(`${msg}\n\n🎁 아주 특별한 경우라면 '선생님 선물 숙제 면제권'으로 처리할 수 있습니다.\n(학생 면제권 차감 없음 · 사유 기록) 선물로 처리할까요?`, { title: '면제권을 쓸 수 없습니다', okLabel: '선물로 처리' })) {
        const reason = await askGiftReason(student.name);
        if (!reason) return { ok: false };
        try { await store.useExemption(student, { ...base, gift: true, reason }); return { ok: true, gift: true }; }
        catch (e2) { await notify(e2?.message || '선물 면제권을 저장하지 못했습니다'); return { ok: false }; }
      }
      return { ok: false };
    }
    await notify(msg);
    return { ok: false };
  }
}

export async function releaseExemption({ store, student, type, date }) {
  if (!store?.cancelExemption || !student) return true;
  try { await store.cancelExemption(student, { type, date }); return true; }
  catch (e) { await notify(e?.message || '면제권 취소를 처리하지 못했습니다'); return false; }
}
