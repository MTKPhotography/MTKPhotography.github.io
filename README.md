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
```

- Đổi màu, font cho cả website: `packages/theme/src/styles/global.css` (phần `:root`).
- Ảnh trong `sites/cuoi/src/assets/uploads/mau-*.jpg` và `hero.jpg` là **ảnh mẫu**, thay bằng ảnh thật.

## Lệnh dành cho người kỹ thuật
- Cài đặt: `npm install`
- Xem thử khi đang sửa: `npm run dev:cuoi`
- Dựng bản hoàn chỉnh: `npm run build:cuoi` (kết quả trong `sites/cuoi/dist`)

## Việc còn lại trước khi đưa lên mạng
1. Tạo kho GitHub, điền `repo` trong `sites/cuoi/public/admin/config.yml`.
2. Triển khai lên Cloudflare Pages (thư mục gốc: `sites/cuoi`, lệnh: `npm run build`, thư mục kết quả: `dist`).
3. Cài dịch vụ đăng nhập cho trang quản trị (Sveltia CMS auth) và điền `base_url`.
4. Khi có tên miền: sửa `site` trong `sites/cuoi/astro.config.mjs` và `site_url` trong config.yml.
