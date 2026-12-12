---
name: hoc-cung-con-authoring
description: >-
  Step-by-step runbook for adding or updating learning content in Học Cùng Con
  (Astro 7 + Preact PWA): new English lessons (including custom SVG scenes),
  Vocab 4-in-1 modules, Workbooks, Semester Review Exam sets (all 7 question
  types), new grades/subjects, offline MP3 generation, and Cloudflare Workers
  verification. Use whenever adding lessons, exams, subjects, or grades.
---

# Quy trình thêm nội dung & mở rộng Học Cùng Con

Luôn tuân thủ các nguyên tắc trong [AGENTS.md](../../../AGENTS.md). Không bao giờ tạo file HTML tĩnh trong `public/` hay nhúng CDN runtime.

## 1. Thêm Bộ đề Ôn tập / Kiểm tra mới (VD: Học kỳ 2, Giữa kỳ, môn mới)

1. Tạo file JSON tại `src/content/exams/<grade>/<termSlug>/<subject>.json` (ví dụ `src/content/exams/lop-3/hoc-ky-2/toan.json`).
2. Dùng cấu trúc chuẩn khớp với `exams` trong [content.config.ts](../../../src/content.config.ts):
   ```json
   {
     "grade": "lop-3",
     "subject": "toan",
     "termSlug": "hoc-ky-2",
     "termLabel": "Học kỳ 2",
     "title": "Ôn tập Toán Lớp 3 – Học kỳ 2",
     "subtitle": "Sách Kết nối tri thức • Bộ 5 đề luyện thi & chấm điểm",
     "badge": "Tập 2 · KNTT",
     "description": "Mô tả ngắn các chuyên đề trọng tâm",
     "emoji": "🧮",
     "theme": "indigo",
     "order": 1,
     "exams": [
       {
         "id": 1,
         "title": "ĐỀ SỐ 1 • ...",
         "subtitle": "...",
         "questions": []
       }
     ]
   }
   ```
   > **Lưu ý**: Bắt buộc dùng key `termSlug`, **không** dùng `slug` ở cấp gốc JSON để tránh trùng ID trong Astro `glob()` loader.
3. 7 dạng câu hỏi chuẩn được `ExamPlayer.tsx` hỗ trợ (xem mẫu thực tế trong `src/content/exams/lop-3/hoc-ky-1/toan.json` và `cong-nghe.json`):
   - `mcq`: `{ id, num, type: "mcq", points, section?, text, mediaHtml?, options: [{ key, text }], answer, explain }`
   - `match`: `{ ..., type: "match", leftItems: [{ id, label }], rightItems: [{ id, label }], answer: { [leftId]: rightId }, explain }`
   - `tf`: `{ ..., type: "tf", items: [{ id, text, answer: "Đ" | "S" }], explain }`
   - `order`: `{ ..., type: "order", items: [{ id, text, answer: "1" | "2" | ... }], explain }`
   - `fill`: `{ ..., type: "fill", wordBank: string[], parts: Array<string | { blankIndex, answer }>, explain }`
   - `checkbox`: `{ ..., type: "checkbox", items: [{ id, text, correct: boolean }], explain }`
   - `essay`: `{ ..., type: "essay", subPrompt?, sampleAnswer, scoreSteps: number[] }`
4. Trang `/<grade>/<subject>/on-tap/<termSlug>/` tự động được sinh. Nếu môn đó đã có bài học thường xuyên, bộ đề mới tự động nằm trong tab **`📝 Ôn tập & Luyện thi`** (không đẩy phần học thường xuyên xuống dưới).

## 2. Thêm Bài học Tương tác mới (`lessons`)

1. Tạo file JSON tại `src/content/lessons/<grade>/<lessonSlug>.json`.
2. Bắt buộc dùng key `lessonSlug` (không dùng `slug`). Các trường chính:
   - `grade`, `subject` (`"tieng-anh"` hoặc môn khác), `lessonSlug`, `order`, `unitLabel`, `emoji`, `title`, `fullTitle`, `subtitle`
   - `scene` (tùy chọn): bỏ trống để dùng lưới thẻ mặc định; `"colors-grid"` cho bảng màu có `hex`; hoặc `"<grade>-<lessonSlug>"` nếu có hình minh họa SVG vẽ tay.
   - `items`: danh sách `{ id, en, audio?, ipa, vi, emoji, bg?, border?, hex?, sentEn, sentVi }`
   - `song`: `{ title, videos: [{ id, label }], lines: [{ tokens: [{ text, part? }], vi }] }`
   - `quizTitle`: tiêu đề trò chơi.
3. Nếu dùng hình SVG vẽ tay riêng: đặt file tại `src/assets/scenes/<grade>-<lessonSlug>.svg`, gắn `data-part="<item.id>"` lên từng nhóm `<g>` tương tác.
4. Sinh MP3 giọng Mỹ offline (nếu là Tiếng Anh):
   ```bash
   npm run audio:generate
   ```

## 3. Thêm Chuyên đề Tăng cường 4-trong-1 (`reinforcements`)

1. Tạo file JSON tại `src/content/reinforcements/<grade>/<itemSlug>.json` (dùng key `itemSlug`, không dùng `slug`).
2. Cấu trúc `topics: [{ id, name, days: [[{ w, chunks, ipa, vi, e, sent, related: [{ w, vi, e }] }]] }]`.
3. Chạy `npm run audio:generate` để sinh file MP3 mới.

## 4. Thêm Lớp mới (VD: `lop-2`, `lop-4`) hoặc Môn học mới

1. **Môn học mới**: thêm định nghĩa vào `SUBJECTS` trong [curriculum.ts](../../../src/lib/curriculum.ts).
2. **Lớp mới**:
   - Thêm vào `GRADES` trong [curriculum.ts](../../../src/lib/curriculum.ts) (schema `gradeEnum` trong [content.config.ts](../../../src/content.config.ts) đã mở sẵn `lop-1` đến `lop-5`).
   - Mở rộng `ProfileId` & `defaultState()` trong [progress.ts](../../../src/lib/progress.ts) và nút chọn hồ sơ trong [TopBarControls.tsx](../../../src/components/TopBarControls.tsx).
   - Bổ sung lớp mới vào danh sách gói offline trong [pwa-assets.mjs](../../../src/integrations/pwa-assets.mjs) và [OfflineManager.tsx](../../../src/components/OfflineManager.tsx).

## 5. Quy tắc kiểm chứng trước khi hoàn tất

Chạy đầy đủ các bước sau tại thư mục gốc dự án:

```bash
npm run build
npm test
npx wrangler deploy --dry-run
```

Kiểm tra nhanh:
- Không có cảnh báo `contains multiple entries with the same slug` lúc build.
- Trên mọi môn có cả Học và Ôn tập, tab `📚 Học hàng ngày` mở mặc định và đứng trước `📝 Ôn tập & Luyện thi`.
- `pwa-manifest-data.json` và `sw.js` được sinh mới trong `dist/`.
