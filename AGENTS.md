# Học Cùng Con — Quy ước & Nguyên tắc Dự án

Dự án này là ứng dụng PWA học tập và ôn thi tiểu học (đã tách độc lập khỏi `blogv2`), xây dựng bằng **Astro 7 + Preact Islands + Tailwind CSS v4 (build-time) + Nanostores**, deploy miễn phí trên **Cloudflare Workers Static Assets**.

Mọi thay đổi, thêm môn học, thêm bài học hoặc đề ôn tập đều phải tuân thủ nghiêm các nguyên tắc sau:

## 1. Kiến trúc Data-driven & Offline-first (Bắt buộc)

- **Tuyệt đối không** tạo file `.html` độc lập trong `public/` hay copy-paste mã giao diện cho từng bài học/đề thi.
- **Tuyệt đối không** nhúng thư viện CDN online ở runtime (`cdn.tailwindcss.com`, `fonts.googleapis.com`, `cdn.jsdelivr.net`...). Mọi CSS, font (`@fontsource/inter`, `@fontsource/nunito`) và thư viện JS (`canvas-confetti`) phải được bundle lúc build để chạy **offline 100%**.
- Toàn bộ học liệu phải lưu dạng JSON chuẩn trong `src/content/` và đi qua Zod schema ở `src/content.config.ts`:
  - `src/content/lessons/<grade>/<slug>.json` → `LessonPlayer.tsx`
  - `src/content/reinforcements/<grade>/<slug>.json` → `Vocab4in1Player.tsx`
  - `src/content/workbooks/<grade>-<subject>.json` → `WorkbookPlayer.tsx`
  - `src/content/exams/<grade>/<term>/<subject>.json` → `ExamPlayer.tsx`
- **Lưu ý quan trọng về Astro `glob()` loader**: **Không đặt field top-level tên là `slug`** trong file JSON của Content Collections (Astro sẽ lấy `data.slug` làm entry ID toàn cục và ghi đè các file khác cùng tên như `hoc-ky-1`). Luôn dùng `lessonSlug`, `itemSlug`, `termSlug`.

## 2. Phân cấp URL & Nguyên tắc ưu tiên hiển thị (UX bắt buộc)

- Dùng **một cây phân cấp duy nhất** cho mọi lớp và mọi môn:
  - `/{grade}/` — Danh sách môn học của lớp
  - `/{grade}/{subject}/` — Trang tổng quan môn học
  - `/{grade}/{subject}/bai-hoc/{lessonSlug}/` — Bài học tương tác
  - `/{grade}/{subject}/bai-tap/` — Sách bài tập tương tác
  - `/{grade}/{subject}/tang-cuong/{itemSlug}/` — Tăng cường 4-trong-1
  - `/{grade}/{subject}/on-tap/{termSlug}/` — Bộ đề ôn tập / kiểm tra học kỳ
- **Luôn ưu tiên phần Học hàng ngày trước phần Ôn tập / Luyện thi**:
  - Khi một môn có **cả phần Học thường xuyên** (`lessons`, `workbooks`, `reinforcements`) **và phần Ôn tập** (`exams`), trang `src/pages/[grade]/[subject]/index.astro` **bắt buộc tách thành 2 tab**:
    1. **`📚 Học hàng ngày`** *(mở mặc định)* — xếp đúng thứ tự: **Bài học tương tác → Sách bài tập → Tăng cường 4-trong-1**, kèm các nút nhảy nhanh từng mục.
    2. **`📝 Ôn tập & Luyện thi`** *(ẩn mặc định, mở khi bấm tab hoặc truy cập `#on-tap`)* — tách riêng các bộ đề thi học kỳ, không đặt đè lên trước bài học thường xuyên.
  - Khi một môn **chỉ có phần Học** (chưa có đề thi) hoặc **chỉ có phần Ôn tập** (chưa có bài học): hiển thị thẳng phần hiện có, không render tab rỗng dư thừa.
  - Thứ tự badge tóm tắt trên thẻ môn học cũng luôn theo chiều: `📚 bài học → 📘 Sách BT → 🚀 tăng cường → 📝 đề thi`.

## 3. Âm thanh, Hồ sơ bé & PWA

- **Âm thanh (`src/lib/audio.ts`)**:
  - Dùng chung một `AudioService`, giữ quy tắc `toAudioSlug()` khớp 100% với `scripts/generate_audio.py`.
  - Giữ cơ chế cắt khoảng lặng đầu (`0.85s`) khi loa đang ấm (`< 15s`) vì MP3 được chèn sẵn 1s silence để tránh nuốt âm trên loa Bluetooth.
  - Dùng `<ClientRouter />` và `transition:persist` ở `AppLayout.astro` để chuyển bài mượt mà, giữ trạng thái thanh trên cùng.
- **Tiến độ & Hồ sơ bé (`src/lib/progress.ts`)**:
  - Lưu tập trung trong 1 store `hcc_progress_v1` tách riêng theo từng bé (`lop-1`, `lop-3`...), không tạo các key `localStorage` rời rạc trong từng component.
- **PWA Offline (`src/integrations/pwa-assets.mjs`)**:
  - Không precache toàn bộ `public/audio/` ngay khi cài app. Chỉ precache app shell; âm thanh dùng `CacheFirst` runtime + gói tải chủ động theo từng Lớp tại `/offline/`.
- **Cloudflare Workers Free (`wrangler.jsonc`, `public/_headers`)**:
  - Giữ chế độ Static Assets thuần (`assets.directory = "./dist"`, `not_found_handling = "404-page"`).
  - Trong `package.json` luôn khóa phiên bản semver cụ thể (không dùng `"latest"`), và khi cập nhật dependency hãy tạo `package-lock.json` bằng `npm >= 10` (tránh lệch `npm ci` trên Cloudflare Builds).

## 4. Kiểm tra bắt buộc trước khi kết thúc tác vụ

Luôn chạy và đảm bảo pass:
```bash
npm run build && npm test
```
Khi thay đổi cấu hình Cloudflare/assets, kiểm tra thêm `npx wrangler deploy --dry-run`.
