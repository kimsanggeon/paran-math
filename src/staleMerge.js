// 🛡️ 낡은 화면의 덮어쓰기 방지 — 학생 문서 3-way 병합 (순수 함수, Firestore 없음)
//   2026-11-15: 오래 열어 둔 기기가 '저장 전' 사본으로 학생 문서를 통째로 다시 써서,
//   다른 기기에서 막 넣은 오답 530개와 탑 층수(189.5→137.5)가 사라졌다.
//   저장할 때 서버본이 '이 화면이 읽어 온 판'보다 새로우면, 이 화면이 실제로 바꾼 칸만 서버본 위에 얹는다.
//     base   = 이 화면이 읽어 온(또는 마지막으로 쓴) 판의 내용
//     mine   = 지금 저장하려는 내용
//     server = 지금 서버에 있는 내용 (더 새 판)

// 비교·병합에서 빼는 칸 — 버전 표시, 저장 시각, 비밀번호 잠금값
export const META_KEYS = ['_v', 'updatedAt', 'studentPassword', 'parentPassword'];

export const stableKey = (obj) => {
  const norm = (v) => {
    if (v === undefined) return null;
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(norm);
    const out = {};
    Object.keys(v).sort().forEach((k) => { if (k !== 'updatedAt') out[k] = norm(v[k]); });
    return out;
  };
  try { return JSON.stringify(norm(obj)); } catch (e) { return Math.random().toString(); }
};

// base → mine 사이에 바뀐 최상위 칸 이름
export function changedKeys(base, mine) {
  const keys = new Set([...Object.keys(base || {}), ...Object.keys(mine || {})]);
  return [...keys].filter((k) => !META_KEYS.includes(k) && stableKey((base || {})[k]) !== stableKey((mine || {})[k]));
}

// 서버본 위에 '이 화면이 바꾼 칸'만 얹은 결과 (바꾼 칸이 없으면 null = 쓸 필요 없음)
export function mergeStale(server, base, mine) {
  const keys = changedKeys(base, mine);
  if (!keys.length) return { merged: null, keys };
  const merged = { ...server };
  keys.forEach((k) => { if (mine[k] === undefined) delete merged[k]; else merged[k] = mine[k]; });
  META_KEYS.forEach((k) => { if (k !== 'studentPassword' && k !== 'parentPassword') delete merged[k]; });
  return { merged, keys };
}

// 학생별 '판' 기록 — 읽어 온 판과 이 기기가 쓴 판의 내용(base)을 기억한다.
//   lineage: 이 기기가 정상 저장(충돌 없음)으로 판 A → 판 B 를 만들었다는 기록.
//   (충돌 병합으로 쓴 판은 기록하지 않는다 — 이 화면은 여전히 낡았으므로 다음 저장도 병합해야 한다)
export function createVersionBook(maxPerStudent = 4) {
  const bases = new Map();   // id → Map(version → base)
  const lineage = new Map(); // `${id}@${from}` → to
  const put = (id, v, data) => {
    if (!v) return;
    const k = String(id);
    const m = bases.get(k) || new Map();
    m.set(v, data);
    while (m.size > maxPerStudent) m.delete(m.keys().next().value);
    bases.set(k, m);
  };
  return {
    remember: put,
    wrote(id, from, to, data) { if (from) lineage.set(`${id}@${from}`, to); put(id, to, data); },
    // 이 화면의 판(from)에서 이 기기가 이어 쓴 마지막 판
    effective(id, from) {
      let v = from; const seen = new Set();
      while (v && lineage.has(`${id}@${v}`) && !seen.has(v)) { seen.add(v); v = lineage.get(`${id}@${v}`); }
      return v;
    },
    base(id, v) { return bases.get(String(id))?.get(v) || null; },
  };
}
