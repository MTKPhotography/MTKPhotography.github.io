/** Chữ mặc định các điều chung trong hợp đồng. Sửa được ở Cài đặt › Hợp đồng. */
export type ContractSetting = { payment: string; delivery: string; reschedule: string; imageRights: string };

export const CONTRACT_DEFAULTS: ContractSetting = {
  payment: `Bên B đặt cọc 50% tổng giá trị hợp đồng để Bên A giữ lịch. Số tiền còn lại Bên B thanh toán sau ngày chụp, trước khi nhận sản phẩm hoàn thiện.
Thanh toán bằng tiền mặt hoặc chuyển khoản vào tài khoản của Bên A ghi bên dưới.
Phụ phí di chuyển ngoài nội thành (nếu có) tính theo khoảng cách, cộng chi phí thực tế, và được hai bên thống nhất trước ngày chụp.`,
  delivery: `Bên A gửi ảnh gốc đã chọn lọc qua đường link online trong vòng 7 ngày kể từ ngày chụp.
Ảnh chỉnh sửa hoàn thiện được giao trong vòng 30 ngày kể từ khi Bên B gửi danh sách ảnh chọn.
Album, ảnh in (nếu có) được giao trong vòng 30 ngày kể từ khi Bên B duyệt bản thiết kế.
Link ảnh được lưu trữ tối thiểu 6 tháng; Bên B chủ động tải về và lưu giữ.`,
  reschedule: `Bên B được đổi lịch miễn phí một lần nếu báo trước ít nhất 15 ngày và còn lịch trống; tiền cọc được chuyển sang ngày mới.
Nếu Bên B huỷ hợp đồng, tiền cọc không được hoàn lại.
Nếu Bên A không thể thực hiện vì lý do của mình, Bên A sắp xếp thợ chụp thay thế cùng chất lượng hoặc hoàn lại toàn bộ số tiền đã nhận.
Trường hợp bất khả kháng (thiên tai, dịch bệnh, lệnh cấm của cơ quan nhà nước), hai bên cùng thương lượng dời lịch, không bên nào phải bồi thường.`,
  imageRights: `Bên B có toàn quyền sử dụng ảnh cho mục đích cá nhân.
Bên A được sử dụng một số ảnh tiêu biểu để giới thiệu dịch vụ (website, mạng xã hội) trừ khi Bên B có yêu cầu không đăng bằng văn bản hoặc tin nhắn.
Bên B không dùng ảnh cho mục đích thương mại khi chưa có sự đồng ý của Bên A.`,
};

export function contractText(s: Partial<ContractSetting> | null | undefined): ContractSetting {
  return {
    payment: s?.payment?.trim() || CONTRACT_DEFAULTS.payment,
    delivery: s?.delivery?.trim() || CONTRACT_DEFAULTS.delivery,
    reschedule: s?.reschedule?.trim() || CONTRACT_DEFAULTS.reschedule,
    imageRights: s?.imageRights?.trim() || CONTRACT_DEFAULTS.imageRights,
  };
}
