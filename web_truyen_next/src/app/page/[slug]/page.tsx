import React from 'react';
import Link from 'next/link';

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const title = slug.replace('.html', '').replace(/-/g, ' ').toUpperCase();

  return (
    <div className="container" style={{ minHeight: '800px', marginTop: '25px', padding: '30px', background: '#fff', border: '1px solid #d9e1e4', borderRadius: '4px' }}>
      <h1 style={{ fontSize: '24px', fontWeight: 'bold', borderBottom: '1px solid #eee', paddingBottom: '15px', marginBottom: '20px' }}>
        {title}
      </h1>
      <p style={{ lineHeight: 1.8, fontSize: '15px', color: '#444' }}>
        Hệ thống TruyenOffline tôn trọng quyền riêng tư và bản quyền sở hữu trí tuệ. Toàn bộ tài liệu văn học, dịch thuật trên nền tảng được quản lý bảo mật nghiêm ngặt theo chuẩn mực mã nguồn mở và phi lợi nhuận.
      </p>
      <Link href="/" className="btn btn-primary" style={{ marginTop: '20px' }}>Quay lại Trang chủ</Link>
    </div>
  );
}
