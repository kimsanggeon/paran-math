// 몰입의 나무 + 미스터리 박스 학생용 쉬운 안내문 워드 문서 생성
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, BorderStyle, ShadingType, Table, TableRow, TableCell, WidthType, HeightRule } from 'docx';
import { writeFileSync } from 'fs';

const COLORS = {
  emerald: '10B981',
  purple: '7C3AED',
  amber:  'F59E0B',
  danger: 'EF4444',
  primary:'4F46E5',
  text:   '1F2937',
  muted:  '6B7280',
  sky:    '0EA5E9',
  pink:   'EC4899',
};

const heading = (text, level = HeadingLevel.HEADING_1, color = COLORS.primary) =>
  new Paragraph({
    heading: level,
    spacing: { before: 320, after: 160 },
    children: [new TextRun({ text, bold: true, size: level === HeadingLevel.HEADING_1 ? 40 : level === HeadingLevel.HEADING_2 ? 30 : 24, color })],
  });

const p = (text, opts = {}) =>
  new Paragraph({
    spacing: { before: 80, after: 80, line: 360 },
    alignment: opts.center ? AlignmentType.CENTER : AlignmentType.LEFT,
    children: Array.isArray(text) ? text : [new TextRun({ text, size: opts.size || 24, bold: !!opts.bold, color: opts.color || COLORS.text, italics: !!opts.italics })],
  });

const bullet = (text, opts = {}) =>
  new Paragraph({
    bullet: { level: opts.level || 0 },
    spacing: { before: 40, after: 40, line: 320 },
    children: [new TextRun({ text, size: opts.size || 24, color: opts.color || COLORS.text, bold: !!opts.bold })],
  });

const colorBlock = (lines, fillColor) =>
  new Paragraph({
    shading: { type: ShadingType.SOLID, color: fillColor, fill: fillColor },
    spacing: { before: 120, after: 120, line: 340 },
    border: { top: { style: BorderStyle.SINGLE, size: 8, color: fillColor }, bottom: { style: BorderStyle.SINGLE, size: 8, color: fillColor } },
    children: lines.flatMap((l, i) => [
      new TextRun({ text: l, size: 24, color: 'FFFFFF', bold: i === 0 }),
      i < lines.length - 1 ? new TextRun({ text: '\n', break: 1 }) : null,
    ].filter(Boolean)),
  });

const divider = () =>
  new Paragraph({
    spacing: { before: 120, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: COLORS.primary } },
    children: [new TextRun({ text: '' })],
  });

const cell = (text, opts = {}) =>
  new TableCell({
    width: { size: opts.width || 25, type: WidthType.PERCENTAGE },
    shading: opts.bg ? { type: ShadingType.SOLID, color: opts.bg, fill: opts.bg } : undefined,
    children: [new Paragraph({
      alignment: opts.center !== false ? AlignmentType.CENTER : AlignmentType.LEFT,
      children: [new TextRun({ text, bold: !!opts.bold, color: opts.color || COLORS.text, size: opts.size || 22 })],
    })],
  });

