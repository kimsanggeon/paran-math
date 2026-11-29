// POST /api/community — 👪 학부모 커뮤니티 (학부모가 학원에 남기는 글 · 비밀글 · 학원 답글)
//   Authorization: Bearer <Firebase ID 토큰>
//   왜 서버를 거치나: 비밀글은 '쓴 가정과 학원'만 읽어야 하고, 공개글도 다른 학부모에게는 이름을 가려야 한다.
//   브라우저가 Firestore 를 직접 읽으면 가려 줄 수 없으므로, community 컬렉션은 보안 규칙으로 전부 막고 이 함수만 드나든다.
//   body.action:
//     list                              → 학부모: 공개글 + 내 글 / 선생님·원장: 전체
//     create { title, content, secret } → 학부모만. 저장 뒤 원장에게 메일 알림
//     reply  { id, content }            → 선생님·원장(답글) 또는 그 글을 쓴 학부모(추가 글)
//     delete { id }                     → 글쓴이 또는 원장·최고관리자
//   메일(선택): 환경변수 RESEND_API_KEY · COMMUNITY_NOTIFY_TO 가 있을 때만 보낸다. 없으면 글만 저장된다.
import { admin } from './_lib/admin.js';
import { cors, jsonBody, bearer } from './_lib/http.js';

const STAFF = ['teacher', 'director', 'director-readonly', 'superadmin'];
const STAFF_WRITERS = ['teacher', 'director', 'superadmin'];
const MANAGERS = ['director', 'superadmin'];
const MAX_TITLE = 60, MAX_CONTENT = 2000, MAX_REPLY = 1000, MAX_REPLIES = 50, DAILY_LIMIT = 10, LIST_LIMIT = 300;

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// 다른 학부모에게 보이는 이름: 김아린 → 김○린, 이산 → 이○
export const maskName = (n) => { const a = Array.from(String(n || '')); return a.length <= 1 ? '○' : a.length === 2 ? `${a[0]}○` : `${a[0]}${'○'.repeat(a.length - 2)}${a[a.length - 1]}`; };

// 답글에 붙는 이름 — 토큰에서만 정한다 (브라우저가 보낸 이름은 믿지 않는다)
const staffLabel = (c) => (c.role === 'teacher' ? `${clean(c.nm, 18) || '담당'} 선생님` : c.role === 'director' ? '원장' : '몰입관');

const col = (db) => db.collection('academies').doc('default').collection('community');

function view(id, d, { staff, sid }) {
  const mine = !staff && String(d.sid) === String(sid);
  return {
    id, title: d.title, content: d.content, secret: !!d.secret, mine,
    author: `${staff || mine ? d.studentName : maskName(d.studentName)} 학부모`,
    ...(staff ? { sid: String(d.sid), mail: d.mail || '' } : {}),
    createdAt: d.createdAt, updatedAt: d.updatedAt || d.createdAt,
    replies: (d.replies || []).map((r) => ({ id: r.id, role: r.role, by: r.role === 'staff' ? (r.by || '몰입관') : '', content: r.content, createdAt: r.createdAt })),
  };
}

