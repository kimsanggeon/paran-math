// 📝 오답 정복 평가 — 워드(.docx) 시험지 만들기 (브라우저·Node 공용)
//   · 표지 10종(학교 시험지 형식) + 2단 문제지(쌍둥이 창작 문항) + 선생님용 정답·해설
//   · 수식: 문제의 $…$ LaTeX → MathML(temml) → 워드 수식(OMML, mathml2omml). 워드에서 바로 고칠 수 있다.
//   · 각 문제 위에 '원래 틀린 문제'의 교재·쪽·번호를 표시한다 (시중 교재 원문은 싣지 않는다).
//   docx 는 수식 XML 을 직접 받지 못하므로, 자리표시(⟦M12⟧)를 넣어 만든 뒤 document.xml 에서 수식으로 바꾼다.
import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle,
  ShadingType, Footer, Header, PageNumber, SectionType, VerticalAlign, HeightRule, PageBorderDisplay,
  PageBorderOffsetFrom, TableLayoutType, ImageRun,
} from 'docx';
import JSZip from 'jszip';
import temml from 'temml';
import { mml2omml } from 'mathml2omml';

const FONT = '맑은 고딕';
const A4 = { width: 11906, height: 16838 };
const MARGIN = { top: 1000, bottom: 900, left: 950, right: 950 };
const INNER_W = A4.width - MARGIN.left - MARGIN.right;

// ── 수식 ────────────────────────────────────────────────────────────
function makeMathStore() {
  const map = new Map();
  return {
    add(tex) {
      // 평행 기호는 교과서 표기대로 ∥ 대신 // 로
      //   (워드 수식은 '/\!/' 의 음수 간격을 빈칸으로 바꿔 '/  /' 가 되므로 '//' 한 덩어리로 넣는다)
      tex = String(tex).replace(/\\parallel(?![a-zA-Z])|∥/g, '\\mathrel{//}');
      const key = `⟦M${map.size + 1}⟧`;
      let omml = '';
      try {
        omml = mml2omml(temml.renderToString(tex, { xml: true, throwOnError: true }))
          .replace(/\sxmlns:\w+="[^"]*"/g, '')
          // mathml2omml 은 화살표 위치를 <m:chr m:pos> 로 잘못 써서 워드가 화살표를 글자 '아래'에 그린다 → 올바른 형식으로
          .replace(/<m:chr m:val="([^"]*)" m:pos="(top|bot)"\/>/g, (_, ch, pos) => `<m:chr m:val="${ch}"/><m:pos m:val="${pos}"/><m:vertJc m:val="${pos === 'top' ? 'bot' : 'top'}"/>`)
          // mathml2omml 은 수식 글자 속 <, >, & 를 그대로 써서 부등식(x<-2 등)이 있으면 워드 파일이 깨진다 → 글자 칸 안만 바꿔 준다
          .replace(/(<m:t(?: [^>]*)?>)([\s\S]*?)(<\/m:t>)/g, (_, a, body, z) => a + body.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + z);
        // 만든 수식 조각이 올바른 XML 인지 마지막 확인 — 아니면 글자로 넣는다 (파일 전체가 깨지는 것 방지)
        if (omml && typeof DOMParser !== 'undefined') {
          const bad = new DOMParser().parseFromString(`<r xmlns:m="m" xmlns:w="w">${omml}</r>`, 'application/xml').getElementsByTagName('parsererror').length;
          if (bad) omml = '';
        }
      } catch (e) { omml = ''; }
      map.set(key, { tex, omml });
      return key;
    },
    map,
  };
}

// '한 직선 위에 $\overline{AB}$ …' → TextRun 배열 (수식은 자리표시)
function richRuns(text, math, style = {}) {
  const out = [];
  // $$…$$ (표시 수식)는 글 속에서는 $…$ 로 다룬다 — 문제 본문의 $$표$$ 는 problemBlock 이 워드 표로 따로 만든다
  const parts = String(text ?? '').replace(/\$\$([\s\S]+?)\$\$/g, (_, x) => `$${x.replace(/\s*\n\s*/g, ' ')}$`).split(/(\$[^$]+\$)/g);
  parts.forEach((p) => {
    if (!p) return;
    if (p.startsWith('$') && p.endsWith('$') && p.length > 2) out.push(new TextRun({ text: math.add(p.slice(1, -1)), font: FONT, ...style }));
    else p.split('\n').forEach((line, i) => out.push(new TextRun({ text: line, font: FONT, break: i ? 1 : 0, ...style })));
  });
  return out;
}

// $$\begin{array}{|c|c|}\hline 계급 & 도수 \\ \hline … \end{array}$$ → 표 칸 배열 (못 읽으면 null)
export function parseArrayTable(tex) {
  const m = String(tex || '').match(/\\begin\{array\}\{([^}]*)\}([\s\S]*?)\\end\{array\}/);
  if (!m) return null;
  const rows = m[2].replace(/\\hline/g, '').split(/\\\\/).map((r) => r.trim()).filter(Boolean)
    .map((r) => r.split(/(?<!\\)&/).map((c) => c.trim()));
  if (!rows.length) return null;
  const n = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => [...r, ...Array(n - r.length).fill('')]);
}

