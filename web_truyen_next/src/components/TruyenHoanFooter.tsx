import React from 'react';
import Link from 'next/link';

export default function TruyenHoanFooter() {
  return (
    <div id="footer" className="footer">
      <div className="container">
        <div className="col-xs-12 col-sm-7">
          <p>
            Trang <Link href="/" title="Truyenhoan.com">Truyện Hoàn (Truyện Full)</Link> là 1 website đọc truyện online hàng đầu với nội dung CSDL được cập nhật nhanh và liên tục. Đặc biệt website đọc hoàn toàn miễn phí, hỗ trợ đọc song ngữ Trung - Việt chuẩn xác.
          </p>
          <div className="page-list" style={{ marginTop: '10px' }}>
            <Link href="/page/chinh-sach-bao-mat.html" style={{ marginRight: '15px' }}>Chính sách bảo mật</Link>
            <Link href="/page/dieu-khoan-su-dung.html" style={{ marginRight: '15px' }}>Điều khoản sử dụng</Link>
            <Link href="/page/quy-dinh-ve-noi-dung.html" style={{ marginRight: '15px' }}>Quy định về nội dung</Link>
            <Link href="/page/thoa-thuan-quyen-rieng-tu.html">Thỏa thuận quyền riêng tư</Link>
          </div>
        </div>
        <div className="col-xs-12 col-sm-5 text-right">
          <p style={{ fontSize: '12px', color: '#777' }}>
            Dự án TruyenOffline - Tối ưu 100% cho Serverless Vercel & Samsung J2 Prime
          </p>
        </div>
      </div>
    </div>
  );
}
