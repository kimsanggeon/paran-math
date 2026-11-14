// GET /api/auth/teachers — 로그인 화면의 선생님 선택 목록 (이름과 id만, 비밀번호 없음)
//   보안 규칙이 로그인 전 teachers 문서 읽기를 막으므로 로그인 화면은 여기서 목록을 받는다.
import { admin } from '../_lib/admin.js';
import { cors } from '../_lib/http.js';
import { loadTeachers } from '../_lib/accounts.js';

export default async function handler(req, res) {
  if (cors(req, res, 'GET, OPTIONS')) return;
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });
  try {
    const { db } = admin();
    const teachers = (await loadTeachers(db)).map((t) => ({ id: String(t.id), name: String(t.name || '') }));
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.status(200).json({ teachers });
  } catch (e) {
    console.error('auth/teachers:', e.message);
    return res.status(503).json({ error: 'unavailable' });
  }
}
