# MTK Manager

App quản lý công việc của studio MTK Fotography. Một người dùng, cài được thành app trên máy tính và điện thoại.

- Mỗi việc có: tên, **nhóm việc**, **hạn** (ngày, có thể kèm giờ và thời lượng), **địa chỉ**, **số điện thoại**, khách hàng, **người phụ trách**, trạng thái, mức độ, ghi chú.
- **Đồng bộ 2 chiều với Google Calendar**: sự kiện trên lịch thành công việc; việc có hạn được đẩy lên lịch. Xoá sự kiện trên lịch thì việc chuyển sang "Đã huỷ" (không mất thông tin khách).
- **Nhập nhanh bằng AI**: dán hội thoại Zalo/Messenger hoặc ảnh chụp màn hình, Claude đọc và điền sẵn công việc. Bạn kiểm tra rồi mới lưu.
- **Album giao ảnh**: dán link thư mục Google Drive, app tạo mã và link gửi khách. Khách xem, tải ảnh và chọn ảnh trên website (`/xem-anh/?k=MTK-XXXXXX`); danh sách ảnh chọn về thẳng MTK Manager kèm nút copy cho Lightroom.
- Xem theo: Tổng quan (quá hạn / hôm nay / 7 ngày tới), Danh sách có bộ lọc, Bảng theo trạng thái, Lịch tháng/tuần.

## Chạy thử trên máy

```bash
cd apps/task
npm install
cp .env.example .env.local   # điền AUTH_SECRET (chuỗi bất kỳ ≥ 16 ký tự) và DEV_LOGIN=1
npm run dev
```

Mở http://localhost:3000 → bấm "Vào thử". Dữ liệu lưu trong thư mục `.data` (không cần cài cơ sở dữ liệu).

## Đưa lên mạng (miễn phí)

### 1. Cơ sở dữ liệu: Supabase
1. Tạo project tại supabase.com (chọn vùng Singapore cho nhanh).
2. **Project Settings → Database → Connection string → "Transaction pooler"**, chép chuỗi `postgres://...:6543/postgres` (thay `[YOUR-PASSWORD]` bằng mật khẩu database).
3. Đây là `DATABASE_URL`. Bảng sẽ được tạo tự động khi deploy.

### 2. Đăng nhập Google + quyền Calendar: Google Cloud
1. console.cloud.google.com → tạo project "MTK Manager".
2. **APIs & Services → Library** → bật **Google Calendar API**.
3. **OAuth consent screen**: loại *External*, điền tên app, email; thêm email của bạn vào **Test users**. (Chỉ mình bạn dùng nên để chế độ Testing là được. Lưu ý: ở chế độ Testing Google bắt đăng nhập lại mỗi 7 ngày; muốn hết hạn chế này thì bấm *Publish app*.)
4. **Credentials → Create credentials → OAuth client ID** → *Web application*.
   - Authorized redirect URI: `https://<tên-miền-app>/api/auth/google/callback` (và `http://localhost:3000/api/auth/google/callback` nếu muốn thử trên máy).
5. Chép **Client ID** và **Client secret**.

### 3. Claude API key
console.anthropic.com → **API Keys** → tạo key. Đây là `ANTHROPIC_API_KEY`. App dùng model Claude Opus 5.5; mỗi lần đọc một hội thoại tốn khoảng 1.000–5.000 đồng tuỳ độ dài và số ảnh.

### 4. Deploy: Vercel
1. vercel.com → **Add New → Project** → chọn repo `MTKPhotography.github.io`.
2. **Root Directory**: `apps/task`. Framework: Next.js (tự nhận).
3. **Environment Variables** (xem `.env.example`):
   `AUTH_SECRET`, `ALLOWED_EMAILS` (email Google của bạn), `APP_URL`, `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ANTHROPIC_API_KEY`, `CRON_SECRET`.
4. Deploy. Sau đó gắn tên miền phụ, ví dụ `crm.mtkphotography.io.vn` (Settings → Domains), và cập nhật `APP_URL` + redirect URI bên Google cho khớp.

### 5. Đồng bộ lịch tự động mỗi 15 phút
Trong GitHub repo: **Settings → Secrets and variables → Actions** → thêm
`MTK_CRM_URL` (địa chỉ app) và `MTK_CRON_SECRET` (giống `CRON_SECRET`).
Workflow `.github/workflows/mtk-crm-sync.yml` sẽ tự gọi. Ngoài ra app tự đồng bộ mỗi khi bạn mở app.

### 6. Album giao ảnh: khoá Google Drive API
Trong Google Cloud (cùng dự án `mtk-crm`): **API và dịch vụ → Thư viện** → bật **Google Drive API**.
Rồi **Thông tin xác thực → Tạo thông tin xác thực → Khoá API**, giới hạn khoá:
chỉ **Google Drive API**, và **Trang web giới thiệu HTTP** `https://mtkphotography.io.vn/*`.
Dán khoá vào Vercel với tên `GOOGLE_API_KEY` rồi Redeploy.
Thư mục ảnh trên Drive phải chia sẻ **Bất kỳ ai có đường liên kết** (Người xem).
Ảnh bìa album: đặt tên file bắt đầu bằng `cover` hoặc `bia`, không có thì dùng ảnh ngang đầu tiên.
Thư mục con trên Drive (vd "Lễ gia tiên", "Tiệc cưới") thành các nhóm lọc trong album.

### 7. Cài thành app
- Máy tính: mở app bằng Chrome/Edge → biểu tượng "Cài đặt" trên thanh địa chỉ.
- iPhone: Safari → Chia sẻ → Thêm vào MH chính. Android: Chrome → ⋮ → Cài đặt ứng dụng.

## Cấu trúc code

```
src/app/(app)/        Các trang: tổng quan, viec (công việc), lich, album, nhap-nhanh, cai-dat
src/app/actions.ts    Thêm/sửa/xoá dữ liệu (server actions)
src/app/api/          Đăng nhập Google, AI đọc hội thoại, đồng bộ lịch
src/app/api/public/   Website gọi vào: form đặt lịch, album xem/chọn ảnh
src/lib/sync.ts       Logic đồng bộ 2 chiều Google Calendar
src/lib/ai.ts         Gọi Claude để trích công việc từ hội thoại/ảnh
src/db/schema.ts      Cấu trúc dữ liệu (đổi xong chạy `npm run db:generate`)
```
