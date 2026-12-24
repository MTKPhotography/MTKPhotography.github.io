import { defineConfig } from "astro/config";

export default defineConfig({
  // Đổi thành tên miền thật khi đã mua
  site: "https://mtkphotography.io.vn",
  trailingSlash: "always",
  // Link album cũ (đã gửi khách) tự chuyển sang link mới
  redirects: {
    "/album/pre-wedding-ho-tri-an": "/album/trung-hieu-phuong-thao/",
    "/album/thu-trang-duc-huy": "/album/thanh-vinh-thuy-nga/",
    "/album/ngoc-han-quoc-bao": "/album/thanh-ngan-thanh-dat/",
  },
});
