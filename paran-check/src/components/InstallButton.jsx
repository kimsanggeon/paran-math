import React, { useEffect, useState } from 'react';

// 홈 화면에 설치 — 안드로이드·크롬은 설치 배너, 아이패드/아이폰은 안내 문구
export default function InstallButton() {
  const [prompt, setPrompt] = useState(null);
  const [help, setHelp] = useState(false);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone;

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setPrompt(e); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    const onInstalled = () => setPrompt(null);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (standalone) return null;

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (prompt) {
    return (
      <button type="button" className="btn-top" onClick={async () => {
        prompt.prompt();
        await prompt.userChoice;
        setPrompt(null);
      }}>앱 설치</button>
    );
  }

  if (!isIOS) return null;
  return (
    <span className="install-ios">
      <button type="button" className="btn-top" onClick={() => setHelp((v) => !v)}>앱 설치</button>
      {help && (
        <span className="install-tip" role="status">
          사파리 하단 <b>공유</b> → <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있습니다.
        </span>
      )}
    </span>
  );
}
