import re
import os
import shutil

INPUT_FILE = "/home/kvan185/TruyenOffline/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt"
BACKUP_FILE = "/home/kvan185/TruyenOffline/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt.orig_2008"
OUTPUT_FILE = "/home/kvan185/TruyenOffline/Khai_Cuc_Ke_Lua_Dao_Full_2008_Chuong.txt.merged"

if not os.path.exists(BACKUP_FILE):
    print("Creating backup of original file...")
    shutil.copy2(INPUT_FILE, BACKUP_FILE)
else:
    print("Backup already exists.")

with open(BACKUP_FILE, "r", encoding="utf-8") as f:
    lines = f.readlines()

ch_pattern = re.compile(r"^Chương\s+(\d+)\s*[:：]?\s*(.*)$")

# Find all chapter lines
chapters = []
for idx, line in enumerate(lines):
    m = ch_pattern.match(line.strip())
    if m:
        num = int(m.group(1))
        title = m.group(2).strip()
        chapters.append({
            "line_idx": idx,
            "num": num,
            "raw_title": title,
            "raw_line": line
        })

print(f"Total chapters identified: {len(chapters)}")

def shorten_title(title, max_words=10):
    t = re.sub(r"^[!?,.:;—\s]+", "", title).strip()
    words = t.split()
    if len(words) <= max_words:
        return t
    short = " ".join(words[:max_words])
    return short.rstrip(",;:—!?") + "..."

# Group into chunks of 20
CHUNK_SIZE = 20
chunks = []
for i in range(0, len(chapters), CHUNK_SIZE):
    chunks.append(chapters[i:i+CHUNK_SIZE])

print(f"Total merged chunks: {len(chunks)}")

# Map line_idx to actions:
# If chunk first chapter -> replace line with new merged title
# If chunk other chapters -> delete line (set to None)
line_actions = {}
chunk_info_list = []

for chunk_idx, group in enumerate(chunks, 1):
    first_ch = group[0]
    last_ch = group[-1]
    start_num = first_ch["num"]
    end_num = last_ch["num"]
    short_title = shorten_title(first_ch["raw_title"], 10)
    new_header = f"Chương {chunk_idx} ({start_num}-{end_num}): {short_title}\n"
    
    line_actions[first_ch["line_idx"]] = new_header
    chunk_info_list.append((chunk_idx, start_num, end_num, new_header.strip()))
    
    for other_ch in group[1:]:
        line_actions[other_ch["line_idx"]] = None # delete

# Build new text
new_lines = []
for idx, line in enumerate(lines):
    if idx in line_actions:
        action = line_actions[idx]
        if action is not None:
            new_lines.append(action)
        # if action is None, we skip (delete) the chapter title line
    else:
        new_lines.append(line)

# Clean up multiple consecutive empty lines (> 2 newlines)
cleaned_lines = []
blank_count = 0
for line in new_lines:
    if line.strip() == "":
        blank_count += 1
        if blank_count <= 1:
            cleaned_lines.append("\n")
    else:
        blank_count = 0
        cleaned_lines.append(line)

with open(OUTPUT_FILE, "w", encoding="utf-8") as f:
    f.writelines(cleaned_lines)

print(f"Original lines: {len(lines)} -> Merged lines: {len(cleaned_lines)}")
print(f"Output written to: {OUTPUT_FILE}")

# Quick verify
with open(OUTPUT_FILE, "r", encoding="utf-8") as f:
    out_text = f.read()

out_matches = list(re.finditer(r"^Chương\s+(\d+)\s*[:：]?\s*(.*)$", out_text, re.MULTILINE))
print(f"Chapters found in merged output: {len(out_matches)}")
