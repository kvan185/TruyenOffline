import type { Metadata } from 'next';
import TruyenHoanHeader from '@/components/TruyenHoanHeader';
import TruyenHoanFooter from '@/components/TruyenHoanFooter';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: 'Truyện Hoàn - Website đọc truyện full online hay nhất hiện nay',
  description: 'Truyện Hoàn (Truyện Full) là website đọc truyện online hàng đầu với CSDL truyện chữ tiếng Trung và bản dịch tiếng Việt.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <head>
        <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/twitter-bootstrap/3.3.7/css/bootstrap.min.css" />
        <link rel="stylesheet" href="https://cdn.truyenhoan.com/assets/truyenfull/source/css-index.css?v=0.0.8" />
      </head>
      <body id="body_home">
        <div id="wrap">
          <TruyenHoanHeader />
          {children}
        </div>
        <TruyenHoanFooter />
      </body>
    </html>
  );
}
