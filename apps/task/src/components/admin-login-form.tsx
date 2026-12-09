"use client";

import { useActionState } from "react";
import { removeAdminLogin, saveAdminLogin, type AdminPwState } from "@/app/actions";

export function AdminLoginForm({ username, updatedAt }: { username: string | null; updatedAt: string | null }) {
  const [state, action, pending] = useActionState<AdminPwState, FormData>(saveAdminLogin, undefined);
  return (
    <div className="card flex flex-col gap-4 p-4 sm:p-5">
      <p className="text-sm">
        {username ? (
          <>
            <span className="mr-2 inline-block h-2 w-2 rounded-full bg-ok" />
            Đang bật. Tên đăng nhập: <strong>{username}</strong>
            {updatedAt && <span className="text-muted"> · đổi lần cuối {new Date(updatedAt).toLocaleDateString("vi-VN")}</span>}
          </>
        ) : (
          <span className="text-muted">Chưa bật. Đặt tên và mật khẩu để đăng nhập không cần Google.</span>
        )}
      </p>
      <form action={action} key={state?.ok} className="grid gap-3 sm:grid-cols-3">
        <label>
          <span className="label">Tên đăng nhập</span>
          <input name="username" required defaultValue={username ?? "Admin"} autoComplete="username" className="field" />
        </label>
        <label>
          <span className="label">{username ? "Mật khẩu mới" : "Mật khẩu"}</span>
          <input name="password" type="password" required minLength={8} autoComplete="new-password" className="field" />
        </label>
        <label>
          <span className="label">Nhập lại mật khẩu</span>
          <input name="confirm" type="password" required minLength={8} autoComplete="new-password" className="field" />
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-3">
          <button disabled={pending} className="btn btn-primary btn-sm">{pending ? "Đang lưu…" : username ? "Đổi mật khẩu" : "Bật đăng nhập bằng mật khẩu"}</button>
          {state?.error && <span className="text-sm text-danger">{state.error}</span>}
          {state?.ok && <span className="text-sm text-ok">{state.ok}</span>}
        </div>
      </form>
      <p className="text-xs text-muted">Mật khẩu ít nhất 8 ký tự. Nhập sai 8 lần liền thì khoá đăng nhập bằng mật khẩu 15 phút (Google vẫn dùng được).</p>
      {username && (
        <form action={removeAdminLogin}>
          <button className="text-sm text-danger underline">Tắt đăng nhập bằng mật khẩu</button>
        </form>
      )}
    </div>
  );
}
