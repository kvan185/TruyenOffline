import type { Metadata } from 'next';
import SiteHeader from '@/components/SiteHeader';
import SiteFooter from '@/components/SiteFooter';
import VipPromoModal from '@/components/VipPromoModal';
import { getAllNovels } from '@/lib/novels';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Truyện Song Ngữ Trung – Việt | Đọc & Nghe Tiểu Thuyết',
    template: '%s | Truyện Song Ngữ',
  },
  description:
    'Đọc và nghe tiểu thuyết song ngữ Trung–Việt khớp 1-đối-1 từng đoạn. Hỗ trợ 3 chế độ đọc, bấm chữ Hán tra Pinyin + Hán–Việt + nghĩa, nghe TTS song ngữ.',
};

const THEME_INIT_SCRIPT = `
(function(){
  try {
    var raw = localStorage.getItem('to_reader_settings_v1');
    if (raw) {
      var s = JSON.parse(raw);
      if (s && s.theme) {
        document.documentElement.setAttribute('data-theme', s.theme);
        return;
      }
    }
  } catch (e) {}
  document.documentElement.setAttribute('data-theme', 'ivory');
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
    <html lang="vi" data-theme="ivory" translate="no" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>
        <SiteHeader novels={headerNovels} />
        <div className="app-main">{children}</div>
        <SiteFooter />
        <VipPromoModal />
      </body>
    </html>
  );
}