// 표 칸 하나: \text{…} 만이면 글자, 그 밖은 워드 수식
function arrayCellRuns(c, math, style) {
  const s = String(c || '').trim();
  if (!s) return [new TextRun({ text: '', font: FONT, ...style })];
  const only = s.match(/^\\(?:text|mathrm)\{([^{}]*)\}$/);
  if (only) return [new TextRun({ text: only[1], font: FONT, ...style })];
  // 숫자·한글만이면 글자 (x, -3 같은 것은 수식으로: 기울임 x, 바른 빼기 기호)
  if (/^[0-9가-힣 .,()]+$/.test(s)) return [new TextRun({ text: s, font: FONT, ...style })];
  return [new TextRun({ text: math.add(s), font: FONT, ...style })];
}

// 문제 본문 속 표 → 워드 표 (2단 한 단 폭 안)
const COL_W = Math.floor((INNER_W - 600) / 2);
function arrayTableBlock(rows, math) {
  const n = rows[0].length;
  const total = Math.min(COL_W - 100, n * 1100);
  // 가로 도수분포표는 첫 칸(항목 이름)이 길다 → 첫 칸을 두 몫으로
  const wide = n >= 4 && rows.some((r) => String(r[0]).replace(/\\text\{|\}/g, '').length >= 5);
  const unit = Math.floor(total / (n + (wide ? 1 : 0)));
  const ws = Array(n).fill(unit).map((x, i) => (wide && i === 0 ? unit * 2 : x));
  const b = { style: BorderStyle.SINGLE, size: 6, color: '000000' };
  return new Table({
    width: { size: ws.reduce((a, x) => a + x, 0), type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: ws, alignment: AlignmentType.CENTER,
    borders: { top: b, bottom: b, left: b, right: b, insideHorizontal: b, insideVertical: b },
    rows: rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, ci) => new TableCell({
      width: { size: ws[ci], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
      margins: { top: 30, bottom: 30, left: 60, right: 60 },
      ...(ri === 0 ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F2F2F2' } } : {}),
      // keepNext: 표를 다음 줄(질문·보기)과 같은 단에 둔다
      children: [new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, children: arrayCellRuns(c, math, { size: 18 }) })],
    })) })),
  });
}

// 문제 본문을 글 문단과 표시 수식($$…$$: 표는 워드 표, 그 밖은 가운데 수식 줄)으로 나눈다
function stemBlocks(stem, math, keepNext) {
  const out = [];
  const parts = String(stem || '').split(/(\$\$[\s\S]+?\$\$)/g);
  parts.forEach((part, k) => {
    const last = k === parts.length - 1;
    const isDisp = part.startsWith('$$') && part.endsWith('$$') && part.length > 4;
    if (!isDisp) {
      const txt = part.replace(/^\n+|\n+$/g, '');
      if (txt.trim()) out.push(new Paragraph({ children: richRuns(txt, math, { size: 21 }), spacing: { after: 100, line: 300 }, keepNext: keepNext || !last, keepLines: true }));
      return;
    }
    const tex = part.slice(2, -2);
    const rows = /\\begin\{array\}/.test(tex) ? parseArrayTable(tex) : null;
    if (rows) {
      out.push(arrayTableBlock(rows, math));
      out.push(new Paragraph({ children: [new TextRun({ text: '', font: FONT })], spacing: { after: 80 }, keepNext: keepNext || !last }));
    } else {
      out.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: math.add(tex.replace(/\s*\n\s*/g, ' ')), font: FONT, size: 21 })], spacing: { after: 100 }, keepNext: keepNext || !last }));
    }
  });
  return out;
}

// ── 공통 조각 ────────────────────────────────────────────────────────
const t = (text, o = {}) => new TextRun({ text: String(text ?? ''), font: FONT, ...o });
const P = (children, o = {}) => new Paragraph({ children: Array.isArray(children) ? children : [children], ...o });
const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };
const line = (color = '000000', size = 6, style = BorderStyle.SINGLE) => ({ style, size, color });
const allBorders = (b) => ({ top: b, bottom: b, left: b, right: b, insideHorizontal: b, insideVertical: b });
const cell = (children, o = {}) => new TableCell({
  children: (Array.isArray(children) ? children : [children]).map((c) => (c instanceof Paragraph || c instanceof Table ? c : P(c))),
  verticalAlign: VerticalAlign.CENTER, margins: { top: 60, bottom: 60, left: 100, right: 100 }, ...o,
});
const fill = (color) => ({ type: ShadingType.CLEAR, color: 'auto', fill: color });
const table = (rows, o = {}) => new Table({ rows, width: { size: INNER_W, type: WidthType.DXA }, layout: TableLayoutType.FIXED, ...o });
const spacer = (pt = 12) => P(t(''), { spacing: { before: 0, after: pt * 20 } });

