"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveClientAction } from "@/app/v2-actions";
import { IconPlus, IconTrash } from "@/components/icons";

type Contact = { id?: number; name: string; email: string; phone: string; isPrimary: boolean };

/** Form khách hàng: tối đa 10 người liên hệ, đúng 1 liên hệ chính. */
export function ClientForm({ id, name: name0, contacts: c0, doneHref }: { id: string | null; name: string; contacts: Contact[]; doneHref: string }) {
  const router = useRouter();
  const [name, setName] = useState(name0);
  const [contacts, setContacts] = useState<Contact[]>(c0.length ? c0 : [{ name: "", email: "", phone: "", isPrimary: true }]);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (i: number, p: Partial<Contact>) => setContacts(contacts.map((c, k) => (k === i ? { ...c, ...p } : p.isPrimary ? { ...c, isPrimary: false } : c)));

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await saveClientAction({ id, name, contacts: contacts.map((c) => ({ id: c.id, name: c.name, email: c.email || null, phone: c.phone || null, isPrimary: c.isPrimary })) });
          if (r.error) setErr(r.error);
          else router.push(doneHref.replace("__ID__", r.id!));
        });
      }}
    >
      <label>
        <span className="label">Tên khách hàng</span>
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Để trống thì lấy tên người liên hệ chính" maxLength={120} />
      </label>
      {contacts.map((c, i) => (
        <fieldset key={i} className="rounded-2xl border border-line p-3">
          <legend className="px-1 text-sm font-semibold">Người liên hệ {i + 1}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="sm:col-span-2">
              <span className="label">Họ tên *</span>
              <input className="field" value={c.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={120} />
            </label>
            <label>
              <span className="label">Số điện thoại</span>
              <input className="field" inputMode="tel" value={c.phone} onChange={(e) => set(i, { phone: e.target.value })} maxLength={30} />
            </label>
            <label>
              <span className="label">Email</span>
              <input className="field" type="email" value={c.email} onChange={(e) => set(i, { email: e.target.value })} maxLength={120} />
            </label>
          </div>
          <div className="mt-2 flex items-center justify-between text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="primary" checked={c.isPrimary} onChange={() => set(i, { isPrimary: true })} />
              Liên hệ chính
            </label>
            {contacts.length > 1 && (
              <button
                type="button"
                className="flex items-center gap-1 text-danger"
                onClick={() => {
                  const next = contacts.filter((_, k) => k !== i);
                  if (c.isPrimary) next[0] = { ...next[0], isPrimary: true };
                  setContacts(next);
                }}
              >
                <IconTrash size={15} /> Bỏ
              </button>
            )}
          </div>
        </fieldset>
      ))}
      {contacts.length < 10 && (
        <button type="button" className="btn btn-ghost self-start" onClick={() => setContacts([...contacts, { name: "", email: "", phone: "", isPrimary: false }])}>
          <IconPlus size={16} /> Thêm người liên hệ
        </button>
      )}
      {err && <p className="text-sm text-danger">{err}</p>}
      <button className="btn btn-primary" disabled={pending}>
        {pending ? "Đang lưu…" : id ? "Lưu" : "Thêm khách hàng"}
      </button>
    </form>
  );
}
