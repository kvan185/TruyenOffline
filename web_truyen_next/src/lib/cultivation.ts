export type AptitudeTier = 'dinh' | 'binh' | 'at' | 'giap';

export interface AptitudeConfig {
  tier: AptitudeTier;
  label: string;
  dropRatePct: number;
  multiplier: number; // Đinh = 1.0x mặc định, cao hơn cần ít chương hơn
  expPerChapter: number; // 100 = 1 chương chuẩn Đinh Đẳng
}

export const BASE_CHAPTER_EXP = 100;
export const BOTTLENECK_CHAPTERS = 100;
export const BOTTLENECK_EXP = BOTTLENECK_CHAPTERS * BASE_CHAPTER_EXP;

export const APTITUDE_MAP: Record<AptitudeTier, AptitudeConfig> = {
  dinh: { tier: 'dinh', label: 'Đinh Đẳng', dropRatePct: 70, multiplier: 1.0, expPerChapter: 100 },
  binh: { tier: 'binh', label: 'Bính Đẳng', dropRatePct: 20, multiplier: 1.25, expPerChapter: 125 },
  at: { tier: 'at', label: 'Ất Đẳng', dropRatePct: 8, multiplier: 1.67, expPerChapter: 167 },
  giap: { tier: 'giap', label: 'Giáp Đẳng', dropRatePct: 2, multiplier: 2.5, expPerChapter: 250 },
};

export interface TinDaoStageDef {
  name: string;
  chapters: number;
}

export interface TinDaoRankDef {
  rank: number; // 1..9
  rankName: string;
  essenceName: string;
  color: string;
  chaptersRequired: number;
  stages: TinDaoStageDef[];
  unlockPercent: number;
  skipBottleneckPaidVnd: number;
}

