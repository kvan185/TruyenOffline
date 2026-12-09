import re
import os

INPUT_FILE = "/home/kvan185/TruyenOffline/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt.pure_vn"
OUTPUT_FILE = "/home/kvan185/TruyenOffline/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt"

with open(INPUT_FILE, "r", encoding="utf-8") as f:
    lines = f.readlines()

START_LINE = 50351 # Right where user is at Chapter 678

# Lexicon of Proper Names & Highly Intuitive Sino-Vietnamese Cognates
LEXICON = [
    # 1. Tên Nhân Vật & Thế Lực
    (r"\bLâm Ngự\b", "林御"),
    (r"\bLê Niệm\b", "黎念"),
    (r"\bPhi Đao\b", "飞刀"),
    (r"\bTrần Nguyên Diệp\b", "陈元烨"),
    (r"\bHuyền Vân Tử\b", "玄云子"),
    (r"\bChu Thiên Ti\b", "朱天丝"),
    (r"\bTạ Sùng\b", "谢崇"),
    (r"\bTam Dương\b", "三阳"),
    (r"\bChu Minh\b", "朱明"),
    (r"\bLa Sát\b", "罗刹"),
    (r"\bCao Sơn\b", "高山"),
    (r"\bHải Âu\b", "海鸥"),
    (r"\bCú Tuyết\b", "雪鸮"),
    (r"\bTuy Cú\b", "雪鸮"),
    (r"\bTrần Trác\b", "陈卓"),
    (r"\bDiêu Chính Nghiệp\b", "姚正业"),
    (r"\bBạch Sa\b", "白沙"),
    (r"\bBất Dạ Thiên\b", "不夜天"),
    (r"\bHỏa Hạnh\b", "火杏"),
    (r"\bHỏa Lạc\b", "火落"),
    (r"\bVĩnh Liên\b", "永莲"),
    (r"\bKhương Lâm\b", "姜林"),
    (r"\bHạ Nguyệt\b", "夏月"),
    
    # 2. Địa Danh & Môn Phái
    (r"(?i)\bnúi Song Cưa\b", "双锯山"),
    (r"\bLiễu Trấn\b", "柳镇"),
    (r"\bLưu Trấn\b", "刘镇"),
    (r"\bGiới Ngục Sơn\b", "界狱山"),
    (r"\bThái Thanh Môn\b", "太清门"),
    (r"\bThái Thanh Tổ Sư\b", "太清祖师"),
    (r"\bTrần Gia Bảo\b", "陈家堡"),
    (r"\bKim Phúc Tiêu Hành\b", "金福镖行"),
    (r"\bGiang Thành\b", "江城"),
    (r"\bThiên Nhãn Thiên Ti Ma Quân\b", "天眼天丝魔君"),

    # 3. Phản Xạ Giao Tiếp Cửa Miệng
    (r"(?i)\bxin lỗi\b", "对不起"),
    (r"(?i)\bkhông sao\b", "没关系"),
    (r"(?i)\bcảm ơn\b", "谢谢"),
    (r"(?i)\bhuynh đệ\b", "兄弟"),
    (r"(?i)\bđại ca\b", "大哥"),
    (r"(?i)\bsư phụ\b", "师父"),
    (r"(?i)\bbằng hữu\b", "朋友"),
    (r"(?i)\btiền bối\b", "前辈"),
    (r"(?i)\bchủ nhân\b", "主人"),
    (r"(?i)\bđồng bạn\b", "同伴"),

    # 4. Từ Vựng Hán - Việt Đồng Âm (Dễ hiểu 100%)
    (r"(?i)\bthời gian\b", "时间"),
    (r"(?i)\bkhông gian\b", "空间"),
    (r"(?i)\bnguy hiểm\b", "危险"),
    (r"(?i)\ban toàn\b", "安全"),
    (r"(?i)\bcơ hội\b", "机会"),
    (r"(?i)\bvấn đề\b", "问题"),
    (r"(?i)\bchân tướng\b", "真相"),
    (r"(?i)\bbí mật\b", "秘密"),
    (r"(?i)\blý do\b", "理由"),
    (r"(?i)\bquan hệ\b", "关系"),
    (r"(?i)\bthái độ\b", "态度"),
    (r"(?i)\bquyết định\b", "决定"),
    (r"(?i)\bchuẩn bị\b", "准备"),
    (r"(?i)\bchú ý\b", "注意"),
    (r"(?i)\bđồng ý\b", "同意"),
    (r"(?i)\bhợp tác\b", "合作"),
    (r"(?i)\blợi ích\b", "利益"),
    (r"(?i)\bđương nhiên\b", "当然"),
    (r"(?i)\bkhả năng\b", "可能"),
    (r"(?i)\bđơn giản\b", "简单"),
    (r"(?i)\btrực tiếp\b", "直接"),
    (r"(?i)\bthực lực\b", "实力"),
    (r"(?i)\bkết quả\b", "结果"),
    (r"(?i)\bcảm giác\b", "感觉"),
    (r"(?i)\bphát hiện\b", "发现"),
    (r"(?i)\bxuất hiện\b", "出现"),
    (r"(?i)\bhành động\b", "行动"),
    (r"(?i)\bkế hoạch\b", "计划"),
    (r"(?i)\btrạng thái\b", "状态"),
    (r"(?i)\bảnh hưởng\b", "影响"),
    (r"(?i)\bbiến hóa\b", "变化"),
    (r"(?i)\bkhống chế\b", "控制"),
    (r"(?i)\blợi dụng\b", "利用"),
    (r"(?i)\btồn tại\b", "存在"),
    (r"(?i)\btình huống\b", "情况"),
    (r"(?i)\bmục tiêu\b", "目标"),
    (r"(?i)\bquy tắc\b", "规则"),
    (r"(?i)\bthần linh\b", "神灵"),
    (r"(?i)\bác ma\b", "恶魔"),
    (r"(?i)\bkhôi lỗi\b", "傀儡"),
    (r"(?i)\btrận pháp\b", "阵法"),
    (r"(?i)\bphù lục\b", "符箓"),
    (r"(?i)\bthần thông\b", "神通"),
    (r"(?i)\byêu ma\b", "妖魔"),
    (r"(?i)\bcao thủ\b", "高手"),
    (r"(?i)\bphàm nhân\b", "凡人"),
    (r"(?i)\bcự ly\b", "距离"),
    (r"(?i)\btốc độ\b", "速度"),
    (r"(?i)\bphản ứng\b", "反应"),
    (r"(?i)\blựa chọn\b", "选择"),
    (r"(?i)\bchứng minh\b", "证明"),
    (r"(?i)\bgiải thích\b", "解释"),
    (r"(?i)\bxác nhận\b", "确认"),
    (r"(?i)\bkiên trì\b", "坚持"),
    (r"(?i)\bhoài nghi\b", "怀疑"),
    (r"(?i)\btin tưởng\b", "相信"),
    (r"(?i)\byên tâm\b", "放心"),
    (r"(?i)\blo lắng\b", "担心"),
    (r"(?i)\bcăng thẳng\b", "紧张"),
    (r"(?i)\bbình tĩnh\b", "冷静"),
    (r"(?i)\bhưng phấn\b", "兴奋"),
    (r"(?i)\bphẫn nộ\b", "愤怒"),
    (r"(?i)\bđáng tiếc\b", "遗憾"),
    (r"(?i)\btuyệt vọng\b", "绝望"),
    (r"(?i)\bhy vọng\b", "希望"),
    (r"(?i)\bnhân quả\b", "因果"),
    (r"(?i)\blinh khí\b", "灵气"),
    (r"(?i)\bpháp bảo\b", "法宝"),
    (r"(?i)\bvũ khí\b", "武器"),
    (r"(?i)\bcông kích\b", "攻击"),
    (r"(?i)\bphòng ngự\b", "防御"),
    (r"(?i)\bchiến thắng\b", "胜利"),
    (r"(?i)\bthất bại\b", "失败"),
    (r"(?i)\bhy sinh\b", "牺牲"),
    (r"(?i)\btrọng thương\b", "重伤"),
    (r"(?i)\btử vong\b", "死亡"),
    (r"(?i)\bhồi sinh\b", "复活"),
]

print(f"Loaded {len(LEXICON)} rules into Smart Immersion Pipeline.")
print("Processing novel from Chapter 678 (line 50351) to end...")

new_lines = lines[:START_LINE]
stats = {}
total_changes = 0

for line in lines[START_LINE:]:
    mod = line
    for pat, rep in LEXICON:
        mod, count = re.subn(pat, rep, mod)
        if count > 0:
            stats[rep] = stats.get(rep, 0) + count
            total_changes += count
    new_lines.append(mod)

with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
    f.writelines(new_lines)

print(f"Pipeline executed successfully! Total replacements: {total_changes}")
print("Top 20 most frequent Chinese words generated in story:")
for rep, cnt in sorted(stats.items(), key=lambda x: -x[1])[:20]:
    print(f"  {rep}: {cnt} times")
