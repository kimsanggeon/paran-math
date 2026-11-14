// ─────────────────────────────────────────────────────────────
// 🌳 몰입의 숲 — 캐릭터 아트 (직접 그린 SVG, 외부 이미지 0개)
//   · 모두 viewBox 0 0 100 100 → 어떤 크기로도 선명 (도감 40px ~ 히어로 200px)
//   · 귀여움 규칙: 큰 머리 · 아래로 내려온 큰 눈 · 하이라이트 2개 · 발그레한 볼 · 둥근 실루엣
//   · 검정 대신 '같은 색 계열의 진한 색'으로 외곽선 → 부드럽고 고급스럽게
//   · 영웅·전설 등급은 실루엣을 날카롭게 + 광채/반짝임으로 '멋짐' 강조
// ─────────────────────────────────────────────────────────────
import React from 'react';

// 공통 얼굴 부품 ------------------------------------------------
// 큰 눈 + 하이라이트 2개 (귀여움의 핵심)
const Eye = ({ cx, cy, rx = 5.6, ry = 6.6, dark = '#3B2B25' }) => (
  <g>
    <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={dark} />
    <circle cx={cx - rx * 0.32} cy={cy - ry * 0.36} r={rx * 0.38} fill="#fff" />
    <circle cx={cx + rx * 0.34} cy={cy + ry * 0.3} r={rx * 0.19} fill="#fff" opacity="0.85" />
  </g>
);
// 감은 눈(웃는 눈) — ‿ 모양
const EyeHappy = ({ cx, cy, w = 6, stroke = '#3B2B25' }) => (
  <path d={`M${cx - w} ${cy} q${w} ${w * 0.9} ${w * 2} 0`} fill="none" stroke={stroke} strokeWidth="2.6" strokeLinecap="round" />
);
const Cheek = ({ cx, cy, rx = 5, ry = 3.4, fill = '#FF8FA8' }) => (
  <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={fill} opacity="0.5" />
);
// 방긋 웃는 입
const SmileMouth = ({ cx, cy, w = 6, stroke = '#5A4038' }) => (
  <path d={`M${cx - w} ${cy} q${w} ${w * 1.05} ${w * 2} 0`} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
);
const Sparkle = ({ x, y, s = 4, fill = '#FFF3B0' }) => (
  <path d={`M${x} ${y - s} L${x + s * 0.32} ${y - s * 0.32} L${x + s} ${y} L${x + s * 0.32} ${y + s * 0.32} L${x} ${y + s} L${x - s * 0.32} ${y + s * 0.32} L${x - s} ${y} L${x - s * 0.32} ${y - s * 0.32} Z`} fill={fill} />
);

// ── 1. 🐤 새싹병아리 삐약 (일반) ────────────────────────────
const Ppiyak = () => (
  <g>
    <defs>
      <radialGradient id="fa-ppiyak-b" cx="38%" cy="30%">
        <stop offset="0%" stopColor="#FFF3B8" /><stop offset="100%" stopColor="#FFD23F" />
      </radialGradient>
    </defs>
    <ellipse cx="50" cy="86" rx="24" ry="5" fill="#000" opacity="0.08" />
    {/* 새싹 */}
    <path d="M50 24 q1 -10 -6 -13 q-2 9 6 13Z" fill="#7BD389" stroke="#4FA35C" strokeWidth="1.4" />
    <path d="M50 24 q2 -8 9 -9 q-1 7 -9 9Z" fill="#A7E8B0" stroke="#4FA35C" strokeWidth="1.4" />
    <path d="M50 30 v-7" stroke="#4FA35C" strokeWidth="2.2" strokeLinecap="round" />
    {/* 몸통 */}
    <ellipse cx="50" cy="56" rx="29" ry="28" fill="url(#fa-ppiyak-b)" stroke="#E8A800" strokeWidth="2.2" />
    {/* 날개 */}
    <ellipse cx="24" cy="60" rx="7" ry="11" fill="#FFE066" stroke="#E8A800" strokeWidth="1.8" transform="rotate(-18 24 60)" />
    <ellipse cx="76" cy="60" rx="7" ry="11" fill="#FFE066" stroke="#E8A800" strokeWidth="1.8" transform="rotate(18 76 60)" />
    {/* 얼굴 */}
    <Eye cx={40} cy={53} /><Eye cx={60} cy={53} />
    <path d="M44 64 L50 70 L56 64 Z" fill="#FF9F45" stroke="#E07B2E" strokeWidth="1.3" strokeLinejoin="round" />
    <Cheek cx={30} cy={63} /><Cheek cx={70} cy={63} />
    {/* 발 */}
    <path d="M42 82 v5 M38 88 h9 M58 82 v5 M53 88 h9" stroke="#FF9F45" strokeWidth="2.6" strokeLinecap="round" />
  </g>
);

// ── 2. 🐿️ 도토리다람쥐 또리 (일반) ──────────────────────────
const Ddori = () => (
  <g>
    <defs>
      <radialGradient id="fa-ddori-b" cx="38%" cy="30%">
        <stop offset="0%" stopColor="#D99A6C" /><stop offset="100%" stopColor="#A9643C" />
      </radialGradient>
    </defs>
    <ellipse cx="46" cy="88" rx="22" ry="4.5" fill="#000" opacity="0.08" />
    {/* 꼬리 — 크고 복슬복슬하게, 몸 뒤에서 위로 말려 올라감 */}
    <path d="M66 78 q28 -2 26 -28 q-2 -24 -24 -20 q18 6 17 22 q-1 20 -19 22Z" fill="#C98553" stroke="#8C5230" strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M90 44 q7 20 -12 32 q14 -4 15 -20Z" fill="#EBC49C" opacity="0.85" />
    {/* 귀 */}
    <path d="M29 35 q-4 -14 5 -15 q6 7 4 16Z" fill="#C98553" stroke="#8C5230" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M63 35 q4 -14 -5 -15 q-6 7 -4 16Z" fill="#C98553" stroke="#8C5230" strokeWidth="1.8" strokeLinejoin="round" />
    {/* 몸통 */}
    <ellipse cx="46" cy="57" rx="27" ry="26" fill="url(#fa-ddori-b)" stroke="#8C5230" strokeWidth="2.2" />
    <ellipse cx="46" cy="67" rx="15" ry="14" fill="#F7E7D2" />
    {/* 얼굴 */}
    <Eye cx={36} cy={50} rx={5.4} ry={6.4} /><Eye cx={56} cy={50} rx={5.4} ry={6.4} />
    <path d="M46 60 l-3.2 -3.2 h6.4Z" fill="#5A3B2A" />
    <path d="M46 60 v2.4 M41.5 65 q4.5 3 9 0" fill="none" stroke="#8C5230" strokeWidth="1.8" strokeLinecap="round" />
    <Cheek cx={27} cy={58} rx={4.8} /><Cheek cx={65} cy={58} rx={4.8} />
    {/* 도토리 (배 위에 살포시) */}
    <g>
      <ellipse cx="46" cy="76" rx="6.6" ry="7" fill="#EFC48D" stroke="#A9743C" strokeWidth="1.5" />
      <path d="M39.4 72 q6.6 -5 13.2 0Z" fill="#8C5230" />
      <rect x="39.4" y="68.6" width="13.2" height="4.6" rx="2.2" fill="#8C5230" />
      <path d="M46 68.6 v-3" stroke="#8C5230" strokeWidth="1.8" strokeLinecap="round" />
    </g>
  </g>
);

