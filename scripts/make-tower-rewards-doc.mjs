// 몰입의 탑 층수별 혜택 안내 워드 문서 생성
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, BorderStyle, ShadingType, Table, TableRow, TableCell, WidthType, HeightRule } from 'docx';
import { writeFileSync } from 'fs';

const COLORS = {
  primary: '4F46E5',   // indigo
  accent: 'F59E0B',    // amber
  success: '10B981',   // emerald
  danger: 'EF4444',    // rose
  purple: '7C3AED',    // violet
  cyan: '0EA5E9',
  text: '1F2937',
  muted: '6B7280',
  bg: 'F9FAFB',
};

const heading = (text, level = HeadingLevel.HEADING_1, color = COLORS.primary) =>
  new Paragraph({
    heading: level,
    spacing: { before: 320, after: 160 },
    children: [new TextRun({ text, bold: true, size: level === HeadingLevel.HEADING_1 ? 36 : level === HeadingLevel.HEADING_2 ? 28 : 24, color })],
  });

const p = (text, opts = {}) =>
  new Paragraph({
    spacing: { before: 60, after: 60, line: 340 },
    alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
    children: Array.isArray(text) ? text : [new TextRun({ text, size: opts.size || 22, bold: !!opts.bold, color: opts.color || COLORS.text, italics: !!opts.italics })],
  });

const bullet = (text, level = 0) =>
  new Paragraph({
    bullet: { level },
    spacing: { before: 30, after: 30, line: 300 },
    children: [new TextRun({ text, size: 22, color: COLORS.text })],
  });

const colorBlock = (lines, fillColor) =>
  new Paragraph({
    shading: { type: ShadingType.SOLID, color: fillColor, fill: fillColor },
    spacing: { before: 100, after: 100, line: 320 },
    border: { top: { style: BorderStyle.SINGLE, size: 4, color: fillColor }, bottom: { style: BorderStyle.SINGLE, size: 4, color: fillColor } },
    children: lines.flatMap((l, i) => [
      new TextRun({ text: l, size: 22, color: 'FFFFFF', bold: i === 0 }),
      i < lines.length - 1 ? new TextRun({ text: '\n', break: 1 }) : null,
    ].filter(Boolean)),
  });

const divider = () =>
  new Paragraph({
    spacing: { before: 120, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: COLORS.primary } },
    children: [new TextRun({ text: '' })],
  });

const cell = (text, opts = {}) =>
  new TableCell({
    width: { size: opts.width || 25, type: WidthType.PERCENTAGE },
    shading: opts.bg ? { type: ShadingType.SOLID, color: opts.bg, fill: opts.bg } : undefined,
    children: [new Paragraph({
      alignment: opts.center !== false ? AlignmentType.CENTER : AlignmentType.LEFT,
      children: [new TextRun({ text, bold: !!opts.bold, color: opts.color || COLORS.text, size: opts.size || 20 })],
    })],
  });

const table = (rows) =>
  new Table({
    rows: rows.map(r => new TableRow({ children: r, height: { value: 520, rule: HeightRule.AT_LEAST } })),
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 6, color: COLORS.primary },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: COLORS.primary },
      left: { style: BorderStyle.SINGLE, size: 4, color: COLORS.primary },
      right: { style: BorderStyle.SINGLE, size: 4, color: COLORS.primary },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 2, color: 'D1D5DB' },
      insideVertical: { style: BorderStyle.SINGLE, size: 2, color: 'D1D5DB' },
    },
  });

