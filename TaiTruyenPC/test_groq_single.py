import subprocess, json

with open("/home/kvan185/KhanhVan/TruyenOffline/TaiTruyenPC/groq_keys.txt") as f:
    k = f.readline().strip()

text_sample = "Đại Huyền quốc, Huyền Kinh, Thái sư phủ. Lý Phàm bưng chén rượu, nhìn cả sảnh đường văn võ bá quan đến chúc thọ..."

cmd = [
    'curl', '-s',
    'https://api.groq.com/openai/v1/chat/completions',
    '-H', f'Authorization: Bearer {k}',
    '-H', 'Content-Type: application/json',
    '-d', json.dumps({
        'model': 'qwen/qwen3.8-27b',
        'messages': [{'role': 'user', 'content': f'Chuốt lại đoạn văn sau mượt mà:\n{text_sample}'}],
        'max_tokens': 1000
    })
]
res = subprocess.run(cmd, capture_output=True, text=True)
print("RAW RESPONSE:", res.stdout)
