export interface GradeInfo {
  slug: 'lop-1' | 'lop-3';
  label: string;
  shortLabel: string;
  emoji: string;
  tagline: string;
  accentFrom: string;
  accentTo: string;
}

export interface SubjectInfo {
  slug: string;
  name: string;
  emoji: string;
  shortDesc: string;
  badge: string;
  theme: 'sky' | 'indigo' | 'rose' | 'emerald' | 'violet' | 'amber';
  order: number;
}

export const GRADES: GradeInfo[] = [
  {
    slug: 'lop-1',
    label: 'Lớp 1',
    shortLabel: 'Bé Lớp 1',
    emoji: '🌱',
    tagline: 'Tiếng Anh Global Success • Nghe phát âm, bài hát, tập tô & sách bài tập',
    accentFrom: 'from-emerald-400',
    accentTo: 'to-sky-500',
  },
  {
    slug: 'lop-3',
    label: 'Lớp 3',
    shortLabel: 'Bé Lớp 3',
    emoji: '🚀',
    tagline: 'Tiếng Anh Global Success & 7 môn ôn thi Kết nối tri thức',
    accentFrom: 'from-sky-500',
    accentTo: 'to-indigo-600',
  },
];

export const SUBJECTS: Record<string, SubjectInfo> = {
  'tieng-anh': {
    slug: 'tieng-anh',
    name: 'Tiếng Anh',
    emoji: '🇬🇧',
    shortDesc: 'Từ vựng chuẩn US, bài hát, tăng cường 4-trong-1, sách bài tập & đề ôn tập',
    badge: 'Global Success',
    theme: 'sky',
    order: 1,
  },
  toan: {
    slug: 'toan',
    name: 'Toán',
    emoji: '🧮',
    shortDesc: 'Bảng nhân chia, biểu thức số, đo lường (mm, g, ml, °C), hình học',
    badge: 'Kết nối tri thức',
    theme: 'indigo',
    order: 2,
  },
  'tieng-viet': {
    slug: 'tieng-viet',
    name: 'Tiếng Việt',
    emoji: '📖',
    shortDesc: 'Đọc hiểu văn bản, từ loại, mẫu câu, dấu câu & tập làm văn',
    badge: 'Kết nối tri thức',
    theme: 'rose',
    order: 3,
  },
  'tu-nhien-xa-hoi': {
    slug: 'tu-nhien-xa-hoi',
    name: 'Tự nhiên & Xã hội',
    emoji: '🌿',
    shortDesc: 'Gia đình, phòng cháy 114, trường học, cộng đồng địa phương',
    badge: 'Kết nối tri thức',
    theme: 'emerald',
    order: 4,
  },
  'tin-hoc': {
    slug: 'tin-hoc',
    name: 'Tin học',
    emoji: '💻',
    shortDesc: 'Máy tính, bàn phím, chuột, Internet, thư mục & bảo mật',
    badge: 'Kết nối tri thức',
    theme: 'violet',
    order: 5,
  },
  'cong-nghe': {
    slug: 'cong-nghe',
    name: 'Công nghệ',
    emoji: '💡',
    shortDesc: 'Sản phẩm công nghệ gia đình, đèn học, quạt điện, ti-vi, an toàn',
    badge: 'Kết nối tri thức',
    theme: 'amber',
    order: 6,
  },
  'dao-duc': {
    slug: 'dao-duc',
    name: 'Đạo đức',
    emoji: '❤️',
    shortDesc: 'Chào cờ, yêu Tổ quốc, hàng xóm, ham học hỏi, giữ lời hứa',
    badge: 'Kết nối tri thức',
    theme: 'rose',
    order: 7,
  },
};

export function getGrade(slug: string): GradeInfo | undefined {
  return GRADES.find((g) => g.slug === slug);
}

export function getSubject(slug: string): SubjectInfo {
  return (
    SUBJECTS[slug] ?? {
      slug,
      name: slug,
      emoji: '📘',
      shortDesc: '',
      badge: 'Học tập',
      theme: 'sky',
      order: 99,
    }
  );
}