// ── 3. 🐢 끈기거북 느긋 (일반) ─────────────────────────────
const Neugit = () => (
  <g>
    <defs>
      <radialGradient id="fa-neugit-s" cx="36%" cy="26%">
        <stop offset="0%" stopColor="#8FD9A8" /><stop offset="100%" stopColor="#3E9E6B" />
      </radialGradient>
    </defs>
    <ellipse cx="50" cy="86" rx="26" ry="5" fill="#000" opacity="0.08" />
    {/* 다리 */}
    <ellipse cx="24" cy="76" rx="9" ry="6.5" fill="#A9E3B8" stroke="#3E9E6B" strokeWidth="1.8" />
    <ellipse cx="76" cy="76" rx="9" ry="6.5" fill="#A9E3B8" stroke="#3E9E6B" strokeWidth="1.8" />
    {/* 등껍질 */}
    <path d="M18 66 q0 -30 32 -30 q32 0 32 30Z" fill="url(#fa-neugit-s)" stroke="#2F7D54" strokeWidth="2.4" strokeLinejoin="round" />
    <g fill="none" stroke="#2F7D54" strokeWidth="1.5" opacity="0.75">
      <path d="M50 38 v28 M32 46 l8 20 M68 46 l-8 20 M24 58 h52" />
    </g>
    {/* 배 */}
    <path d="M18 66 q32 10 64 0 q-3 8 -32 8 q-29 0 -32 -8Z" fill="#D9F2E1" stroke="#3E9E6B" strokeWidth="1.8" strokeLinejoin="round" />
    {/* 머리 */}
    <ellipse cx="50" cy="72" rx="15" ry="13" fill="#A9E3B8" stroke="#3E9E6B" strokeWidth="2" />
    <EyeHappy cx={43} cy={70} w={4} /><EyeHappy cx={57} cy={70} w={4} />
    <SmileMouth cx={50} cy={76} w={4} stroke="#2F7D54" />
    <Cheek cx={38} cy={76} rx={3.6} ry={2.6} /><Cheek cx={62} cy={76} rx={3.6} ry={2.6} />
  </g>
);

// ── 4. 🐸 연산개구리 깨굴 (일반) ───────────────────────────
const Ggaegul = () => (
  <g>
    <defs>
      <radialGradient id="fa-ggaegul-b" cx="38%" cy="32%">
        <stop offset="0%" stopColor="#A8E063" /><stop offset="100%" stopColor="#56AB2F" />
      </radialGradient>
    </defs>
    <ellipse cx="50" cy="87" rx="26" ry="5" fill="#000" opacity="0.08" />
    <ellipse cx="22" cy="78" rx="10" ry="6" fill="#7CC93F" stroke="#3F8A22" strokeWidth="1.8" />
    <ellipse cx="78" cy="78" rx="10" ry="6" fill="#7CC93F" stroke="#3F8A22" strokeWidth="1.8" />
    {/* 몸통 */}
    <ellipse cx="50" cy="60" rx="29" ry="25" fill="url(#fa-ggaegul-b)" stroke="#3F8A22" strokeWidth="2.2" />
    <ellipse cx="50" cy="70" rx="18" ry="13" fill="#EAF7D0" opacity="0.95" />
    {/* 눈두덩(개구리 특징 — 머리 위) */}
    <circle cx="36" cy="34" r="11.5" fill="#8FD44F" stroke="#3F8A22" strokeWidth="2" />
    <circle cx="64" cy="34" r="11.5" fill="#8FD44F" stroke="#3F8A22" strokeWidth="2" />
    <Eye cx={36} cy={35} rx={5.4} ry={6} /><Eye cx={64} cy={35} rx={5.4} ry={6} />
    {/* 입 */}
    <path d="M34 56 q16 13 32 0" fill="none" stroke="#3F8A22" strokeWidth="2.6" strokeLinecap="round" />
    <Cheek cx={27} cy={54} rx={4.4} /><Cheek cx={73} cy={54} rx={4.4} />
    {/* 계산 기호 */}
    <text x="50" y="74" textAnchor="middle" fontSize="11" fontWeight="900" fill="#3F8A22" opacity="0.65">＋−</text>
  </g>
);

