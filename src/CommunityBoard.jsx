// 👪 학부모 게시판 — 학부모가 학원에 남기는 글(공개·비밀글) + 학원 답글 + 원장 공지
//   글은 서버(/api/community)만 읽고 쓴다. 비밀글은 쓴 가정과 학원만 받고, 공개글도 다른 학부모에게는 이름이 가려져 온다.
//   mode: 'parent' (글쓰기·내 글에 추가 글·내 글 삭제) | 'staff' (전체 열람·답글, 원장은 삭제)
import React, { useState, useEffect, useCallback } from 'react';
import { communityApi } from './auth';

const fmt = (iso) => { try { return new Date(iso).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
const waiting = (p) => !p.replies?.length || p.replies[p.replies.length - 1].role !== 'staff';

export default function CommunityBoard({ mode, canReply = true, canDelete = false, notices: noticesProp = null, onWriteNotice = null }) {
  const isParent = mode === 'parent';
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mailReady, setMailReady] = useState(true);
  const [notices, setNotices] = useState(noticesProp || []);
  const [showAllNotices, setShowAllNotices] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [filter, setFilter] = useState('all');
  const [form, setForm] = useState({ title: '', content: '', secret: false });
  const [showForm, setShowForm] = useState(false);
  const [replyText, setReplyText] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const r = await communityApi('list');
      setPosts(r.posts || []);
      if (r.mailReady !== undefined) setMailReady(r.mailReady);
    } catch (e) { setError(e.message); }
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => { if (noticesProp) setNotices(noticesProp); }, [noticesProp]);
  useEffect(() => {
    if (noticesProp || !window.storage) return;
    (async () => {
      try {
        const r = await window.storage.get('paran:notices:director', true);
        const data = r?.value ? (typeof r.value === 'string' ? JSON.parse(r.value) : r.value) : [];
        setNotices((Array.isArray(data) ? data : []).filter((n) => n.enabled !== false));
      } catch (e) {}
    })();
  }, [noticesProp]);

  const replace = (post) => setPosts((list) => list.map((p) => (p.id === post.id ? post : p)));

  const submit = async () => {
    if (busy) return;
    if (!form.title.trim() || !form.content.trim()) { alert('제목과 내용을 입력해 주세요.'); return; }
    setBusy(true);
    try {
      const r = await communityApi('create', form);
      setPosts((list) => [r.post, ...list]);
      setForm({ title: '', content: '', secret: false });
      setShowForm(false);
      setOpenId(r.post.id);
    } catch (e) { alert(e.message); }
    setBusy(false);
  };

  const reply = async (p) => {
    const content = (replyText[p.id] || '').trim();
    if (busy || !content) return;
    setBusy(true);
    try {
      const r = await communityApi('reply', { id: p.id, content });
      replace(r.post);
      setReplyText((t) => ({ ...t, [p.id]: '' }));
    } catch (e) { alert(e.message); }
    setBusy(false);
  };

  const remove = async (p) => {
    if (busy || !window.confirm(`"${p.title}" 글을 삭제할까요?\n답글도 함께 지워지며 되돌릴 수 없습니다.`)) return;
    setBusy(true);
    try {
      await communityApi('delete', { id: p.id });
      setPosts((list) => list.filter((x) => x.id !== p.id));
    } catch (e) { alert(e.message); }
    setBusy(false);
  };

  const sortedNotices = [...notices].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const shownNotices = showAllNotices ? sortedNotices : sortedNotices.slice(0, 3);
  const waitingCount = posts.filter(waiting).length;
  const shown = filter === 'waiting' ? posts.filter(waiting) : filter === 'mine' ? posts.filter((p) => p.mine) : posts;

  return (
    <div className="space-y-4">
      {/* 게시판을 만든 목적 */}
      <div className="bg-white rounded-xl shadow p-4 border-l-4 border-green-500">
        <h3 className="font-bold text-gray-800 mb-2">👪 학부모 게시판을 만든 이유</h3>
        <p className="text-sm text-gray-700 leading-relaxed">
          학부모님의 말씀을 더 가까이에서 듣기 위해 만든 공간입니다. 수업·숙제·학원 운영에 대해 부탁하실 일이나 건의, 궁금한 점을 편하게 남겨 주세요.
        </p>
        <ul className="text-sm text-gray-600 mt-2 space-y-1 list-disc pl-5">
          <li>남기신 글은 원장이 직접 읽고 답글을 드립니다.</li>
          <li>다른 학부모께 보이고 싶지 않은 내용은 <strong>비밀글</strong>로 써 주세요. 학원과 글쓴 가정만 볼 수 있습니다.</li>
          <li>급한 일은 학원으로 직접 연락해 주세요.</li>
        </ul>
      </div>

      {/* 학원 공지 */}
      <div className="bg-white rounded-xl shadow p-4">
        <div className="flex items-center justify-between mb-3 gap-2">
          <h3 className="font-bold text-gray-800">📢 학원 공지</h3>
          {onWriteNotice && (
            <button onClick={onWriteNotice} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700">공지 쓰기</button>
          )}
        </div>
        {sortedNotices.length === 0 ? (
          <p className="text-gray-400 text-sm text-center py-4">등록된 공지가 없습니다.</p>
        ) : (
          <div className="space-y-2">
            {shownNotices.map((n) => (
              <div key={n.id} className={`rounded-lg p-3 border-l-4 ${n.important ? 'bg-red-50 border-red-500' : 'bg-blue-50 border-blue-400'}`}>
                <div className="flex items-center gap-2 flex-wrap mb-0.5">
                  {n.important && <span className="text-xs bg-red-100 text-red-700 px-1.5 py-0.5 rounded-full font-bold">중요</span>}
                  <span className="text-xs text-gray-400">{new Date(n.createdAt).toLocaleDateString('ko-KR')}</span>
                </div>
                <p className="font-bold text-gray-800 text-sm">{n.title}</p>
                <p className="text-sm text-gray-600 mt-0.5 whitespace-pre-wrap break-words">{n.content}</p>
              </div>
            ))}
            {sortedNotices.length > 3 && (
              <button onClick={() => setShowAllNotices((v) => !v)} className="w-full text-sm text-blue-600 font-medium py-1">
                {showAllNotices ? '접기' : `지난 공지 ${sortedNotices.length - 3}건 더 보기`}
              </button>
            )}
          </div>
        )}
        {onWriteNotice && <p className="text-xs text-gray-400 mt-2">공지는 알림장 탭에서 쓰고 고칩니다. 학부모 화면의 대시보드와 이 게시판에 함께 보입니다.</p>}
      </div>

      {/* 글쓰기 (학부모) */}
      {isParent && (
        <div className="bg-white rounded-xl shadow p-4">
          {!showForm ? (
            <button onClick={() => setShowForm(true)} className="w-full py-3 bg-green-600 text-white rounded-lg font-bold hover:bg-green-700">✏️ 학원에 글 남기기</button>
          ) : (
            <div className="space-y-3">
              <h3 className="font-bold text-gray-800">✏️ 학원에 글 남기기</h3>
              <input type="text" value={form.title} maxLength={60} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="제목" className="w-full p-3 border rounded-lg text-sm" />
              <textarea value={form.content} maxLength={2000} rows={6} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="학원에 부탁하실 말씀이나 건의 사항을 자유롭게 적어 주세요." className="w-full p-3 border rounded-lg text-sm" />
              <label className="flex items-start gap-2 p-3 bg-gray-50 rounded-lg cursor-pointer">
                <input type="checkbox" checked={form.secret} onChange={(e) => setForm({ ...form, secret: e.target.checked })} className="mt-0.5 w-4 h-4" />
                <span className="text-sm text-gray-700"><strong>🔒 비밀글</strong>로 쓰기<br /><span className="text-xs text-gray-500">{form.secret ? '학원(원장·선생님)과 우리 가정만 볼 수 있습니다.' : '다른 학부모도 볼 수 있습니다. 이름은 가운데 글자를 가려 표시합니다 (예: 김○린 학부모).'}</span></span>
              </label>
              <div className="flex gap-2">
                <button onClick={() => setShowForm(false)} disabled={busy} className="flex-1 py-2.5 bg-gray-100 text-gray-700 rounded-lg font-medium">취소</button>
                <button onClick={submit} disabled={busy} className="flex-1 py-2.5 bg-green-600 text-white rounded-lg font-bold hover:bg-green-700 disabled:opacity-50">{busy ? '등록 중…' : '등록'}</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 글 목록 */}
      <div className="bg-white rounded-xl shadow p-4">
        <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
          <h3 className="font-bold text-gray-800">👪 학부모 게시판 <span className="text-sm font-normal text-gray-400">{posts.length}건</span></h3>
          <div className="flex gap-1.5 items-center">
            {[['all', '전체'], isParent ? ['mine', '내 글'] : ['waiting', `답변 대기 ${waitingCount}`]].map(([k, label]) => (
              <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1 rounded-full text-xs font-medium ${filter === k ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-600'}`}>{label}</button>
            ))}
            <button onClick={() => { setLoading(true); load(); }} className="px-2 py-1 rounded-full text-xs bg-gray-100 text-gray-600" title="새로 고침">↻</button>
          </div>
        </div>

        {!isParent && !mailReady && (
          <p className="text-xs text-amber-700 bg-amber-50 rounded-lg p-2 mb-3">메일 알림이 아직 설정되지 않았습니다. 새 글은 이 화면에서만 확인할 수 있습니다.</p>
        )}
        {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg p-3 mb-3">{error}</p>}

        {loading ? (
          <p className="text-gray-400 text-center py-8 text-sm">불러오는 중…</p>
        ) : shown.length === 0 ? (
          <p className="text-gray-400 text-center py-8 text-sm">{filter === 'all' ? '아직 글이 없습니다.' : '해당하는 글이 없습니다.'}</p>
        ) : (
          <div className="space-y-2">
            {shown.map((p) => {
              const open = openId === p.id;
              const mayReply = canReply && (isParent ? p.mine : true);
              const mayDelete = isParent ? p.mine : canDelete;
              return (
                <div key={p.id} className={`border rounded-lg ${p.secret ? 'border-amber-200 bg-amber-50/40' : 'border-gray-200'}`}>
                  <button onClick={() => setOpenId(open ? null : p.id)} className="w-full text-left p-3">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      {p.secret && <span className="text-xs bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-full font-bold">🔒 비밀글</span>}
                      {p.mine && <span className="text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full font-bold">내 글</span>}
                      {waiting(p)
                        ? <span className="text-xs bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded-full font-bold">답변 대기</span>
                        : <span className="text-xs bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-full font-bold">답변 완료</span>}
                      <span className="text-xs text-gray-500">{p.author}</span>
                      <span className="text-xs text-gray-400">{fmt(p.createdAt)}</span>
                    </div>
                    <p className="font-bold text-gray-800 text-sm break-words">{p.title}</p>
                    {!open && <p className="text-sm text-gray-500 mt-0.5 truncate">{p.content}</p>}
                  </button>
                  {open && (
                    <div className="px-3 pb-3 space-y-3">
                      <p className="text-sm text-gray-700 whitespace-pre-wrap break-words">{p.content}</p>
                      {p.replies?.length > 0 && (
                        <div className="space-y-2">
                          {p.replies.map((r) => (
                            <div key={r.id} className={`p-3 rounded-lg ${r.role === 'staff' ? 'bg-blue-50 mr-6' : 'bg-green-50 ml-6'}`}>
                              <div className="flex justify-between items-start mb-1 gap-2">
                                <span className={`text-xs font-bold ${r.role === 'staff' ? 'text-blue-700' : 'text-green-700'}`}>{r.role === 'staff' ? `🏫 ${r.by || '몰입관'}` : '글쓴이'}</span>
                                <span className="text-xs text-gray-400">{fmt(r.createdAt)}</span>
                              </div>
                              <p className="text-sm text-gray-700 whitespace-pre-wrap break-words">{r.content}</p>
                            </div>
                          ))}
                        </div>
                      )}
                      {mayReply && (
                        <div className="flex gap-2 items-end">
                          <textarea value={replyText[p.id] || ''} maxLength={1000} rows={2} onChange={(e) => setReplyText((t) => ({ ...t, [p.id]: e.target.value }))} placeholder={isParent ? '추가로 전하실 말씀을 적어 주세요' : '답글을 적어 주세요'} className="flex-1 p-2 border rounded-lg text-sm" />
                          <button onClick={() => reply(p)} disabled={busy || !(replyText[p.id] || '').trim()} className={`px-4 py-2 text-white rounded-lg text-sm font-medium disabled:opacity-40 ${isParent ? 'bg-green-600' : 'bg-blue-600'}`}>{isParent ? '보내기' : '답글'}</button>
                        </div>
                      )}
                      {mayDelete && (
                        <div className="text-right">
                          <button onClick={() => remove(p)} disabled={busy} className="text-xs text-red-500 hover:underline">글 삭제</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