export const TIN_DAO_RANKS: TinDaoRankDef[] = [
  {
    rank: 1,
    rankName: 'Nhất chuyển',
    essenceName: 'Thanh đồng chân nguyên',
    color: '#0f766e',
    chaptersRequired: 80,
    stages: [
      { name: 'Sơ kỳ', chapters: 10 },
      { name: 'Trung kỳ', chapters: 20 },
      { name: 'Hậu kỳ', chapters: 50 },
    ],
    unlockPercent: 5,
    skipBottleneckPaidVnd: 29_000,
  },
  {
    rank: 2,
    rankName: 'Nhị chuyển',
    essenceName: 'Xích thiết chân nguyên',
    color: '#b91c1c',
    chaptersRequired: 450,
    stages: [
      { name: 'Sơ kỳ', chapters: 100 },
      { name: 'Trung kỳ', chapters: 150 },
      { name: 'Hậu kỳ', chapters: 200 },
    ],
    unlockPercent: 10,
    skipBottleneckPaidVnd: 79_000,
  },
  {
    rank: 3,
    rankName: 'Tam chuyển',
    essenceName: 'Bạch ngân chân nguyên',
    color: '#475569',
    chaptersRequired: 1200,
    stages: [
      { name: 'Sơ kỳ', chapters: 300 },
      { name: 'Trung kỳ', chapters: 400 },
      { name: 'Hậu kỳ', chapters: 500 },
    ],
    unlockPercent: 20,
    skipBottleneckPaidVnd: 199_000,
  },
  {
    rank: 4,
    rankName: 'Tứ chuyển',
    essenceName: 'Hoàng kim chân nguyên',
    color: '#b45309',
    chaptersRequired: 2700,
    stages: [
      { name: 'Sơ kỳ', chapters: 700 },
      { name: 'Trung kỳ', chapters: 900 },
      { name: 'Hậu kỳ', chapters: 1100 },
    ],
    unlockPercent: 35,
    skipBottleneckPaidVnd: 500_000,
  },
  {
    rank: 5,
    rankName: 'Ngũ chuyển',
    essenceName: 'Tử tinh chân nguyên',
    color: '#7e22ce',
    chaptersRequired: 5500,
    stages: [
      { name: 'Sơ kỳ', chapters: 1500 },
      { name: 'Trung kỳ', chapters: 1800 },
      { name: 'Hậu kỳ', chapters: 2200 },
    ],
    unlockPercent: 50,
    skipBottleneckPaidVnd: 1_000_000,
  },
  {
    rank: 6,
    rankName: 'Lục chuyển · Cổ Tiên',
    essenceName: 'Thanh đề tiên nguyên',
    color: '#0369a1',
    chaptersRequired: 10500,
    stages: [
      { name: 'Sơ kỳ', chapters: 3000 },
      { name: 'Trung kỳ', chapters: 3500 },
      { name: 'Hậu kỳ', chapters: 4000 },
    ],
    unlockPercent: 65,
    skipBottleneckPaidVnd: 2_000_000,
  },
  {
    rank: 7,
    rankName: 'Thất chuyển · Cổ Tiên',
    essenceName: 'Hồng táo tiên nguyên',
    color: '#0284c7',
    chaptersRequired: 18000,
    stages: [
      { name: 'Sơ kỳ', chapters: 5000 },
      { name: 'Trung kỳ', chapters: 6000 },
      { name: 'Hậu kỳ', chapters: 7000 },
    ],
    unlockPercent: 80,
    skipBottleneckPaidVnd: 5_000_000,
  },
  {
    rank: 8,
    rankName: 'Bát chuyển · Cổ Tiên',
    essenceName: 'Bạch lệ tiên nguyên',
    color: '#be123c',
    chaptersRequired: 30500,
    stages: [
      { name: 'Sơ kỳ', chapters: 8500 },
      { name: 'Trung kỳ', chapters: 10000 },
      { name: 'Hậu kỳ', chapters: 12000 },
    ],
    unlockPercent: 90,
    skipBottleneckPaidVnd: 10_000_000,
  },
  {
    rank: 9,
    rankName: 'Cửu chuyển · Cổ Tôn',
    essenceName: 'Hoàng hạnh tiên nguyên',
    color: '#9a3412',
    chaptersRequired: 0,
    stages: [{ name: 'Viên mãn', chapters: 0 }],
    unlockPercent: 100,
    skipBottleneckPaidVnd: Infinity,
  },
];

export interface CultivationOptions {
  aptitude?: AptitudeTier;
}

export interface UnlockChoices {
  paidOptionLabel: string;
  freeOptionLabel: string;
}

export interface CultivationInfo {
  rank: number;
  rankName: string;
  stageName: string;
  fullTitle: string;
  essenceName: string;
  color: string;
  exp: number;
  chaptersEquivalent: number;
  aptitude: AptitudeTier;
  aptitudeLabel: string;
  aptitudeMultiplier: number;
  gainPerChapterLabel: string;
  unlockPercent: number;
  totalPaid: number;
  nextStageExp: number | null;
  progressPct: number;
  isAtBottleneck: boolean;
  bottleneckProgressPct: number;
  blockedByPaywall: boolean;
  nextBreakthroughRank: number | null;
  nextBreakthroughLabel: string;
  nextUnlockHint: string;
  breakthroughChoices: UnlockChoices | null;
}

export function getAptitudeConfig(tier?: AptitudeTier): AptitudeConfig {
  if (tier && APTITUDE_MAP[tier]) return APTITUDE_MAP[tier];
  return APTITUDE_MAP.dinh;
}

export function rollAptitude(randomValue = Math.random()): AptitudeTier {
  const r = randomValue * 100;
  if (r < 2) return 'giap';
  if (r < 10) return 'at';
  if (r < 30) return 'binh';
  return 'dinh';
}

export function calculateChapterExpGain(aptitude: AptitudeTier = 'dinh'): number {
  return getAptitudeConfig(aptitude).expPerChapter;
}

