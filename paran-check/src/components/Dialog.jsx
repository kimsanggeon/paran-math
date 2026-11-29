import React, { useEffect, useRef, useState } from 'react';
import { registerDialogHost } from '../lib/dialog.js';

// 🗨️ 앱 안 대화창 — window.prompt / confirm / alert 대신 쓴다.
//    태블릿 홈 화면에 설치한(PWA) 수업체크에서는 브라우저 prompt 가 바로 닫혀 버려 '✎ 시간' 같은 버튼이 아무 반응이 없었다 (2026-10-13).
//    lib/dialog.js 의 askText / askConfirm / notify 가 이 컴포넌트를 통해 답을 돌려준다.
export default function DialogHost() {
  const [dlg, setDlg] = useState(null); // { kind:'text'|'confirm'|'notify', title, message, value, placeholder, resolve }
  const [value, setValue] = useState('');
  const inputRef = useRef(null);
  useEffect(() => registerDialogHost((req) => new Promise((resolve) => { setValue(req.value ?? ''); setDlg({ ...req, resolve }); })), []);
  useEffect(() => { if (dlg?.kind === 'text') setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select?.(); }, 30); }, [dlg]);
  if (!dlg) return null;
  const close = (result) => { const r = dlg.resolve; setDlg(null); r(result); };
  const ok = () => close(dlg.kind === 'text' ? value : true);
  const cancel = () => close(dlg.kind === 'text' ? null : false);
  return (
    <div className="dlg-scrim" onClick={cancel} role="presentation">
      <div className="dlg" role="dialog" aria-modal="true" aria-label={dlg.title || '확인'} onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') cancel(); if (e.key === 'Enter' && dlg.kind !== 'text') ok(); }}>
        {dlg.title && <h3>{dlg.title}</h3>}
        {dlg.message && <p>{dlg.message}</p>}
        {dlg.kind === 'text' && (
          <input ref={inputRef} className="inp" type={dlg.inputType || 'text'} inputMode={dlg.inputMode} value={value} placeholder={dlg.placeholder || ''}
            onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') ok(); }} />
        )}
        <div className="dlg-acts">
          {dlg.kind !== 'notify' && <button type="button" className="btn-ghost" onClick={cancel}>취소</button>}
          <button type="button" className="btn-primary" onClick={ok}>{dlg.okLabel || '확인'}</button>
        </div>
      </div>
    </div>
  );
}