const children = [
  // ═══════════════ 표지 ═══════════════
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 300, after: 200 },
    children: [new TextRun({ text: '🏰 파란수학학원 몰입관', size: 40, bold: true, color: COLORS.primary })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 100, after: 200 },
    children: [new TextRun({ text: '몰입의 탑 층수별 혜택 안내', size: 34, bold: true, color: COLORS.accent })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 80, after: 60 },
    children: [new TextRun({ text: '— 10층마다 자동으로 부여되는 8가지 혜택 —', size: 24, italics: true, color: COLORS.muted })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 400, after: 300 },
    children: [new TextRun({ text: '"열심히 하면 반드시 보상이 옵니다"', size: 28, bold: true, color: COLORS.success })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 100, after: 600 },
    children: [new TextRun({ text: '휴식·오답노트·숙제·재시험·보충·CT — 모든 면제권을 층수로 획득하세요!', size: 22, color: COLORS.text })],
  }),

  divider(),

  // ═══════════════ 1. 개요 ═══════════════
  heading('📖 1. 마일스톤 혜택이란?', HeadingLevel.HEADING_1, COLORS.primary),
  p('몰입의 탑 층수가 10층 올라갈 때마다 학생에게 자동으로 혜택(면제권)이 부여됩니다.'),
  p('총 6가지 기본 혜택 + 70층·100층 특별 선택 혜택으로 구성되어 있습니다.'),
  colorBlock([
    '💡 핵심 규칙 3가지',
    '① 10~60층: 층수별 고정 혜택 자동 부여',
    '② 70/80/90층: 6가지 혜택 중 학생이 2개 선택',
    '③ 100층: 6가지 혜택 중 학생이 3개 선택',
  ], COLORS.primary),

  divider(),

  // ═══════════════ 2. 층수별 자동 부여 혜택 (10~60) ═══════════════
  heading('🎁 2. 층수별 자동 부여 혜택 (10 ~ 60층)', HeadingLevel.HEADING_1, COLORS.accent),
  p('학생이 해당 층수에 도달하는 즉시 "보상 보관함"에 자동으로 등록됩니다. 언제든 사용 가능해요.'),
  table([
    [
      cell('층수', { bold: true, bg: COLORS.accent, color: 'FFFFFF', width: 12 }),
      cell('아이콘', { bold: true, bg: COLORS.accent, color: 'FFFFFF', width: 10 }),
      cell('혜택 이름', { bold: true, bg: COLORS.accent, color: 'FFFFFF', width: 30 }),
      cell('활용 방법', { bold: true, bg: COLORS.accent, color: 'FFFFFF', width: 30 }),
      cell('사용 시 차감', { bold: true, bg: COLORS.accent, color: 'FFFFFF', width: 18 }),
    ],
    [
      cell('10층', { bold: true }),
      cell('☕', { size: 28 }),
      cell('휴식 5분 추가권', { bold: true }),
      cell('쉬는 시간 5분 추가', { center: false, size: 18 }),
      cell('-10층', { color: COLORS.danger, bold: true }),
    ],
    [
      cell('20층', { bold: true }),
      cell('📝', { size: 28 }),
      cell('오답노트 1회 작성 면제권', { bold: true }),
      cell('그 날의 오답노트 작성 면제', { center: false, size: 18 }),
      cell('-20층', { color: COLORS.danger, bold: true }),
    ],
    [
      cell('30층', { bold: true }),
      cell('📚', { size: 28 }),
      cell('숙제 1회 면제권', { bold: true }),
      cell('그 날의 숙제 미완료 페널티 면제', { center: false, size: 18 }),
      cell('-30층', { color: COLORS.danger, bold: true }),
    ],
    [
      cell('40층', { bold: true }),
      cell('🛡️', { size: 28 }),
      cell('재시험 1회 면제권', { bold: true }),
      cell('시험 미통과 시 방어 점수 감점 면제', { center: false, size: 18 }),
      cell('-40층', { color: COLORS.danger, bold: true }),
    ],
    [
      cell('50층', { bold: true }),
      cell('🎯', { size: 28 }),
      cell('보충 1회 면제권', { bold: true }),
      cell('5회 미통과 시 보충 수업 면제', { center: false, size: 18 }),
      cell('-50층', { color: COLORS.danger, bold: true }),
    ],
    [
      cell('60층', { bold: true }),
      cell('✅', { size: 28 }),
      cell('CT 1회 면제권', { bold: true }),
      cell('체킹누적테스트 1회 면제', { center: false, size: 18 }),
      cell('-60층', { color: COLORS.danger, bold: true }),
    ],
  ]),
  p([
    new TextRun({ text: '💡 ', size: 22 }),
    new TextRun({ text: '중요: ', bold: true, color: COLORS.danger, size: 22 }),
    new TextRun({ text: '혜택을 사용하면 몰입의 탑 층수가 그 만큼 차감됩니다. 예를 들어 60층에서 숙제 면제권을 사용하면 30층으로 내려갑니다.', size: 22 }),
  ]),

  divider(),

  // ═══════════════ 3. 특별 선택 혜택 (70~100) ═══════════════
  heading('🏆 3. 특별 선택 혜택 (70 ~ 100층)', HeadingLevel.HEADING_1, COLORS.purple),
  p('70층부터는 학생이 직접 원하는 혜택을 선택할 수 있습니다. 같은 혜택을 여러 개 모을 수도 있어요!'),

  heading('▶ 70층 / 80층 / 90층 — 6가지 중 2개 선택', HeadingLevel.HEADING_2, COLORS.purple),
  table([
    [cell('층수', { bold: true, bg: COLORS.purple, color: 'FFFFFF' }), cell('선택 가능 개수', { bold: true, bg: COLORS.purple, color: 'FFFFFF' }), cell('선택 방식', { bold: true, bg: COLORS.purple, color: 'FFFFFF' })],
    [cell('70층 달성', { bold: true }), cell('2개', { color: COLORS.purple, bold: true, size: 24 }), cell('6가지 혜택 중 자유 선택 (중복 가능)', { center: false })],
    [cell('80층 달성', { bold: true }), cell('2개', { color: COLORS.purple, bold: true, size: 24 }), cell('6가지 혜택 중 자유 선택 (중복 가능)', { center: false })],
    [cell('90층 달성', { bold: true }), cell('2개', { color: COLORS.purple, bold: true, size: 24 }), cell('6가지 혜택 중 자유 선택 (중복 가능)', { center: false })],
  ]),
  p([
    new TextRun({ text: '📌 예시: ', bold: true, color: COLORS.purple, size: 22 }),
    new TextRun({ text: '70층 도달 시 → "숙제 면제권 2장" 또는 "휴식 5분 + 재시험 면제권" 등 원하는 조합 선택 가능', size: 22 }),
  ]),

  heading('🌟 100층 달성 — 6가지 중 3개 선택 (특별 보상!)', HeadingLevel.HEADING_2, COLORS.accent),
  colorBlock([
    '🏰 100층 달성 = 몰입의 탑 완주!',
    '   → 6가지 혜택 중 3개를 자유롭게 선택 (같은 종류 중복 가능)',
    '   → 예: "숙제 면제권 3장" or "CT 면제 + 재시험 면제 + 보충 면제" 등',
  ], COLORS.accent),

  divider(),

  // ═══════════════ 4. 혜택 사용 규칙 ═══════════════
  heading('⚠️ 4. 혜택 사용 규칙 — 반드시 확인!', HeadingLevel.HEADING_1, COLORS.danger),
  p('혜택을 사용할 때 반드시 알아야 할 3가지 원칙:'),
  colorBlock([
    '① 사용하면 몰입의 탑이 그 층수만큼 즉시 차감됩니다.',
    '   예: 30층에서 숙제 면제권(30층 보상) 사용 → 0층으로 내려감',
  ], COLORS.danger),
  colorBlock([
    '② 최고 기록(highestFloor)은 절대 떨어지지 않습니다.',
    '   현재 층수(currentFloor)만 차감되어, 다시 활동하면 회복할 수 있어요.',
  ], COLORS.success),
  colorBlock([
    '③ 모든 사용 기록은 영구 보존됩니다.',
    '   보상 보관함에서 "언제·어떤 혜택·몇 층 차감" 모두 확인 가능합니다.',
  ], COLORS.primary),

  divider(),

  // ═══════════════ 5. 활용 전략 ═══════════════
  heading('💡 5. 혜택 활용 전략', HeadingLevel.HEADING_1, COLORS.cyan),

  heading('▶ 초보 학생 (0 ~ 30층)', HeadingLevel.HEADING_2, COLORS.cyan),
  bullet('처음에는 혜택을 아껴두고, 정말 필요할 때만 사용하세요.'),
  bullet('휴식권(10층)은 부담 없이 써도 좋아요 — 층수 회복이 빠릅니다.'),
  bullet('숙제 면제권(30층)은 아파서 못 한 날 등 정말 급할 때 사용 추천.'),

  heading('▶ 중급 학생 (30 ~ 60층)', HeadingLevel.HEADING_2, COLORS.cyan),
  bullet('40층 재시험 면제권을 활용해 방어 점수 감점을 막을 수 있어요.'),
  bullet('50층 보충 면제권은 5회 연속 미통과가 걱정될 때 아껴두세요.'),
  bullet('여러 혜택을 저축하며 70층 선택형 보상까지 도전!'),

  heading('▶ 고급 학생 (70층 이상)', HeadingLevel.HEADING_2, COLORS.cyan),
  colorBlock([
    '🎯 전략 팁: 자주 쓰는 혜택을 여러 개 모으기',
    '   70층에서 "숙제 면제권 2장" 선택 → 총 3장 보유 (60층 자동 + 2장)',
    '   80층에서 "재시험 면제권 2장" 추가 → 재시험 면제권 3장 저축',
  ], COLORS.cyan),
  bullet('시험 기간에 여러 혜택을 몰아 쓰면 학습 부담을 크게 줄일 수 있어요.'),
  bullet('100층 도달 시 3개 선택으로 미리 다음 시험 대비!'),

  divider(),

  // ═══════════════ 6. 자주 묻는 질문 ═══════════════
  heading('❓ 6. 자주 묻는 질문 (FAQ)', HeadingLevel.HEADING_1, COLORS.primary),

  heading('Q1. 혜택을 안 쓰고 계속 모아둘 수 있나요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('네, 사용 기한 없이 계속 모아두실 수 있어요. 필요할 때 골라 쓰세요!'),

  heading('Q2. 혜택 사용 후 층수가 다시 올라가나요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('네! 새로운 시험 통과·숙제 완료·태도 우수 등 활동을 하시면 자연스럽게 층수가 다시 올라갑니다. 최고 기록은 유지됩니다.'),

  heading('Q3. 같은 층수에 두 번 도달하면 혜택을 또 받나요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('아니오. 각 마일스톤(10·20·30…)은 한 번만 혜택을 부여합니다 (claimedMilestones로 관리).'),

  heading('Q4. 혜택 사용 취소가 가능한가요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('사용 시 확인 다이얼로그가 뜨며, "확인" 후에는 되돌릴 수 없습니다. 신중히 사용해 주세요.'),

  heading('Q5. 70층 이상에서 어떤 혜택을 골라야 하나요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('자신의 학습 스타일에 맞춰 선택하세요. 시험 약한 학생은 재시험/CT 면제권, 숙제 부담 큰 학생은 숙제 면제권을 여러 개 모으는 것이 좋습니다.'),

  heading('Q6. 보상 보관함은 어디서 확인하나요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('학생 페이지 첫 화면 상단 "🎁 보상 보관함" 카드에서 확인할 수 있습니다. 사용 가능한 혜택과 사용 기록이 모두 표시됩니다.'),

  divider(),

  // ═══════════════ 7. 요약 ═══════════════
  heading('📋 7. 한눈에 보는 혜택 요약', HeadingLevel.HEADING_1, COLORS.success),
  table([
    [cell('층수', { bold: true, bg: COLORS.success, color: 'FFFFFF' }), cell('혜택', { bold: true, bg: COLORS.success, color: 'FFFFFF' }), cell('차감', { bold: true, bg: COLORS.success, color: 'FFFFFF' })],
    [cell('10층', { bold: true }), cell('☕ 휴식 5분 추가권'), cell('-10층', { color: COLORS.danger })],
    [cell('20층', { bold: true }), cell('📝 오답노트 작성 면제권'), cell('-20층', { color: COLORS.danger })],
    [cell('30층', { bold: true }), cell('📚 숙제 면제권'), cell('-30층', { color: COLORS.danger })],
    [cell('40층', { bold: true }), cell('🛡️ 재시험 면제권'), cell('-40층', { color: COLORS.danger })],
    [cell('50층', { bold: true }), cell('🎯 보충 면제권'), cell('-50층', { color: COLORS.danger })],
    [cell('60층', { bold: true }), cell('✅ CT 면제권'), cell('-60층', { color: COLORS.danger })],
    [cell('70층', { bold: true, color: COLORS.purple }), cell('🎁 6가지 중 2개 선택', { bold: true, color: COLORS.purple }), cell('선택 보상별', { color: COLORS.danger })],
    [cell('80층', { bold: true, color: COLORS.purple }), cell('🎁 6가지 중 2개 선택', { bold: true, color: COLORS.purple }), cell('선택 보상별', { color: COLORS.danger })],
    [cell('90층', { bold: true, color: COLORS.purple }), cell('🎁 6가지 중 2개 선택', { bold: true, color: COLORS.purple }), cell('선택 보상별', { color: COLORS.danger })],
    [cell('100층', { bold: true, color: COLORS.accent, size: 24 }), cell('🌟 6가지 중 3개 선택 (특별!)', { bold: true, color: COLORS.accent, size: 22 }), cell('선택 보상별', { color: COLORS.danger })],
  ]),

  divider(),

  // ═══════════════ 마무리 ═══════════════
  heading('🎉 마무리', HeadingLevel.HEADING_1, COLORS.primary),
  p([
    new TextRun({ text: '"', size: 30, color: COLORS.primary }),
    new TextRun({ text: '노력한 만큼 자유롭게 쓸 수 있는 나만의 학습 통화입니다.', bold: true, size: 26, color: COLORS.success }),
    new TextRun({ text: '"', size: 30, color: COLORS.primary }),
  ], { center: true }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 200, after: 100 },
    children: [new TextRun({ text: '🏰 열심히 탑을 쌓고, 필요할 때 자유롭게 사용하세요!', size: 22, color: COLORS.text })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 200, after: 100 },
    children: [new TextRun({ text: '— 파란수학학원 몰입관 —', size: 22, italics: true, color: COLORS.muted })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 100, after: 100 },
    children: [new TextRun({ text: '🌐 https://paran-math.vercel.app', size: 20, color: COLORS.primary })],
  }),
];

const doc = new Document({
  creator: '파란수학학원 몰입관',
  title: '몰입의 탑 층수별 혜택 안내',
  description: '10층마다 부여되는 8가지 마일스톤 혜택 안내 및 활용 전략',
  styles: {
    default: {
      document: { run: { font: '맑은 고딕', size: 22 } },
    },
  },
  sections: [{
    properties: { page: { margin: { top: 1000, right: 900, bottom: 1000, left: 900 } } },
    children,
  }],
});

const buffer = await Packer.toBuffer(doc);
const outputPath = '몰입의탑_층수별혜택_안내.docx';
writeFileSync(outputPath, buffer);
console.log(`✅ 워드 문서 생성 완료: ${outputPath}`);
console.log(`   파일 크기: ${(buffer.length / 1024).toFixed(1)} KB`);
console.log(`   섹션: 7개 (개요·자동보상·특별선택·사용규칙·전략·FAQ·요약)`);
console.log(`   경로: C:\\Users\\ksgbe\\OneDrive\\바탕 화면\\paran-math\\${outputPath}`);
