import type { Metadata, Viewport } from 'next';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import MobileBottomNav from '@/components/MobileBottomNav';
import PwaRegistrar from '@/components/PwaRegistrar';
import VipPromoModal from '@/components/VipPromoModal';
import AntiScrapingGuard from '@/components/AntiScrapingGuard';
import { getAllNovels } from '@/lib/novels';
import '@/styles/globals.css';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:8088';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Truyện Song Ngữ Trung – Việt | Đọc & Nghe Tiểu Thuyết',
    template: '%s | Truyện Song Ngữ',
  },
  description:
    'Đọc và nghe tiểu thuyết song ngữ Trung–Việt khớp 1-đối-1 từng đoạn. Hỗ trợ 3 chế độ đọc, Lật trang E-Reader, Kho Offline, bấm chữ Hán tra Pinyin + Hán–Việt + nghĩa, Sổ từ vựng và nghe TTS song ngữ tối ưu máy yếu.',
  alternates: {
    canonical: '/',
  },
  openGraph: {
    type: 'website',
    locale: 'vi_VN',
    url: '/',
    siteName: 'Truyện Song Ngữ Trung – Việt',
    title: 'Truyện Song Ngữ Trung – Việt | Đọc & Nghe Tiểu Thuyết',
    description:
      'Đọc và nghe tiểu thuyết song ngữ Trung–Việt khớp 1-đối-1 từng đoạn. Tra từ Hán–Việt tức thì, Sổ từ vựng Anki, Lật trang E-Reader và nghe TTS song ngữ.',
    images: [
      {
        url: '/covers/dao-quy-di-tien.jpg',
        alt: 'Truyện Song Ngữ Trung – Việt',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Truyện Song Ngữ Trung – Việt | Đọc & Nghe Tiểu Thuyết',
    description:
      'Đọc và nghe tiểu thuyết song ngữ Trung–Việt khớp 1-đối-1 từng đoạn, tra từ Hán–Việt & nghe TTS song ngữ.',
    images: ['/covers/dao-quy-di-tien.jpg'],
  },
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon.svg',
    apple: '/icon.svg',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Truyện Song Ngữ',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#fbf7ec',
};

const THEME_INIT_SCRIPT = `
(function(){
  var root = document.documentElement;
  var theme = 'ivory';
  var oled = true;
  var lite = false;
  var hasSavedLite = false;
  try {
    var raw = localStorage.getItem('to_reader_settings_v1');
    if (raw) {
      var s = JSON.parse(raw);
      if (s && s.theme) theme = s.theme;
      if (s && typeof s.trueBlackOled === 'boolean') oled = s.trueBlackOled;
      if (s && typeof s.liteMode === 'boolean') { lite = s.liteMode; hasSavedLite = true; }
    }
  } catch (e) {}
  if (!hasSavedLite) {
    try {
      var dm = navigator.deviceMemory;
      var hc = navigator.hardwareConcurrency;
      var rm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      lite = (typeof dm === 'number' && dm <= 2) || !!rm || (typeof hc === 'number' && hc <= 4 && window.innerWidth <= 720);
    } catch (e) {}
  }
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-oled', oled ? 'true' : 'false');
  root.setAttribute('data-lite', lite ? 'true' : 'false');
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    var map = { ivory: '#fbf7ec', eink: '#f7f7f3', light: '#ffffff', dark: oled ? '#000000' : '#070a0f' };
    meta.setAttribute('content', map[theme] || '#fbf7ec');
  }
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headerNovels = getAllNovels().map((n) => ({
    slug: n.slug,
    novel: n.novel,
    original: n.original,
    chapterCount: n.chapterCount,
  }));

  return (
    <html
      lang="vi"
      data-theme="ivory"
      data-oled="true"
      data-lite="false"
      translate="no"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <SiteHeader novels={headerNovels} />
        <div className="app-main">{children}</div>
        <SiteFooter />
        <MobileBottomNav />
        <PwaRegistrar />
        <VipPromoModal />
        <AntiScrapingGuard />
      </body>
    </html>
  );
}
