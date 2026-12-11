/** Chờ tối đa `ms` mili-giây; quá giờ thì báo lỗi để trang hiện "Không tải được dữ liệu" thay vì quay mãi. */
export async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  const start = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Quá thời gian chờ (${ms / 1000}s): ${label}`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
    console.log(`[timing] ${label}: ${Date.now() - start}ms`);
  }
}
