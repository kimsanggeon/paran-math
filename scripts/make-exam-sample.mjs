// 오답 정복 평가 워드 샘플 — 표지 10종 + 창작 12문항(문제 DB 사용가능분) + 선생님용 정답
//   node scripts/make-exam-sample.mjs <창작 JSON> <그림미리보기 HTML> <출력 .docx>
//   학생 정보는 넣지 않는다 (이름 '홍길동' 예시). '원래 문제' 표시는 예시 값.
import fs from 'node:fs';
import { buildExamDocx } from '../src/examDocx.js';

const [jsonPath, htmlPath, outPath] = process.argv.slice(2);
const j = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const html = fs.readFileSync(htmlPath, 'utf8');

// 그림미리보기 HTML 에서 문항 코드별 SVG 꺼내기
const svgs = {};
for (const m of html.matchAll(/(CR-[A-Z0-9-]+)[\s\S]*?(<svg[\s\S]*?<\/svg>)/g)) if (!svgs[m[1]]) svgs[m[1]] = m[2];
// 옛 워드용 대체 그림 (1×1 흰 점) — 실제 앱에서는 브라우저가 PNG 를 만든다
const BLANK_PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64'));

const origins = [
  ['수학의 바이블 개념 (중등)', '12', '5-A', '③'], ['수학의 바이블 개념 (중등)', '16', '2', '②'], ['수학의 바이블 개념 (중등)', '18', '2-B', '45°'],
  ['수학의 바이블 개념 (중등)', '25', '7', '④'], ['수학의 바이블 개념 (중등)', '25', '9', '①'], ['수학의 바이블 개념 (중등)', '30', '17', '⑤'],
  ['쎈', '64', '418', ''], ['쎈', '66', '431', ''], ['수학의 바이블 개념 (중등)', '14', '6', '②'], ['수학의 바이블 개념 (중등)', '20', '4', ''],
  ['개념쎈 중학', '11', '8', ''], ['수학의 바이블 개념 (중등)', '22', '3-A', ''],
];

const problems = j.problems.map((p, i) => {
  const svg = svgs[p.code];
  const vb = svg && svg.match(/viewBox=['"]\s*0\s+0\s+([\d.]+)\s+([\d.]+)/);
  return {
    stem: p.stem, choices: p.choices || [], answer: p.answer, solution: p.solution, format: p.format,
    typeName: p.tags?.type || '', misconceptions: (p.tags?.misconceptions || []).map((m) => `${m[0]} (${m[1]})`),
    origin: { textbook: origins[i][0], page: origins[i][1], number: origins[i][2], answer: origins[i][3] },
    ...(svg ? { figureSvg: svg.replace(/'/g, '"'), figurePng: BLANK_PNG, figureSize: { w: Number(vb?.[1] || 260), h: Number(vb?.[2] || 220) } } : {}),
  };
});

const meta = {
  title: '수학 오답 정복 평가', termLabel: '2026학년도 2학기 · 중학교 1학년', studentName: '홍길동', grade: '중1', className: '중등몰입B',
  minutes: 40, dateLabel: '2026. 11. 15.', academy: '파란수학학원 몰입관', round: '3회',
  typeNames: ['직선·반직선·선분의 구별', '맞꼭지각의 성질', '중점·삼등분점 사이의 관계식', '평각·직각을 이용한 각의 크기'],
};
const buf = await buildExamDocx({ meta, problems, covers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], coverCaption: true, output: 'buffer' });
fs.writeFileSync(outPath, buf);
console.log(`saved ${outPath} (${Math.round(buf.length / 1024)}KB) · 문항 ${problems.length} · 그림 ${problems.filter((p) => p.figureSvg).length}`);