const table = (rows) =>
  new Table({
    rows: rows.map(r => new TableRow({ children: r, height: { value: 600, rule: HeightRule.AT_LEAST } })),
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
  // ═════════════ 표지 ═════════════
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 300, after: 200 },
    children: [new TextRun({ text: '🌱 몰입의 나무 & 🎁 미스터리 박스', size: 42, bold: true, color: COLORS.emerald })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 100, after: 200 },
    children: [new TextRun({ text: '— 학생 여러분께 쉽게 알려드려요! —', size: 26, italics: true, color: COLORS.muted })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 400, after: 400 },
    children: [new TextRun({ text: '"매일 조금씩, 재미있게 공부해요!"', size: 30, bold: true, color: COLORS.primary })],
  }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 100, after: 600 },
    children: [new TextRun({ text: '📱 앱을 열면 홈 화면 위쪽에 두 개의 카드가 있어요.', size: 22, color: COLORS.text })],
  }),

  divider(),

  // ═════════════ Part 1. 몰입의 나무 ═════════════
  heading('🌱 첫 번째 — 몰입의 나무', HeadingLevel.HEADING_1, COLORS.emerald),
  p([
    new TextRun({ text: '"내가 열심히 공부하면 자라나는 ', size: 26 }),
    new TextRun({ text: '나만의 나무', bold: true, size: 26, color: COLORS.emerald }),
    new TextRun({ text: '"', size: 26 }),
  ]),

  heading('1. 어떻게 자라나요? 🌱', HeadingLevel.HEADING_2, COLORS.emerald),
  colorBlock([
    '💧 물 주는 방법은 딱 하나!',
    '   시험을 보거나 숙제를 완료하면',
    '   → 나무에 자동으로 물이 줘져요!',
    '',
    '⏰ 하루에 딱 1번만 자동 물주기 발동!',
    '   그 날 여러 번 활동해도 자동 물주기는 1번만.',
  ], COLORS.emerald),
  p([
    new TextRun({ text: '📌 물 주는 활동 예시', bold: true, size: 24, color: COLORS.primary }),
  ]),
  bullet('✅ 오늘 학원에서 일일테스트나 주간테스트를 보면 → 물 자동 부여'),
  bullet('✅ 숙제를 완료로 체크되면 → 물 자동 부여'),
  bullet('✅ 미스터리 박스에서 "씨앗" 뽑으면 → 물 3방울 보너스!'),
  bullet('✅ 🆕 선생님이 태도·노력을 인정하여 물방울 선물 → 특별 보너스!'),

  heading('🆕 2. 학습 태도에 따라 물방울이 달라져요!', HeadingLevel.HEADING_2, COLORS.purple),
  p('시험만 봐도 되는 게 아니에요. "어떤 자세로" 공부했는지도 중요해요!'),
  p('최근 3번 수업의 학습 태도 평균에 따라 자동 물방울 양이 달라져요:'),
  table([
    [
      cell('태도 평균', { bold: true, bg: COLORS.purple, color: 'FFFFFF' }),
      cell('물방울', { bold: true, bg: COLORS.purple, color: 'FFFFFF' }),
      cell('배지', { bold: true, bg: COLORS.purple, color: 'FFFFFF' }),
      cell('설명', { bold: true, bg: COLORS.purple, color: 'FFFFFF' }),
    ],
    [
      cell('4.5 ~ 5.0', { bold: true, color: COLORS.emerald }),
      cell('💧💧💧', { size: 32, bold: true }),
      cell('🌈 환상적', { bold: true, color: COLORS.emerald }),
      cell('3방울씩! 폭풍 성장', { center: false, bold: true }),
    ],
    [
      cell('4.0 ~ 4.49', { bold: true, color: COLORS.emerald }),
      cell('💧💧', { size: 32, bold: true }),
      cell('🌟 훌륭함', { bold: true, color: COLORS.emerald }),
      cell('2방울씩! 빠른 성장', { center: false, bold: true }),
    ],
    [
      cell('3.5 ~ 3.99', { bold: true }),
      cell('💧', { size: 32 }),
      cell('💚 양호', { bold: true, color: COLORS.emerald }),
      cell('1방울씩 (기본)', { center: false }),
    ],
    [
      cell('3.0 ~ 3.49', { bold: true }),
      cell('💧½', { size: 28 }),
      cell('💧 보통', { bold: true, color: COLORS.amber }),
      cell('0.5방울씩 (느린 성장)', { center: false }),
    ],
    [
      cell('2.5 ~ 2.99', { bold: true, color: COLORS.danger }),
      cell('❌', { size: 32 }),
      cell('⚠️ 미흡', { bold: true, color: COLORS.danger }),
      cell('물 없음! 성장 정체', { center: false, color: COLORS.danger }),
    ],
    [
      cell('< 2.5', { bold: true, color: COLORS.danger, size: 24 }),
      cell('💀', { size: 32 }),
      cell('💀 심각', { bold: true, color: COLORS.danger }),
      cell('물 없음 + 잎이 즉시 시들어요!', { center: false, color: COLORS.danger, bold: true }),
    ],
  ]),
  colorBlock([
    '💡 태도 5축 평가란?',
    '',
    '선생님이 매 수업마다 5가지를 1~5점으로 평가해요:',
    '  ① 이해도 - 배운 내용을 얼마나 이해하는가',
    '  ② 참여도 - 수업에 얼마나 참여하는가',
    '  ③ 집중도 - 얼마나 집중하는가',
    '  ④ 태도 - 배우려는 자세는 어떤가',
    '  ⑤ 끈기 - 끝까지 노력하는가',
  ], COLORS.purple),
  p([
    new TextRun({ text: '⚠️ 특별 규칙: ', bold: true, color: COLORS.danger, size: 24 }),
    new TextRun({ text: '태도 평균이 ', size: 24 }),
    new TextRun({ text: '2.5 이하', bold: true, color: COLORS.danger, size: 24 }),
    new TextRun({ text: '이면 시험을 봐도 물이 안 주어지고, ', size: 24 }),
    new TextRun({ text: '나뭇잎이 즉시 시들기 시작해요!', bold: true, color: COLORS.danger, size: 24 }),
  ]),
  p([
    new TextRun({ text: '✨ 하지만 걱정 마세요! ', bold: true, color: COLORS.emerald, size: 24 }),
    new TextRun({ text: '다음 수업에서 태도를 개선하면 다시 물이 나오고 나무도 살아나요.', size: 24 }),
  ]),

  heading('🆕 3. 선생님이 물방울을 선물해 줄 수 있어요! 🎁', HeadingLevel.HEADING_2, COLORS.sky),
  colorBlock([
    '🎁 선생님 물방울 선물!',
    '',
    '공부를 잘했거나, 태도가 좋았거나,',
    '친구를 도와줬을 때, 특별한 노력을 했을 때',
    '→ 선생님이 직접 물방울 1, 3, 5, 10개를 선물!',
    '',
    '선생님 선물은 즉시 나무에 반영돼요.',
    '심지어 시들어 있어도 다시 살아나요! 🌿',
  ], COLORS.sky),
  p([
    new TextRun({ text: '📌 선물받으면 어떻게 되나요?', bold: true, size: 24, color: COLORS.primary }),
  ]),
  bullet('💧 물방울이 즉시 나무에 추가돼요 (성장 촉진!)'),
  bullet('🌱 시들어 있던 나무도 다시 살아나요 (건강 회복)'),
  bullet('📝 학생 페이지에 3일간 알림 표시 — "선생님이 물 N방울 선물!"'),
  bullet('💬 선물 이유도 함께 표시 — "수학 문제 다 풀어서 대단해요!" 같은 격려 메시지'),
  bullet('📜 선물 이력이 저장돼요 — 언제·왜 받았는지 나중에 확인 가능'),

  heading('4. 나무의 7가지 모습 🌿', HeadingLevel.HEADING_2, COLORS.emerald),
  p('물을 준 횟수에 따라 나무가 이렇게 변해요:'),
  table([
    [cell('물 준 횟수', { bold: true, bg: COLORS.emerald, color: 'FFFFFF' }), cell('나무 모습', { bold: true, bg: COLORS.emerald, color: 'FFFFFF' }), cell('상태 이름', { bold: true, bg: COLORS.emerald, color: 'FFFFFF' })],
    [cell('0회 (시작)', { bold: true }), cell('🌰', { size: 44 }), cell('씨앗', { color: COLORS.emerald, bold: true })],
    [cell('5회', { bold: true }), cell('🌱', { size: 44 }), cell('새싹', { color: COLORS.emerald, bold: true })],
    [cell('15회', { bold: true }), cell('🌿', { size: 44 }), cell('어린 잎', { color: COLORS.emerald, bold: true })],
    [cell('30회', { bold: true }), cell('🪴', { size: 44 }), cell('작은 나무', { color: COLORS.emerald, bold: true })],
    [cell('50회', { bold: true }), cell('🌳', { size: 44 }), cell('큰 나무', { color: COLORS.emerald, bold: true })],
    [cell('75회', { bold: true }), cell('🌸', { size: 44 }), cell('꽃 핀 나무', { color: COLORS.pink, bold: true })],
    [cell('100회 (완성!)', { bold: true, color: COLORS.amber, size: 24 }), cell('🍎', { size: 44 }), cell('🏆 열매 나무', { color: COLORS.amber, bold: true, size: 24 })],
  ]),

  heading('5. 앗! 시들면 안 돼요 ⚠️', HeadingLevel.HEADING_2, COLORS.danger),
  p('며칠 동안 앱에 안 오면 나무가 시들어요!'),
  table([
    [cell('안 온 날 수', { bold: true, bg: COLORS.danger, color: 'FFFFFF' }), cell('나무 상태', { bold: true, bg: COLORS.danger, color: 'FFFFFF' }), cell('의미', { bold: true, bg: COLORS.danger, color: 'FFFFFF' })],
    [cell('0~1일', { bold: true }), cell('💚 건강해요', { color: COLORS.emerald, bold: true }), cell('걱정 없어요!', { center: false })],
    [cell('2~3일', { bold: true }), cell('💧 목말라요', { color: COLORS.amber, bold: true }), cell('빨리 오세요!', { center: false })],
    [cell('4~6일', { bold: true }), cell('😢 시들어요', { color: 'D97706', bold: true }), cell('큰일이에요...', { center: false })],
    [cell('7일 이상', { bold: true, color: COLORS.danger }), cell('💀 죽어가요', { color: COLORS.danger, bold: true }), cell('빨리 살려주세요!', { center: false, bold: true })],
  ]),
  p([
    new TextRun({ text: '💡 걱정 마세요! ', bold: true, color: COLORS.primary, size: 24 }),
    new TextRun({ text: '오늘 시험이나 숙제를 하면 다시 건강해져요! 😊', size: 24 }),
  ]),

  heading('6. 100회 완성하면? 🏆', HeadingLevel.HEADING_2, COLORS.amber),
  colorBlock([
    '🎉 축하합니다! 열매 나무 완성!',
    '',
    '완성된 나무는 → 정원에 저장돼요.',
    '그리고 새 씨앗을 자동으로 심어드려요!',
    '',
    '정원 완성 횟수는 계속 카운트돼요.',
    '2번, 3번, 5번… 계속 도전할 수 있어요!',
  ], COLORS.amber),

  divider(),

  // ═════════════ Part 2. 미스터리 박스 ═════════════
  heading('🎁 두 번째 — 미스터리 박스', HeadingLevel.HEADING_1, COLORS.purple),
  p([
    new TextRun({ text: '"매일 1번씩 열 수 있는 ', size: 26 }),
    new TextRun({ text: '랜덤 보상 상자', bold: true, size: 26, color: COLORS.purple }),
    new TextRun({ text: '"', size: 26 }),
  ]),

  heading('1. 언제 열 수 있나요? 📅', HeadingLevel.HEADING_2, COLORS.purple),
  colorBlock([
    '🕐 매일 딱 1번!',
    '',
    '오늘 열었으면 → 내일까지 기다려야 해요.',
    '내일 자정이 지나면 다시 열 수 있어요.',
    '',
    '⚠️ 오늘 안 열면 그 날의 보상을 잃어요!',
    '   매일 잊지 말고 열어주세요!',
  ], COLORS.purple),

  heading('2. 뭐가 나올까요? 🎲', HeadingLevel.HEADING_2, COLORS.purple),
  p('박스를 열면 5가지 보상 중 하나가 랜덤으로 나와요!'),
  table([
    [cell('보상', { bold: true, bg: COLORS.purple, color: 'FFFFFF' }), cell('확률', { bold: true, bg: COLORS.purple, color: 'FFFFFF' }), cell('설명', { bold: true, bg: COLORS.purple, color: 'FFFFFF' })],
    [cell('🌱 씨앗 물 3개', { bold: true }), cell('60%', { bold: true, color: COLORS.emerald }), cell('나무에 물 3방울 자동 부여', { center: false })],
    [cell('⭐ 몰입의 탑 +1층', { bold: true }), cell('25%', { bold: true, color: COLORS.amber }), cell('탑 층수가 즉시 1층 올라감', { center: false })],
    [cell('🃏 수학자 카드 1장', { bold: true }), cell('10%', { bold: true, color: COLORS.purple }), cell('10명 수학자 중 랜덤 획득', { center: false })],
    [cell('💎 특별 보상 +3층', { bold: true }), cell('4%', { bold: true, color: COLORS.sky }), cell('탑 층수가 3층 올라감', { center: false })],
    [cell('🌟 레전더리 +10층!', { bold: true, color: COLORS.danger }), cell('1%', { bold: true, color: COLORS.danger }), cell('대박! 탑 층수 10층 상승!', { center: false, bold: true, color: COLORS.danger })],
  ]),
  p([
    new TextRun({ text: '💡 확률이 낮은 보상도 100번 열면 몇 번은 나와요! 매일 열어보세요.', size: 22, color: COLORS.muted }),
  ]),

  heading('3. 수학자 카드 모으기 🃏', HeadingLevel.HEADING_2, COLORS.purple),
  p('총 10명의 수학자 카드가 있어요. 모두 모으면 특별한 보상이 있어요!'),
  table([
    [cell('카드', { bold: true, bg: COLORS.purple, color: 'FFFFFF' }), cell('수학자', { bold: true, bg: COLORS.purple, color: 'FFFFFF' }), cell('명언', { bold: true, bg: COLORS.purple, color: 'FFFFFF' })],
    [cell('📐', { size: 32 }), cell('피타고라스', { bold: true }), cell('"만물의 근원은 수"', { center: false })],
    [cell('📏', { size: 32 }), cell('유클리드', { bold: true }), cell('"기하학에 왕도는 없다"', { center: false })],
    [cell('💧', { size: 32 }), cell('아르키메데스', { bold: true }), cell('"유레카!"', { center: false })],
    [cell('🔢', { size: 32 }), cell('오일러', { bold: true }), cell('"e^(iπ) + 1 = 0"', { center: false })],
    [cell('📊', { size: 32 }), cell('가우스', { bold: true }), cell('"수학은 과학의 여왕"', { center: false })],
    [cell('🌀', { size: 32 }), cell('리만', { bold: true }), cell('"가설의 아버지"', { center: false })],
    [cell('🍎', { size: 32 }), cell('뉴턴', { bold: true }), cell('"거인의 어깨 위에서"', { center: false })],
    [cell('∫', { size: 32 }), cell('라이프니츠', { bold: true }), cell('"미적분의 아버지"', { center: false })],
    [cell('📝', { size: 32 }), cell('페르마', { bold: true }), cell('"여백이 부족하여…"', { center: false })],
    [cell('🌟', { size: 32 }), cell('라마누잔', { bold: true }), cell('"방정식은 신의 언어"', { center: false })],
  ]),
  colorBlock([
    '🏆 10명 모두 모으면?',
    '',
    '→ 몰입의 탑 +20층 보너스!',
    '   진짜 대박이에요!',
  ], COLORS.amber),

  divider(),

  // ═════════════ Part 3. 학생을 위한 팁 ═════════════
  heading('💡 세 번째 — 매일 접속하면 좋은 이유', HeadingLevel.HEADING_1, COLORS.primary),
  p('매일 앱을 열고 활동하면 이 3가지가 좋아져요:'),
  colorBlock([
    '① 🌱 몰입의 나무가 자라요',
    '   시들지 않고 계속 성장!',
  ], COLORS.emerald),
  colorBlock([
    '② 🎁 미스터리 박스 보상 획득!',
    '   매일 안 열면 놓쳐요.',
  ], COLORS.purple),
  colorBlock([
    '③ 🏰 몰입의 탑 층수 상승',
    '   시험·숙제로 자연스럽게 상승!',
  ], COLORS.amber),

  heading('🌟 자주 물어보는 질문 (FAQ)', HeadingLevel.HEADING_2, COLORS.primary),

  heading('Q1. 오늘 공부 안 했는데 나무가 시들어요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('걱정 마세요! 내일 시험이나 숙제를 하면 자동으로 물이 줘져서 다시 건강해져요. 😊'),

  heading('Q2. 미스터리 박스 실수로 늦게 열었어요.', HeadingLevel.HEADING_3, COLORS.primary),
  p('오늘 안에 열면 괜찮아요! 매일 자정(00시)이 지나면 새 박스가 열려요.'),

  heading('Q3. 카드 중복으로 나오면 어떻게 해요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('중복도 괜찮아요. 카드는 처음 얻을 때만 콜렉션에 표시되고, 중복으로 얻어도 계속 개수는 늘어나요.'),

  heading('Q4. 나무가 완성되면 다시 처음부터?', HeadingLevel.HEADING_3, COLORS.primary),
  p('네! 100회 물 주면 열매 나무 완성 → 정원에 저장 → 새 씨앗 시작. 정원 완성 개수는 자랑할 수 있어요!'),

  heading('Q5. 카드 세트 20층 보너스는 언제 받아요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('10명 수학자 카드를 모두 모은 순간 자동으로 몰입의 탑에 +20층이 더해져요!'),

  heading('🆕 Q6. 시험 봤는데 물이 안 늘어났어요. 왜죠?', HeadingLevel.HEADING_3, COLORS.primary),
  p('최근 3번 수업 태도 평균이 2.99 이하일 때 자동 물주기가 멈춰요. 다음 수업에서 수업에 잘 참여하고 집중하면 다시 물이 나와요!'),

  heading('🆕 Q7. 나뭇잎이 갑자기 시들어요. 어떻게 해요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('최근 태도 평균이 2.5 이하이면 잎이 즉시 시들어요. 다음 수업에서 태도를 개선하면 자동으로 회복돼요. 또는 선생님이 물방울을 선물해 주시면 즉시 다시 살아나요!'),

  heading('🆕 Q8. 선생님이 물방울을 선물하면 어떻게 알 수 있어요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('나무 카드 아래에 3일간 노란색 알림이 표시돼요: "🎁 선생님이 물 N방울 선물!" + 선생님이 남긴 격려 메시지. 나무는 즉시 자라고 시들었던 상태도 회복돼요.'),

  heading('🆕 Q9. 어떻게 하면 선생님 선물을 자주 받을 수 있나요?', HeadingLevel.HEADING_3, COLORS.primary),
  p('선생님은 여러분이 열심히 공부하는 모습을 보면 선물을 주세요. 이런 순간에 자주 받을 수 있어요: 시험 만점, 태도 우수, 친구 도와줌, 오답 정리 잘함, 특별한 노력, 발표 잘함 등!'),

  divider(),

  // ═════════════ 마무리 ═════════════
  heading('🎉 마무리 — 매일 조금씩!', HeadingLevel.HEADING_1, COLORS.primary),
  p([
    new TextRun({ text: '"', size: 32, color: COLORS.primary }),
    new TextRun({ text: '매일 5분씩만 앱을 열어보세요!', bold: true, size: 28, color: COLORS.emerald }),
    new TextRun({ text: '"', size: 32, color: COLORS.primary }),
  ], { center: true }),
  new Paragraph({
    alignment: AlignmentType.CENTER, spacing: { before: 200, after: 100 },
    children: [new TextRun({ text: '🌱 나무도 자라고 🎁 박스도 열고 🏰 탑도 올라가고 — 재미있어요!', size: 24, color: COLORS.text })],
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
  title: '몰입의 나무 & 미스터리 박스 학생 안내',
  description: '학생을 위한 몰입의 나무·미스터리 박스 게임화 시스템 쉬운 안내문',
  styles: { default: { document: { run: { font: '맑은 고딕', size: 24 } } } },
  sections: [{
    properties: { page: { margin: { top: 1000, right: 900, bottom: 1000, left: 900 } } },
    children,
  }],
});

const buffer = await Packer.toBuffer(doc);
const outputPath = '몰입의나무_미스터리박스_학생안내_v2.docx';
writeFileSync(outputPath, buffer);
console.log(`✅ 워드 문서 생성 완료: ${outputPath}`);
console.log(`   파일 크기: ${(buffer.length / 1024).toFixed(1)} KB`);
console.log(`   섹션: 3 (몰입의 나무, 미스터리 박스, FAQ)`);
console.log(`   경로: C:\\Users\\ksgbe\\OneDrive\\바탕 화면\\paran-math\\${outputPath}`);
