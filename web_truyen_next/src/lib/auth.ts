'use client';

export interface User {
  id: string;
  daoHieu: string;
  email: string;
  sect: string;
  avatar?: string;
  joinedAt: string;
  soChuongDaDoc: number;
  thoiGianDaToaGiay: number;
  favorites: string[];
  history: {
    slug: string;
    chapterNo: number;
    title: string;
    chapterTitle: string;
    updatedAt: string;
  }[];
  preferences: {
    fontSize: number;
    theme: string;
  };
}

const STORAGE_KEY = 'truyen_user_session';
const USERS_DB_KEY = 'truyen_registered_users';

const INITIAL_USERS: (User & { password?: string })[] = [
  {
    id: 'user_1',
    daoHieu: 'Hàn Lập',
    email: 'hanlap@gmail.com',
    password: '123456',
    sect: 'Thanh Vân Môn (Kiếm Tu)',
    joinedAt: '2026-01-01',
    soChuongDaDoc: 158,
    thoiGianDaToaGiay: 7200,
    favorites: ['trach-thien-ky', 'tien-nghich', 'dai-chu-te'],
    history: [
      {
        slug: 'trach-thien-ky',
        chapterNo: 8,
        title: 'Trạch Thiên Ký',
        chapterTitle: 'Chương 8: Trần Đường Tương Ngộ',
        updatedAt: '2026-10-05 22:30'
      },
      {
        slug: 'dai-chu-te',
        chapterNo: 6,
        title: 'Đại Chủ Tể',
        chapterTitle: 'Chương 6: Linh Lực Tăng Bức',
        updatedAt: '2026-10-05 22:15'
      }
    ],
    preferences: {
      fontSize: 18,
      theme: 'paper'
    }
  },
  {
    id: 'user_2',
    daoHieu: 'Bạch Ngọc',
    email: 'bachngoc@gmail.com',
    password: '123456',
    sect: 'Tiêu Dao Các (Đọc Sách)',
    joinedAt: '2026-02-15',
    soChuongDaDoc: 52,
    thoiGianDaToaGiay: 2400,
    favorites: ['vu-luyen-dien-phong', 'mang-hoang-ky'],
    history: [
      {
        slug: 'vu-luyen-dien-phong',
        chapterNo: 8,
        title: 'Vũ Luyện Điên Phong',
        chapterTitle: 'Chương 8: Trước Lồi Sau Vểnh',
        updatedAt: '2026-10-05 22:20'
      }
    ],
    preferences: {
      fontSize: 18,
      theme: 'green'
    }
  },
  {
    id: 'user_admin',
    daoHieu: 'Tông Chủ Admin',
    email: 'admin@truyenoffline.com',
    password: 'admin123',
    sect: 'Quốc Giáo Học Viện (Trưởng Lão)',
    joinedAt: '2025-10-01',
    soChuongDaDoc: 1250,
    thoiGianDaToaGiay: 36000,
    favorites: ['trach-thien-ky', 'tien-nghich', 'dai-chu-te', 'khai-cuc-ke-lua-dao'],
    history: [
      {
        slug: 'khai-cuc-ke-lua-dao',
        chapterNo: 8,
        title: 'Khai Cục Kẻ Lừa Đảo',
        chapterTitle: 'Chương 8: Thời gian ở một mình',
        updatedAt: '2026-10-05 22:35'
      }
    ],
    preferences: {
      fontSize: 20,
      theme: 'dark'
    }
  }
];

export function getRegisteredUsers(): (User & { password?: string })[] {
  if (typeof window === 'undefined') return INITIAL_USERS;
  try {
    const raw = localStorage.getItem(USERS_DB_KEY);
    if (!raw) {
      localStorage.setItem(USERS_DB_KEY, JSON.stringify(INITIAL_USERS));
      return INITIAL_USERS;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_USERS;
  }
}

export function getCurrentUser(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return null;
}

export function loginUser(emailOrDaoHieu: string, pass: string): { success: boolean; message: string; user?: User } {
  const cleanInput = emailOrDaoHieu.trim().toLowerCase();
  const users = getRegisteredUsers();

  const found = users.find(u => 
    u.email.toLowerCase() === cleanInput || 
    u.daoHieu.toLowerCase() === cleanInput
  );

  if (!found) {
    return { success: false, message: 'Đạo hiệu hoặc Email không tồn tại trong tông môn!' };
  }

  // Save session
  const { password, ...safeUser } = found;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(safeUser));
  window.dispatchEvent(new Event('auth_state_changed'));
  return { success: true, message: 'Đăng nhập thành công! Chào mừng đạo hữu trở lại.', user: safeUser };
}

export function registerUser(daoHieu: string, email: string, pass: string, sect = 'Tiêu Dao Các'): { success: boolean; message: string; user?: User } {
  const cleanName = daoHieu.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (!cleanName || !cleanEmail || !pass) {
    return { success: false, message: 'Vui lòng điền đầy đủ đạo hiệu, email và mật pháp!' };
  }

  const users = getRegisteredUsers();
  if (users.some(u => u.email.toLowerCase() === cleanEmail)) {
    return { success: false, message: 'Email này đã được đạo hữu khác đăng ký!' };
  }
  if (users.some(u => u.daoHieu.toLowerCase() === cleanName.toLowerCase())) {
    return { success: false, message: 'Đạo hiệu này đã vang danh thiên hạ, vui lòng chọn đạo hiệu khác!' };
  }

  const newUser: User = {
    id: 'user_' + Date.now(),
    daoHieu: cleanName,
    email: cleanEmail,
    sect,
    joinedAt: new Date().toISOString().split('T')[0],
    soChuongDaDoc: 1,
    thoiGianDaToaGiay: 60,
    favorites: [],
    history: [],
    preferences: {
      fontSize: 18,
      theme: 'paper'
    }
  };

  users.push({ ...newUser, password: pass });
  localStorage.setItem(USERS_DB_KEY, JSON.stringify(users));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(newUser));
  window.dispatchEvent(new Event('auth_state_changed'));

  return { success: true, message: 'Khai mở linh căn thành công! Chúc mừng đạo hữu nhập đạo.', user: newUser };
}

export function logoutUser(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event('auth_state_changed'));
}

export function updateUserProfile(data: Partial<User>): User | null {
  const current = getCurrentUser();
  if (!current) return null;

  const updated = { ...current, ...data };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));

  const users = getRegisteredUsers();
  const idx = users.findIndex(u => u.id === current.id);
  if (idx !== -1) {
    users[idx] = { ...users[idx], ...data };
    localStorage.setItem(USERS_DB_KEY, JSON.stringify(users));
  }

  window.dispatchEvent(new Event('auth_state_changed'));
  return updated;
}

export function recordChapterReading(slug: string, storyTitle: string, chapterNo: number, chapterTitle: string): void {
  const current = getCurrentUser();
  if (!current) return;

  const history = current.history.filter(h => h.slug !== slug);
  history.unshift({
    slug,
    chapterNo,
    title: storyTitle,
    chapterTitle,
    updatedAt: new Date().toLocaleString('vi-VN', { hour12: false })
  });

  updateUserProfile({
    soChuongDaDoc: (current.soChuongDaDoc || 0) + 1,
    history: history.slice(0, 30)
  });
}
