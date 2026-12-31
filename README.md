# Website nhiếp ảnh

Thư mục chứa các website của bạn, dùng chung một bộ giao diện.

```
packages/theme/     Giao diện dùng chung (màu sắc, chữ, menu, chân trang, lưới ảnh...)
sites/cuoi/         Website cưới
  src/data/site.json      Tên thương hiệu, số điện thoại, Zalo, ảnh đầu trang
  src/data/pricing.json   Bảng giá và câu hỏi thường gặp
  src/content/albums/     Mỗi file là một album
  src/content/posts/      Mỗi file là một bài viết
  src/assets/uploads/     Ảnh (tự động nén khi dựng web)
  public/admin/           Trang quản trị (/admin)
(sau này) sites/studio/   Website studio chân dung, dùng lại packages/theme
apps/task/           MTK Manager: app quản lý công việc studio (xem apps/task/README.md)
```

- Đổi màu, font cho cả website: `packages/theme/src/styles/global.css` (phần `:root`).
- Ảnh trong `sites/cuoi/src/assets/uploads/mau-*.jpg` và `hero.jpg` là **ảnh mẫu**, thay bằng ảnh thật.

## Lệnh dành cho người kỹ thuật
- Cài đặt: `npm install`
- Xem thử khi đang sửa: `npm run dev:cuoi`
- Dựng bản hoàn chỉnh: `npm run build:cuoi` (kết quả trong `sites/cuoi/dist`)

## Đưa lên mạng (Cloudflare Pages, miễn phí)
1. Đưa mã lên GitHub (kho riêng tư cũng được).
2. Cloudflare → Workers & Pages → Create → Pages → Connect to Git, chọn kho đó.
   - Root directory: để trống (thư mục gốc)
   - Build command: `npm install && npm run build:cuoi`
   - Build output directory: `sites/cuoi/dist`
   - Biến môi trường: `NODE_VERSION` = `22`
3. Trang quản trị `/admin`: điền `repo` trong `sites/cuoi/public/admin/config.yml`, đăng nhập bằng GitHub (Sveltia CMS cho phép đăng nhập bằng token cá nhân, không cần dịch vụ phụ).
4. Khi có tên miền: sửa `site` trong `sites/cuoi/astro.config.mjs` và `site_url` trong config.yml, rồi gắn tên miền trong Cloudflare Pages.
