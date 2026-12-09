import fs from 'fs';
import path from 'path';

const BASE_DIR = '/home/kvan185/KhanhVan/TruyenOffline/TruyenDaTai';
const RAW_DIR = path.join(BASE_DIR, 'raw');

function normalizeSlug(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const STATIC_FOLDER_MAP: Record<string, { raw?: string; trans?: string }> = {
  'trach-thien-ky': {
    raw: 'Trach_Thien_Ky/raw_chapters',
    trans: 'Trach_Thien_Ky/translated'
  },
  'ta-tao-dung-cuu-the-to-chuc': {
    raw: 'Ta_Tao_Dung_Cuu_The_To_Chuc/raw_chapters',
    trans: 'Ta_Tao_Dung_Cuu_The_To_Chuc/translated'
  },
  'khai-cuc-ke-lua-dao': {
    raw: 'Khai_Cuc_Ke_Lua_Dao/raw',
    trans: 'Khai_Cuc_Ke_Lua_Dao/translated'
  }
};

let charDict: Record<string, string> | null = null;
function getCharDict(): Record<string, string> {
  if (!charDict) {
    try {
      const p = path.join(BASE_DIR, 'full_char_dict.json');
      if (fs.existsSync(p)) {
        charDict = JSON.parse(fs.readFileSync(p, 'utf8'));
      } else {
        charDict = {};
      }
    } catch {
      charDict = {};
    }
  }
  return charDict!;
}

export function intToChinese(n: number): string {
  const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  if (n <= 10) return digits[n] || (n === 10 ? '十' : String(n));
  if (n < 20) return '十' + (n % 10 === 0 ? '' : digits[n % 10]);
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    return digits[tens] + '十' + (ones === 0 ? '' : digits[ones]);
  }
  if (n < 1000) {
    const hundreds = Math.floor(n / 100);
    const rem = n % 100;
    if (rem === 0) return digits[hundreds] + '百';
    if (rem < 10) return digits[hundreds] + '百零' + digits[rem];
    return digits[hundreds] + '百' + intToChinese(rem);
  }
  if (n < 10000) {
    const thousands = Math.floor(n / 1000);
    const rem = n % 1000;
    if (rem === 0) return digits[thousands] + '千';
    return digits[thousands] + '千' + (rem < 100 ? '零' : '') + intToChinese(rem);
  }
  return String(n);
}

const COMMON_PHRASES: [RegExp, string][] = [
  [/陈长生/g, 'Trần Trường Sinh'],
  [/唐三十六/g, 'Đường Tam Thập Lục'],
  [/天道院/g, 'Thiên Đạo Viện'],
  [/国教学院/g, 'Quốc Giáo Học Viện'],
  [/徐有容/g, 'Từ Hữu Dung'],
  [/落落/g, 'Lạc Lạc'],
  [/白帝城/g, 'Bạch Đế Thành'],
  [/青藤六院/g, 'Thanh Đằng Lục Viện'],
  [/摘星学院/g, 'Trích Tinh Học Viện'],
  [/西宁/g, 'Tây Ninh'],
  [/京都/g, 'Kinh Đô'],
  [/神将府/g, 'Thần Tướng phủ'],
  [/青云榜/g, 'Thanh Vân Bảng'],
  [/太宗皇帝/g, 'Thái Tông hoàng đế'],
  [/魔族/g, 'Ma tộc'],
  [/妖族/g, 'Yêu tộc'],
  [/人族/g, 'Nhân tộc'],
  [/道藏/g, 'Đạo Tạng'],
  [/师父/g, 'sư phụ'],
  [/师兄/g, 'sư huynh'],
  [/少年/g, 'thiếu niên'],
  [/少女/g, 'thiếu nữ'],
  [/修行/g, 'tu hành'],
  [/神识/g, 'thần thức'],
  [/真元/g, 'chân nguyên'],
  [/洗髓/g, 'tẩy tủy'],
  [/通幽/g, 'Thông U'],
  [/聚星/g, 'Tụ Tinh'],
  [/从神/g, 'Tòng Thần'],
  [/考试/g, 'khảo thí'],
  [/学生/g, 'học sinh'],
  [/先生/g, 'tiên sinh'],
  [/时间/g, 'thời gian'],
  [/地方/g, 'địa phương'],
  [/问题/g, 'vấn đề'],
  [/天才/g, 'thiên tài'],
  [/秦烈/g, 'Tần Liệt'],
  [/凌家镇/g, 'Lăng Gia Trấn'],
  [/王林/g, 'Vương Lâm'],
  [/牧尘/g, 'Mục Trần'],
  [/杨开/g, 'Dương Khai'],
  [/宁城/g, 'Ninh Thành'],
  [/纪宁/g, 'Kỷ Ninh'],
  [/云澈/g, 'Vân Triệt'],
  [/许青/g, 'Hứa Thanh'],
  [/王煊/g, 'Vương Huyên'],
  [/徐凤年/g, 'Từ Phượng Niên'],
  [/叶笑/g, 'Diệp Tiếu']
];

export function translateHanViet(text: string): string {
  const dict = getCharDict();
  let s = text;
  for (const [pattern, rep] of COMMON_PHRASES) {
    s = s.replace(pattern, ` ${rep} `);
  }
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (dict[c]) {
      const v = dict[c];
      out += (out && !out.endsWith(' ') && !out.endsWith('\n') && !out.endsWith('“') && !out.endsWith('”') ? ' ' : '') + v;
    } else {
      out += c;
    }
  }
  return out
    .replace(/[ \t]+/g, ' ')
    .replace(/ ([,\.?!;:])/g, '$1')
    .replace(/([“『【]) /g, '$1')
    .replace(/ ([”』】])/g, '$1')
    .replace(/\n\s+/g, '\n')
    .trim();
}

