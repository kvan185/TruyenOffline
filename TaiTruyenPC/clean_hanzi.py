import re

# Bảng bổ sung chuyển đổi Hán tự sót sang âm Hán Việt chuẩn
COMMON_FALLBACK = {
    "萱": "Huyên",
    "道": "",
    "的": "",
    "了": "",
    "是": "",
    "在": "",
    "不": "",
    "有": ""
}

def clean_translated_text(text):
    if not text:
        return ""
    # Chuyển đổi một số ký tự Hán phổ biến
    for k, v in COMMON_FALLBACK.items():
        text = text.replace(k, v)
    # Loại bỏ các chữ Hán còn sót lẻ tẻ trong câu văn tiếng Việt
    cleaned = re.sub(r'[\u4e00-\u9fff]+', '', text)
    # Lọc rác crawler web truyện lậu (chuyển trang/nhấp trang sau)
    cleaned = re.sub(r'^.*(?:chương này vẫn còn|chương này còn chưa hết|chương này vẫn chưa hết|chương này chưa xong|tiểu thuyết này vẫn chưa kết thúc|bản tiểu chương vẫn chưa kết thúc|đoạn văn ngắn này vẫn chưa hết|bấm vào trang sau|bấm trang sau|bấm sang trang sau|nhấp vào trang tiếp theo|nhấn vào trang sau|click trang tiếp theo|phía sau càng đặc sắc hơn).*$\n?', '', cleaned, flags=re.IGNORECASE | re.MULTILINE)
    # Dọn dẹp khoảng trắng thừa do loại bỏ chữ Hán
    cleaned = re.sub(r'[ ]{2,}', ' ', cleaned)
    return cleaned

