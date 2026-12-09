export interface CultivationInfo {
  rank: number; // 1..9 (Nhất chuyển .. Cửu chuyển)
  rankName: string; // e.g. "Nhất chuyển"
  stageName: string; // e.g. "Sơ giai", "Trung giai", "Cao giai", "Đỉnh phong"
  fullTitle: string; // e.g. "Nhất chuyển Đỉnh phong"
  essenceName: string; // Thanh đồng, Xích thiết, Bạch ngân, Hoàng kim, Tử tinh...
  color: string;
  exp: number;
  totalPaid: number;
  nextStageExp: number | null;
  progressPct: number;
  blockedByPaywall: boolean; // True ONLY when the Chân nguyên bar is 100% full and needs top-up
  nextBreakthroughRank: number | null;
  nextBreakthroughLabel: string;
  nextUnlockHint: string;
}

const RANK_NAMES = [
  '',
  'Nhất chuyển',
  'Nhị chuyển',
  'Tam chuyển',
  'Tứ chuyển',
  'Ngũ chuyển',
  'Lục chuyển · Cổ Tiên',
  'Thất chuyển · Cổ Tiên',
  'Bát chuyển · Cổ Tiên',
  'Cửu chuyển · Cổ Tôn',
];

const ESSENCE_NAMES = [
  '',
  'Thanh đồng chân nguyên',
  'Xích thiết chân nguyên',
  'Bạch ngân chân nguyên',
  'Hoàng kim chân nguyên',
  'Tử tinh chân nguyên',
  'Thanh đề tiên nguyên',
  'Hồng táo tiên nguyên',
  'Bạch lệ tiên nguyên',
  'Hoàng hạnh tiên nguyên',
];

const RANK_COLORS = [
  '#64748b',
  '#0f766e', // 1: Thanh đồng
  '#b91c1c', // 2: Xích thiết
  '#475569', // 3: Bạch ngân
  '#b45309', // 4: Hoàng kim
  '#7e22ce', // 5: Tử tinh
  '#0369a1', // 6+: Tiên nguyên
  '#0369a1',
  '#be123c',
  '#9a3412',
];

/**
 * Compute Cổ Chân Nhân realm from cultivation EXP, VIP status, and total paid (VND).
 * - Free users progress from Nhất chuyển Sơ giai -> Đỉnh phong.
 * - Breakthrough prompt (Nhị chuyển / Tam chuyển / Tứ chuyển) ONLY appears when the Chân nguyên bar is 100% full.
 */
