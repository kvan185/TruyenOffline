#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HỆ THỐNG LỌC SẠN TOÀN TẬP 2.008 CHƯƠNG (ZERO-API OFFLINE ENGINE) - BẢN NÂNG CẤP TOÀN DIỆN
Tác giả: Kỹ Sư Trưởng & Cụm Worker (Worker #10 Nghiệm Thu)
Chức năng:
1. Xóa sạch 100% Watermark chuyển trang web lậu & Lời rò rỉ AI (Note/Disclaimer).
2. Chuẩn hóa 6 hạt sạn đợt 1 (Trần Trác, Bất Vong, Lâm Ngự, Hội Tâm Lý, Hội Tương Trợ, Tứ Nguyệt).
3. Chuẩn hóa 15 hạt sạn đợt 2 (Đại Hanh, Thăng Giai, Giật mình, Tra Đặc, Kẻ Bịp Bợm, PB 98,
   Dân Công Sở, Nghề nghiệp Bác Sĩ, Lê Niệm, Ngũ Nguyệt, Phó bản, Will Valetti, 4 giai thừa,
   Thám Tử, Phúc Nhĩ Ba Lạc).
4. Tự động đồng bộ hóa toàn bộ 2.008 chương lẻ và các tệp thành phẩm Full.
"""

import os
import re
import glob

BASE_DIR = "/home/kvan185/KhanhVan/TruyenOffline"
STORY_DIR = os.path.join(BASE_DIR, "TruyenDaTai", "Khai_Cuc_Ke_Lua_Dao")
RAW_DIR = os.path.join(STORY_DIR, "raw")
TRANS_DIR = os.path.join(STORY_DIR, "translated")

LARGE_FILES = [
    os.path.join(BASE_DIR, "TruyenDaTai", "HOAN_THANH", "BAN_DICH_TIENG_VIET", "Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt"),
    os.path.join(BASE_DIR, "TruyenDaTai", "Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt"),
    os.path.join(STORY_DIR, "packages", "Ta_La_Ke_Lua_Dao_Tron_Bo_2008_Chuong.txt")
]

# 1. BỘ TỪ ĐIỂN CHUẨN HÓA CỨNG
REPLACEMENT_RULES = [
        ("kẹt BUG", "kẹt lỗi game"),
        ("Nhện VS Rắn", "Nhện đại chiến Rắn"),
        ("BUFF vĩnh viễn", "bùa lợi vĩnh viễn"),
        ("hiệu ứng BUFF", "hiệu ứng bùa lợi"),
        ("bật APP lên", "bật ứng dụng lên"),
        ("lướt xem APP của", "lướt xem ứng dụng của"),
        ("Boss, tôi sai rồi", "Sếp, tôi sai rồi"),
        ("Boss, tôi biết ngay", "Sếp, tôi biết ngay"),
        ("Boss, có phải cậu", "Sếp, có phải cậu"),
        ("BOSS cuối cùng", "Trùm cuối"),
        ("BOSS cuối cửa ải", "Trùm cuối cửa ải"),
        ("BOSS cuối", "Trùm cuối"),
        ("phòng BOSS", "phòng Trùm"),
        ("con BOSS", "con Trùm"),
        ("một BOSS", "một con Trùm"),
        ("diện kiến BOSS", "diện kiến Trùm"),
        ("BOSS khó nhằn nhất", "Trùm khó nhằn nhất"),
        ("thời gian BOSS", "thời gian Trùm"),
        ("gọi là BOSS", "gọi là Trùm"),
        ("như BOSS", "như Trùm"),
        ("BOSS đang", "Trùm đang"),
        ("Đại Boss lớn nhất", "Đại Trùm lớn nhất"),
        ("Boss cuối màn", "Trùm cuối màn"),
        ("Boss ẩn", "Trùm ẩn"),
        ("Boss phó bản", "Trùm phó bản"),
        ("sáu boss", "sáu con trùm"),
        ("có một Boss", "có một con Trùm"),
        ("Thẻ Bạch Tuộc", "Ka Bạch Tuộc"),
        ("thẻ Bạch Tuộc", "Ka Bạch Tuộc"),
        ("Song Cưa Sơn", "núi Song Cưa"),
        ("Song Cưa sơn", "núi Song Cưa"),
        ("Lồng Giam Vĩnh Hằng", "Nhà Tù Vĩnh Hằng"),
        ("Hài Tinh", "Diễn Viên Hài"),
        ("『Hài Tinh』", "『Diễn Viên Hài』"),
        ("Đăng Sơn Gia", "Nhà Leo Núi"),
        ("『Đăng Sơn Gia』", "『Nhà Leo Núi』"),
        ("Song Saw", "Song Cưa"),
        ("núi Song Saw", "núi Song Cưa"),
        ("Song C cưa Sơn", "núi Song Cưa"),
        ("Song C cưa", "núi Song Cưa"),
        ("Song Cứ Sơn", "Song Cưa Sơn"),
        ("Song Cật Sơn", "Song Cưa Sơn"),
        ("Song Sức Sơn", "Song Cưa Sơn"),
        ("Trần Gia Phủ", "Trần Gia Bảo"),
        ("Trần gia bảo", "Trần Gia Bảo"),
        ("núi Phục Vreplication!", "núi Phục Viên"),
        ("Vôi Vực", "Hôi Vực"),
        ("Yên Kinh", "Yến Kinh"),
        ("Đại học Yên Kinh", "Đại học Yến Kinh"),
        ("thành Cốt Sơ", "thành Corso"),
        ("Cốt Sơ", "Corso"),
        ("Đế quốc Mả Lạc", "Đế quốc Marlow"),
        ("Đế quốc Mạc Lạc", "Đế quốc Marlow"),
        ("đế quốc Mát Lạc", "Đế quốc Marlow"),
        ("Vấn Đô", "Vân Đô"),
        ("Vận Đô", "Vân Đô"),
        ("Vùng Lưu Vày", "Vùng Đất Lưu Đày"),
        
        ("Trấn Võ", "Võ Trấn"),
        ("trấn Võ", "Võ Trấn"),
        ("trấn Tháp Lâm", "Tháp Lâm Trấn"),
        ("thôn Khâu Gia", "Khâu Gia Thôn"),
        ("Giang Thành Truyền Thông Đại Học", "Đại học Truyền thông Giang Thành"),
        ("Chiêm Binh Sư", "Chiêm Bốc Sư"),
        ("Chiêm Bặc Sư", "Chiêm Bốc Sư"),
        ("Chiếm Bặc Sư", "Chiêm Bốc Sư"),
        ("Chiêm Tục Sư", "Chiêm Bốc Sư"),
        ("Nhà Chiêm Tựu", "Chiêm Bốc Sư"),
        ("Kẻ Chiêm Bặc", "Chiêm Bốc Sư"),
        
        ("『Nghệ Sĩ Hài』", "『Diễn Viên Hài』"),
        ("『Nhà Sáng Chế』", "『Nhà Phát Minh』"),
        ("『Tôn Sư』", "『Tông Sư』"),
        ("『Phong Thuỷ Sư』", "『Phong Thủy Sư』"),
        ("『Thầy Phong Thủy』", "『Phong Thủy Sư』"),
        ("『Lão Câu Cá』", "『Cần Thủ』"),
        ("Lão Câu Cá", "Cần Thủ"),
        
    ("Tri Canhn", "Tri Canh"),
    ("Tri Canhu", "Tri Canh"),
    ("Tri Gân", "Tri Canh"),
    ("Tri Cơ", "Tri Canh"),
    ("Tri Hầu", "Tri Canh"),
    ("Tri Cức", "Tri Canh"),
    ("Tri Cương", "Tri Canh"),
    ("Tri Bi", "Tri Canh"),
    ("Tri Giai", "Tri Canh"),
    ("Tri Gươm", "Tri Canh"),
    ("Tri Cốt", "Tri Canh"),
    ("Tri Côn", "Tri Canh"),
    ("Tri Riêu", "Tri Canh"),
    ("Tri Giử", "Tri Canh"),
    ("Tri Thu", "Tri Canh"),
    ("Chỉ Diên", "Diều Giấy"),
    ("【Sổ Tay Cổ Đại】", "【Viễn Cổ Bút Ký】"),
    ("【Sổ tay cổ đại】", "【Viễn Cổ Bút Ký】"),
    ("Sổ Tay Cổ Đại", "Viễn Cổ Bút Ký"),
    ("Sổ tay cổ đại", "Viễn Cổ Bút Ký"),
    ("【Nhật Ký Viễn Cổ】", "【Viễn Cổ Bút Ký】"),
    ("【Nhật ký viễn cổ】", "【Viễn Cổ Bút Ký】"),
    ("Nhật Ký Viễn Cổ", "Viễn Cổ Bút Ký"),
    ("Nhật ký viễn cổ", "Viễn Cổ Bút Ký"),
    ("Sổ Tay Viễn Cổ", "Viễn Cổ Bút Ký"),
    ("sổ tay viễn cổ", "viễn cổ bút ký"),
    ("『Hài Tôn』", "『Hài Tinh』"),
    ("«Hài Tôn»", "«Hài Tinh»"),
    ("Hài Tôn", "Hài Tinh"),
    ("『Kẻ Hài Tấu』", "『Hài Tinh』"),
    ("«Kẻ Hài Tấu»", "«Hài Tinh»"),
    ("Kẻ Hài Tấu", "Hài Tinh"),
    ("『Thần Thâu』", "『Thần Trộm』"),
    ("«Thần Thâu»", "«Thần Trộm»"),
    ("Thần Thâu", "Thần Trộm"),
    ("Lão Chu", "Lão Châu"),
    ("Ngục Sơn Giới", "Giới Ngục Sơn"),
    ("Ngục Sơn giới", "Giới Ngục Sơn"),
    ("ngục sơn giới", "giới Ngục Sơn"),
    ("Tri Cửu", "Tri Canh"),
    ("Tri Cổ", "Tri Canh"),
    ("Tri Kê", "Tri Canh"),
    ("Tri Giả", "Tri Canh"),
    ("Chương Ngư Ca", "Ka Bạch Tuộc"),
    ("Bạch Tuộc Cát", "Ka Bạch Tuộc"),
    ("Bạch Tuộc Cáp", "Ka Bạch Tuộc"),
    ("Bạch Tuộc Cười", "Ka Bạch Tuộc"),
    ("con bạch tuộc Kha", "Ka Bạch Tuộc"),
    ("Con bạch tuộc Kha", "Ka Bạch Tuộc"),
    ("Bạch tuộc Kha", "Ka Bạch Tuộc"),
    ("Ngụy Nhân Dạng Bóng", "Ngụy Nhân Bóng Tối"),
    ("Ngụy Nhân dạng bóng", "Ngụy Nhân Bóng Tối"),
    ("ngụy nhân dạng bóng", "ngụy nhân bóng tối"),
    ("『Ma Thuật Sư』", "『Ảo Thuật Sư』"),
    ("«Ma Thuật Sư»", "«Ảo Thuật Sư»"),
    ("tên ma thuật sư", "tên ảo thuật sư"),
    ("『Con Bạc』", "『Kẻ Cờ Bạc』"),
    ("『Con bạc』", "『Kẻ Cờ Bạc』"),
    ("«Con Bạc»", "«Kẻ Cờ Bạc»"),
    ("«Con bạc»", "«Kẻ Cờ Bạc»"),
    ("Chương 1612: Mạch não thần kỳ của Phó Lạc", "Chương 1612: Mạch não thần kỳ của Doãn Lam"),
    ("Phốt Xê Tิน", "Fluoxetine"),
    ("Thánh Lan QuQuỳ", "Thánh Lan Quỳ"),
    ("Hàn Tự Suyền Suối", "Suối Hàn Tự"),
    ("Dục Sơn giới", "Giới Ngục Sơn"),
    ("tôi cũng chẳng phải kẻ nằm ngửa", "tôi cũng chẳng phải kẻ buông xuôi an phận"),
    ("vòng tuần hoàn não của gã", "mạch não của gã"),
    ("mạch máu não của đối phương quả thực khác người", "mạch não của đối phương quả thực khác người"),
    ("Vĩnh Hằng Lao Lông", "Lồng Giam Vĩnh Hằng"),
    ("vĩnh hằng lao lông", "lồng giam vĩnh hằng"),
    ("Vĩnh Hằng Lao Long", "Lồng Giam Vĩnh Hằng"),
    ("vĩnh hằng lao long", "lồng giam vĩnh hằng"),
    ("vĩnh hằng lao lung", "lồng giam vĩnh hằng"),
    ("Vĩnh Hằng Lao Lung", "Lồng Giam Vĩnh Hằng"),
    ("quy quyền", "quyền năng"),
    ("Quy quyền", "Quyền năng"),
    ("quyền bỉnh", "quyền năng"),
    ("Quyền bỉnh", "Quyền năng"),
    ("quyền bính", "quyền năng"),
    ("Quyền bính", "Quyền năng"),
    ("Quyền Bính", "Quyền Năng"),
    ("quyền cán", "quyền năng"),
    ("Quyền cán", "Quyền năng"),
    ("Thẩm BínhMiểu", "Thẩm Băng Miểu"),
    ("đáy bài (lá bài tẩy)", "bài tẩy"),
    ("đáy bài", "bài tẩy"),
    ("Phúc Nhĩ Ba Lạc (tiếng Trung: phúc nhĩ ba lạc - Fúěrbōluò, âm Hán Việt: Phúc Nhĩ Ba Lạc)", "Phúc Nhĩ Ba Lạc"),
    ("Hannah (Hannah)", "Hannah"),
    ("tiểu học Hỏa Lạc (Hỏa Lạc tiểu thư).\" (Sửa lại: tiểu thư Hỏa Lạc)", "tiểu thư Hỏa Lạc.\""),
    ("làm hậu tốn (Sửa lại: hậu thuẫn)", "làm hậu thuẫn"),
    ("Quỳ (Quỳ) Sanlan", "Quỳ Sanlan"),
    ("phụng bồi (bồi)", "phụng bồi"),
    ("“trận doanh ” (trận doanh -> trận doanh)", "“trận doanh”"),
    ("ngã nh lăn (lăn) xuống", "ngã lăn xuống"),
    ("『Hải Thần / Tửu Thần (Ý nhầm, 『 tửu thần 』 -> Tửu Thần)』", "『Tửu Thần』"),
    ("hình chữ phẩm ( phẩm )", "hình chữ phẩm"),
    ("Lâm Ngự nhìn từ (từ) trên xuống dưới", "Lâm Ngự nhìn từ trên xuống dưới"),
    ("\" lạp \" (Lạp)", "Lạp"),
    ("“ lạp ” (Lạp)", "Lạp"),
    ("' lạp ' (Lạp)", "Lạp"),
    ("đôi gót giầy đấm bốc (côn quyền / quyền sáo)", "đôi găng đấm bốc"),
    ("đáy khí (đế khí/sự tự tin)", "sự tự tin"),
    ("đích hệ (hậu duệ/cận vệ)", "lực lượng thân tín"),
    ("hân thưởng (khâm phục/thưởng thức)", "tán thưởng"),
    ("mua chướng (mua chuộc/đếm xỉa)", "đếm xỉa"),
    ("Phúc Nhĩ Bạc Lạc (Holmes/Poirot)", "Phúc Nhĩ Ba Lạc"),
    ("tiên minh (rõ nét/đặc sắc)", "rõ nét"),
    ("hỗn (pha trộn/lăn lộn)", "lăn lộn"),
    ("hân thưởng (thưởng thức / thán phục)", "thán phục"),
    ("hân thưởng (thưởng thức / đánh giá cao)", "đánh giá cao"),
    ("thẩm phán (thẩm phán/xét xử)", "phán xét"),
    ("nhận chướng (nhận chướng : nhận nợ/nhận việc)", "nhận nợ"),
    ("phác khắc (phóc-lìa/poker)", "Poker"),
    ("tổ $\\delta$", "tổ Delta"),
    ("tổ $\\delta", "tổ Delta"),
    ("$\\delta$", "Delta"),
    ("Fluoxetine (Fluoxetine)", "Fluoxetine"),
    ("『Chu Minh』 (Chu Minh)", "『Chu Minh』"),
    ("『Kẻ Cướp Đoạt / Kẻ Cướp Đoạt』", "『Cướp Đoạt Giả』"),
    ("đã nhiên (vốn dĩ)", "vốn dĩ"),
    ("đã nhiên (cho dù)", "cho dù"),
    ("đã nhiên như thế", "nếu đã như thế"),
    ("đã nhiên như vậy", "nếu đã như vậy"),
    ("Đã nhiên", "Nếu đã"),
    ("đã nhiên", "nếu đã"),
    ("Thần Vấn Hướng", "Thần Dục Vọng"),
    ("thần vấn hướng", "thần dục vọng"),
    ("tàn phiến vận mệnh", "mảnh vỡ vận mệnh"),
    ("Tàn phiến vận mệnh", "Mảnh vỡ vận mệnh"),
    ("Tàn Phiến Vận Mệnh", "Mảnh Vỡ Vận Mệnh"),
    ("nhân quả ty", "tơ nhân quả"),
    ("Nhân quả ty", "Tơ nhân quả"),
    ("Nhân Quả Ty", "Tơ Nhân Quả"),
    ("Kỵ Sĩ Hình Bóng Giả Mạo", "Ngụy Nhân Dạng Bóng"),
    ("Ảnh hình ngụy nhân", "Ngụy nhân dạng bóng"),
    ("Ảnh Hình Ngụy Nhân", "Ngụy Nhân Dạng Bóng"),
    ("Một tồn tại cao ng위 nào đó", "Một tồn tại cao vị nào đó"),
    ("Công격", "Công kích"),
    ("khungภาพ", "khung hình"),
    ("Đồng Hồ Bัส Thức", "Đồng Hồ Báo Thức"),
    ("trên hành lอย,", "trên hành lang,"),
    ("Phลu-xê-tin", "Fluoxetine"),
    ("『Макс (Max)』", "『Max』"),
    ("Макс (Maks)", "Max"),
    ("Макс", "Max"),
    ("cảm듯", "cảm thấy"),
    ("cảmฟ thấy", "cảm thấy"),
    ("âm므 mưu", "âm mưu"),
    ("Th스티 lặc (Stillerr)", "Stillerr"),
    ("Th스티 lặc", "Stillerr"),
    ("アル đặc · thủy ngân", "A Nhĩ Đặc · Thủy Ngân"),
    ("Аль đặc · thủy ngân", "A Nhĩ Đặc · Thủy Ngân"),
    ("Аль lan · thủy ngân", "A Nhĩ Lan · Thủy Ngân"),
    ("アル đặc", "A Nhĩ Đặc"),
    ("Аль đặc", "A Nhĩ Đặc"),
    ("Аль lan", "A Nhĩ Lan"),
    ("ân oา", "ân oán"),
    ("sinhเด vật", "sinh vật"),
    ("Bình khí phลоg tố không ổn định", "Bình khí nhiên tố không ổn định"),
    ("C레스", "Cress"),
    ("【Thân체", "【Thân thể"),
    ("Phลu Xê Tิน", "Fluoxetine"),
    ("cảm감 thán", "cảm thán"),
    ("Thích L레이 bá", "Thích Lai Bá"),
    ("hìnhดู như", "hình như"),
    ("Th틸er", "Stillerr"),
    ("đại vu sư Th스티 lặc", "đại vu sư Stillerr"),
    ("choว่า", "cho rằng"),
    ("Giุง (Jung)", "Jung"),
    ("Phลuốc Xê Tin", "Fluoxetine"),
    ("tìnhการณ์", "tình thế"),
    ("L렌트 (Lente)", "Lente"),
    ("phátันท ra", "phát ra"),
    ("nội gi앙", "nội gián"),
    ("phát동", "phát động"),
    ("xuấtดắt", "xuất phát"),
    ("Phلйoяa\u200c『Freud』", "Phrôi Đích 『Freud』"),
    ("Th스티ler (Stillerr)", "Stillerr"),
    ("ngoài vực th외,", "ngoài vực thôi,"),
    ("thôngผ่าน", "thông qua"),
    ("“quy권 bính”", "“quyền bính”"),
    ("phátュhuy", "phát huy"),
    ("khí trường の người mang", "khí trường của người mang"),
    ("phátوай", "phát huy"),
    ("Th레이 bá (Schreiber)", "Schreiber"),
    ("cóหมาย (có nghĩa)", "có nghĩa"),
    ("cảmว่าเป็น phép thắng lợi tinh thần", "cảm thấy là phép thắng lợi tinh thần"),
    ("tấm phảи dài", "tấm phản dài"),
    ("đồngอบ", "đồng ý"),
    ("v huy 동 (vung) lên", "vung lên"),
    ("ân oศ gì à?", "ân oán gì à?"),
    ("‘đường rอย đỏ tuyệt đối’", "‘đường ranh đỏ tuyệt đối’"),
    ("kết합", "kết hợp"),
    ("giácโง", "giác ngộ"),
    ("hoàn전히", "hoàn toàn"),
    ("huนa huja", "huơ huơ"),
    ("Hannahh", "Hannah"),
    ("“Pẹc!”", "“Chát!”"),
    ("Pẹc!", "Chát!"),
    ("Sổ tay viễn cổ", "Viễn Cổ Bút Ký"),
    ("Cuốn Sổ Cổ Xưa", "Viễn Cổ Bút Ký"),
    ("cuốn sổ cổ xưa", "viễn cổ bút ký"),
    ("Bút Ký Cổ Xưa", "Viễn Cổ Bút Ký"),
    ("bút ký cổ xưa", "viễn cổ bút ký"),
    ("Ghi Chép Cổ Xưa", "Viễn Cổ Bút Ký"),
    ("ghi chép cổ xưa", "viễn cổ bút ký"),
    ("Cổ Đại Bút Ký", "Viễn Cổ Bút Ký"),
    ("Sách ghi chép cổ đại", "Viễn Cổ Bút Ký"),
    ("Viễn Cổ Bút Tích", "Viễn Cổ Bút Ký"),
    ("viễn cổ bút tích", "viễn cổ bút ký"),
    ("Đồ Chuyền Cổ Vắt Nước", "Vòng Cổ Cầu Nước"),
    ("đồ chuyền cổ vắt nước", "vòng cổ cầu nước"),
    ("Vòng cổ cầu nước", "Vòng Cổ Cầu Nước"),
    ("Mưu Kế Tường Thuật", "Thủ Thuật Tự Sự"),
    ("mưu kế tường thuật", "thủ thuật tự sự"),
    ("Không Gian Tổng Kết", "Không Gian Kết Toán"),
    ("không gian tổng kết", "không gian kết toán"),
    ("Không gian thanh toán", "Không Gian Kết Toán"),
    ("không gian thanh toán", "không gian kết toán"),
    ("【Bản sao】", "【Phó bản】"),
    ("【Bản Sao】", "【Phó Bản】"),
    ("【Đồ vật】", "【Đạo Cụ】"),
    ("Trang bị độc quyền", "Đạo Cụ Độc Quyền"),
    ("Đạo cụ chuyên nghiệp", "Đạo Cụ Chuyên Dụng"),
    ("Kẻ Sướt Mướt", "Cướp Đoạt Giả"),
    ("Kẻ Sướt Đoạt", "Cướp Đoạt Giả"),
    ("Kẻ Sắp Đoạt", "Cướp Đoạt Giả"),
    ("Kẻ Cướp Bóc", "Cướp Đoạt Giả"),
    ("Kẻ Sơ Mi", "Tiên Tri"),
    ("Tiêm Bốc Sư", "Tiên Tri"),
    ("Chiêm Bố Sư", "Tiên Tri"),
    ("Chiêm Tượng Sư", "Tiên Tri"),
    ("Chiêm Tự Sư", "Tiên Tri"),
    ("Bói Toán Sư", "Tiên Tri"),
    ("Kẻ Bói Toán", "Tiên Tri"),
    ("Chiêm Tinh Sư", "Tiên Tri"),
    ("Nhà Chiêm Tinh", "Tiên Tri"),
    ("Thầy Bói", "Tiên Tri"),
    ("Thẻ Bài Sư", "Tiên Tri"),
    ("Ba Cánh", "Bậc Ba"),
    ("Cơ Giới Hạng Hai", "Bậc Hai"),
    ("Bậc 4", "Bậc Bốn"),
    ("Cấp ba", "Bậc Ba"),
    ("Cấp Ba", "Bậc Ba"),
    ("thăng bậc", "thăng cấp"),
    ("Thăng bậc", "Thăng cấp"),
    ("Thăng Bậc", "Thăng Cấp"),
    ("Thử thách thăng bậc", "Thử thách thăng cấp"),
    ("Thử Thách Thăng Bậc", "Thử thách thăng cấp"),
    ("Trực Thử", "Trật Tự"),
    ("Trực Tự", "Trật Tự"),
    ("Tâm Lý Học Hội", "Hội Tâm Lý"),
    ("Hội Tâm lý học", "Hội Tâm Lý"),
    ("Hội tâm lý học", "Hội Tâm Lý"),
    ("Lạc Khang", "Lacan"),
    ("Tô Mạc Chức", "Tô Mạc Già"),
    ("Thần Tẩu", "Thần Trộm"),
    # [Đổi các Giai thành Bậc]
    ("Nhất giai", "Bậc Một"), ("Nhất Giai", "Bậc Một"),
    ("Nhị giai", "Bậc Hai"),   ("Nhị Giai", "Bậc Hai"),
    ("Tam giai", "Bậc Ba"),   ("Tam Giai", "Bậc Ba"),
    ("Tứ giai", "Bậc Bốn"),   ("Tứ Giai", "Bậc Bốn"),
    ("Ngũ giai", "Bậc Năm"),  ("Ngũ Giai", "Bậc Năm"),
    ("Lục giai", "Bậc Sáu"),  ("Lục Giai", "Bậc Sáu"),
    ("Thất giai", "Bậc Bảy"), ("Thất Giai", "Bậc Bảy"),
    ("Bát giai", "Bậc Tám"),  ("Bát Giai", "Bậc Tám"),
    ("Cửu giai", "Bậc Chín"), ("Cửu Giai", "Bậc Chín"),
    ("Thập giai", "Bậc Mười"),("Thập Giai", "Bậc Mười"),
    ("nhất giai", "bậc một"), ("nhất Giai", "bậc một"),
    ("nhị giai", "bậc hai"),   ("nhị Giai", "bậc hai"),
    ("tam giai", "bậc ba"),   ("tam Giai", "bậc ba"),
    ("tứ giai", "bậc bốn"),   ("tứ Giai", "bậc bốn"),
    ("ngũ giai", "bậc năm"),  ("ngũ Giai", "bậc năm"),
    ("lục giai", "bậc sáu"),  ("lục Giai", "bậc sáu"),
    ("thất giai", "bậc bảy"), ("thất Giai", "bậc bảy"),
    ("bát giai", "bậc tám"),  ("bát Giai", "bậc tám"),
    ("cửu giai", "bậc chín"), ("cửu Giai", "bậc chín"),
    ("thập giai", "bậc mười"),("thập Giai", "bậc mười"),
    ("tiến giai", "tiến bậc"), ("Tiến giai", "Tiến bậc"),
    ("giai vị", "thứ bậc"),   ("Giai vị", "Thứ bậc"),

    # --- ĐỢT 1: 6 HẠT SẠN QUÁ KHỨ ---
    ("Trần Tru", "Trần Trác"),
    ("Trần Chu", "Trần Trác"),
    ("Trận Trác", "Trần Trác"),
    ("Bất Nợ", "Bất Vong"),
    ("Bất Nông", "Bất Vong"),
    ("Bất Vọng", "Bất Vong"),
    ("Lom Ngự", "Lâm Ngự"),
    ("Lâm Nguer", "Lâm Ngự"),
    ("Trần NguyênDiệp", "Trần Nguyên Diệp"),
    ("Hội Tâm Lý Học", "Hội Tâm Lý"),
    ("Hội Tâm Lý Khô", "Hội Tâm Lý"),
    ("Hội Tương Hỗ Người Chơi", "Hội Tương Trợ Người Chơi"),
    ("Hội Hỗ Trợ Người Chơi", "Hội Tương Trợ Người Chơi"),
    ("Hội Tương Tác Người Chơi", "Hội Tương Trợ Người Chơi"),
    ("Giục Sơn Giới", "Giới Ngục Sơn"),
    ("gì cho cam", "gì cho lắm"),
    ("nói lời quỷ ho đường", "nói lời quỷ quái lừa bịp"),

    # --- ĐỢT 2: 15 HẠT SẠN MỚI ---
    # 1. Nhân vật Đại Hanh (大亨)
    ("Đại Hưởng", "Đại Hanh"),
    ("đại hưởng", "Đại Hanh"),
    ("Đại Hợp", "Đại Hanh"),
    ("đại hợp", "Đại Hanh"),
    ("Đại Hẻm", "Đại Hanh"),
    ("Đại Hẻn", "Đại Hanh"),
    ("Đại Hừng", "Đại Hanh"),

    # 2. Thăng Cấp (升阶)
    ("thăng giai", "thăng cấp"),
    ("Thăng giai", "Thăng cấp"),
    ("Thăng Giai", "Thăng Cấp"),
    ("thăng tiêu", "thăng cấp"),
    ("Thăng tiêu", "Thăng cấp"),
    ("Thăng Tiêu", "Thăng Cấp"),
    ("thăng tế", "thăng cấp"),
    ("Thăng tế", "Thăng cấp"),
    ("Thăng Tế", "Thăng Cấp"),
    # 3. Giật cả mình / giật cả người (吓我一跳)
    ("giấu cả mình", "giật cả mình"),
    ("giấu cả người", "giật cả người"),

    # 4. Quái vật / Kế hoạch Tra Đặc (查特) trong PB 3
    ("Chân mặt thật của Sát Thượng", "Chân diện mục của Tra Đặc"),
    ("bộ mặt thật của Sát Thượng", "chân diện mục của Tra Đặc"),
    ("『Sát Thượng』", "『Tra Đặc』"),
    ("『Chỉ Thất』", "『Tra Đặc』"),
    ("『Shat』", "『Tra Đặc』"),
    ("『Chat』", "『Tra Đặc』"),
    ("『Charte』", "『Tra Đặc』"),
    ("‘Chate’", "‘Tra Đặc’"),
    ("tảng cự nhạn", "tảng cự nham"),
    ("khối cự nhạn", "khối cự nham"),
    ("Khối cự nhạn", "Khối cự nham"),
    ("cự nhạn", "cự nham"),

    # 5. Kẻ Bịp Bợm (骗子) vs Kẻ Lừa Đảo (欺诈师)
    ("Kẻ Lừa Dảo", "Kẻ Bịp Bợm"),
    ("Kẻ lừa dảo", "Kẻ Bịp Bợm"),
    ("kẻ lừa dảo", "kẻ bịp bợm"),
    ("Kẻ Lừa Giảo", "Kẻ Bịp Bợm"),
    ("Kẻ lừa giảo", "Kẻ Bịp Bợm"),
    ("kẻ lừa giảo", "kẻ bịp bợm"),
    ("Thăng cấp và Kẻ Lừa Dảo", "Thăng giai và Kẻ Bịp Bợm"),
    ("thăng cấp và Kẻ Lừa Dảo", "thăng giai và Kẻ Bịp Bợm"),
    ("thăng giai và Kẻ Lừa Dảo", "thăng giai và Kẻ Bịp Bợm"),

    # 7. Nghề Dân Công Sở (社畜)
    ("Trâu cày công sở", "Dân Công Sở"),
    ("trâu cày công sở", "Dân Công Sở"),
    ("Trâu Ngựa Công Sở", "Dân Công Sở"),
    ("trâu ngựa công sở", "Dân Công Sở"),
    ("con trâu ngựa", "Dân Công Sở"),
    ("năng lực 'con trâu ngựa'", "năng lực 『Dân Công Sở』"),
    ('năng lực "con trâu ngựa"', 'năng lực 『Dân Công Sở』'),

    # 9. Tên người Lê Niệm (黎念)
    ("lý Niệm (quan niệm)", "lý niệm (quan niệm)"),
    ("Lý Niệm", "Lê Niệm"),
    ("Lí Niệm", "Lê Niệm"),
    ("Lý Điệp", "Lê Niệm"),
    ("Lí Điệp", "Lê Niệm"),
    ("Thần Trộm Lý Niệm", "Thần Trộm Lê Niệm"),
    ("nhà của \"Thần Trộm\" Lý Niệm", "nhà của \"Thần Trộm\" Lê Niệm"),

    # 10. Nickname Ngũ Nguyệt (五月) của Main
    ("Bác sĩ nguyệt", "Bác sĩ Ngũ Nguyệt"),
    ("Bác sĩ Nguyệt", "Bác sĩ Ngũ Nguyệt"),
    ("bác sĩ nguyệt", "bác sĩ Ngũ Nguyệt"),
    ("bác sĩ Nguyệt", "bác sĩ Ngũ Nguyệt"),
    ("Sếp Nguyệt", "Sếp Ngũ Nguyệt"),
    ("Tháng Năm Tháng Năm", "Ngũ Nguyệt"),
    ("tháng năm tháng năm", "Ngũ Nguyệt"),
    ("Ngũ Nguyệt Ngũ Nguyệt", "Ngũ Nguyệt"),
    ("ngũ nguyệt ngũ nguyệt", "Ngũ Nguyệt"),
    ("Sếp nguyệt", "Sếp Ngũ Nguyệt"),
    ("Cậu May", "Cậu Ngũ Nguyệt"),
    ("đại ca May", "đại ca Ngũ Nguyệt"),
    ("Đại ca May", "Đại ca Ngũ Nguyệt"),

    # 12. NPC Will Valetti (维尔·瓦莱蒂)
    ("Will baltety", "Will Valetti"),
    ("Will Valletti", "Will Valetti"),
    ("Vile Valetti", "Will Valetti"),
    ("Viết-va Va-lê-ti", "Will Valetti"),
    ("Viết-va Va-lê-ti", "Will Valetti"),

    # 13. 4 giai thừa: $4! = 24$
    ("$4! = 24$", "4! = 24 (4 giai thừa)"),
    ("$4!$", "4!"),

    # 14. Năng lực Thám Tử (『侦探』的能力)
    ("năng lực『Thám Tố』", "năng lực『Thám Tử』"),
    ("năng lực 『Thám Tố』", "năng lực 『Thám Tử』"),

    # 15. Thám tử Phúc Nhĩ Ba Lạc (福尔波洛)
    ("Đại thám tử Phuộc-bô-lô", "Đại thám tử Phúc Nhĩ Ba Lạc"),
    ("Phuộc-bô-lô", "Phúc Nhĩ Ba Lạc"),
    ("Phợt Bọ Lợt", "Phúc Nhĩ Ba Lạc"),
    ("Phần-bơ-lô", "Phúc Nhĩ Ba Lạc"),
    ("Phú-nhĩ Ba-lạc", "Phúc Nhĩ Ba Lạc"),
    ("Phục Nhĩ Ba Lạc", "Phúc Nhĩ Ba Lạc"),
    ("Cực nhỉ ba lạc", "Phúc Nhĩ Ba Lạc"),
    ("Pho tô rô", "Phúc Nhĩ Ba Lạc"),

    # Sửa địa danh phó bản 3: núi Chí Đông (至冬山)
    ("núi Chữ Đông", "núi Chí Đông"),

    # Chuẩn hóa các lỗi phát hiện qua rà soát chương 166-175 và quét toàn bộ 2.008 chương:
    ("Tri Giác", "Tri Canh"),
    ('"Chim Sâu"', "Tri Canh"),
    ('“Chim Sâu”', "Tri Canh"),
    ("Chim Sâu", "Tri Canh"),
    ("Tri Dực", "Tri Canh"),
    ("tiểu Tri Thức", "tiểu Tri Canh"),
    ("Tiểu Tri Thức", "Tiểu Tri Canh"),
    ("Tri Thức", "Tri Canh"),
    ("Tri Kỷ", "Tri Canh"),
    ("Chị Cá", "Chị Ngư"),
    ("chị Cá", "chị Ngư"),
    ("lời nói nghiến răng nghiến lợi của Phó Lạc", "lời nói nghiến răng nghiến lợi của A Ngư"),
    ("sự chất vấn của Phó Lạc", "sự chất vấn của A Ngư"),
    ("Lý Hỏa", "Lý Hoa"),
    ("Bạch Tuộc Cân", "Ka Bạch Tuộc"),
    ("Thẻ bài Bạch Tuộc", "Ka Bạch Tuộc"),
    ("thẻ bài Bạch Tuộc", "Ka Bạch Tuộc"),
    ("Thẻ bài bạch tuộc", "Ka Bạch Tuộc"),
    ("thẻ bài bạch tuộc", "Ka Bạch Tuộc"),
    ("Thẻ bạch tuộc", "Ka Bạch Tuộc"),
    ("Mô-xin Na-gáp", "Mosin-Nagant"),
    ("Mô-sin-na-gân", "Mosin-Nagant"),
    ("Đại Củ Cải", "Đại gia Củ Cải"),
    ("Đại Gia Củ Cải", "Đại gia Củ Cải"),
    ("đại gia củ cải", "Đại gia Củ Cải"),
    ("Chương 170: Quyết tâm của củ cải", "Chương 170: Quyết tâm của Củ Cải"),
    ("ở ghế của củ cải", "ở ghế của Củ Cải"),
    ("đối với củ cải", "đối với Củ Cải"),
    ("trước đó của củ cải", "trước đó của Củ Cải"),
    ("Sau khi củ cải nói xong", "Sau khi Củ Cải nói xong"),
    ("phía sau củ cải", "phía sau Củ Cải"),
    ("thẻ dây sắt của củ cải", "thẻ dây sắt của Củ Cải"),
    ("củ cải kém hơn", "Củ Cải kém hơn"),
    ("Thần Hoan Hạc", "Thần Cuồng Hoan"),
    ("Kabedon! Kẻ này đã sử dụng", "“Kẻ này đã sử dụng"),
    ("cái ‘buff’ vừa mới có được", "cái ‘bùa lợi’ vừa mới có được"),
    ("cái 'buff' vừa mới có được", "cái 'bùa lợi' vừa mới có được"),
    ("Hiệu ứng buff mà【Bánh Cupcake】", "Hiệu ứng bùa lợi mà【Bánh Cupcake】"),
    ("ả của ả của ả!", "ả!"),

    # Chuẩn hóa toàn diện 28 biến thể của Tri Canh (知更):
    ("Tri Kịch", "Tri Canh"),
    ("Tri Cực", "Tri Canh"),
    ("Tri Thân", "Tri Canh"),
    ("Tri Tôn", "Tri Canh"),
    ("Tri Thư", "Tri Canh"),
    ("Tri Cǎn", "Tri Canh"),
    ("Tri Cừ", "Tri Canh"),
    ("Robin", "Tri Canh"),
    ("Tri Tước", "Tri Canh"),
    ("Tri Chi", "Tri Canh"),
    ("Tri Mộc", "Tri Canh"),
    ("Tri Tri, Thấp Thấp", "Tri Canh, Thấp Thấp"),
    ("Tri Tri", "Tri Canh"),
    ("Tri Canhền", "Tri Canh"),
    ("Tri Giao", "Tri Canh"),
    ("Chim Hoàng Yến", "Tri Canh"),
    ("Chim Cổ Đỏ", "Tri Canh"),
    ("Chim Chích Chòe", "Tri Canh"),
    ("Chim Chích Choè", "Tri Canh"),
    ("Tri Giới", "Tri Canh"),
    ("Tri Vi", "Tri Canh"),
    ("Tri Cúc", "Tri Canh"),
    ("Tri Sĩ", "Tri Canh"),
    ("Tri Giểu", "Tri Canh"),
    ("Tri Gương", "Tri Canh"),
    ("Tri Cánh", "Tri Canh"),
    ("nhỏ hơn Chim Chích một tuổi", "nhỏ hơn Tri Canh một tuổi"),
    ("'Chim Sơn Ca' thuộc 'Người Gác Đêm'", "'Tri Canh' thuộc 'Người Gác Đêm'"),
    ("\"Chim Sơn Ca\" thuộc \"Người Gác Đêm\"", "\"Tri Canh\" thuộc \"Người Gác Đêm\""),
    ("cùng Chim Sơn Ca tham gia", "cùng Tri Canh tham gia"),
    ("cứu cả ‘Sơn Ca’", "cứu cả ‘Tri Canh’"),
    ("cứu cả 'Sơn Ca'", "cứu cả 'Tri Canh'"),
    ("cứu cả \"Sơn Ca\"", "cứu cả \"Tri Canh\""),
    ("cùng với Sơn Ca", "cùng với Tri Canh"),
    ("【Chim Sơn Ca:", "【Sơn Tước:"),
    ("Chim Sơn Ca:", "Sơn Tước:"),
    ("báo cáo do Sơn Ca và Đằng Xà", "báo cáo do Sơn Tước và Đằng Xà"),
    ("thầy Đằng Xà và Sơn Ca", "thầy Đằng Xà và Sơn Tước"),
    ("『Chim sơn ca』hay『Cuồng Đao』", "『Sơn Tước』hay『Cuồng Đao』"),
    ("『Tri Canh』 (Chim Họa Mi)", "『Tri Canh』"),
    ("«Họa Mi» của «Kẻ Thức Đêm»", "«Tri Canh» của «Kẻ Thức Đêm»"),
    ("‘Chim Bồ Cát’, ‘Họa Mi’", "‘Chim Bồ Cát’, ‘Tri Canh’"),
    ("‘Chim Bồ Cát’ và ‘Họa Mi’", "‘Chim Bồ Cát’ và ‘Tri Canh’"),
    ("cậu và 『Họa Mi』", "cậu và 『Tri Canh』"),
    ("của 『Họa Mi』", "của 『Tri Canh』"),
    ('『Chim Bồ Cát』 và 『Họa Mi』', '『Chim Bồ Cát』 và 『Tri Canh』'),
    ('«Fluoxetine» và «Họa Mi»', '«Fluoxetine» và «Tri Canh»'),
    ('『Họa Mi』 và 『Quyết Minh Tử』', '『Hà Hoa』 và 『Quyết Minh Tử』'),
    # Chuẩn hóa danh xưng trò chơi sang Tử Vong Du Hí (死亡游戏):
    ("Chương 1: Tỏ tình, cái chết và trò chơi kỳ quái", "Chương 1: Tỏ tình, cái chết và trò chơi tử vong"),
    ("tỏ tình, cái chết và trò chơi kỳ quái", "tỏ tình, cái chết và trò chơi tử vong"),
    ("Trò Chơi Tử Vong", "Tử Vong Du Hí"),
    ("Trò chơi tử vong", "Tử Vong Du Hí"),
    ("trò chơi tử vong", "Tử Vong Du Hí"),
    ("Tử vong du hí", "Tử Vong Du Hí"),
    ("tử vong du hí", "Tử Vong Du Hí"),
]

# 2. CHUẨN HÓA NÂNG CAO (Regex ngữ cảnh)
CONTEXT_RULES = [
    # Chuẩn hóa Tri Túc chỉ Tri Canh (bảo toàn Thìa Muỗng Tri Túc / Tri Túc Thường Lạc)
    (re.compile(r'(?<![Tt]hìa\s)(?<![Mm]uỗng\s)\bTri Túc\b(?!\s+[Tt]hường\s+[Ll]ạc)'), 'Tri Canh'),
    # Cá Nhỏ -> A Ngư (bảo toàn Người Cá Nhỏ và Máy Phóng Cá Nhỏ Oán Hận)
    (re.compile(r'(?<![Nn]gười\s)(?<![Pp]hóng\s)\bCá Nhỏ\b'), 'A Ngư'),
    # Liên Minh Tự Do (sửa các chỗ bị rụng chữ Liên)
    (re.compile(r'(?<!Liên\s)\bMinh Tự Do\b'), 'Liên Minh Tự Do'),

    # Tứ Nguyệt (thay cho Tháng Tư khi nói về người)
    (re.compile(r'(\b[Tt]háng [Tt]ư tiểu thư\b)'), 'Tứ Nguyệt tiểu thư'),
    (re.compile(r'(\bcô gái Tháng Tư\b)'), 'cô gái Tứ Nguyệt'),
    (re.compile(r'([\"“\'])Tháng Tư([\"”\'])'), r'\1Tứ Nguyệt\2'),
    (re.compile(r'(nhìn sang|hướng về|với|cùng|cho|gọi|nghe|thấy)\s+Tháng Tư\b'), r'\1 Tứ Nguyệt'),
    (re.compile(r'\bTháng Tư\s+(nhặt chìa khóa|bước vào|nói|cất tiếng|lắc đầu|gật đầu|mỉm cười|cười|quay đầu)\b'), r'Tứ Nguyệt \1'),
    
    # Nghề Bác Sĩ của Tứ Nguyệt (thay cho Phù Thủy)
    (re.compile(r'nghề nghiệp là [\'\"“]?Phù Thủy[\'\"”]?'), "nghề nghiệp là 'Bác Sĩ'"),
    (re.compile(r'tiểu thư [\'\"“]?Phù Thủy[\'\"”]?'), "tiểu thư 'Bác Sĩ'"),
    (re.compile(r'vị [\'\"“]?Phù Thủy[\'\"”]? này'), "vị 'Bác Sĩ' này"),
    (re.compile(r'thức tỉnh nghề nghiệp [\'\"“]?Phù Thủy[\'\"”]?'), "thức tỉnh nghề nghiệp 'Bác Sĩ'"),

    # Thay bản sao thành phó bản
    (re.compile(r'Chương (\d+):\s*Bản sao\b', re.IGNORECASE), r'Chương \1: Phó bản'),
    (re.compile(r'\b([Tt]hông quan|[Vv]ượt qua|[Hh]oàn thành|[Tt]iến vào|[Rr]ời khỏi|[Kk]ết thúc|[Bb]ước vào|tham gia|vào|trong|ngoài)\s+bản sao\b'), r'\1 phó bản'),
    (re.compile(r'\b([Cc]ác|[Mm]ỗi|[Mm]ột|[Vv]ài|[Mm]ọi|[Nn]hững)\s+bản sao\b'), r'\1 phó bản'),
    (re.compile(r'\bbản sao\s+(mới|sinh tồn|này|kia|đó|trước|sau|tiếp theo|đầu tiên)\b', re.IGNORECASE), r'phó bản \1'),
    (re.compile(r'\b(mười sáu|thứ nhất|thứ hai|thứ ba|thứ tư|thứ năm|thứ sáu)\s+bản sao\b', re.IGNORECASE), r'\1 phó bản'),

    # Chuẩn hóa tên Ngũ Nguyệt khi AI dịch là Tháng Năm trong ngữ cảnh ID / xưng hô
    (re.compile(r'ID(?:\s+diễn đàn)?\s+của tôi là\s*[『\'"]Tháng Năm[』\'"]'), 'ID diễn đàn của tôi là 『Ngũ Nguyệt』'),
    (re.compile(r'[『\'"]Bác sĩ[』\'"],?\s*Tháng Năm\b'), '『Bác sĩ』 Ngũ Nguyệt'),
    (re.compile(r'\b(người anh em tốt|người anh em|đại ca|anh|cậu|chào|gặp|là)\s+Tháng Năm\b'), r'\1 Ngũ Nguyệt'),
    (re.compile(r'\bTháng Năm\s+(này rốt thần thánh phương nào|mà cậu ta đang tìm|mà anh ta đang tìm)\b'), r'Ngũ Nguyệt \1'),
    (re.compile(r'tìm kiếm\s*[“"\'‘]Tháng Năm[”"\'’]'), 'tìm kiếm "Ngũ Nguyệt"'),
    (re.compile(r'liên hệ ngầm.*?với\s*[“"\'‘]Tháng Năm[”"\'’]'), 'liên hệ ngầm không thể tách rời với “Ngũ Nguyệt”'),

    # Sửa Đại Hùng / Đại Hưng / Đại Hộ chỉ nhân vật Đại Hanh
    (re.compile(r'\b(vị|nhà hàng của|quán ăn của|tin nhắn của|gửi tin nhắn cho|liên lạc với|hỏi|gặp)\s+Đại Hùng\b'), r'\1 Đại Hanh'),
    (re.compile(r'[『\'"]Đại Hùng[』\'"]'), '『Đại Hanh』'),
    (re.compile(r'\bvị đại hùng đó\b'), 'vị Đại Hanh đó'),
    (re.compile(r'\bđại hùng ngay bây giờ\b'), 'Đại Hanh ngay bây giờ'),
    (re.compile(r'\b(nhà hàng của|văn phòng của|gặp|tin nhắn của)\s+Đại Hưng\b'), r'\1 Đại Hanh'),
    (re.compile(r'\bĐại Hưng\s+(điềm tĩnh|nói|cười|bước|lắc đầu|gật đầu)\b'), r'Đại Hanh \1'),
    (re.compile(r'\b(tin nhắn của|Lâm Ngự nhìn)\s+[“"\'‘]?Đại Hộ[”"\'’]?\b'), r'\1 Đại Hanh'),
    (re.compile(r'\bĐại Hộ\s+(đã trả lời|rất nhanh đã phản hồi|quay người|đóng cửa)\b'), r'Đại Hanh \1'),
]

# 3. REGEX XÓA WATERMARK RÁC WEB
WATERMARK_PATTERNS = [
    re.compile(r'^\s*Chương này vẫn chưa hết,.*?đặc sắc phía sau!?\s*$', re.IGNORECASE),
    re.compile(r'^\s*Chủ nhân(?: nhỏ)?,.*?tiếp tục đọc.*?phía sau.*?!\s*$', re.IGNORECASE),
    re.compile(r'^\s*Tiểu chủ,.*?tiếp tục đọc.*?phía sau.*?!\s*$', re.IGNORECASE),
    re.compile(r'^\s*.*?(?:click|nhấp|bấm)\s+(?:vào\s+|sang\s+)?trang\s+(?:sau|tiếp theo)\s+để\s+(?:tiếp tục\s+)?đọc.*?đặc sắc.*?!?\s*$', re.IGNORECASE),
    re.compile(r'^\s*(?:Chương truyện|Tiểu thuyết|Đoạn văn|Đoạn tiểu văn|Quyển sách nhỏ)(?: này)?\s+vẫn chưa (?:hết|dừng lại|kết thúc|viết xong).*?!?\s*$', re.IGNORECASE),
    re.compile(r'^\s*Vẫn chưa hết chương này,.*?đặc sắc phía sau!?\s*$', re.IGNORECASE)
]

# 4. REGEX TẨY RÒ RỈ LỜI AI (Disclaimer / Note / Prompt leak)
AI_LEAK_PATTERNS = [
    re.compile(r'^\s*\*\s*\(Lưu ý:.*?dưới đây là bản dịch.*?\)\s*\*?\s*$', re.IGNORECASE),
    re.compile(r'^\s*\(Lưu ý:.*?nguyên tác\)\s*$', re.IGNORECASE),
    re.compile(r'^\s*(?:Dưới đây là bản dịch|Bản dịch tiếng Việt|Tôi là mô hình AI).*?:?\s*$', re.IGNORECASE)
]

def clean_content(content):
    lines = content.splitlines()
    cleaned_lines = []
    
    for line in lines:
        if any(pat.search(line) for pat in WATERMARK_PATTERNS):
            continue
        if any(pat.search(line) for pat in AI_LEAK_PATTERNS):
            continue
        cleaned_lines.append(line)
        
    text = '\n'.join(cleaned_lines)
    
    for old_w, new_w in REPLACEMENT_RULES:
        if old_w in text:
            text = text.replace(old_w, new_w)
            
    for pat, rep in CONTEXT_RULES:
        text = pat.sub(rep, text)
        
    # Bảo toàn chương 1 giữ 'trò chơi tử vong' theo yêu cầu
    if "Chương 1:" in text:
        text = text.replace("Chương 1: Tỏ tình, cái chết và Tử Vong Du Hí", "Chương 1: Tỏ tình, cái chết và trò chơi tử vong")
        parts = re.split(r'(Chương 2:)', text, maxsplit=1)
        ch1 = parts[0]
        ch1 = ch1.replace("Tử Vong Du Hí", "Trò Chơi Tử Vong")
        text = ch1 + (parts[1] + parts[2] if len(parts) == 3 else "")

    return text

def run_all():
    print("=== BẮT ĐẦU QUÉT & LỌC SẠCH TRÒN 2.008 CHƯƠNG ===")
    chapter_files = sorted(glob.glob(os.path.join(TRANS_DIR, "ch_*.txt")))
    modified_count = 0
    
    for cf in chapter_files:
        with open(cf, "r", encoding="utf-8") as f:
            orig = f.read()
        cleaned = clean_content(orig)
        if cleaned != orig:
            with open(cf, "w", encoding="utf-8") as f:
                f.write(cleaned)
            modified_count += 1
            
    print(f"[OK] Đã quét {len(chapter_files)} chương lẻ -> Đã cập nhật {modified_count} chương.")
    
    print("\n=== ĐỒNG BỘ HÓA TỆP GỘP THÀNH PHẨM LỚN ===")
    for lf in LARGE_FILES:
        if os.path.exists(lf):
            with open(lf, "r", encoding="utf-8") as f:
                orig = f.read()
            cleaned = clean_content(orig)
            with open(lf, "w", encoding="utf-8") as f:
                f.write(cleaned)
            print(f"[OK] Đã làm sạch: {lf}")

if __name__ == "__main__":
    run_all()
