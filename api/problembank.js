// POST /api/problembank — 📚 문제 DB(Supabase 'math-problem-db') 통로
//   Authorization: Bearer <Firebase ID 토큰>  (선생님·원장·최고관리자만)
//   왜 서버를 거치나: 문제 DB 열쇠(PROBLEMBANK_SERVICE_KEY)는 브라우저에 절대 내려가면 안 된다.
//   이 함수만 열쇠를 들고 문제 DB 에 묻고, 결과(유형·오개념·정답 색인)만 돌려준다. 문제 본문은 받지도 주지도 않는다.
//
//   body.action:
//     match { notes:[{ textbook, term, page, number }] } → analysis.match_wrong_notes 결과 (입력 순서 그대로)
//     twins { targets:[{ key, type_id, misconception_ids[] }], exclude:[item_id], perTarget } → analysis.twin_problems (창작 문항 본문)
//
//   🔒 문제 DB 로 보내는 것: 교재 이름·학기(M1-2)·쪽·번호 '만'. 학생 이름·id·연락처는 보내지 않는다
//      (요청에 무엇이 들어오든 아래 cleanNote 가 네 칸만 골라 다시 만든다).
//   환경 변수 (Vercel 에만 넣는다 — 깃·src/ 에 넣지 말 것):
//     PROBLEMBANK_URL          예) https://xxxx.supabase.co
//     PROBLEMBANK_SERVICE_KEY  Supabase 'service_role' 키 (또는 sb_secret_… 비밀 키)
import { admin } from './_lib/admin.js';
import { cors, jsonBody, bearer } from './_lib/http.js';

const ALLOWED = ['teacher', 'director', 'superadmin'];
const MAX_NOTES = 400;
const TERM_RE = /^[EMH][1-6]-[12]$/;

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
const cleanNote = (n) => ({
  textbook: clean(n?.textbook, 60),
  term: TERM_RE.test(String(n?.term || '')) ? String(n.term) : '',
  page: clean(n?.page, 20),
  number: clean(n?.number, 20),
});

function bankConfig() {
  // 주소는 'https://xxxx.supabase.co' 부분만 쓴다 — 대시보드에서 '…/rest/v1/' 까지 복사해 넣어도
  //   경로가 겹치지 않게 (2026-11-14: '/rest/v1' 가 붙은 값 때문에 PGRST125 Invalid path 404 가 났다)
  let url = '';
  try { url = new URL(String(process.env.PROBLEMBANK_URL || '').trim()).origin; } catch { url = ''; }
  const key = String(process.env.PROBLEMBANK_SERVICE_KEY || '').trim();
  return url && key ? { url, key } : null;
}

