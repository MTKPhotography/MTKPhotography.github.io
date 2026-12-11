"use client";

import { useState } from "react";
import type { CrewRole } from "@/db/schema";
import { CopyButton } from "@/components/copy-button";
import { CREW_ROLE_LABEL, crewGroupMessage, crewInviteMessage, type ShootBrief } from "@/lib/crew-message";

export type CrewShareMember = { role: CrewRole; name: string; phone: string | null; confirmed: boolean; link: string };

/** Nút "Link thợ" và "Copy nhanh Zalo" của một buổi chụp (không có tiền công trong tin nhắn). */
export function CrewShare({ brief, crew }: { brief: ShootBrief; crew: CrewShareMember[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-line pt-3">
      <div className="flex flex-wrap gap-2">
        {crew.length > 0 && (
          <button type="button" className="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? "Ẩn link thợ" : "Link thợ"}
          </button>
        )}
        <CopyButton text={crewGroupMessage(brief, crew)} label="Copy nhanh Zalo" />
      </div>
      {open && (
        <div className="mt-3 flex flex-col divide-y divide-line rounded-lg border border-line">
          {crew.map((c) => (
            <div key={c.role} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <span className="chip bg-bg-alt">{CREW_ROLE_LABEL[c.role]}</span>
              <strong className="mr-auto text-sm">{c.name}</strong>
              <CopyButton text={c.link} label="Copy link" className="btn btn-primary btn-sm" />
              <CopyButton text={crewInviteMessage(brief, c.role, c.name, c.link)} label="Copy tin Zalo" />
              <a href={c.link} target="_blank" rel="noopener" className="btn btn-ghost btn-sm">
                Xem
              </a>
            </div>
          ))}
          <p className="px-3 py-2 text-xs text-muted">
            Mỗi người một link riêng. Trang của thợ không có tiền công. Thợ bấm “Xác nhận đã nhận lịch” thì ở đây hiện “Đã nhận”.
          </p>
        </div>
      )}
    </div>
  );
}
