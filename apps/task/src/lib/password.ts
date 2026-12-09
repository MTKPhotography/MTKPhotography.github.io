import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const run = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

/** Mật khẩu không bao giờ lưu nguyên văn: chỉ lưu "muối" + mã băm scrypt. */
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await run(pw, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [kind, s, k] = stored.split("$");
  if (kind !== "scrypt" || !s || !k) return false;
  const want = Buffer.from(k, "base64");
  const got = await run(pw, Buffer.from(s, "base64"), want.length);
  return got.length === want.length && timingSafeEqual(got, want);
}
