/** Loại công việc và gói show đối tác. Tách riêng để form phía trình duyệt dùng được mà không kéo theo drizzle. */
export const TASK_KINDS = ["studio", "partner"] as const;
export type TaskKind = (typeof TASK_KINDS)[number];
export const PACKAGE_KINDS = ["truyen_thong", "phong_su"] as const;
export type PackageKind = (typeof PACKAGE_KINDS)[number];
export const PACKAGE_KIND_LABEL: Record<PackageKind, string> = { truyen_thong: "Truyền thống", phong_su: "Phóng sự" };