async function sendMail({ subject, lines, body }) {
  const key = process.env.RESEND_API_KEY, to = process.env.COMMUNITY_NOTIFY_TO;
  if (!key || !to) return 'skipped';
  try {
    const html = `<div style="font-family:'Malgun Gothic',sans-serif;font-size:15px;color:#1b2740;line-height:1.7">
<p style="margin:0 0 12px;font-weight:700;color:#0f1f3d">파란수학학원 몰입관 · 학부모 커뮤니티</p>
${lines.map(([k, v]) => `<p style="margin:0"><span style="color:#6b7590">${esc(k)}</span> ${esc(v)}</p>`).join('')}
<div style="margin:14px 0;padding:14px 16px;background:#f4f6fa;border-left:4px solid #c6a969;white-space:pre-wrap">${esc(body)}</div>
<p style="margin:0"><a href="https://paran-math.vercel.app/" style="color:#0f1f3d;font-weight:700">몰입관 웹앱에서 답글 달기 →</a></p></div>`;
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.COMMUNITY_NOTIFY_FROM || '몰입관 웹앱 <onboarding@resend.dev>',
        to: to.split(',').map((s) => s.trim()).filter(Boolean), subject, html,
      }),
    });
    if (!r.ok) { console.error('community mail:', r.status, (await r.text().catch(() => '')).slice(0, 300)); return 'failed'; }
    return 'sent';
  } catch (e) { console.error('community mail:', e?.message); return 'failed'; }
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  let db, auth;
  try { ({ db, auth } = admin()); } catch (e) { return res.status(503).json({ error: 'unavailable' }); }

  let caller;
  try {
    const idToken = bearer(req);
    if (!idToken) return res.status(401).json({ error: 'unauthenticated' });
    caller = await auth.verifyIdToken(idToken, true);
  } catch { return res.status(401).json({ error: 'unauthenticated' }); }
  const role = caller.role;
  const staff = STAFF.includes(role);
  const parent = role === 'parent' && caller.sid != null && caller.sid !== '';
  if (caller.aid !== 'default' || (!staff && !parent)) return res.status(403).json({ error: 'forbidden' });
  const sid = parent ? String(caller.sid) : null;
  const who = { staff, sid };
  const body = jsonBody(req);
  const now = new Date().toISOString();

  try {
    if (body.action === 'list') {
      const snap = await col(db).orderBy('createdAt', 'desc').limit(LIST_LIMIT).get();
      const posts = [];
      snap.forEach((d) => { const v = d.data(); if (staff || !v.secret || String(v.sid) === sid) posts.push(view(d.id, v, who)); });
      return res.status(200).json({ ok: true, posts, mailReady: staff ? !!(process.env.RESEND_API_KEY && process.env.COMMUNITY_NOTIFY_TO) : undefined });
    }

    if (body.action === 'create') {
      if (!parent) return res.status(403).json({ error: 'forbidden' });
      const title = clean(body.title, MAX_TITLE), content = clean(body.content, MAX_CONTENT);
      if (!title || !content) return res.status(400).json({ error: 'bad_request' });
      const mineSnap = await col(db).where('sid', '==', sid).get();
      let today = 0;
      mineSnap.forEach((d) => { if (Date.now() - Date.parse(d.data().createdAt || 0) < 86400000) today++; });
      if (today >= DAILY_LIMIT) return res.status(429).json({ error: 'too_many' });
      const studentName = clean(caller.nm, 40) || '학생';
      const ref = col(db).doc();
      const data = { sid, studentName, title, content, secret: body.secret === true, createdAt: now, updatedAt: now, replies: [], mail: '' };
      await ref.set(data);
      data.mail = await sendMail({
        subject: `[몰입관 학부모 글${data.secret ? '·비밀글' : ''}] ${studentName} 학부모 — ${title}`,
        lines: [['작성', `${studentName} 학부모${data.secret ? ' (비밀글)' : ''}`], ['제목', title]], body: content,
      });
      await ref.update({ mail: data.mail }).catch(() => {});
      return res.status(200).json({ ok: true, post: view(ref.id, data, who) });
    }

    const id = clean(body.id, 80);
    if (!id || id.includes('/')) return res.status(400).json({ error: 'bad_request' });
    const ref = col(db).doc(id);

    if (body.action === 'reply') {
      const content = clean(body.content, MAX_REPLY);
      if (!content) return res.status(400).json({ error: 'bad_request' });
      if (staff && !STAFF_WRITERS.includes(role)) return res.status(403).json({ error: 'forbidden' });
      const out = await db.runTransaction(async (tx) => {
        const s = await tx.get(ref);
        if (!s.exists) return { status: 404 };
        const d = s.data();
        if (!staff && String(d.sid) !== sid) return { status: 403 };
        if ((d.replies || []).length >= MAX_REPLIES) return { status: 429 };
        const reply = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          role: staff ? 'staff' : 'parent', by: staff ? staffLabel(caller) : d.studentName,
          uid: caller.uid, content, createdAt: now,
        };
        const next = { ...d, replies: [...(d.replies || []), reply], updatedAt: now };
        tx.update(ref, { replies: next.replies, updatedAt: now });
        return { status: 200, next };
      });
      if (out.status !== 200) return res.status(out.status).json({ error: out.status === 404 ? 'not_found' : out.status === 429 ? 'too_many' : 'forbidden' });
      if (!staff) {
        await sendMail({
          subject: `[몰입관 학부모 추가 글] ${out.next.studentName} 학부모 — ${out.next.title}`,
          lines: [['작성', `${out.next.studentName} 학부모${out.next.secret ? ' (비밀글)' : ''}`], ['원래 글', out.next.title]], body: content,
        });
      }
      return res.status(200).json({ ok: true, post: view(id, out.next, who) });
    }

    if (body.action === 'delete') {
      const s = await ref.get();
      if (!s.exists) return res.status(200).json({ ok: true });
      const owner = parent && String(s.data().sid) === sid;
      if (!owner && !MANAGERS.includes(role)) return res.status(403).json({ error: 'forbidden' });
      await ref.delete();
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'bad_request' });
  } catch (e) {
    console.error('community:', e);
    return res.status(503).json({ error: 'unavailable' });
  }
}