function formatVietTitle(no: number, cnTitle: string): string {
  const nameOnly = cnTitle.replace(/第\s*[0-9一二三四五六七八九十百千万]+\s*[章\s:：]*/g, '').trim();
  if (!nameOnly) {
    return `Chương ${no}`;
  }
  const translatedName = translateHanViet(nameOnly);
  const cap = translatedName
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return `Chương ${no}: ${cap}`;
}

export interface ExtractedChapter {
  no: number;
  title_vi: string;
  title_cn: string;
  content_vi: string;
  content_cn: string;
}

// Dynamic auto-discovery for any novel file or folder
function findNovelFile(slug: string): string | null {
  const clean = normalizeSlug(slug);
  if (!fs.existsSync(RAW_DIR)) return null;
  const files = fs.readdirSync(RAW_DIR).filter(f => f.endsWith('.txt'));
  
  // 1. Exact slug match
  for (const f of files) {
    const fSlug = normalizeSlug(f.replace(/\([^)]*\)/g, '').replace('.txt', ''));
    if (fSlug === clean) return path.join(RAW_DIR, f);
  }

  // 2. Partial match
  for (const f of files) {
    const fSlug = normalizeSlug(f.replace(/\([^)]*\)/g, '').replace('.txt', ''));
    if (fSlug.includes(clean) || clean.includes(fSlug)) return path.join(RAW_DIR, f);
  }

  return null;
}

export function extractChapter(slug: string, no: number): ExtractedChapter | null {
  const padded = String(no).padStart(4, '0');
  const clean = normalizeSlug(slug);

  // 1. Check folder-based chapters (static or auto-detected in TruyenDaTai/)
  const folderInfo = STATIC_FOLDER_MAP[clean];
  if (folderInfo && folderInfo.trans) {
    const transPath = path.join(BASE_DIR, folderInfo.trans, `ch_${padded}.txt`);
    if (fs.existsSync(transPath)) {
      const transText = fs.readFileSync(transPath, 'utf8').trim();
      const lines = transText.split('\n');
      const titleVi = lines[0].trim();
      const contentVi = lines.slice(1).join('\n').trim();

      let titleCn = `第${no}章`;
      let contentCn = '';
      if (folderInfo.raw) {
        const rawPath = path.join(BASE_DIR, folderInfo.raw, `ch_${padded}.txt`);
        if (fs.existsSync(rawPath)) {
          const rawLines = fs.readFileSync(rawPath, 'utf8').split('\n');
          titleCn = rawLines[0].trim();
          contentCn = rawLines.slice(1).join('\n').trim();
        }
      }
      return {
        no,
        title_vi: titleVi,
        title_cn: titleCn,
        content_vi: contentVi,
        content_cn: contentCn || contentVi
      };
    }
  }

  if (folderInfo && folderInfo.raw) {
    const rawPath = path.join(BASE_DIR, folderInfo.raw, `ch_${padded}.txt`);
    if (fs.existsSync(rawPath)) {
      const rawText = fs.readFileSync(rawPath, 'utf8');
      const lines = rawText.split('\n');
      const titleCn = lines[0].trim();
      const contentCn = lines.slice(1).join('\n').trim();
      const titleVi = formatVietTitle(no, titleCn);
      const contentVi = translateHanViet(contentCn);
      return {
        no,
        title_vi: titleVi,
        title_cn: titleCn,
        content_vi: contentVi,
        content_cn: contentCn
      };
    }
  }

  // 2. Auto-discovery from monolithic raw .txt file in TruyenDaTai/raw/
  const fpath = findNovelFile(slug);
  if (!fpath || !fs.existsSync(fpath)) return null;

  try {
    const fileContent = fs.readFileSync(fpath, 'utf8');
    const cnNo = intToChinese(no);
    const nextCnNo = intToChinese(no + 1);

    const patternCur = new RegExp(`(?:^|\\n|[^\\n]{0,30})(第\\s*(?:${no}|${cnNo})\\s*[章\\s][^\\n]*)`, 'm');
    const patternNext = new RegExp(`(?:^|\\n|[^\\n]{0,30})(第\\s*(?:${no + 1}|${nextCnNo})\\s*[章\\s][^\\n]*)`, 'm');

    const matchCur = fileContent.match(patternCur);
    if (!matchCur) return null;

    const startIdx = matchCur.index! + matchCur[0].indexOf(matchCur[1]);
    const afterCur = fileContent.slice(startIdx + matchCur[1].length);
    const matchNext = afterCur.match(patternNext);
    const endIdx = matchNext ? (startIdx + matchCur[1].length + matchNext.index!) : (startIdx + matchCur[1].length + 15000);

    const titleCn = matchCur[1].trim();
    const contentCn = fileContent.slice(startIdx + matchCur[1].length, endIdx).trim();
    const titleVi = formatVietTitle(no, titleCn);
    const contentVi = translateHanViet(contentCn);

    return {
      no,
      title_vi: titleVi,
      title_cn: titleCn,
      content_vi: contentVi,
      content_cn: contentCn
    };
  } catch (err) {
    console.error('Error reading chapter:', err);
    return null;
  }
}
