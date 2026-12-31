ALTER TABLE "price_lists" ADD COLUMN "sheet" jsonb;
--> statement-breakpoint
-- Bảng giá dạng trang đầu tiên. Chỉ chèn một lần; sau đó sửa trong CRM, không sửa ở đây.
INSERT INTO "price_lists" ("name","slug","intro","published","sort_order","sheet")
SELECT 'BÁO GIÁ CHỤP VÀ QUAY 2027','bao-gia-2027','Chụp ảnh và quay phim ngày cưới',true,(SELECT coalesce(max("sort_order"),-1)+1 FROM "price_lists"),'{
 "brand": "MTK Fotography",
 "heading": "Báo giá",
 "sections": [
  {
   "kind": "packages",
   "title": "BASIC",
   "note": "",
   "blocks": [
    {
     "name": "solo package",
     "price": "5.000.000₫",
     "sub": "TỐI ĐA 5 GIỜ, 1 SỰ KIỆN",
     "tag": "",
     "items": [
      "2 photographers",
      "20 ảnh Sneakpeek/ngày (48h)",
      "Chỉnh sửa 100% ảnh (5-7 ngày)",
      "Album ảnh online"
     ]
    },
    {
     "name": "duo package",
     "price": "7.000.000₫",
     "sub": "TỐI ĐA 8 GIỜ, 2 SỰ KIỆN",
     "tag": "",
     "items": [
      "2 photographers",
      "20 ảnh Sneakpeek/ngày (48h)",
      "Chỉnh sửa 100% ảnh (5-7 ngày)",
      "Album ảnh online"
     ]
    }
   ]
  },
  {
   "kind": "packages",
   "title": "TRADITIONAL WEDDING",
   "note": "",
   "blocks": [
    {
     "name": "silver",
     "price": "11.000.000₫",
     "sub": "LỄ GIA TIÊN + TIỆC",
     "tag": "",
     "items": [
      "2 photographers, 1 videographer",
      "20 ảnh Sneakpeek/ngày (48h)",
      "Chỉnh sửa 100% ảnh (5-7 ngày)",
      "Video cưới 5-7 phút tổng hợp, 4K, âm nhạc bản quyền",
      "Album ảnh online"
     ]
    },
    {
     "name": "GOLD",
     "price": "15.000.000₫",
     "sub": "LỄ GIA TIÊN + TIỆC",
     "tag": "",
     "items": [
      "2 photographers, 2 videographers",
      "20 ảnh Sneakpeek/ngày (48h)",
      "Chỉnh sửa 100% ảnh (5-7 ngày)",
      "Video cưới 5-7 phút tổng hợp, 4K, âm nhạc bản quyền",
      "Album ảnh online"
     ]
    }
   ]
  },
  {
   "kind": "packages",
   "title": "Thêm quay phim",
   "note": "Dành cho khách muốn có thêm video.",
   "blocks": [
    {
     "name": "Quay TRUYỀN THỐNG",
     "price": "3.500.000₫",
     "sub": "Lễ + Tiệc",
     "tag": "",
     "items": [
      "1 videographer",
      "Video cưới 25-60 phút",
      "Giao video sau (7-12 ngày)"
     ]
    },
    {
     "name": "QUAY PHÓNG SỰ",
     "price": "4.500.000₫",
     "sub": "Lễ + Tiệc",
     "tag": "Được chọn nhiều",
     "items": [
      "1 videographer",
      "Video cưới 5-7 phút tổng hợp, 4K, âm nhạc bản quyền",
      "Giao video sau (7-12 ngày)"
     ]
    }
   ]
  },
  {
   "kind": "fees",
   "title": "Phí phát sinh",
   "note": "",
   "blocks": [
    {
     "name": "",
     "price": "",
     "sub": "CÁC TÙY CHỌN",
     "tag": "",
     "items": [
      "Drone: 3.000.000₫/buổi.",
      "Retouch chuyên sâu từng ảnh: 50 ảnh: 1.000.000₫. 100 ảnh: 1.500.000₫.",
      "Di chuyển: Ngoại tỉnh (<140km): 500.000₫/nhân sự + di chuyển, ăn ở thực tế.",
      "Di chuyển qua đêm: 500.000₫/nhân sự/buổi.",
      "Film Photography: 5.000.000₫/5 cuộn. 10.000.000₫/nhân sự + 5 cuộn.",
      "Hoàn thiện toàn bộ ảnh gấp (48h): 1.000.000₫.",
      "Di chuyển: Ngoại thành (<40km): 300.000₫/nhân sự + di chuyển thực tế.",
      "Di chuyển: Ngoại tỉnh (>140km): 800.000₫/nhân sự + di chuyển, ăn ở thực tế.",
      "In ấn: Ảnh phóng ép gỗ (60x90 cm): 800.000₫/ảnh."
     ]
    }
   ]
  },
  {
   "kind": "terms",
   "title": "Cần biết",
   "note": "",
   "blocks": [
    {
     "name": "Đặt cọc",
     "price": "",
     "sub": "",
     "tag": "",
     "items": [
      "Cọc 50% để giữ lịch, 50% còn lại thanh toán sau ngày chụp."
     ]
    },
    {
     "name": "Di chuyển",
     "price": "",
     "sub": "",
     "tag": "",
     "items": [
      "Ngoài nội thành tính phí theo khoảng cách, cộng chi phí thực tế."
     ]
    }
   ]
  }
 ]
}'::jsonb
ON CONFLICT ("slug") DO NOTHING;