export function getCultivationInfo(
  rawExp: number,
  isVip: boolean,
  rawTotalPaid: number,
  options: CultivationOptions = {}
): CultivationInfo {
  const exp = Math.max(0, Math.floor(rawExp || 0));
  const totalPaid = Math.max(0, Math.floor(rawTotalPaid || 0));
  const apt = getAptitudeConfig(options.aptitude);

  let remainingExp = exp;
  let currentRankDef = TIN_DAO_RANKS[0];
  let stageName = '';
  let progressPct = 0;
  let nextStageExp: number | null = null;
  let isAtBottleneck = false;
  let bottleneckProgressPct = 0;
  let gainPerChapterLabel = `+1/${TIN_DAO_RANKS[0].chaptersRequired}`;
  let nextUnlockHint = '';
  let breakthroughChoices: UnlockChoices | null = null;
  let nextBreakthroughRank: number | null = null;
  let nextBreakthroughLabel = '';

  for (let i = 0; i < TIN_DAO_RANKS.length; i++) {
    const rankDef = TIN_DAO_RANKS[i];
    currentRankDef = rankDef;

    if (rankDef.rank === 9) {
      progressPct = 100;
      nextStageExp = null;
      gainPerChapterLabel = 'Viên mãn';
      nextUnlockHint = 'Cửu chuyển · Cổ Tôn — Đọc 100% toàn bộ mọi truyện.';
      break;
    }

    const rankExpNeeded = rankDef.chaptersRequired * BASE_CHAPTER_EXP;
    if (remainingExp < rankExpNeeded) {
      let stageAcc = 0;
      let activeStage = rankDef.stages[0] || { name: 'Sơ kỳ', chapters: rankDef.chaptersRequired };
      for (const st of rankDef.stages) {
        const stExp = st.chapters * BASE_CHAPTER_EXP;
        if (remainingExp < stageAcc + stExp) {
          activeStage = st;
          break;
        }
        stageAcc += stExp;
      }
      const stageRelExp = remainingExp - stageAcc;
      const stageTotalExp = Math.max(BASE_CHAPTER_EXP, activeStage.chapters * BASE_CHAPTER_EXP);
      stageName = activeStage.name;
      progressPct = Math.min(99, Math.round((stageRelExp / stageTotalExp) * 100));
      const expLeft = stageTotalExp - stageRelExp;
      const chapsLeft = Math.ceil(expLeft / apt.expPerChapter);
      nextStageExp = exp + expLeft;
      gainPerChapterLabel = `+1/${activeStage.chapters}`;
      nextUnlockHint = `${rankDef.rankName} ${stageName} (${gainPerChapterLabel}/chương) • Đọc thêm ~${chapsLeft} chương để đột phá • Mở khóa ${rankDef.unlockPercent}% truyện.`;
      break;
    }

    remainingExp -= rankExpNeeded;

    const nextRank = TIN_DAO_RANKS[i + 1];
    const canSkipWithPaid =
      totalPaid >= rankDef.skipBottleneckPaidVnd || (rankDef.rank === 1 && isVip);

    if (canSkipWithPaid) {
      continue;
    }

    if (remainingExp < BOTTLENECK_EXP) {
      stageName = 'Đỉnh phong';
      isAtBottleneck = true;
      progressPct = 100;
      bottleneckProgressPct = Math.round((remainingExp / BOTTLENECK_EXP) * 100);
      const expLeft = BOTTLENECK_EXP - remainingExp;
      const chapsLeft = Math.ceil(expLeft / apt.expPerChapter);
      nextStageExp = exp + expLeft;
      gainPerChapterLabel = `+1/${BOTTLENECK_CHAPTERS} (Bình cảnh)`;
      nextBreakthroughRank = nextRank.rank;
      nextBreakthroughLabel = `Nạp tiền lên ${nextRank.rankName} →`;
      nextUnlockHint = `Bình cảnh ${rankDef.rankName}: đọc chay thêm ${chapsLeft} chương hoặc nạp tiền để lên ${nextRank.rankName} (mở ${nextRank.unlockPercent}%).`;
      breakthroughChoices = {
        paidOptionLabel: `Nạp tiền (${rankDef.skipBottleneckPaidVnd.toLocaleString('vi-VN')}đ) lên ${nextRank.rankName} ngay`,
        freeOptionLabel: `Đọc chay thêm ${chapsLeft} chương để đột phá lên ${nextRank.rankName}`,
      };
      break;
    }

    remainingExp -= BOTTLENECK_EXP;
  }

  return {
    rank: currentRankDef.rank,
    rankName: currentRankDef.rankName,
    stageName,
    fullTitle: stageName ? `${currentRankDef.rankName} · ${stageName}` : currentRankDef.rankName,
    essenceName: currentRankDef.essenceName,
    color: currentRankDef.color,
    exp,
    chaptersEquivalent: Math.floor(exp / BASE_CHAPTER_EXP),
    aptitude: apt.tier,
    aptitudeLabel: apt.label,
    aptitudeMultiplier: apt.multiplier,
    gainPerChapterLabel,
    unlockPercent: currentRankDef.unlockPercent,
    totalPaid,
    nextStageExp,
    progressPct: Math.max(0, Math.min(100, progressPct)),
    isAtBottleneck,
    bottleneckProgressPct,
    blockedByPaywall: isAtBottleneck,
    nextBreakthroughRank,
    nextBreakthroughLabel,
    nextUnlockHint,
    breakthroughChoices,
  };
}

