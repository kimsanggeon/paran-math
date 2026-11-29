// 🏰 몰입의 탑 전수 점검 (2026-10-30) — App.jsx 의 calculateTowerFloor 를 '소스에서 그대로' 꺼내 실행한다.
//   (예전 audit-tower-floors.mjs 는 2026-07 포팅본이라 수업체크 보너스 등 그 뒤 규칙이 빠져 있어 불일치가 과장됐다)
//   저장 currentFloor/highestFloor ↔ 재계산, 무결성(음수·최고층 과대·보너스 이상·면제권 보유 상한·중복 마일스톤 수령)
import { readFileSync } from 'node:fs';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, doc, getDoc } from 'firebase/firestore';
const db = getFirestore(initializeApp({ apiKey: 'AIzaSyAmqER5913WWFzhVcoABBEibhouvFk2WUg', projectId: 'paran-math' }));
const src = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');

// 소스에서 꺼낼 조각: 최상위 const/function 선언 (이름으로)
function grabDecl(name) {
  const re = new RegExp(`^(?:const|let|function) ${name}\\b`, 'm'); const m = re.exec(src); if (!m) throw new Error('not found: ' + name);
  let i = m.index; const isFn = src.startsWith('function', i);
  // 끝: 함수는 중괄호 짝, const 는 세미콜론으로 끝나는 첫 줄(중괄호·대괄호 깊이 0에서)
  let depth = 0, j = i, started = false;
  if (isFn) { // 매개변수 괄호를 먼저 건너뛴다 (기본값 {} 때문에 본문으로 오인하지 않게)
    let pd = 0; j = src.indexOf('(', i);
    for (; j < src.length; j++) { if (src[j] === '(') pd++; else if (src[j] === ')') { pd--; if (pd === 0) { j++; break; } } }
  }
  for (; j < src.length; j++) {
    const ch = src[j];
    if (ch === '/' && src[j + 1] === '/') { j = src.indexOf('\n', j) - 1; continue; } // 주석 먼저 (주석 속 따옴표에 속지 않게)
    if (ch === '/' && src[j + 1] === '*') { j = src.indexOf('*/', j) + 1; continue; }
    if (ch === '`') { j = src.indexOf('`', j + 1); while (src[j - 1] === '\\') j = src.indexOf('`', j + 1); continue; }
    if (ch === '\'' || ch === '"') { const q = ch; j++; while (j < src.length && src[j] !== q) { if (src[j] === '\\') j++; j++; } continue; }
    if (isFn) { // 함수: 중괄호만 센다 (매개변수의 {} 는 본문 시작 전이라 무시)
      if (ch === '{') { depth++; started = true; }
      else if (ch === '}') { depth--; if (started && depth === 0) { j++; break; } }
      continue;
    }
    if (ch === '{' || ch === '[' || ch === '(') { depth++; started = true; }
    else if (ch === '}' || ch === ']' || ch === ')') { depth--; }
    else if (ch === ';' && depth === 0) { j++; break; }
    else if (ch === '\n' && depth === 0 && started) { break; }
  }
  return src.slice(i, j) + '\n';
}
const NAMES = ['PENALTY_START_DATE', 'VACATION_PERIODS', 'isVacationDate', 'MONTHLY_USE_LIMITS', 'TICKET_MILESTONE_FLOORS', 'MILESTONE_REWARDS', 'calculateTowerFloor'];
let code = '';
for (const n of NAMES) { try { code += grabDecl(n); } catch (e) { console.log('(선언 없음:', n, ')'); } }
let calc;
for (let attempt = 0; attempt < 12; attempt++) {
  try { calc = new Function(code + '\nreturn calculateTowerFloor;')(); const { writeFileSync } = await import('node:fs'); writeFileSync(new URL('./_tower_code_debug.js', import.meta.url), code); break; }
  catch (e) {
    const m = /(\w+) is not defined/.exec(e.message);
    if (!m) { const { writeFileSync } = await import('node:fs'); writeFileSync(new URL('./_tower_code_debug.js', import.meta.url), code); console.log('코드 덤프: scripts/_tower_code_debug.js'); throw e; }
    try { code = grabDecl(m[1]) + code; console.log('(추가 선언:', m[1], ')'); } catch { code = `const ${m[1]} = undefined;\n` + code; console.log('(빈 값으로:', m[1], ')'); }
  }
}
// 실행 중 ReferenceError 도 같은 방식으로 보강
async function run() {
  const snap = await getDocs(collection(db, 'academies', 'default', 'students'));
  const all = snap.docs.map((d) => ({ docId: d.id, ...d.data() }));
  const students = all.filter((s) => s.status !== 'withdrawn' && s.status !== 'transferred');
  const mism = [], integ = [], rank = [];
  for (const st of students) {
    const t = st.tower || {};
    const rs = await getDoc(doc(db, 'storage', `paran__report__${st.name}`));
    let rep = null; try { rep = rs.exists() ? JSON.parse(rs.data().value) : null; } catch {}
    let r;
    for (let k = 0; k < 10; k++) {
      try { r = calc(rep, st); break; }
      catch (e) { const m = /(\w+) is not defined/.exec(e.message); if (!m) throw e; try { code = grabDecl(m[1]) + code; } catch { code = `const ${m[1]} = undefined;\n` + code; } console.log('(실행 중 추가 선언:', m[1], ')'); calc = new Function(code + '\nreturn calculateTowerFloor;')(); }
    }
    const saved = Number(t.currentFloor), high = Number(t.highestFloor);
    if (!isNaN(saved) && Math.abs(r.floor - saved) >= 0.05) mism.push({ name: st.name, saved, calc: r.floor, diff: Math.round((r.floor - saved) * 10) / 10, updated: t.lastUpdated || '' });
    if (r.floor < 0) integ.push(`${st.name}: 재계산 음수 ${r.floor}`);
    if (!isNaN(high) && high < Math.max(saved || 0, r.floor) - 0.05) integ.push(`${st.name}: highestFloor(${high}) < 현재(${Math.max(saved || 0, r.floor)})`);
    const tk = t.tickets || {}; ['homework', 'retest', 'passEase'].forEach((k) => { if ((Number(tk[k]) || 0) > 2) integ.push(`${st.name}: 보유 면제권 ${k} ${tk[k]}장 (상한 2)`); if ((Number(tk[k]) || 0) < 0) integ.push(`${st.name}: 보유 면제권 ${k} 음수`); });
    const cm = t.claimedMilestones || []; if (new Set(cm).size !== cm.length) integ.push(`${st.name}: claimedMilestones 중복 ${JSON.stringify(cm)}`);
    cm.forEach((m) => { if (r.floor + 0.01 < m && (high || 0) + 0.01 < m) integ.push(`${st.name}: ${m}층 면제권을 받았는데 최고층 ${high}`); });
    const used = (t.rewards || []).filter((x) => x.status === 'used');
    if (used.length && !(t.usedMilestones || []).length) integ.push(`${st.name}: 사용한 탑 보상 ${used.length}건, usedMilestones 원장 없음`);
    const mb = Number(t.mysteryBonus) || 0; const boxFloors = (t.bonusLog || []).filter((b) => b.cat === 'mystery' || /박스|상자/.test(b.reason || '')).reduce((s, b) => s + (Number(b.amount) || 0), 0);
    if (mb && Math.abs(mb - boxFloors) > 0.01 && (t.bonusLog || []).length) integ.push(`${st.name}: mysteryBonus ${mb} ≠ 박스 로그 합 ${boxFloors}`);
    rank.push({ name: st.name, high: high || 0, cur: r.floor, saved });
  }
  { const { writeFileSync } = await import('node:fs'); writeFileSync(new URL('./_tower_code_debug.js', import.meta.url), code); } // 실행 중 보강된 선언까지 포함해 저장 (inspect 스크립트가 쓴다)
  console.log(`대상 ${students.length}명\n`);
  console.log('━━━ 저장 층수 ↔ 지금 규칙으로 재계산 ━━━');
  if (!mism.length) console.log('  ✅ 전원 일치'); else mism.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).forEach((m) => console.log(`  ${Math.abs(m.diff) >= 5 ? '🔴' : '🟠'} ${m.name.padEnd(4)} 저장 ${String(m.saved).padStart(6)} → 재계산 ${String(m.calc).padStart(6)} (${m.diff > 0 ? '+' : ''}${m.diff}) 마지막 갱신 ${String(m.updated).slice(0, 10)}`));
  console.log('\n━━━ 무결성 ━━━');
  if (!integ.length) console.log('  ✅ 이상 없음'); else integ.forEach((x) => console.log('  ⚠️ ' + x));
  console.log('\n━━━ 최고층(순위 기준) vs 현재층 차이 큰 학생 (20층 이상) ━━━');
  rank.filter((x) => x.high - x.cur >= 20).sort((a, b) => (b.high - b.cur) - (a.high - a.cur)).forEach((x) => console.log(`  ${x.name.padEnd(4)} 최고 ${String(x.high).padStart(6)} · 현재 ${String(x.cur).padStart(6)} · 차이 ${Math.round((x.high - x.cur) * 10) / 10}`));
  process.exit(0);
}
run();