// ── 5. 🦊 행운여우 포시 (희귀) ─────────────────────────────
const Posi = () => (
  <g>
    <defs>
      <radialGradient id="fa-posi-b" cx="38%" cy="28%">
        <stop offset="0%" stopColor="#FFB067" /><stop offset="100%" stopColor="#EE7B31" />
      </radialGradient>
    </defs>
    <ellipse cx="46" cy="88" rx="23" ry="4.5" fill="#000" opacity="0.08" />
    {/* 꼬리 — 오른쪽으로 크게 뻗고 끝은 하얗게 */}
    <path d="M66 74 q30 2 28 -22 q-2 -22 -22 -18 q16 8 14 22 q-2 16 -20 18Z" fill="#F09141" stroke="#C4611F" strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M72 34 q20 -4 22 16 q-4 -14 -22 -8Z" fill="#FFF6EC" stroke="#C4611F" strokeWidth="1.6" strokeLinejoin="round" />
    {/* 귀 */}
    <path d="M26 34 L18 8 L42 26 Z" fill="#F09141" stroke="#C4611F" strokeWidth="2" strokeLinejoin="round" />
    <path d="M27 28 L23.5 14 L35 24 Z" fill="#FFC2C2" />
    <path d="M66 34 L76 9 L52 25 Z" fill="#F09141" stroke="#C4611F" strokeWidth="2" strokeLinejoin="round" />
    <path d="M65 28 L70 15 L59 23 Z" fill="#FFC2C2" />
    {/* 얼굴 */}
    <ellipse cx="46" cy="56" rx="27" ry="25" fill="url(#fa-posi-b)" stroke="#C4611F" strokeWidth="2.2" />
    {/* 하얀 볼·주둥이 (부드럽게) */}
    <ellipse cx="46" cy="68" rx="14" ry="9.5" fill="#FFF6EC" />
    <ellipse cx="30" cy="63" rx="7" ry="6" fill="#FFF6EC" opacity="0.85" />
    <ellipse cx="62" cy="63" rx="7" ry="6" fill="#FFF6EC" opacity="0.85" />
    <Eye cx={36} cy={52} /><Eye cx={56} cy={52} />
    <path d="M46 63 l-3.2 -3.2 h6.4Z" fill="#5A3B2A" />
    <path d="M46 63 v2.6 M41 69 q5 3.4 10 0" fill="none" stroke="#8C5230" strokeWidth="1.8" strokeLinecap="round" />
    <Cheek cx={26} cy={57} rx={4.4} /><Cheek cx={66} cy={57} rx={4.4} />
    {/* 네잎클로버 (귀 옆) */}
    <g transform="translate(70,22)">
      <circle cx="0" cy="-3.4" r="3.2" fill="#66D17A" /><circle cx="3.4" cy="0" r="3.2" fill="#66D17A" />
      <circle cx="0" cy="3.4" r="3.2" fill="#66D17A" /><circle cx="-3.4" cy="0" r="3.2" fill="#66D17A" />
      <circle cx="0" cy="0" r="1.2" fill="#3E9E6B" />
    </g>
  </g>
);

// ── 6. 🦌 집중사슴 루미 (희귀) ─────────────────────────────
const Lumi = () => (
  <g>
    <defs>
      <radialGradient id="fa-lumi-b" cx="38%" cy="30%">
        <stop offset="0%" stopColor="#E8C39E" /><stop offset="100%" stopColor="#C08B5C" />
      </radialGradient>
      <radialGradient id="fa-lumi-glow" cx="50%" cy="50%">
        <stop offset="0%" stopColor="#FFF6C2" stopOpacity="1" />
        <stop offset="100%" stopColor="#FFD84D" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="50" cy="88" rx="23" ry="4.5" fill="#000" opacity="0.08" />
    {/* 뿔 */}
    <g stroke="#9A6B3F" strokeWidth="3" fill="none" strokeLinecap="round">
      <path d="M34 30 q-6 -10 -4 -18 M31 20 q-7 -2 -9 -8 M34 30 q-10 -3 -12 -10" />
      <path d="M66 30 q6 -10 4 -18 M69 20 q7 -2 9 -8 M66 30 q10 -3 12 -10" />
    </g>
    {/* 빛 */}
    <circle cx="50" cy="16" r="14" fill="url(#fa-lumi-glow)" />
    <circle cx="50" cy="16" r="4.6" fill="#FFF3A8" stroke="#FFD84D" strokeWidth="1.6" />
    {/* 귀 */}
    <ellipse cx="24" cy="46" rx="9" ry="6" fill="#D9A876" stroke="#9A6B3F" strokeWidth="1.8" transform="rotate(-25 24 46)" />
    <ellipse cx="76" cy="46" rx="9" ry="6" fill="#D9A876" stroke="#9A6B3F" strokeWidth="1.8" transform="rotate(25 76 46)" />
    {/* 얼굴 */}
    <ellipse cx="50" cy="58" rx="26" ry="25" fill="url(#fa-lumi-b)" stroke="#9A6B3F" strokeWidth="2.2" />
    <g fill="#FFF2DC" opacity="0.9">
      <circle cx="32" cy="48" r="2.4" /><circle cx="38" cy="41" r="1.8" /><circle cx="68" cy="48" r="2.4" /><circle cx="62" cy="41" r="1.8" />
    </g>
    <ellipse cx="50" cy="68" rx="12" ry="9" fill="#F5DFC6" />
    <Eye cx={40} cy={55} rx={5.8} ry={6.8} /><Eye cx={60} cy={55} rx={5.8} ry={6.8} />
    <ellipse cx="50" cy="66" rx="3.6" ry="2.8" fill="#6B4A32" />
    <SmileMouth cx={50} cy={71} w={4.5} />
    <Cheek cx={31} cy={63} /><Cheek cx={69} cy={63} />
  </g>
);