export interface ChapterAccessResult {
  allowed: boolean;
  maxAllowedChapter: number;
  unlockPercent: number;
  choices: UnlockChoices | null;
}

export function computeChapterLimitForPercent(
  totalChapters: number,
  unlockPercent: number
): number {
  const safeTotal = Math.max(1, totalChapters);
  if (unlockPercent >= 100) return safeTotal;
  const rawAllowed = (safeTotal * unlockPercent) / 100;
  return rawAllowed >= 10
    ? Math.floor(rawAllowed / 10) * 10
    : Math.max(1, Math.floor(rawAllowed));
}

export function computeNovelRankLimits(totalChapters: number): Record<number, number> {
  const limits: Record<number, number> = {};
  for (const r of TIN_DAO_RANKS) {
    limits[r.rank] = computeChapterLimitForPercent(totalChapters, r.unlockPercent);
  }
  return limits;
}

export function evaluateChapterAccess(
  chapterIndex: number,
  totalChapters: number,
  cultivation: CultivationInfo,
  rankLimits?: Record<number, number>
): ChapterAccessResult {
  const safeTotal = Math.max(1, totalChapters);
  const safeIndex = Math.max(1, chapterIndex);

  if (cultivation.rank >= 9 || cultivation.unlockPercent >= 100) {
    return {
      allowed: true,
      maxAllowedChapter: safeTotal,
      unlockPercent: 100,
      choices: null,
    };
  }

  const savedLimit = rankLimits?.[cultivation.rank];
  const maxAllowedChapter =
    typeof savedLimit === 'number' && savedLimit > 0
      ? Math.min(safeTotal, savedLimit)
      : computeChapterLimitForPercent(safeTotal, cultivation.unlockPercent);

  if (safeIndex <= maxAllowedChapter) {
    return {
      allowed: true,
      maxAllowedChapter,
      unlockPercent: cultivation.unlockPercent,
      choices: null,
    };
  }

  return {
    allowed: false,
    maxAllowedChapter,
    unlockPercent: cultivation.unlockPercent,
    choices:
      cultivation.isAtBottleneck && cultivation.breakthroughChoices
        ? cultivation.breakthroughChoices
        : {
            paidOptionLabel: 'Nạp tiền để đột phá lên chuyển cao hơn, mở khóa thêm % truyện dài',
            freeOptionLabel:
              'Cày tu vi bằng cách đọc thêm chương ở các truyện khác để đột phá chuyển mới',
          },
  };
}
