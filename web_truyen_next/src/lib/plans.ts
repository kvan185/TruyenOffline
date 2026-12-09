export interface VipPlan {
  code: 'vip_month' | 'vip_quarter' | 'vip_lifetime';
  name: string;
  price: number;
  durationDays: number | null; // null = lifetime
  badge?: string;
  perks: string[];
}

export const VIP_PLANS: VipPlan[] = [
  {
    code: 'vip_month',
    name: 'Ủng hộ 1 tháng',
    price: 29000,
    durationDays: 30,
    perks: [
      'Đột phá cảnh giới Nhị chuyển (Xích thiết chân nguyên)',
      'Huy hiệu Tu vi & VIP nổi bật khi bình luận',
      'Đồng bộ tiến độ đọc không giới hạn thiết bị',
    ],
  },
  {
    code: 'vip_quarter',
    name: 'VIP 3 tháng',
    price: 79000,
    durationDays: 90,
    badge: 'Phổ biến',
    perks: [
      'Mở khóa đột phá Tam chuyển (Bạch ngân chân nguyên)',
      'Huy hiệu Tu vi & VIP nổi bật khi bình luận',
      'Ưu tiên tiếp nhận yêu cầu dịch bộ truyện mới',
    ],
  },
  {
    code: 'vip_lifetime',
    name: 'Độc giả Đồng hành (Trọn đời)',
    price: 199000,
    durationDays: null,
    badge: 'Tiết kiệm nhất',
    perks: [
      'Đột phá thẳng Tứ chuyển (Hoàng kim chân nguyên)',
      'Kích hoạt VIP vĩnh viễn — chỉ chuyển khoản 1 lần',
      'Góp sức phát triển kho truyện song ngữ Trung – Việt',
    ],
  },
];

export function getPlanByCode(code: string): VipPlan | undefined {
  return VIP_PLANS.find((p) => p.code === code);
}

export interface VietQrConfig {
  bankId: string;
  accountNo: string;
  accountName: string;
  configured: boolean;
}

export function getVietQrConfig(): VietQrConfig {
  const bankId = (process.env.VIETQR_BANK_ID || 'MB').trim();
  const accountNo = (process.env.VIETQR_ACCOUNT_NO || '').trim();
  const accountName = (process.env.VIETQR_ACCOUNT_NAME || 'TRUYEN SONG NGU').trim();
  return {
    bankId,
    accountNo: accountNo || '0000000000',
    accountName,
    configured: Boolean(accountNo),
  };
}

export function buildVietQrImageUrl(amount: number, transferContent: string): string {
  const cfg = getVietQrConfig();
  const params = new URLSearchParams({
    amount: String(amount),
    addInfo: transferContent,
    accountName: cfg.accountName,
  });
  return `https://img.vietqr.io/image/${encodeURIComponent(cfg.bankId)}-${encodeURIComponent(
    cfg.accountNo
  )}-compact2.png?${params.toString()}`;
}

export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}đ`;
}