// ── 7. 🐧 한파펭귄 뽀득 (희귀) ─────────────────────────────
const Ppodeuk = () => (
  <g>
    <defs>
      <linearGradient id="fa-ppodeuk-b" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#4A5A7A" /><stop offset="100%" stopColor="#22304C" />
      </linearGradient>
    </defs>
    <ellipse cx="50" cy="90" rx="22" ry="4" fill="#000" opacity="0.08" />
    {/* 몸통 */}
    <ellipse cx="50" cy="56" rx="27" ry="31" fill="url(#fa-ppodeuk-b)" stroke="#16223A" strokeWidth="2.2" />
    <ellipse cx="50" cy="62" rx="18" ry="24" fill="#FFFDF7" />
    {/* 날개 */}
    <ellipse cx="22" cy="58" rx="6.5" ry="16" fill="#33456B" stroke="#16223A" strokeWidth="1.8" transform="rotate(-12 22 58)" />
    <ellipse cx="78" cy="58" rx="6.5" ry="16" fill="#33456B" stroke="#16223A" strokeWidth="1.8" transform="rotate(12 78 58)" />
    {/* 목도리 */}
    <path d="M28 62 q22 10 44 0 q-3 9 -22 9 q-19 0 -22 -9Z" fill="#E8455F" stroke="#B72C43" strokeWidth="1.8" strokeLinejoin="round" />
    <path d="M68 68 q7 6 4 15 q-6 1 -8 -13Z" fill="#E8455F" stroke="#B72C43" strokeWidth="1.6" strokeLinejoin="round" />
    {/* 얼굴 */}
    <Eye cx={41} cy={45} rx={5} ry={6} /><Eye cx={59} cy={45} rx={5} ry={6} />
    <path d="M44 54 L50 60 L56 54 Z" fill="#FFA62B" stroke="#D9821A" strokeWidth="1.3" strokeLinejoin="round" />
    <Cheek cx={31} cy={52} rx={4.4} /><Cheek cx={69} cy={52} rx={4.4} />
    {/* 발 */}
    <path d="M40 86 q-6 5 0 5 h8 q3 -3 -2 -5Z" fill="#FFA62B" stroke="#D9821A" strokeWidth="1.4" />
    <path d="M60 86 q6 5 0 5 h-8 q-3 -3 2 -5Z" fill="#FFA62B" stroke="#D9821A" strokeWidth="1.4" />
    {/* 눈송이 */}
    <g stroke="#BFE6FF" strokeWidth="1.6" strokeLinecap="round" opacity="0.9">
      <path d="M16 22 v8 M12 26 h8 M13.2 23.2 l5.6 5.6 M18.8 23.2 l-5.6 5.6" />
      <path d="M85 30 v6 M82 33 h6" />
    </g>
  </g>
);

// ── 8. 🦔 오답고슴도치 까칠 (희귀) ─────────────────────────
const Kkachil = () => (
  <g>
    <defs>
      <linearGradient id="fa-kkachil-s" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#9A7B5F" /><stop offset="100%" stopColor="#6B5340" />
      </linearGradient>
    </defs>
    <ellipse cx="50" cy="88" rx="24" ry="4.5" fill="#000" opacity="0.08" />
    {/* 가시 */}
    <path d="M14 66 L20 44 L26 56 L32 32 L38 50 L46 26 L54 48 L62 30 L68 54 L76 40 L82 62 L88 52 q4 22 -38 22 q-42 0 -36 -22Z"
      fill="url(#fa-kkachil-s)" stroke="#4E3B2C" strokeWidth="2" strokeLinejoin="round" />
    {/* 얼굴 — 따뜻한 살구빛으로 (창백함 개선) */}
    <ellipse cx="50" cy="70" rx="21" ry="16" fill="#F7D9AE" stroke="#B98B58" strokeWidth="2.2" />
    <Eye cx={42} cy={66} rx={4.8} ry={5.6} /><Eye cx={58} cy={66} rx={4.8} ry={5.6} />
    <ellipse cx="50" cy="76" rx="3.4" ry="2.6" fill="#4E3B2C" />
    <path d="M50 78.6 v1.8 M45.5 83 q4.5 3 9 0" fill="none" stroke="#8C6B4F" strokeWidth="1.8" strokeLinecap="round" />
    <Cheek cx={33} cy={74} rx={4.4} ry={3} /><Cheek cx={67} cy={74} rx={4.4} ry={3} />
    {/* 연필 — 화면 안쪽으로, 가시 사이에 꽂힌 느낌 */}
    <g transform="rotate(28 74 52)">
      <rect x="70.5" y="34" width="7" height="24" rx="1.6" fill="#FFC93C" stroke="#D9A11A" strokeWidth="1.3" />
      <path d="M70.5 58 h7 l-3.5 7Z" fill="#F7E3C6" stroke="#D9A11A" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M72.7 63 h2.6 l-1.3 2.6Z" fill="#3B2B25" />
      <rect x="70.5" y="29.6" width="7" height="4.8" rx="1.5" fill="#FF8FA8" stroke="#D9A11A" strokeWidth="1.1" />
    </g>
  </g>
);