// 학년·반·번호·이름 칸
function idTable(meta, { border = line('000000', 8), head = 'F2F2F2', bold = true } = {}) {
  const labels = ['학년', '반', '번호', '이름'];
  const vals = [meta.grade || '', meta.className || '', '', meta.studentName || ''];
  const widths = [1700, 1700, 1700, INNER_W - 5100];
  return table([
    new TableRow({ children: labels.map((l, i) => cell(P(t(l, { bold }), { alignment: AlignmentType.CENTER }), { shading: fill(head), width: { size: widths[i], type: WidthType.DXA } })) }),
    new TableRow({ height: { value: 620, rule: HeightRule.ATLEAST }, children: vals.map((v, i) => cell(P(t(v, { size: 26, bold: i === 3 }), { alignment: AlignmentType.CENTER }), { width: { size: widths[i], type: WidthType.DXA } })) }),
  ], { borders: allBorders(border), columnWidths: widths });
}

function infoLine(meta, color = '333333') {
  return P([t(`과목 수학  ·  ${meta.count}문항  ·  ${meta.minutes || 40}분  ·  ${meta.dateLabel || ''}`, { size: 20, color })], { alignment: AlignmentType.CENTER, spacing: { after: 160 } });
}

const DEFAULT_RULES = [
  '문제지와 답안을 확인하고 이름을 정확히 쓰시오.',
  '각 문제 위의 〔원래 문제〕는 내가 틀렸던 교재의 쪽·번호입니다. 다 풀고 나서 교재를 펴 원래 문제도 다시 확인하시오.',
  '풀이 과정을 문제 옆 여백에 남기시오. 답만 쓰면 확인할 수 없습니다.',
  '모르는 문제는 표시해 두고, 끝난 뒤 선생님께 질문하시오.',
];
function rulesBox(rules, { border = line('000000', 8), title = '유의 사항', head = 'F2F2F2', titleColor = '000000' } = {}) {
  return table([
    new TableRow({ children: [cell(P(t(title, { bold: true, color: titleColor }), { alignment: AlignmentType.CENTER }), { shading: fill(head) })] }),
    new TableRow({ children: [cell(rules.map((r, i) => P([t(`${i + 1}. `, { bold: true }), t(r, { size: 20 })], { spacing: { after: 80 } })))] }),
  ], { borders: allBorders(border), columnWidths: [INNER_W] });
}

function scoreBox(meta, { border = line('000000', 8), head = 'F2F2F2' } = {}) {
  const w = [INNER_W / 4, INNER_W / 4, INNER_W / 4, INNER_W / 4];
  return table([
    new TableRow({ children: ['맞은 문항', '틀린 문항', '점수', '선생님 확인'].map((l) => cell(P(t(l, { bold: true, size: 20 }), { alignment: AlignmentType.CENTER }), { shading: fill(head) })) }),
    new TableRow({ height: { value: 700, rule: HeightRule.ATLEAST }, children: [`/ ${meta.count}`, '', '', ''].map((v) => cell(P(t(v, { size: 22, color: '777777' }), { alignment: AlignmentType.RIGHT }))) }),
  ], { borders: allBorders(border), columnWidths: w });
}

const academy = (meta, color = '333333', size = 22) => P([t(meta.academy || '파란수학학원 몰입관', { bold: true, size, color })], { alignment: AlignmentType.CENTER });

// ── 표지 10종 ────────────────────────────────────────────────────────
//  각 함수는 표지 한 쪽의 문단·표 배열과 쪽 테두리 설정을 돌려준다.
export { COVER_STYLES } from './examDocx.meta.js';
import { COVER_STYLES } from './examDocx.meta.js';

