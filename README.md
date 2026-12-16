# Học Cùng Con — PWA Học Tập & Ôn Thi Tiểu Học

Ứng dụng học tập tương tác (PWA, hỗ trợ chạy Offline) được tách riêng khỏi `blogv2`, chuẩn hóa kiến trúc **Astro 7 + Preact Islands + Tailwind CSS (build-time) + Cloudflare Workers Static Assets (Free tier)**.

## Kiến trúc chuẩn hóa

Mọi lớp học và môn học dùng chung **1 cây phân cấp duy nhất**:

```text
/[grade]/[subject]/
 ├── bai-hoc/[slug]/       → LessonPlayer      (Khám phá + Nghe US + Bài hát + Trò chơi)
 ├── tang-cuong/[slug]/    → Vocab4in1Player   (Nhớ chữ + Tập tô Canvas + Ghép chữ + Luyện nói)
 ├── bai-tap/              → WorkbookPlayer    (Sách bài tập tương tác theo Unit)
 └── on-tap/[slug]/        → ExamPlayer        (Bộ đề ôn tập 7 dạng câu hỏi, chấm điểm & giải thích)
```

Toàn bộ học liệu lưu dạng JSON chuẩn trong `src/content/` và được Astro Content Collections kiểm tra schema tự động lúc build:
- `src/content/lessons/` — 34 bài Tiếng Anh (16 bài Lớp 1, 18 bài Lớp 3; gồm 3 hình SVG vẽ tay trong `src/assets/scenes/`).
- `src/content/reinforcements/` — 12 chuyên đề Tăng cường 4-trong-1.
- `src/content/workbooks/` — Sách bài tập Lớp 1 & Lớp 3.
- `src/content/exams/` — 10 bộ đề Ôn tập Học kỳ 1: **Lớp 1** (3 môn Toán, Tiếng Việt, Tiếng Anh — 15 đề) và **Lớp 3** (7 môn — 35 đề, bao gồm cả Công nghệ đã hợp nhất engine).

## Khởi chạy local

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # Build bản production + sinh sw.js & pwa-manifest-data.json
npm run preview  # Kiểm tra bản production + PWA offline
npm test         # Chạy kiểm tra tính toàn vẹn dữ liệu
```

## Deploy miễn phí lên Cloudflare Workers (Static Assets Free)

Repo đã cấu hình sẵn `wrangler.jsonc` dùng **Cloudflare Workers Static Assets** (miễn phí không giới hạn request tài nguyên tĩnh, hỗ trợ tới 20.000 file/deploy):

### Cách 1: Kết nối Git trực tiếp trên Cloudflare Dashboard (Khuyên dùng)
1. Push thư mục `hoc-cung-con` lên một repo GitHub mới.
2. Vào **Cloudflare Dashboard → Compute (Workers) → Create → Import a repository**.
3. Chọn repo vừa tạo:
   - **Build command**: `npm run build`
   - **Deploy command**: `npx wrangler deploy`
4. Gắn custom domain (ví dụ `hoc.phuongtc.com`) trong mục **Settings → Domains & Routes**.

### Cách 2: Deploy trực tiếp từ terminal
```bash
npx wrangler login
npm run deploy
```

## Thêm bài học / bộ đề mới

Không cần tạo file HTML hay copy-paste code nữa:
- **Thêm đề ôn tập mới** (ví dụ Học kỳ 2 Toán Lớp 3): tạo file `src/content/exams/lop-3/hoc-ky-2/toan.json` theo đúng cấu trúc `hoc-ky-1/toan.json` → tự động lên trang `/lop-3/toan/on-tap/hoc-ky-2/`.
- **Thêm bài học Tiếng Anh mới**: tạo JSON trong `src/content/lessons/<grade>/<slug>.json` rồi chạy `npm run audio:generate` để tự động sinh MP3 giọng Nữ/Nam (US).
- **Quy ước chi tiết cho AI Agent & cộng tác viên**: xem `AGENTS.md` (nguyên tắc kiến trúc, ưu tiên hiển thị Học trước Ôn tập, PWA offline) và `.agents/skills/hoc-cung-con-authoring/SKILL.md` (hướng dẫn từng bước thêm bài học/đề thi/lớp mới).