async function callRpc(cfg, fn, args) {
  const headers = {
    'Content-Type': 'application/json',
    apikey: cfg.key,
    'Content-Profile': 'analysis', // 함수가 analysis 스키마에 있다 (문제 DB Data API 에 노출되어 있어야 함)
  };
  // 예전 형식(JWT, eyJ… 로 시작) 키만 Authorization 에도 싣는다. 새 sb_secret_ 키는 apikey 칸만으로 service_role 이 된다.
  if (cfg.key.startsWith('eyJ')) headers.Authorization = `Bearer ${cfg.key}`;
  const r = await fetch(`${cfg.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(args) });
  const text = await r.text();
  if (!r.ok) {
    const err = new Error(`problembank ${fn} ${r.status}: ${text.slice(0, 300)}`);
    err.status = r.status;
    throw err;
  }
  return text ? JSON.parse(text) : [];
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });

  let auth;
  try { ({ auth } = admin()); } catch { return res.status(503).json({ error: 'unavailable' }); }
  let caller;
  try {
    const idToken = bearer(req);
    if (!idToken) return res.status(401).json({ error: 'unauthenticated' });
    caller = await auth.verifyIdToken(idToken, true);
  } catch { return res.status(401).json({ error: 'unauthenticated' }); }
  if (caller.aid !== 'default' || !ALLOWED.includes(caller.role)) return res.status(403).json({ error: 'forbidden' });

  const cfg = bankConfig();
  if (!cfg) return res.status(503).json({ error: 'not_configured' });

  const body = jsonBody(req);
  try {
    if (body.action === 'match') {
      const list = Array.isArray(body.notes) ? body.notes : null;
      if (!list || !list.length || list.length > MAX_NOTES) return res.status(400).json({ error: 'bad_request' });
      const notes = list.map(cleanNote);
      const rows = await callRpc(cfg, 'match_wrong_notes', { p_notes: notes });
      const results = (Array.isArray(rows) ? rows : []).map((r) => ({
        seq: Number(r.seq),
        status: r.status || '',
        textbookId: r.textbook_id || null,
        page: r.page ?? null,
        printedNo: r.printed_no || null,
        itemId: r.item_id ?? null,
        typeId: r.type_id || null,
        typeName: r.type_name || null,
        difficulty: r.difficulty ?? null,
        answer: r.answer ?? null,
        misconceptions: Array.isArray(r.misconceptions) ? r.misconceptions : [],
        // 2026-11-15 문제 DB 패치로 추가된 칸 (패치 전이면 null): 스캔 누락 쪽 문항은 '검수중'·'수정필요' = 정답 확인 필요
        reviewStatus: r.review_status ?? null,
        matchNote: r.match_note ?? null,
      }));
      return res.status(200).json({ ok: true, results });
    }
    // 쌍둥이 문제 — 오답의 유형·오개념만 보내고(학생 정보 없음), '사용가능' 창작 문항 본문을 받는다
    if (body.action === 'twins') {
      const list = Array.isArray(body.targets) ? body.targets : null;
      if (!list || !list.length || list.length > 200) return res.status(400).json({ error: 'bad_request' });
      const ID_RE = /^[A-Za-z0-9_-]{1,60}$/;
      const targets = list.map((x) => ({
        key: clean(x?.key, 80),
        type_id: ID_RE.test(String(x?.type_id || '')) ? String(x.type_id) : '',
        misconception_ids: (Array.isArray(x?.misconception_ids) ? x.misconception_ids : []).map(String).filter((s) => ID_RE.test(s)).slice(0, 10),
      })).filter((x) => x.key && (x.type_id || x.misconception_ids.length));
      if (!targets.length) return res.status(200).json({ ok: true, results: [] });
      const exclude = (Array.isArray(body.exclude) ? body.exclude : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 2000);
      const per = Math.max(1, Math.min(3, Number(body.perTarget) || 1));
      const rows = await callRpc(cfg, 'twin_problems', { p_targets: targets, p_exclude: exclude, p_per_target: per });
      const results = (Array.isArray(rows) ? rows : []).map((r) => ({
        key: r.key, matchKind: r.match_kind || '', creativeId: r.creative_id ?? null, itemId: r.item_id ?? null, code: r.code || '',
        format: r.format || '', difficulty: r.difficulty ?? null, stem: r.stem_latex || '', choices: Array.isArray(r.choices) ? r.choices : [],
        figureSvg: r.figure_svg || '', answer: r.answer ?? '', solution: r.solution_latex || '', typeName: r.type_name || '',
        misconceptions: Array.isArray(r.misconceptions) ? r.misconceptions : [],
      }));
      return res.status(200).json({ ok: true, results });
    }
    return res.status(400).json({ error: 'bad_request' });
  } catch (e) {
    console.error('api/problembank:', e.message);
    // 문제 DB 에 08_twin_problems.sql 을 아직 실행하지 않았으면 함수가 없다고(404) 온다
    if (/twin_problems 404/.test(e.message)) return res.status(503).json({ error: 'twins_not_installed' });
    return res.status(502).json({ error: 'bank_failed' });
  }
}
