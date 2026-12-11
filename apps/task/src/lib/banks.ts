/** Ngân hàng hỗ trợ VietQR (mã BIN theo NAPAS). */
export const BANKS = [
  { bin: "970436", name: "Vietcombank" },
  { bin: "970407", name: "Techcombank" },
  { bin: "970422", name: "MB Bank" },
  { bin: "970416", name: "ACB" },
  { bin: "970415", name: "VietinBank" },
  { bin: "970418", name: "BIDV" },
  { bin: "970405", name: "Agribank" },
  { bin: "970432", name: "VPBank" },
  { bin: "970423", name: "TPBank" },
  { bin: "970403", name: "Sacombank" },
  { bin: "970441", name: "VIB" },
  { bin: "970437", name: "HDBank" },
  { bin: "970426", name: "MSB" },
  { bin: "970448", name: "OCB" },
  { bin: "970443", name: "SHB" },
  { bin: "970431", name: "Eximbank" },
  { bin: "970440", name: "SeABank" },
  { bin: "970449", name: "LPBank" },
  { bin: "970428", name: "Nam A Bank" },
  { bin: "970454", name: "Viet Capital Bank" },
  { bin: "546034", name: "Cake by VPBank" },
  { bin: "963388", name: "Timo" },
] as const;

export type BankInfo = { bin: string; accountNo: string; accountName: string };

export function bankName(bin: string) {
  return BANKS.find((b) => b.bin === bin)?.name ?? bin;
}

/** Ảnh mã VietQR có sẵn số tiền và nội dung, quét bằng app ngân hàng nào cũng được. */
export function vietQrUrl(bank: BankInfo, amount: number, note: string) {
  const q = new URLSearchParams({ amount: String(Math.max(0, Math.round(amount))), addInfo: note, accountName: bank.accountName });
  return `https://img.vietqr.io/image/${bank.bin}-${encodeURIComponent(bank.accountNo)}-compact2.png?${q}`;
}
