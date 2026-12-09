export interface TuSiProfile {
  daoHieu: string;
  email: string;
  soChuongDaDoc: number;
  thoiGianDaToaGiay: number;
}

export const CANH_GIOI_LIST = [
  { name: 'Phàm Nhân', minExp: 0, requireChaps: 0, requireMins: 0, desc: 'Mới bước chân vào trần thế, chưa mở linh căn' },
  { name: 'Luyện Khí Tầng 1', minExp: 100, requireChaps: 3, requireMins: 2, desc: 'Khí cảm sơ khai, tích tụ linh lực' },
  { name: 'Luyện Khí Viên Mãn', minExp: 500, requireChaps: 15, requireMins: 10, desc: 'Kinh mạch thông suốt, ngự phong hành tẩu' },
  { name: 'Trúc Cơ Sơ Kỳ', minExp: 1500, requireChaps: 50, requireMins: 30, desc: 'Đúc đạo đài chân chính, thọ nguyên hai trăm năm' },
  { name: 'Kim Đan Chân Nhân', minExp: 4000, requireChaps: 150, requireMins: 90, desc: 'Một hạt kim đan nuốt vào bụng, mệnh ta do ta không do trời' },
  { name: 'Nguyên Anh Lão Tổ', minExp: 10000, requireChaps: 400, requireMins: 240, desc: 'Phá đan thành anh, thần thông dời non lấp bể' },
  { name: 'Hóa Thần / Độ Kiếp', minExp: 25000, requireChaps: 1000, requireMins: 600, desc: 'Phi thăng thượng giới, trường sinh bất tử' },
];

export function calculateTuVi(profile: TuSiProfile) {
  // Mỗi chương đọc = 25 EXP, mỗi 10 giây đọc = 5 EXP
  const expFromChaps = (profile.soChuongDaDoc || 0) * 25;
  const expFromTime = Math.floor((profile.thoiGianDaToaGiay || 0) / 10) * 5;
  const totalExp = expFromChaps + expFromTime;

  let currentRankIndex = 0;
  for (let i = CANH_GIOI_LIST.length - 1; i >= 0; i--) {
    if (totalExp >= CANH_GIOI_LIST[i].minExp) {
      currentRankIndex = i;
      break;
    }
  }

  const currentRank = CANH_GIOI_LIST[currentRankIndex];
  const nextRank = CANH_GIOI_LIST[currentRankIndex + 1] || null;

  let progress = 100;
  if (nextRank) {
    const range = nextRank.minExp - currentRank.minExp;
    const currentInRange = totalExp - currentRank.minExp;
    progress = Math.min(100, Math.round((currentInRange / range) * 100));
  }

  return {
    totalExp,
    currentRank,
    nextRank,
    progress,
    currentRankIndex,
  };
}