export function getCultivationInfo(
  rawExp: number,
  isVip: boolean,
  rawTotalPaid: number
): CultivationInfo {
  const exp = Math.max(0, Math.floor(rawExp || 0));
  const totalPaid = Math.max(0, Math.floor(rawTotalPaid || 0));
  const hasPaid = isVip || totalPaid >= 29000;

  let maxUnlockedRank = 1;
  if (hasPaid) maxUnlockedRank = 2;
  if (totalPaid >= 79000) maxUnlockedRank = 3;
  if (totalPaid >= 199000) maxUnlockedRank = 4;
  if (totalPaid >= 500000) maxUnlockedRank = 5;
  if (totalPaid >= 1000000) maxUnlockedRank = 6;

  let rank = 1;
  if (hasPaid && exp >= 150) rank = 2;
  if (hasPaid && maxUnlockedRank >= 2 && totalPaid >= 29000) rank = 2;
  if (maxUnlockedRank >= 3 && exp >= 390) rank = 3;
  if (maxUnlockedRank >= 3 && totalPaid >= 79000 && rank < 3) rank = 3;
  if (maxUnlockedRank >= 4 && totalPaid >= 199000) rank = 4;
  if (maxUnlockedRank >= 5 && exp >= 1500) rank = 5;
  if (maxUnlockedRank >= 6 && exp >= 3500) rank = 6;

  let stageName = 'Sơ giai';
  let nextStageExp: number | null = null;
  let progressPct = 0;
  let blockedByPaywall = false;
  let nextBreakthroughRank: number | null = null;
  let nextBreakthroughLabel = '';
  let nextUnlockHint = '';

  if (rank === 1) {
    if (exp < 30) {
      stageName = 'Sơ giai';
      nextStageExp = 30;
      progressPct = Math.round((exp / 30) * 100);
      nextUnlockHint = `Cần thêm ${30 - exp} Tu vi để lên Nhất chuyển Trung giai.`;
    } else if (exp < 80) {
      stageName = 'Trung giai';
      nextStageExp = 80;
      progressPct = Math.round(((exp - 30) / 50) * 100);
      nextUnlockHint = `Cần thêm ${80 - exp} Tu vi để lên Nhất chuyển Cao giai.`;
    } else if (exp < 150) {
      stageName = 'Cao giai';
      nextStageExp = 150;
      progressPct = Math.round(((exp - 80) / 70) * 100);
      nextUnlockHint = `Cần thêm ${150 - exp} Tu vi để đạt Nhất chuyển Đỉnh phong.`;
    } else {
      stageName = 'Đỉnh phong';
      nextStageExp = 150;
      progressPct = 100;
      if (!hasPaid) {
        blockedByPaywall = true;
        nextBreakthroughRank = 2;
        nextBreakthroughLabel = 'Nạp tiền lên Nhị chuyển →';
        nextUnlockHint = 'Cây chân nguyên đã đầy — Nạp tiền để đột phá Nhị chuyển!';
      } else {
        nextUnlockHint = 'Đủ điều kiện đột phá Nhị chuyển.';
      }
    }
  } else if (rank === 2) {
    const base = 150;
    const rel = Math.max(0, exp - base);
    if (rel < 60) {
      stageName = 'Sơ giai';
      nextStageExp = base + 60;
      progressPct = Math.round((rel / 60) * 100);
      nextUnlockHint = `Cần thêm ${60 - rel} Tu vi để lên Nhị chuyển Trung giai.`;
    } else if (rel < 140) {
      stageName = 'Trung giai';
      nextStageExp = base + 140;
      progressPct = Math.round(((rel - 60) / 80) * 100);
      nextUnlockHint = `Cần thêm ${140 - rel} Tu vi để lên Nhị chuyển Cao giai.`;
    } else if (rel < 240) {
      stageName = 'Cao giai';
      nextStageExp = base + 240;
      progressPct = Math.round(((rel - 140) / 100) * 100);
      nextUnlockHint = `Cần thêm ${240 - rel} Tu vi để đạt Nhị chuyển Đỉnh phong.`;
    } else {
      stageName = 'Đỉnh phong';
      nextStageExp = null;
      progressPct = 100;
      if (maxUnlockedRank < 3) {
        blockedByPaywall = true;
        nextBreakthroughRank = 3;
        nextBreakthroughLabel = 'Nạp tiền lên Tam chuyển →';
        nextUnlockHint = 'Cây chân nguyên đã đầy — Nạp tiền để đột phá Tam chuyển!';
      } else {
        nextUnlockHint = 'Đang chuyển hóa sang Bạch ngân chân nguyên (Tam chuyển).';
      }
    }
  } else if (rank === 3) {
    const base = 390;
    const rel = Math.max(0, exp - base);
    if (rel < 120) {
      stageName = 'Sơ giai';
      nextStageExp = base + 120;
      progressPct = Math.round((rel / 120) * 100);
      nextUnlockHint = `Cần thêm ${120 - rel} Tu vi để lên Tam chuyển Trung giai.`;
    } else if (rel < 260) {
      stageName = 'Trung giai';
      nextStageExp = base + 260;
      progressPct = Math.round(((rel - 120) / 140) * 100);
      nextUnlockHint = `Cần thêm ${260 - rel} Tu vi để lên Tam chuyển Cao giai.`;
    } else if (rel < 450) {
      stageName = 'Cao giai';
      nextStageExp = base + 450;
      progressPct = Math.round(((rel - 260) / 190) * 100);
      nextUnlockHint = `Cần thêm ${450 - rel} Tu vi để đạt Tam chuyển Đỉnh phong.`;
    } else {
      stageName = 'Đỉnh phong';
      nextStageExp = null;
      progressPct = 100;
      if (maxUnlockedRank < 4) {
        blockedByPaywall = true;
        nextBreakthroughRank = 4;
        nextBreakthroughLabel = 'Nạp tiền lên Tứ chuyển →';
        nextUnlockHint = 'Cây chân nguyên đã đầy — Nạp tiền để đột phá Tứ chuyển!';
      } else {
        nextUnlockHint = 'Đang chuyển hóa sang Hoàng kim chân nguyên (Tứ chuyển).';
      }
    }
  } else {
    stageName =
      exp >= 2500 ? 'Đỉnh phong' : exp >= 1500 ? 'Cao giai' : exp >= 800 ? 'Trung giai' : 'Sơ giai';
    progressPct = Math.min(100, Math.round((exp / 2500) * 100));
    nextUnlockHint = 'Đạo hữu đã đạt cảnh giới cao cấp trong Cổ Giới!';
  }

  const rankName = RANK_NAMES[rank] || `Chuyển ${rank}`;
  return {
    rank,
    rankName,
    stageName,
    fullTitle: `${rankName} ${stageName}`,
    essenceName: ESSENCE_NAMES[rank] || 'Chân nguyên',
    color: RANK_COLORS[rank] || '#0f766e',
    exp,
    totalPaid,
    nextStageExp,
    progressPct: Math.max(0, Math.min(100, progressPct)),
    blockedByPaywall,
    nextBreakthroughRank,
    nextBreakthroughLabel,
    nextUnlockHint,
  };
}
