#!/usr/bin/env node
/**
 * Migrate all learning content from blogv2 (HTML + MP3) into
 * hoc-cung-con standardized JSON Content Collections + SVG scenes + audio.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const SOURCE_ROOT = process.argv[2] || '/home/phuongtc/vibecode/blogv2';
const TARGET_ROOT = path.resolve(import.meta.dirname, '..');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeJson(filePath, data) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function decodeHtml(str = '') {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(str = '') {
  return decodeHtml(str.replace(/<[^>]+>/g, ''));
}

function extractBalancedJsLiteral(text, startIdx) {
  const open = text[startIdx];
  const close = open === '[' ? ']' : '}';
  let depth = 0;
  let inStr = null;
  let escape = false;
  for (let i = startIdx; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = ch;
    } else if (ch === open) {
      depth++;
    } else if (ch === close) {
      depth--;
      if (depth === 0) return text.slice(startIdx, i + 1);
    }
  }
  throw new Error(`Unbalanced literal starting at index ${startIdx}`);
}

function extractConst(html, names) {
  for (const name of names) {
    const re = new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*([\\[\\{])`);
    const m = re.exec(html);
    if (m) {
      const literal = extractBalancedJsLiteral(html, m.index + m[0].length - 1);
      return vm.runInNewContext('(' + literal + ')');
    }
  }
  return null;
}

function slugifyFilename(fileName) {
  return fileName
    .replace(/\.html?$/i, '')
    .replace(/_learning$/i, '')
    .replace(/_/g, '-')
    .toLowerCase();
}

// Read ENGLISH_CURRICULUM from blogv2 so order, unitLabel, emoji, shortTitle, subtitle stay 100% consistent
function loadCurriculumMap() {
  const curPath = path.join(SOURCE_ROOT, 'src/lib/english-curriculum.ts');
  const raw = fs.readFileSync(curPath, 'utf8');
  const m = /export const ENGLISH_CURRICULUM[^=]*=\s*(\{[\s\S]*?\});/.exec(raw);
  if (!m) throw new Error('Could not parse ENGLISH_CURRICULUM');
  return vm.runInNewContext('(' + m[1] + ')');
}

const curriculum = loadCurriculumMap();

// =========================================================================
// 1. Migrate 34 English Unit Lessons
// =========================================================================
const lessonStats = { count: 0, customSvgs: 0 };
for (const grade of ['lop-1', 'lop-3']) {
  const gradeDir = path.join(SOURCE_ROOT, 'public/english', grade);
  const files = fs.readdirSync(gradeDir).filter((f) => f.endsWith('.html')).sort();

  for (const file of files) {
    const fullPath = path.join(gradeDir, file);
    const html = fs.readFileSync(fullPath, 'utf8');
    const relKey = `${grade}/${file}`;
    const meta = curriculum[relKey] || {};
    const slug = slugifyFilename(file);

    const rawItems = extractConst(html, ['ITEMS', 'BODY_PARTS', 'COLORS', 'HOBBIES']);
    if (!rawItems || !Array.isArray(rawItems)) {
      throw new Error(`No ITEMS array found in ${relKey}`);
    }
    const items = rawItems.map((it) => ({
      id: String(it.id),
      en: String(it.en),
      audio: it.audio ? String(it.audio) : it.audioWord ? String(it.audioWord) : undefined,
      ipa: String(it.ipa || ''),
      vi: String(it.vi || ''),
      emoji: String(it.emoji || '✨'),
      bg: it.bg ? String(it.bg) : undefined,
      border: it.border ? String(it.border) : undefined,
      hex: it.hex ? String(it.hex) : undefined,
      sentEn: String(it.sentEn || ''),
      sentVi: String(it.sentVi || ''),
    }));

    const songLines = extractConst(html, ['SONG_LINES']) || [];

    // Extract YouTube song versions
    const videos = [];
    for (const m of html.matchAll(/setYtVideo\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]/g)) {
      if (!videos.some((v) => v.id === m[1])) {
        videos.push({ id: m[1], label: decodeHtml(m[2]) });
      }
    }
    if (videos.length === 0) {
      const watchMatch = html.match(/youtube\.com\/watch\?v=([A-Za-z0-9_-]+)/);
      if (watchMatch) {
        const cap = html.match(/id="yt-video-caption"[^>]*>([\s\S]*?)<\/p>/i)?.[1];
        videos.push({ id: watchMatch[1], label: stripTags(cap || meta.shortTitle || 'Bài hát') });
      }
    }

    const h1 = stripTags(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || '');
    const songTitle = stripTags(
      html.match(/id="panel-song"[\s\S]*?<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || ''
    );
    const quizTitle = stripTags(
      html.match(/id="panel-quiz"[\s\S]*?<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1] || ''
    );

    // Check if lesson has a custom hand-crafted SVG scene (not svg-tiles-layer)
    let scene = undefined;
    if (!html.includes('svg-tiles-layer')) {
      const svgMatch = html.match(/<svg\b[^>]*>[\s\S]*?<\/svg>/i);
      if (svgMatch) {
        const sceneKey = `${grade}-${slug}`;
        const scenePath = path.join(TARGET_ROOT, 'src/assets/scenes', `${sceneKey}.svg`);
        ensureDir(path.dirname(scenePath));
        fs.writeFileSync(scenePath, svgMatch[0].trim() + '\n', 'utf8');
        scene = sceneKey;
        lessonStats.customSvgs++;
      }
    } else if (items.some((it) => it.hex)) {
      scene = 'colors-grid';
    }

    const lessonDoc = {
      grade,
      subject: 'tieng-anh',
      lessonSlug: slug,
      order: meta.order ?? 99,
      unitLabel: meta.unitLabel || '',
      emoji: meta.emoji || '📘',
      title: meta.shortTitle || h1 || slug,
      fullTitle: h1 || meta.shortTitle || slug,
      subtitle: meta.subtitle || '',
      scene,
      items,
      song: {
        title: songTitle || `Bài hát ${meta.shortTitle || slug}`,
        videos,
        lines: songLines,
      },
      quizTitle: quizTitle || `⭐ Bé Tìm Từ: ${meta.shortTitle || slug}`,
    };

    writeJson(path.join(TARGET_ROOT, 'src/content/lessons', grade, `${slug}.json`), lessonDoc);
    lessonStats.count++;
  }
}

// =========================================================================
// 2. Migrate 12 Vocab 4-in-1 (Tăng cường) modules
// =========================================================================
let reinforcementCount = 0;
for (const grade of ['lop-1', 'lop-3']) {
  const dir = path.join(SOURCE_ROOT, 'public/english', grade, 'tang-cuong');
  if (!fs.existsSync(dir)) continue;
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort();

  for (const file of files) {
    const html = fs.readFileSync(path.join(dir, file), 'utf8');
    const relKey = `${grade}/tang-cuong/${file}`;
    const meta = curriculum[relKey] || {};
    const slug = slugifyFilename(file);
    const dataArr = extractConst(html, ['DATA']);
    if (!dataArr || !Array.isArray(dataArr) || dataArr.length === 0) {
      throw new Error(`No DATA array found in ${relKey}`);
    }

    const topics = dataArr.map((t) => ({
      id: String(t.id),
      name: String(t.name),
      days: t.days.map((day) =>
        day.map((w) => ({
          w: String(w.w),
          chunks: Array.isArray(w.chunks) ? w.chunks.map(String) : [String(w.w)],
          ipa: String(w.ipa || ''),
          vi: String(w.vi || ''),
          e: String(w.e || '✨'),
          sent: String(w.sent || ''),
          related: Array.isArray(w.related)
            ? w.related.map((r) => ({ w: String(r.w), vi: String(r.vi), e: String(r.e || '✨') }))
            : [],
        }))
      ),
    }));

    const doc = {
      grade,
      subject: 'tieng-anh',
      itemSlug: slug,
      order: meta.order ?? 99,
      unitLabel: meta.unitLabel || '',
      emoji: meta.emoji || '🚀',
      title: meta.shortTitle || topics[0].name,
      subtitle: meta.subtitle || '',
      topics,
    };

    writeJson(path.join(TARGET_ROOT, 'src/content/reinforcements', grade, `${slug}.json`), doc);
    reinforcementCount++;
  }
}

// =========================================================================
// 3. Migrate 2 English Workbooks (Sách bài tập)
// =========================================================================
const workbookDefs = [
  {
    grade: 'lop-1',
    kind: 'g1',
    title: 'Sách Bài Tập Tiếng Anh Lớp 1',
    subtitle: '16 Unit • Nghe & Khoanh tròn • Nhìn & Nối từ • Điền chữ cái',
    src: path.join(SOURCE_ROOT, 'public/english/lop-1/bai-tap/index.html'),
  },
  {
    grade: 'lop-3',
    kind: 'g3',
    title: 'Sách Bài Tập Tiếng Anh Lớp 3',
    subtitle: '12 Chủ đề • Điền chữ cái • Sắp xếp câu • Đọc & Chọn đáp án',
    src: path.join(SOURCE_ROOT, 'public/english/lop-3/bai-tap/index.html'),
  },
];

for (const wb of workbookDefs) {
  const html = fs.readFileSync(wb.src, 'utf8');
  const units = extractConst(html, ['UNITS']);
  if (!units || !Array.isArray(units)) {
    throw new Error(`No UNITS array found in ${wb.src}`);
  }
  const doc = {
    grade: wb.grade,
    subject: 'tieng-anh',
    kind: wb.kind,
    title: wb.title,
    subtitle: wb.subtitle,
    units: units.map((u) => ({
      ...u,
      id: String(u.id),
    })),
  };
  writeJson(path.join(TARGET_ROOT, 'src/content/workbooks', `${wb.grade}-tieng-anh.json`), doc);
}

// =========================================================================
// 4. Migrate 7 Review Exam Sets (Ôn tập HK1 Lớp 3 — including cong-nghe.html!)
// =========================================================================
const examMeta = {
  toan: {
    emoji: '🧮',
    subjectLabel: 'Toán',
    theme: 'indigo',
    badge: 'Tập 1 · KNTT',
    description: 'Bảng nhân chia, biểu thức số, đo lường (mm, g, ml, °C), hình học',
    order: 1,
  },
  'tieng-viet': {
    emoji: '📖',
    subjectLabel: 'Tiếng Việt',
    theme: 'rose',
    badge: 'Tập 1 · KNTT',
    description: 'Đọc hiểu văn bản, từ loại, mẫu câu, dấu câu & tập làm văn',
    order: 2,
  },
  'tieng-anh': {
    emoji: '🇬🇧',
    subjectLabel: 'Tiếng Anh',
    theme: 'sky',
    badge: 'Global Success',
    description: 'Từ vựng, ngữ pháp & đọc hiểu Unit 1–10 (bộ KNTT)',
    order: 3,
  },
  'tu-nhien-xa-hoi': {
    emoji: '🌿',
    subjectLabel: 'Tự nhiên & Xã hội',
    theme: 'emerald',
    badge: 'Chủ đề 1–3 · KNTT',
    description: 'Gia đình, phòng cháy 114, trường học, cộng đồng địa phương',
    order: 4,
  },
  'tin-hoc': {
    emoji: '💻',
    subjectLabel: 'Tin học',
    theme: 'violet',
    badge: 'Chủ đề 1–4 · KNTT',
    description: 'Máy tính, bàn phím, chuột, Internet, thư mục & bảo mật',
    order: 5,
  },
  'cong-nghe': {
    emoji: '💡',
    subjectLabel: 'Công nghệ',
    theme: 'amber',
    badge: 'Phần 1 · KNTT',
    description: 'Sản phẩm công nghệ gia đình, đèn học, quạt điện, ti-vi, an toàn',
    order: 6,
  },
  'dao-duc': {
    emoji: '❤️',
    subjectLabel: 'Đạo đức',
    theme: 'rose',
    badge: 'Bài 1–7 · KNTT',
    description: 'Chào cờ, yêu Tổ quốc, hàng xóm, ham học hỏi, giữ lời hứa',
    order: 7,
  },
};

let examSetCount = 0;
let totalExams = 0;
const onTapDir = path.join(SOURCE_ROOT, 'public/on-tap/lop-3/hoc-ky-1');
for (const file of fs.readdirSync(onTapDir).filter((f) => f.endsWith('.html')).sort()) {
  const subjectSlug = file.replace(/\.html$/i, '');
  const html = fs.readFileSync(path.join(onTapDir, file), 'utf8');
  let examsObj;
  let theme = examMeta[subjectSlug]?.theme || 'sky';

  if (html.includes('window.EXAM_CONFIG')) {
    const m = /window\.EXAM_CONFIG\s*=\s*(\{)/.exec(html);
    const literal = extractBalancedJsLiteral(html, m.index + m[0].length - 1);
    const cfg = vm.runInNewContext('(' + literal + ')');
    examsObj = cfg.exams;
    theme = cfg.theme || theme;
  } else {
    examsObj = extractConst(html, ['EXAMS']);
  }

  if (!examsObj) throw new Error(`Could not extract exams from ${file}`);
  const examList = Object.values(examsObj).sort((a, b) => Number(a.id) - Number(b.id));
  totalExams += examList.length;

  const meta = examMeta[subjectSlug] || {
    emoji: '📝',
    subjectLabel: subjectSlug,
    badge: 'KNTT',
    description: '',
    order: 99,
  };

  const doc = {
    grade: 'lop-3',
    subject: subjectSlug,
    termSlug: 'hoc-ky-1',
    termLabel: 'Học kỳ 1',
    title: `Ôn tập ${meta.subjectLabel} Lớp 3 – Học kỳ 1`,
    subtitle: `Sách Kết nối tri thức • Bộ ${examList.length} đề luyện thi & chấm điểm`,
    badge: meta.badge,
    description: meta.description,
    emoji: meta.emoji,
    theme,
    order: meta.order,
    exams: examList,
  };

  writeJson(path.join(TARGET_ROOT, 'src/content/exams/lop-3/hoc-ky-1', `${subjectSlug}.json`), doc);
  examSetCount++;
}

// =========================================================================
// 5. Copy offline MP3 audio directory (fast incremental copy)
// =========================================================================
const srcAudio = path.join(SOURCE_ROOT, 'public/audio');
const dstAudio = path.join(TARGET_ROOT, 'public/audio');
let copiedAudio = 0;
let skippedAudio = 0;

if (fs.existsSync(srcAudio)) {
  for (const gender of fs.readdirSync(srcAudio)) {
    const sDir = path.join(srcAudio, gender);
    if (!fs.statSync(sDir).isDirectory()) continue;
    const dDir = path.join(dstAudio, gender);
    ensureDir(dDir);
    for (const file of fs.readdirSync(sDir)) {
      const sFile = path.join(sDir, file);
      const dFile = path.join(dDir, file);
      if (!fs.existsSync(dFile)) {
        fs.copyFileSync(sFile, dFile);
        copiedAudio++;
      } else {
        skippedAudio++;
      }
    }
  }
}

console.log('✅ Migration complete:');
console.log(`   - Lessons: ${lessonStats.count} (${lessonStats.customSvgs} custom SVGs)`);
console.log(`   - Vocab 4-in-1 reinforcements: ${reinforcementCount}`);
console.log(`   - Workbooks: ${workbookDefs.length}`);
console.log(`   - Exam sets: ${examSetCount} (${totalExams} exams total)`);
console.log(`   - Audio MP3s: ${copiedAudio} copied, ${skippedAudio} already existed`);