function cover(styleId, meta) {
  const title = meta.title || '수학 오답 정복 평가';
  const term = meta.termLabel || '';
  const rules = meta.rules || DEFAULT_RULES;
  const big = (text, o = {}) => P([t(text, { bold: true, size: 52, ...o })], { alignment: AlignmentType.CENTER, spacing: { before: 120, after: 120 } });
  const sub = (text, o = {}) => P([t(text, { size: 24, color: '444444', ...o })], { alignment: AlignmentType.CENTER, spacing: { after: 120 } });
  let children = [];
  let borders = null;
  switch (styleId) {
    case 2: { // 네이비 띠형
      const band = table([new TableRow({ height: { value: 1700, rule: HeightRule.EXACT }, children: [cell([
        P([t(term, { color: 'C6D2EE', size: 22 })], { alignment: AlignmentType.CENTER }),
        P([t(title, { color: 'FFFFFF', bold: true, size: 50 })], { alignment: AlignmentType.CENTER }),
      ], { shading: fill('1E3A8A') })] })], { borders: noBorders, columnWidths: [INNER_W] });
      children = [band, spacer(18), infoLine(meta), idTable(meta, { border: line('1E3A8A', 8), head: 'E3E9F8' }), spacer(18),
        rulesBox(rules, { border: line('1E3A8A', 8), head: 'E3E9F8', titleColor: '1E3A8A' }), spacer(18), scoreBox(meta, { border: line('1E3A8A', 8), head: 'E3E9F8' }), spacer(30), academy(meta, '1E3A8A')];
      break;
    }
    case 3: { // 이중 테두리형
      borders = { pageBorderTop: line('000000', 12, BorderStyle.DOUBLE), pageBorderBottom: line('000000', 12, BorderStyle.DOUBLE), pageBorderLeft: line('000000', 12, BorderStyle.DOUBLE), pageBorderRight: line('000000', 12, BorderStyle.DOUBLE) };
      children = [spacer(30), sub(term), big(title, { size: 56 }), P(t('━━━━━━━━━━━━━━━━', { color: '999999' }), { alignment: AlignmentType.CENTER }), infoLine(meta), spacer(10),
        idTable(meta), spacer(20), rulesBox(rules), spacer(20), scoreBox(meta), spacer(40), academy(meta)];
      break;
    }
    case 4: { // 수능형
      const head = table([new TableRow({ children: [
        cell(P(t('제2교시', { bold: true, size: 30, color: 'FFFFFF' }), { alignment: AlignmentType.CENTER }), { width: { size: 2200, type: WidthType.DXA }, shading: fill('000000') }),
        cell(P(t('수학 영역 · 오답 정복', { bold: true, size: 40 }), { alignment: AlignmentType.CENTER }), { width: { size: INNER_W - 2200, type: WidthType.DXA } }),
      ] })], { borders: allBorders(line('000000', 12)), columnWidths: [2200, INNER_W - 2200] });
      const numW = INNER_W / 10;
      const exam = table([
        new TableRow({ children: [cell(P(t('수험 번호', { bold: true, size: 20 }), { alignment: AlignmentType.CENTER }), { columnSpan: 10, shading: fill('EEEEEE') })] }),
        new TableRow({ height: { value: 600, rule: HeightRule.EXACT }, children: Array.from({ length: 10 }, () => cell(P(t('')))) }),
      ], { borders: allBorders(line('000000', 8)), columnWidths: Array(10).fill(numW) });
      children = [sub(term, { color: '000000', bold: true }), head, spacer(14), infoLine(meta, '000000'), idTable(meta), spacer(12), exam, spacer(16),
        rulesBox(rules.concat(['답안은 정해진 칸에 또박또박 쓰시오.'])), spacer(16), scoreBox(meta), spacer(20), academy(meta, '000000')];
      break;
    }
    case 5: { // 미니멀형
      const thin = line('BBBBBB', 4);
      children = [spacer(60), P([t(term, { size: 20, color: '888888' })]), P([t(title, { bold: true, size: 48 })], { spacing: { after: 60 } }),
        P([t(`${meta.count}문항 · ${meta.minutes || 40}분 · ${meta.dateLabel || ''}`, { size: 20, color: '888888' })], { border: { bottom: thin }, spacing: { after: 400 } }),
        idTable(meta, { border: thin, head: 'FFFFFF', bold: false }), spacer(30), rulesBox(rules, { border: thin, head: 'FFFFFF' }), spacer(30), scoreBox(meta, { border: thin, head: 'FFFFFF' }),
        spacer(60), P([t(meta.academy || '파란수학학원 몰입관', { size: 20, color: '888888' })], { alignment: AlignmentType.RIGHT })];
      break;
    }
    case 6: { // 몰입관 골드형
      const gold = 'C6A969', navy = '0F1F3D';
      borders = { pageBorderTop: line(gold, 18), pageBorderBottom: line(gold, 18), pageBorderLeft: line(gold, 6), pageBorderRight: line(gold, 6) };
      children = [P([t('PARAN MATH · MOLIP', { color: gold, size: 20, bold: true, characterSpacing: 60 })], { alignment: AlignmentType.CENTER, spacing: { before: 200 } }),
        big(title, { color: navy, size: 56 }), sub(term, { color: gold }), infoLine(meta, navy), spacer(6),
        idTable(meta, { border: line(navy, 8), head: 'F4EEDF' }), spacer(18), rulesBox(rules, { border: line(navy, 8), head: 'F4EEDF', titleColor: navy }), spacer(18),
        scoreBox(meta, { border: line(navy, 8), head: 'F4EEDF' }), spacer(30), academy(meta, navy, 26)];
      break;
    }
    case 7: { // 성적표형
      const types = (meta.typeNames && meta.typeNames.length ? meta.typeNames : ['유형 1', '유형 2', '유형 3']).slice(0, 6);
      const w = [INNER_W * 0.55, INNER_W * 0.15, INNER_W * 0.15, INNER_W * 0.15];
      const rep = table([
        new TableRow({ children: ['유형', '문항 수', '맞음', '다시'].map((l) => cell(P(t(l, { bold: true, size: 20 }), { alignment: AlignmentType.CENTER }), { shading: fill('E8F0E8') })) }),
        ...types.map((ty) => new TableRow({ children: [cell(P(t(ty, { size: 20 }))), cell(P(t(''))), cell(P(t(''))), cell(P(t('')))] })),
      ], { borders: allBorders(line('2F6B3F', 6)), columnWidths: w });
      children = [big(title, { color: '2F6B3F' }), sub(term), infoLine(meta), idTable(meta, { border: line('2F6B3F', 8), head: 'E8F0E8' }), spacer(14),
        P(t('유형별 결과 (채점 후 선생님이 기록)', { bold: true, color: '2F6B3F' }), { spacing: { after: 80 } }), rep, spacer(14),
        rulesBox(rules.slice(0, 3), { border: line('2F6B3F', 8), head: 'E8F0E8' }), spacer(14), scoreBox(meta, { border: line('2F6B3F', 8), head: 'E8F0E8' }), spacer(16), academy(meta, '2F6B3F')];
      break;
    }
    case 8: { // 자기 점검형
      const check = (items, head) => table([
        new TableRow({ children: [cell(P(t(head, { bold: true }), { alignment: AlignmentType.CENTER }), { shading: fill('FFF4E0') })] }),
        new TableRow({ children: [cell(items.map((x) => P([t('□  ', { size: 24 }), t(x, { size: 20 })], { spacing: { after: 80 } })))] }),
      ], { borders: allBorders(line('B45309', 8)), columnWidths: [INNER_W] });
      children = [big(title, { color: 'B45309' }), sub(term), infoLine(meta), idTable(meta, { border: line('B45309', 8), head: 'FFF4E0' }), spacer(14),
        check(['지난번에 틀린 이유(오개념)를 한 번 읽었다', '풀이를 끝까지 쓰겠다', '검산하고 넘어가겠다'], '시험 전 다짐'), spacer(12),
        check(['원래 틀린 교재 문제도 다시 풀어 보았다', '이번에도 틀린 문제는 오답 노트에 다시 적었다', '선생님께 질문할 문제를 표시했다'], '시험 후 점검'), spacer(12),
        scoreBox(meta, { border: line('B45309', 8), head: 'FFF4E0' }), spacer(16), academy(meta, 'B45309')];
      break;
    }
    case 9: { // 세로 띠형
      const bar = 900;
      const right = [P([t(term, { size: 22, color: '555555' })], { spacing: { before: 200 } }), P([t(title, { bold: true, size: 50 })], { spacing: { after: 200 } }),
        infoLine(meta), idTableNarrow(meta, INNER_W - bar - 600), P(t('')), rulesNarrow(rules, INNER_W - bar - 600), P(t('')), academy(meta, '7C3AED')];
      children = [table([new TableRow({ height: { value: 14000, rule: HeightRule.ATLEAST }, children: [
        cell(P(t('수학', { color: 'FFFFFF', bold: true, size: 36 }), { alignment: AlignmentType.CENTER }), { width: { size: bar, type: WidthType.DXA }, shading: fill('7C3AED'), verticalAlign: VerticalAlign.TOP }),
        cell(P(t('')), { width: { size: 300, type: WidthType.DXA } }),
        cell(right, { width: { size: INNER_W - bar - 300, type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP }),
      ] })], { borders: noBorders, columnWidths: [bar, 300, INNER_W - bar - 300] })];
      break;
    }
    case 10: { // 모의고사형
      const w = [INNER_W / 4, INNER_W / 4, INNER_W / 4, INNER_W / 4];
      const grid = table([
        new TableRow({ children: ['회차', '영역', '문항 수', '시험 시간'].map((l) => cell(P(t(l, { bold: true, size: 20 }), { alignment: AlignmentType.CENTER }), { shading: fill('E5E7EB') })) }),
        new TableRow({ children: [meta.round || '1회', '수학', `${meta.count}문항`, `${meta.minutes || 40}분`].map((v) => cell(P(t(v, { size: 22 }), { alignment: AlignmentType.CENTER }))) }),
      ], { borders: allBorders(line('111827', 8)), columnWidths: w });
      children = [P([t(`${meta.academy || '파란수학학원 몰입관'} 모의평가`, { size: 22, color: '374151' })], { alignment: AlignmentType.CENTER }),
        big(title, { size: 54 }), sub(term), grid, spacer(14), idTable(meta, { border: line('111827', 8), head: 'E5E7EB' }), spacer(14),
        rulesBox(rules, { border: line('111827', 8), head: 'E5E7EB' }), spacer(14), scoreBox(meta, { border: line('111827', 8), head: 'E5E7EB' }), spacer(10),
        P(t(meta.dateLabel || '', { size: 20, color: '6B7280' }), { alignment: AlignmentType.RIGHT })];
      break;
    }
    case 1:
    default: { // 클래식 학교형
      const top = table([new TableRow({ children: [cell([
        P([t(term, { size: 22 })], { alignment: AlignmentType.CENTER }),
        P([t(title, { bold: true, size: 48 })], { alignment: AlignmentType.CENTER }),
      ])] })], { borders: allBorders(line('000000', 16)), columnWidths: [INNER_W] });
      children = [spacer(20), top, spacer(10), infoLine(meta, '000000'), idTable(meta), spacer(18), rulesBox(rules), spacer(18), scoreBox(meta), spacer(40), academy(meta, '000000')];
    }
  }
  return { children, borders };
}
function idTableNarrow(meta, w) {
  const ws = [w * 0.2, w * 0.2, w * 0.2, w * 0.4];
  return new Table({ width: { size: w, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: ws, borders: allBorders(line('7C3AED', 8)), rows: [
    new TableRow({ children: ['학년', '반', '번호', '이름'].map((l) => cell(P(t(l, { bold: true, size: 20 }), { alignment: AlignmentType.CENTER }), { shading: fill('EFE7FD') })) }),
    new TableRow({ height: { value: 600, rule: HeightRule.ATLEAST }, children: [meta.grade || '', meta.className || '', '', meta.studentName || ''].map((v) => cell(P(t(v, { size: 24 }), { alignment: AlignmentType.CENTER }))) }),
  ] });
}
function rulesNarrow(rules, w) {
  return new Table({ width: { size: w, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: [w], borders: allBorders(line('7C3AED', 8)), rows: [
    new TableRow({ children: [cell(P(t('유의 사항', { bold: true, color: '7C3AED' }), { alignment: AlignmentType.CENTER }), { shading: fill('EFE7FD') })] }),
    new TableRow({ children: [cell(rules.map((r, i) => P([t(`${i + 1}. `, { bold: true }), t(r, { size: 20 })], { spacing: { after: 80 } })))] }),
  ] });
}

// ── 문제지 ──────────────────────────────────────────────────────────
//  problem = { stem, choices[], answer, solution, figurePng?(Uint8Array), figureSize?{w,h}, typeName, misconceptions[], origin:{textbook,page,number,answer?}, format }
function problemBlock(p, i, math) {
  const out = [];
  const o = p.origin || {};
  const originText = [o.textbook, o.page ? `p.${o.page}` : '', o.number ? `${o.number}번` : ''].filter(Boolean).join(' ');
  out.push(P([t(`${i + 1}.`, { bold: true, size: 22 })].concat(originText ? [t(`  〔원래 문제: ${originText}〕`, { size: 16, color: '1E3A8A' })] : []), { spacing: { before: 160, after: 60 }, keepNext: true }));
  const stem = String(p.stem ?? '').replace(/^\s*\[그림\]\s*\n?/gm, '');
  const choices = p.choices || [];
  out.push(...stemBlocks(stem, math, !!(choices.length || p.figurePng)));
  if (p.figurePng) {
    // 그림: SVG(선명) + PNG(옛 워드용 대체). 폭은 한 단에 맞게 최대 230px
    //   높이는 최대 175px — 한 칸(반쪽)에 문제 글·그림·보기가 함께 들어가도록
    const ratio = (p.figureSize?.h || 160) / (p.figureSize?.w || 230);
    let w = Math.min(230, p.figureSize?.w || 230), h = Math.round(w * ratio);
    if (h > 175) { h = 175; w = Math.round(h / ratio); }
    const img = p.figureSvg
      ? new ImageRun({ type: 'svg', data: new TextEncoder().encode(p.figureSvg), fallback: { type: 'png', data: p.figurePng }, transformation: { width: w, height: h } })
      : new ImageRun({ type: 'png', data: p.figurePng, transformation: { width: w, height: h } });
    out.push(P([img], { alignment: AlignmentType.CENTER, spacing: { after: 100 }, keepNext: !!choices.length }));
  }
  // 보기는 한 단 안에 모아 둔다 (마지막 보기 전까지 '다음과 같은 쪽')
  //   보기 사이 간격을 일정하게 넉넉히 (분수 보기의 분모·분자가 위아래로 닿지 않게: 줄 높이 최소 16pt + 뒤 5pt)
  choices.forEach((c, k) => out.push(P(richRuns(c, math, { size: 20 }), { spacing: { before: 0, after: 100, line: 320, lineRule: 'atLeast' }, indent: { left: 200 }, keepNext: k < choices.length - 1 })));
  return out;   // 풀이 공간은 문제 칸의 높이(아래 problemGrid)가 맡는다
}

// 문제지 배치: 한 쪽 = 위·아래 2줄 × 왼쪽·오른쪽 2칸 (쪽마다 4문제, 번호는 왼쪽 단 위→아래, 오른쪽 단 위→아래)
//   · 표 한 줄에 왼쪽·오른쪽 문제를 함께 넣어 두 문제의 첫 줄 높이가 항상 같다 (예: 7번과 9번이 나란히)
//   · 줄은 '나뉘지 않음' + 최소 높이 반쪽 → 문제가 단·쪽에서 잘리지 않고, 위아래 간격이 쪽마다 같다
//   · 가운데 빈 칸(GAP_W) 한가운데에 머리글의 세로선이 지나간다
const GAP_W = 600;
const CELL_W = Math.floor((INNER_W - GAP_W) / 2);
const ROW_H = 6950;   // 본문 높이(A4 − 위·아래 여백 = 14938) 의 절반에서 머리글·줄 여유를 뺀 값 (더 크면 끝에 빈 쪽이 생김)
function problemGrid(problems, math) {
  const blocks = problems.map((p, i) => problemBlock(p, i, math));
  const tcell = (children, w) => new TableCell({
    children: children && children.length ? children : [P(t(''))], borders: noBorders, width: { size: w, type: WidthType.DXA },
    margins: { top: 0, bottom: 0, left: 0, right: 0 }, verticalAlign: VerticalAlign.TOP,
  });
  // 아주 작은 문단 (표 사이·끝에 꼭 있어야 하는 문단이 빈 쪽을 만들지 않게)
  const tiny = (o = {}) => P(t('', { size: 2 }), { spacing: { before: 0, after: 0, line: 20, lineRule: 'exact' }, ...o });
  const out = [];
  for (let s = 0; s < blocks.length; s += 4) {
    const [a, b, c, d] = [0, 1, 2, 3].map((k) => blocks[s + k]);
    // 마지막 쪽에 문제가 1~3개면: 1개 → 왼쪽 위, 2개 → 왼쪽 위·오른쪽 위, 3개 → 왼쪽 위·아래 + 오른쪽 위
    const left = [a, blocks.length - s === 2 ? null : b], right = [blocks.length - s === 2 ? b : c, d];
    const rows = [];
    for (let r = 0; r < 2; r++) {
      if (!left[r] && !right[r]) continue;
      rows.push(new TableRow({ cantSplit: true, height: { value: ROW_H, rule: HeightRule.ATLEAST },
        children: [tcell(left[r], CELL_W), tcell(null, GAP_W), tcell(right[r], CELL_W)] }));
    }
    // 쪽마다 표를 따로 두고 새 쪽에서 시작 → 한 문제가 길어 넘쳐도 다음 쪽 번호 순서가 흐트러지지 않는다
    if (s) out.push(tiny({ pageBreakBefore: true }));
    out.push(new Table({ width: { size: INNER_W, type: WidthType.DXA }, layout: TableLayoutType.FIXED, columnWidths: [CELL_W, GAP_W, CELL_W], borders: noBorders, rows }));
  }
  out.push(tiny());
  return out;
}

// 두 단 사이 세로선: 워드 기본 '단 사이 선'은 글이 있는 높이까지만 그려져 마지막 쪽에서 짧아진다
//   → 머리글에 머리글 밑줄 ~ 쪽 아래 여백 끝까지 닿는 선을 직접 그린다 (모든 문제 쪽에 같은 길이)
const COL_LINE_KEY = '⟦COLLINE⟧';
function colLineXml() {
  const pt = (tw) => (tw / 20).toFixed(2);
  const x = pt(MARGIN.left + INNER_W / 2), y1 = pt(MARGIN.top), y2 = pt(A4.height - MARGIN.bottom + 200);
  return `<w:r><w:pict><v:line id="colsep" style="position:absolute;z-index:-251658240;mso-position-horizontal-relative:page;mso-position-vertical-relative:page" from="${x}pt,${y1}pt" to="${x}pt,${y2}pt" strokecolor="#000000" strokeweight=".75pt"/></w:pict></w:r>`;
}

function answerSection(problems, math, meta) {
  const w = [700, 1300, 2600, INNER_W - 4600];
  const rows = [new TableRow({ tableHeader: true, children: ['번호', '정답', '원래 문제', '유형 · 겨냥한 오개념'].map((l) => cell(P(t(l, { bold: true, size: 18 }), { alignment: AlignmentType.CENTER }), { shading: fill('EEF2FF') })) })];
  problems.forEach((p, i) => {
    const o = p.origin || {};
    rows.push(new TableRow({ children: [
      cell(P(t(String(i + 1), { size: 18 }), { alignment: AlignmentType.CENTER })),
      cell(P(richRuns(p.answer, math, { size: 18, bold: true }), { alignment: AlignmentType.CENTER })),
      // 원래 문제 정답도 $…$ 수식일 수 있다 (예: $162^\circ$) → 워드 수식으로
      cell(P([t([o.textbook, o.page ? `p.${o.page}` : '', o.number ? `${o.number}번` : ''].filter(Boolean).join(' '), { size: 16 }),
        ...(o.answer ? [t(' (정답 ', { size: 16 }), ...richRuns(o.answer, math, { size: 16 }), t(')', { size: 16 })] : [])])),
      cell([P(t(p.typeName || '', { size: 17, bold: true })), ...((p.misconceptions || []).map((m) => P(t(`⚠ ${m}`, { size: 15, color: 'B91C1C' }))))]),
    ] }));
  });
  const sols = [];
  problems.forEach((p, i) => {
    if (!p.solution) return;
    sols.push(P([t(`${i + 1}. `, { bold: true, size: 18 }), ...richRuns(p.solution, math, { size: 18 })], { spacing: { after: 120, line: 276 } }));
  });
  return [P(t(`선생님용 정답·해설 — ${meta.studentName || ''}`, { bold: true, size: 28, color: '1E3A8A' }), { spacing: { after: 160 } }),
    table(rows, { borders: allBorders(line('94A3B8', 6)), columnWidths: w }), P(t('')),
    ...(sols.length ? [P(t('해설', { bold: true, size: 22 }), { spacing: { before: 200, after: 100 } }), ...sols] : [])];
}

const pageProps = (borders) => ({
  page: {
    size: A4, margin: MARGIN,
    ...(borders ? { borders: { pageBorders: { display: PageBorderDisplay.ALL_PAGES, offsetFrom: PageBorderOffsetFrom.PAGE }, ...Object.fromEntries(Object.entries(borders).map(([k, v]) => [k, { ...v, space: 24 }])) } } : {}),
  },
});

const footerWithPage = (label) => new Footer({ children: [P([t(`${label}   - `, { size: 16, color: '777777' }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: '777777' }), t(' -', { size: 16, color: '777777' })], { alignment: AlignmentType.CENTER })] });

// 문서 조립. covers: 표지 번호 배열 (샘플은 1~10 모두, 실제 시험지는 하나)
export async function buildExamDocx({ meta, problems, covers = [1], includeAnswers = true, coverCaption = false, output = 'blob' }) {
  const math = makeMathStore();
  const m = { ...meta, count: problems.length };
  const sections = [];
  covers.forEach((id) => {
    const c = cover(id, m);
    const caption = coverCaption ? [P(t(`표지 디자인 ${id}번 — ${COVER_STYLES[id - 1]?.name || ''}`, { size: 16, color: 'DC2626', bold: true }), { alignment: AlignmentType.RIGHT })] : [];
    sections.push({ properties: { ...pageProps(c.borders), type: SectionType.NEXT_PAGE }, children: [...caption, ...c.children] });
  });
  const body = problems.length ? problemGrid(problems, math) : [];
  sections.push({
    properties: { ...pageProps(null), type: SectionType.NEXT_PAGE },
    headers: { default: new Header({ children: [P([t(`${m.title || '수학 오답 정복 평가'}   |   ${m.studentName || '이름: ________'}`, { size: 16, color: '555555' }), t(COL_LINE_KEY, { size: 2 })], { border: { bottom: line('999999', 4) } })] }) },
    footers: { default: footerWithPage(m.academy || '파란수학학원 몰입관') },
    children: body.length ? body : [P(t('(문제가 없습니다)'))],
  });
  // 정답 쪽에는 빈 머리글을 따로 둔다 (없으면 앞 구역 머리글의 단 사이 세로선을 물려받는다)
  if (includeAnswers) sections.push({ properties: { ...pageProps(null), type: SectionType.NEXT_PAGE }, headers: { default: new Header({ children: [P(t(''))] }) }, footers: { default: footerWithPage('선생님용') }, children: answerSection(problems, math, m) });

  const doc = new Document({
    creator: m.academy || '파란수학학원 몰입관', title: `${m.studentName || ''} ${m.title || '오답 정복 평가'}`,
    styles: { default: { document: { run: { font: FONT, size: 21 } } } },
    sections,
  });
  // 수식 자리표시 → 워드 수식
  const raw = typeof window === 'undefined' ? await Packer.toBuffer(doc) : await Packer.toBlob(doc);
  const zip = await JSZip.loadAsync(raw);
  let xml = await zip.file('word/document.xml').async('string');
  if (!/xmlns:m=/.test(xml.slice(0, 2000))) xml = xml.replace('<w:document ', '<w:document xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" ');
  for (const [key, { tex, omml }] of math.map) {
    const re = new RegExp(`<w:r>(?:(?!<w:r>).)*?<w:t[^>]*>${key}</w:t></w:r>`, 's');
    xml = xml.replace(re, omml || `<w:r><w:t xml:space="preserve">${tex.replace(/[<&>]/g, '')}</w:t></w:r>`);
  }
  // 문제는 이제 '나뉘지 않는 표 줄'로 묶이므로 '다음 문단과 함께' 는 필요 없다.
  //   표 칸 안에 이것이 남아 있으면 워드가 표 줄끼리 줄줄이 묶어 한 쪽에 문제가 1~2개만 들어간다 → 모두 지운다
  xml = xml.replace(/<w:keepNext(?:\s[^>]*)?\/>/g, '');
  zip.file('word/document.xml', xml);
  // 머리글의 자리표시 → 단 사이 세로선
  for (const name of Object.keys(zip.files).filter((n) => /^word\/header\d+\.xml$/.test(n))) {
    let hx = await zip.file(name).async('string');
    if (!hx.includes(COL_LINE_KEY)) continue;
    hx = hx.replace(new RegExp(`<w:r>(?:(?!<w:r>).)*?<w:t[^>]*>${COL_LINE_KEY}</w:t></w:r>`, 's'), colLineXml());
    if (!/xmlns:v=/.test(hx.slice(0, 3000))) hx = hx.replace('<w:hdr ', '<w:hdr xmlns:v="urn:schemas-microsoft-com:vml" ');
    zip.file(name, hx);
  }
  return zip.generateAsync({ type: output === 'buffer' ? 'nodebuffer' : 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