// -- 9. 도약매 하이 (영웅) — 황금 갑주의 감시자 --------------
const High = () => (
  <g>
    <defs>
      <radialGradient id="fa-high-disc" cx="50%" cy="36%">
        <stop offset="0%" stopColor="#33405C" /><stop offset="100%" stopColor="#0B0F1C" />
      </radialGradient>
      <linearGradient id="fa-high-fe" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stopColor="#46577D" /><stop offset="55%" stopColor="#26314B" /><stop offset="100%" stopColor="#141B2C" />
      </linearGradient>
      <linearGradient id="fa-high-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FBE7A8" /><stop offset="45%" stopColor="#E3B84F" /><stop offset="100%" stopColor="#A87A1E" />
      </linearGradient>
      <radialGradient id="fa-high-halo" cx="50%" cy="50%">
        <stop offset="55%" stopColor="#F5C542" stopOpacity="0" />
        <stop offset="80%" stopColor="#F5C542" stopOpacity="0.5" />
        <stop offset="100%" stopColor="#F5C542" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="50" cy="50" r="49" fill="url(#fa-high-disc)" />
    {/* 황금 후광 (만다라) */}
    <circle cx="50" cy="33" r="27" fill="url(#fa-high-halo)" />
    <g stroke="#F5C542" strokeWidth="0.7" opacity="0.7">
      {Array.from({ length: 24 }).map((_, i) => {
        const a = (i * 15 * Math.PI) / 180;
        return <line key={i} x1={50 + Math.cos(a) * 20.5} y1={33 + Math.sin(a) * 20.5} x2={50 + Math.cos(a) * 27} y2={33 + Math.sin(a) * 27} />;
      })}
    </g>
    <circle cx="50" cy="33" r="19.6" fill="none" stroke="#F5C542" strokeWidth="0.8" opacity="0.85" />
    <circle cx="50" cy="33" r="28.4" fill="none" stroke="#F5C542" strokeWidth="0.6" opacity="0.45" />
    {/* 바위 */}
    <path d="M12 100 L26 82 L40 88 L52 76 L68 86 L80 80 L92 100Z" fill="#4A5568" stroke="#232A38" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M26 82 L40 88 L34 100 L16 100Z" fill="#5D6B80" />
    {/* 꼬리깃 */}
    <path d="M40 74 L36 96 L50 90 L64 96 L60 74Z" fill="url(#fa-high-fe)" stroke="#0B0F1C" strokeWidth="1.1" strokeLinejoin="round" />
    {/* 접은 날개 */}
    <path d="M34 48 C21 55 17 71 24 85 C26 70 30 58 38 52Z" fill="url(#fa-high-fe)" stroke="#0B0F1C" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M66 48 C79 55 83 71 76 85 C74 70 70 58 62 52Z" fill="url(#fa-high-fe)" stroke="#0B0F1C" strokeWidth="1.2" strokeLinejoin="round" />
    <g stroke="#93A7CC" strokeWidth="0.6" opacity="0.45" fill="none">
      <path d="M24 60 l10 3 M23 69 l10 3 M24 78 l9 3 M76 60 l-10 3 M77 69 l-10 3 M76 78 l-9 3" />
    </g>
    {/* 몸통 */}
    <path d="M50 40 C63 42 70 56 68 70 C66 82 58 88 50 88 C42 88 34 82 32 70 C30 56 37 42 50 40Z"
      fill="url(#fa-high-fe)" stroke="#0B0F1C" strokeWidth="1.4" strokeLinejoin="round" />
    <g fill="#374565" opacity="0.85">
      <path d="M38 56 q6 5 12 0 q6 5 12 0 q-3 5 -12 5 q-9 0 -12 -5Z" />
      <path d="M36 66 q7 5 14 0 q7 5 14 0 q-4 5 -14 5 q-10 0 -14 -5Z" />
      <path d="M38 76 q6 5 12 0 q6 5 12 0 q-3 5 -12 5 q-9 0 -12 -5Z" />
    </g>
    {/* 황금 견갑 */}
    <path d="M30 48 C36 43 44 42 48 44 L46 55 C40 52 34 53 31 57Z" fill="url(#fa-high-gold)" stroke="#7A540E" strokeWidth="1" strokeLinejoin="round" />
    <path d="M70 48 C64 43 56 42 52 44 L54 55 C60 52 66 53 69 57Z" fill="url(#fa-high-gold)" stroke="#7A540E" strokeWidth="1" strokeLinejoin="round" />
    {/* 가슴 방패 문장 */}
    <path d="M50 51 L61 56 C61 68 56 75 50 77 C44 75 39 68 39 56Z" fill="url(#fa-high-gold)" stroke="#7A540E" strokeWidth="1.1" strokeLinejoin="round" />
    <path d="M50 57 l3.6 4.4 l-3.6 4.4 l-3.6 -4.4Z" fill="#1B2438" />
    <path d="M50 67 v5 M46.5 69.5 h7" stroke="#1B2438" strokeWidth="1.4" strokeLinecap="round" />
    {/* 황금 발톱 */}
    <g stroke="#E3B84F" strokeWidth="2.4" strokeLinecap="round" fill="none">
      <path d="M42 86 v5 M42 91 l-4 4 M42 91 l3 4 M58 86 v5 M58 91 l4 4 M58 91 l-3 4" />
    </g>
    {/* 흰 머리 */}
    <path d="M50 13 C62 13 69 22 68 32 C67 41 59 46 50 46 C41 46 33 41 32 32 C31 22 38 13 50 13Z"
      fill="#F7F4EC" stroke="#B0A896" strokeWidth="1.2" strokeLinejoin="round" />
    {/* 금 관 장식 */}
    <path d="M50 11 l3 6 l6 -3 l-2 7 l7 1 l-6 4" fill="none" stroke="#E3B84F" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M50 11 l-3 6 l-6 -3 l2 7 l-7 1 l6 4" fill="none" stroke="#E3B84F" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    {/* 매서운 눈 */}
    <ellipse cx="42" cy="30" rx="3.8" ry="3.3" fill="#2A1A08" />
    <ellipse cx="42" cy="30" rx="3.1" ry="2.7" fill="#F5C542" />
    <ellipse cx="42" cy="30" rx="1.2" ry="1.5" fill="#160E03" />
    <circle cx="41" cy="29" r="0.9" fill="#fff" opacity="0.9" />
    <ellipse cx="58" cy="30" rx="3.8" ry="3.3" fill="#2A1A08" />
    <ellipse cx="58" cy="30" rx="3.1" ry="2.7" fill="#F5C542" />
    <ellipse cx="58" cy="30" rx="1.2" ry="1.5" fill="#160E03" />
    <circle cx="57" cy="29" r="0.9" fill="#fff" opacity="0.9" />
    <path d="M35 25 q7 -2 9.5 2.5 M65 25 q-7 -2 -9.5 2.5" stroke="#8A7B5E" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    {/* 황금 갈고리 부리 */}
    <path d="M45 35 h10 q-0.4 6 -2.6 8.4 q-2.4 3 -4.8 0 Q45.4 41 45 35Z" fill="url(#fa-high-gold)" stroke="#7A540E" strokeWidth="1.1" strokeLinejoin="round" />
  </g>
);
// -- 10. 몰입드래곤 몰라 (영웅) — 여의주를 쥔 청룡 ------------
const Molla = () => (
  <g>
    <defs>
      <radialGradient id="fa-molla-disc" cx="50%" cy="40%">
        <stop offset="0%" stopColor="#1B3556" /><stop offset="100%" stopColor="#050A14" />
      </radialGradient>
      <linearGradient id="fa-molla-b" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#5AB6F0" /><stop offset="50%" stopColor="#1E5F9E" /><stop offset="100%" stopColor="#0E3A66" />
      </linearGradient>
      <radialGradient id="fa-molla-orb" cx="36%" cy="32%">
        <stop offset="0%" stopColor="#FFFFFF" /><stop offset="55%" stopColor="#DCF4FF" /><stop offset="100%" stopColor="#84CBEF" />
      </radialGradient>
      <radialGradient id="fa-molla-og" cx="50%" cy="50%">
        <stop offset="0%" stopColor="#BFEBFF" stopOpacity="0.85" /><stop offset="100%" stopColor="#BFEBFF" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="50" cy="50" r="49" fill="url(#fa-molla-disc)" />
    {/* 물결 안개 */}
    <g fill="none" stroke="#7FC9F0" strokeWidth="1.1" opacity="0.35">
      <path d="M8 78 q8 -6 16 0 q8 6 16 0" /><path d="M60 18 q7 -5 14 0 q7 5 14 0" /><path d="M10 32 q6 -5 12 0" />
    </g>
    {/* 휘감긴 몸통 */}
    <path d="M22 94 C6 80 16 56 38 54 C58 52 70 42 62 30 C56 21 44 24 42 32"
      fill="none" stroke="#08213C" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M22 94 C6 80 16 56 38 54 C58 52 70 42 62 30 C56 21 44 24 42 32"
      fill="none" stroke="url(#fa-molla-b)" strokeWidth="12.5" strokeLinecap="round" strokeLinejoin="round" />
    {/* 은빛 배비늘 */}
    <path d="M22 94 C6 80 16 56 38 54 C58 52 70 42 62 30"
      fill="none" stroke="#EAF6FF" strokeWidth="4.4" strokeLinecap="round" opacity="0.5" strokeDasharray="3 3.6" />
    <g stroke="#08213C" strokeWidth="0.7" opacity="0.5" fill="none">
      <path d="M16 84 l8 -4 M14 74 l9 -3 M18 64 l8 -4 M28 58 l4 -7 M40 55 l2 -7 M52 52 l1 -7 M62 44 l5 -5" />
    </g>
    {/* 등 갈기 */}
    <g fill="#9BE3FF" stroke="#08213C" strokeWidth="0.7">
      <path d="M14 82 l-7 4 l6 4Z" /><path d="M13 70 l-8 2 l7 5Z" /><path d="M24 58 l-4 -7 l7 2Z" />
      <path d="M40 53 l-2 -7 l7 3Z" /><path d="M56 47 l0 -7 l6 4Z" />
    </g>
    {/* 여의주 */}
    <circle cx="74" cy="66" r="17" fill="url(#fa-molla-og)" />
    <circle cx="74" cy="66" r="10.5" fill="url(#fa-molla-orb)" stroke="#5FAFDC" strokeWidth="1" />
    <circle cx="70.4" cy="62.4" r="3" fill="#fff" />
    <g stroke="#DCF4FF" strokeWidth="1.3" strokeLinecap="round" opacity="0.8">
      <path d="M74 51 v-4 M89 66 h4 M74 81 v4 M59 66 h-4" />
    </g>
    {/* 여의주를 감싼 앞발 */}
    <path d="M62 58 C54 61 52 72 60 77 C63 70 68 65 73 63Z" fill="#1E5F9E" stroke="#08213C" strokeWidth="1.2" strokeLinejoin="round" />
    <g stroke="#EAF6FF" strokeWidth="1.6" strokeLinecap="round"><path d="M58 76 l-3 4 M62 78 l-2 4 M66 78 l0 4" /></g>
    {/* 머리 */}
    <path d="M42 32 C32 30 25 20 30 11 C36 2 52 4 55 14 C58 25 52 34 42 32Z"
      fill="url(#fa-molla-b)" stroke="#08213C" strokeWidth="1.5" strokeLinejoin="round" />
    {/* 사슴뿔 */}
    <g stroke="#D9C8A0" strokeWidth="2.2" fill="none" strokeLinecap="round">
      <path d="M47 9 C48 4 45 2 41 1 M47 7 C51 4 52 1 50 0 M42 10 C38 6 35 5 33 6" />
    </g>
    {/* 수염 */}
    <path d="M30 22 C20 21 12 26 8 34 M32 27 C22 31 16 39 16 47" fill="none" stroke="#9BE3FF" strokeWidth="1.8" strokeLinecap="round" />
    {/* 목갈기 */}
    <path d="M52 8 C60 7 64 12 63 18 C59 13 55 10 51 10Z" fill="#9BE3FF" stroke="#08213C" strokeWidth="0.9" strokeLinejoin="round" />
    {/* 눈 */}
    <ellipse cx="42" cy="15" rx="3.4" ry="3" fill="#08213C" />
    <ellipse cx="42" cy="15" rx="2.8" ry="2.4" fill="#FFD84D" />
    <ellipse cx="42" cy="15" rx="0.9" ry="2" fill="#160E03" />
    <circle cx="41" cy="14" r="0.9" fill="#fff" opacity="0.9" />
    <path d="M34 9 q8 -2 10.5 3" stroke="#08213C" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <ellipse cx="30" cy="19" rx="1.5" ry="1" fill="#08213C" />
    {/* 벌린 입 + 송곳니 */}
    <path d="M24 24 C26 32 39 33 42 26 C37 29 29 28 24 24Z" fill="#3A0B12" stroke="#08213C" strokeWidth="1.1" strokeLinejoin="round" />
    <g fill="#FFF8E7">
      <path d="M27 25 l1.4 3.4 l1.4 -3Z" /><path d="M33 27 l1.2 3 l1.2 -2.6Z" /><path d="M38.4 26.4 l1.2 3 l1.2 -2.6Z" />
    </g>
  </g>
);
// ── 11. 🦋 부활나비 다시 (영웅) — 도감에서 가장 아름답게 ────
const Dasi = () => (
  <g>
    <defs>
      <linearGradient id="fa-dasi-w1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#C084FC" /><stop offset="50%" stopColor="#F472B6" /><stop offset="100%" stopColor="#38BDF8" />
      </linearGradient>
      <linearGradient id="fa-dasi-w2" x1="1" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#C084FC" /><stop offset="50%" stopColor="#F472B6" /><stop offset="100%" stopColor="#38BDF8" />
      </linearGradient>
      <radialGradient id="fa-dasi-glow" cx="50%" cy="50%">
        <stop offset="0%" stopColor="#F0ABFC" stopOpacity="0.5" /><stop offset="100%" stopColor="#F0ABFC" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="50" cy="50" r="48" fill="url(#fa-dasi-glow)" />
    {/* 윗날개 */}
    <path d="M46 48 q-22 -34 -38 -18 q-12 13 6 26 q14 10 32 2Z" fill="url(#fa-dasi-w1)" stroke="#9333EA" strokeWidth="1.8" strokeLinejoin="round" opacity="0.95" />
    <path d="M54 48 q22 -34 38 -18 q12 13 -6 26 q-14 10 -32 2Z" fill="url(#fa-dasi-w2)" stroke="#9333EA" strokeWidth="1.8" strokeLinejoin="round" opacity="0.95" />
    {/* 아랫날개 */}
    <path d="M47 56 q-16 22 -30 14 q-9 -6 -1 -16 q12 -10 31 2Z" fill="url(#fa-dasi-w2)" stroke="#9333EA" strokeWidth="1.6" strokeLinejoin="round" opacity="0.9" />
    <path d="M53 56 q16 22 30 14 q9 -6 1 -16 q-12 -10 -31 2Z" fill="url(#fa-dasi-w1)" stroke="#9333EA" strokeWidth="1.6" strokeLinejoin="round" opacity="0.9" />
    {/* 날개 무늬 */}
    <g fill="#FFFFFF" opacity="0.75">
      <circle cx="26" cy="38" r="4" /><circle cx="74" cy="38" r="4" />
      <circle cx="30" cy="64" r="2.6" /><circle cx="70" cy="64" r="2.6" />
    </g>
    {/* 더듬이 */}
    <path d="M45 30 q-5 -10 -11 -12 M55 30 q5 -10 11 -12" fill="none" stroke="#7E22CE" strokeWidth="2" strokeLinecap="round" />
    <circle cx="34" cy="18" r="3" fill="#F472B6" /><circle cx="66" cy="18" r="3" fill="#F472B6" />
    {/* 몸통 */}
    <ellipse cx="50" cy="52" rx="8.5" ry="22" fill="#A855F7" stroke="#7E22CE" strokeWidth="2" />
    <Eye cx={45.5} cy={40} rx={4} ry={4.8} dark="#3B0764" /><Eye cx={54.5} cy={40} rx={4} ry={4.8} dark="#3B0764" />
    <SmileMouth cx={50} cy={47} w={3.4} stroke="#3B0764" />
    <Cheek cx={41} cy={45} rx={3} ry={2.2} /><Cheek cx={59} cy={45} rx={3} ry={2.2} />
    <Sparkle x={14} y={20} s={4.5} fill="#FBCFE8" />
    <Sparkle x={88} y={70} s={4} fill="#BFDBFE" />
    <Sparkle x={82} y={16} s={3} fill="#FBCFE8" />
  </g>
);

// -- 12. 숲의 수호자 파란 (전설) — 오로라 갈기의 수호자 -------
const Paran = () => (
  <g>
    <defs>
      <radialGradient id="fa-paran-disc" cx="50%" cy="40%">
        <stop offset="0%" stopColor="#123044" /><stop offset="100%" stopColor="#040A12" />
      </radialGradient>
      <linearGradient id="fa-paran-body" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stopColor="#F5D89A" /><stop offset="55%" stopColor="#D8A94F" /><stop offset="100%" stopColor="#A97A2A" />
      </linearGradient>
      <linearGradient id="fa-paran-au1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#67E8F9" /><stop offset="50%" stopColor="#3B82F6" /><stop offset="100%" stopColor="#A855F7" />
      </linearGradient>
      <linearGradient id="fa-paran-au2" x1="1" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#C084FC" /><stop offset="50%" stopColor="#22D3EE" /><stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
      <radialGradient id="fa-paran-glow" cx="50%" cy="46%">
        <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.45" /><stop offset="100%" stopColor="#67E8F9" stopOpacity="0" />
      </radialGradient>
    </defs>
    <circle cx="50" cy="50" r="49" fill="url(#fa-paran-disc)" />
    <circle cx="48" cy="46" r="46" fill="url(#fa-paran-glow)" />
    {/* 오로라 갈기 — 바깥 흐름 */}
    <g>
      {Array.from({ length: 18 }).map((_, i) => {
        const a = (i * 20 * Math.PI) / 180;
        const pt = (ang, r) => (48 + Math.cos(ang) * r).toFixed(2) + ',' + (46 + Math.sin(ang) * r).toFixed(2);
        const d = 'M' + pt(a - 0.14, 16) + ' Q' + pt(a + 0.34, 29) + ' ' + pt(a + 0.18, 43) + ' Q' + pt(a - 0.30, 30) + ' ' + pt(a - 0.14, 16) + 'Z';
        return <path key={'o' + i} d={d} fill={i % 2 ? 'url(#fa-paran-au1)' : 'url(#fa-paran-au2)'} opacity={i % 3 === 0 ? 0.95 : 0.78} />;
      })}
    </g>
    {/* 오로라 갈기 — 안쪽 흐름 */}
    <g>
      {Array.from({ length: 14 }).map((_, i) => {
        const a = ((i * 25.7 + 11) * Math.PI) / 180;
        const pt = (ang, r) => (48 + Math.cos(ang) * r).toFixed(2) + ',' + (46 + Math.sin(ang) * r).toFixed(2);
        const d = 'M' + pt(a - 0.13, 15) + ' Q' + pt(a + 0.28, 24) + ' ' + pt(a + 0.12, 32) + ' Q' + pt(a - 0.26, 24) + ' ' + pt(a - 0.13, 15) + 'Z';
        return <path key={'i' + i} d={d} fill={i % 2 ? 'url(#fa-paran-au2)' : 'url(#fa-paran-au1)'} opacity="0.7" />;
      })}
    </g>
    {/* 가슴 */}
    <path d="M32 64 C34 82 40 92 50 92 C60 92 66 82 68 64 C60 71 40 71 32 64Z"
      fill="url(#fa-paran-body)" stroke="#7A540E" strokeWidth="1.2" strokeLinejoin="round" />
    <g stroke="#38BDF8" strokeWidth="1" opacity="0.75" fill="none">
      <path d="M42 74 q3 6 2 12 M58 74 q-3 6 -2 12" />
    </g>
    {/* 나뭇잎 목걸이 */}
    <g fill="#4ADE80" stroke="#15803D" strokeWidth="0.7">
      <path d="M38 68 q-5 4 -1 8 q5 -2 1 -8Z" /><path d="M62 68 q5 4 1 8 q-5 -2 -1 -8Z" />
      <path d="M44 71 q-4 5 1 8 q4 -3 -1 -8Z" /><path d="M56 71 q4 5 -1 8 q-4 -3 1 -8Z" />
    </g>
    <path d="M50 76 l3.6 4.6 l-3.6 4.6 l-3.6 -4.6Z" fill="#5EEAD4" stroke="#0E7490" strokeWidth="0.9" strokeLinejoin="round" />
    {/* 귀 */}
    <circle cx="33" cy="36" r="5" fill="#D8A94F" stroke="#7A540E" strokeWidth="1.1" />
    <circle cx="63" cy="36" r="5" fill="#D8A94F" stroke="#7A540E" strokeWidth="1.1" />
    {/* 얼굴 */}
    <ellipse cx="48" cy="46" rx="17.5" ry="16.5" fill="url(#fa-paran-body)" stroke="#7A540E" strokeWidth="1.4" />
    {/* 푸른 문양 */}
    <g stroke="#38BDF8" strokeWidth="1.1" opacity="0.85" fill="none">
      <path d="M39 35 q3 4 2 8 M57 35 q-3 4 -2 8 M35 50 q4 2 6 0 M61 50 q-4 2 -6 0" />
    </g>
    {/* 이마 보석 */}
    <path d="M48 30 l3.4 4.4 l-3.4 4.4 l-3.4 -4.4Z" fill="#5EEAD4" stroke="#0E7490" strokeWidth="0.9" strokeLinejoin="round" />
    {/* 빛나는 눈 */}
    <ellipse cx="41" cy="45" rx="4.2" ry="3.8" fill="#0C2A3A" />
    <ellipse cx="41" cy="45" rx="3.4" ry="3" fill="#67E8F9" />
    <circle cx="41" cy="45" r="1.3" fill="#0A1A24" />
    <circle cx="40" cy="44" r="0.9" fill="#fff" />
    <ellipse cx="55" cy="45" rx="4.2" ry="3.8" fill="#0C2A3A" />
    <ellipse cx="55" cy="45" rx="3.4" ry="3" fill="#67E8F9" />
    <circle cx="55" cy="45" r="1.3" fill="#0A1A24" />
    <circle cx="54" cy="44" r="0.9" fill="#fff" />
    <path d="M34 40 q7 -2.5 10 2 M62 40 q-7 -2.5 -10 2" stroke="#7A540E" strokeWidth="2.4" strokeLinecap="round" fill="none" />
    {/* 코 · 입 */}
    <path d="M48 54 C45 54 43.4 52.6 44 51 L52 51 C52.6 52.6 51 54 48 54Z" fill="#7A3B2E" stroke="#5A2A1E" strokeWidth="0.7" strokeLinejoin="round" />
    <path d="M48 54 v3 M42 60 q6 3.6 12 0" fill="none" stroke="#7A540E" strokeWidth="1.8" strokeLinecap="round" />
    <g fill="#7A540E" opacity="0.7">
      <circle cx="39" cy="56" r="0.8" /><circle cx="41.5" cy="58.5" r="0.8" /><circle cx="57" cy="56" r="0.8" /><circle cx="54.5" cy="58.5" r="0.8" />
    </g>
    {/* 반짝임 */}
    <g fill="#E0F7FF">
      <path d="M14 22 l1.2 3.4 l3.4 1.2 l-3.4 1.2 l-1.2 3.4 l-1.2 -3.4 l-3.4 -1.2 l3.4 -1.2Z" />
      <path d="M86 32 l1 3 l3 1 l-3 1 l-1 3 l-1 -3 l-3 -1 l3 -1Z" />
      <path d="M84 78 l0.9 2.6 l2.6 0.9 l-2.6 0.9 l-0.9 2.6 l-0.9 -2.6 l-2.6 -0.9 l2.6 -0.9Z" />
    </g>
  </g>
);
export const FOREST_ART = {
  ppiyak: Ppiyak, ddori: Ddori, neugit: Neugit, ggaegul: Ggaegul,
  posi: Posi, lumi: Lumi, ppodeuk: Ppodeuk, kkachil: Kkachil,
  high: High, molla: Molla, dasi: Dasi, paran: Paran,
};

// 🖼️ 원장님이 고른 정식 일러스트(영웅·전설 4종) — public/forest/*.webp
//    이 4종은 SVG 대신 실제 그림을 사용한다. 나머지 8종은 위의 SVG 아트를 그대로 사용.
export const FOREST_PHOTO = {
  high: '/forest/high.webp',
  molla: '/forest/molla.webp',
  dasi: '/forest/dasi.webp',
  paran: '/forest/paran.webp',
};

// 캐릭터 렌더러 — 도감(작게)부터 히어로(크게)까지 같은 컴포넌트 사용
export const ForestFriendArt = ({ id, size = 96, className = '', float = false, style }) => {
  const photo = FOREST_PHOTO[id];
  const Art = FOREST_ART[id];
  if (!photo && !Art) return null;
  const wrapStyle = { display: 'block', ...(float ? { animation: 'paranFloat 3.2s ease-in-out infinite' } : null), ...style };
  if (photo) {
    return (
      <img
        src={photo} width={size} height={size} className={className} alt="숲 친구"
        loading="lazy" decoding="async"
        style={{ ...wrapStyle, borderRadius: Math.max(4, size * 0.12), objectFit: 'cover' }}
      />
    );
  }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} style={wrapStyle} role="img" aria-label="숲 친구">
      <Art />
    </svg>
  );
};

// 잠긴(미획득) 실루엣 — 궁금증을 유발하는 그림자 형태
export const ForestFriendLocked = ({ id, size = 96, className = '' }) => {
  const photo = FOREST_PHOTO[id];
  const Art = FOREST_ART[id];
  if (photo) {
    return (
      <div className={className} style={{ position: 'relative', width: size, height: size }}>
        <img src={photo} width={size} height={size} alt="" loading="lazy" decoding="async"
          style={{ display: 'block', borderRadius: Math.max(4, size * 0.12), objectFit: 'cover', filter: 'brightness(0.12) grayscale(1)' }} />
        <span style={{
          position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: size * 0.34, fontWeight: 900, color: '#94A3B8',
        }}>?</span>
      </div>
    );
  }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={className} style={{ display: 'block' }}>
      {Art ? (
        <g style={{ filter: 'brightness(0) opacity(0.16)' }}><Art /></g>
      ) : null}
      <text x="50" y="60" textAnchor="middle" fontSize="34" fontWeight="900" fill="#94A3B8">?</text>
    </svg>
  );
};
