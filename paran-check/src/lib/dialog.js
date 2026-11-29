// 🗨️ 앱 안 대화창 호출부 — 화면(components/Dialog.jsx)이 떠 있으면 그쪽으로, 아니면 브라우저 창으로.
//    모두 Promise 를 돌려주므로 호출하는 쪽은 await 로 받는다.
let host = null;
export const registerDialogHost = (fn) => { host = fn; return () => { if (host === fn) host = null; }; };

// 글 입력 — 취소하면 null
export async function askText({ title, message, value = '', placeholder = '', inputType, inputMode, okLabel } = {}) {
  if (host) return host({ kind: 'text', title, message, value, placeholder, inputType, inputMode, okLabel });
  const v = window.prompt([title, message].filter(Boolean).join('\n'), value);
  return v == null ? null : v;
}
// 예/아니오 — true/false
export async function askConfirm(message, { title, okLabel } = {}) {
  if (host) return host({ kind: 'confirm', title, message, okLabel });
  return window.confirm(message);
}
// 알림
export async function notify(message, { title } = {}) {
  if (host) { await host({ kind: 'notify', title, message }); return; }
  window.alert(message);
}
