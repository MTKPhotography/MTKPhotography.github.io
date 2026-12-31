"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { deletePriceListAction, savePriceSheetAction, type SavedSheet } from "@/app/price-actions";
import { ConfirmButton } from "@/components/confirm-button";
import { CopyButton } from "@/components/copy-button";
import { priceLink } from "@/lib/price-link";
import { PriceSheetView } from "@/components/price-sheet";
import type { PriceSheet, SheetBlock, SheetSection } from "@/db/schema";
import css from "./price-sheet.module.css";

const block = (kind: SheetSection["kind"]): SheetBlock => ({ name: "", price: "", sub: "", tag: "", items: kind === "packages" ? ["", "", ""] : [""] });
const WORD = { packages: "gói", fees: "danh sách", terms: "mục" } as const;

function swap<T>(list: T[], i: number, d: -1 | 1) {
  [list[i], list[i + d]] = [list[i + d], list[i]];
}

/** Ghi chữ vào đúng ô theo path ("s.0.b.1.i.2" = phần 0, khối 1, dòng 2). */
function write(v: SavedSheet, path: string, value: string) {
  const [head, s, key, b, field, i] = path.split(".");
  if (head === "intro") v.intro = value;
  else if (head === "brand" || head === "heading") v.sheet[head] = value;
  else {
    const section = v.sheet.sections[Number(s)];
    if (key === "title" || key === "note") section[key] = value;
    else {
      const target = section.blocks[Number(b)];
      if (field === "i") target.items[Number(i)] = value;
      else target[field as "name" | "price" | "sub" | "tag"] = value;
    }
  }
}

/** Sửa bảng giá dạng trang ngay trên trang: bấm vào chữ nào gõ chữ đó, bố cục giống hệt trang khách xem. */
export function PriceSheetEditor({ id, site, otherSlugs, initial }: { id: number; site: string; otherSlugs: string[]; initial: SavedSheet }) {
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [active, setActive] = useState("");
  const [status, setStatus] = useState<{ error?: string; ok?: boolean }>({});
  const [saving, start] = useTransition();
  const root = useRef<HTMLDivElement>(null);
  const [focusTo, setFocusTo] = useState<{ path: string } | null>(null);
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);

  // Thêm hoặc chuyển dòng xong thì con trỏ nằm sẵn ở ô đó
  useEffect(() => {
    if (focusTo) root.current?.querySelector<HTMLTextAreaElement>(`[data-path="${focusTo.path}"]`)?.focus();
  }, [focusTo]);

  // Chưa lưu mà đóng trang hoặc bấm sang mục khác thì hỏi lại
  useEffect(() => {
    if (!dirty) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.("a[href]");
      if (!a || a.getAttribute("target") === "_blank" || e.ctrlKey || e.metaKey) return;
      if (!confirm("Bạn chưa lưu bảng giá. Rời trang sẽ mất phần vừa sửa. Vẫn rời đi?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    addEventListener("beforeunload", ask);
    document.addEventListener("click", click, true);
    return () => {
      removeEventListener("beforeunload", ask);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);

  const change = (fn: (draft: SavedSheet) => void, focus = "") => {
    const draft = structuredClone(v);
    fn(draft);
    if (focus) {
      setActive(focus);
      setFocusTo({ path: focus });
    }
    setStatus({});
    setV(draft);
  };
  const changeSheet = (fn: (sections: PriceSheet["sections"]) => void, focus = "") => change((d) => fn(d.sheet.sections), focus);

  const addLine = (s: number, b: number, at: number) => changeSheet((all) => all[s].blocks[b].items.splice(at, 0, ""), `s.${s}.b.${b}.i.${at}`);
  const addSection = (kind: SheetSection["kind"]) =>
    changeSheet(
      (all) => all.push({ kind, title: "", note: "", blocks: kind === "packages" ? [block(kind), block(kind)] : [block(kind)] }),
      `s.${v.sheet.sections.length}.title`,
    );

  const save = () => {
    const sent = JSON.stringify(v);
    setStatus({});
    start(async () => {
      try {
        const res = await savePriceSheetAction({ id, ...v });
        if ("error" in res) return setStatus({ error: res.error });
        setSaved(res.saved);
        // Đang lưu mà gõ thêm thì giữ chữ vừa gõ, vẫn báo còn phần chưa lưu
        setV((now) => (JSON.stringify(now) === sent ? res.saved : now));
        setActive("");
        setStatus({ ok: true });
      } catch {
        setStatus({ error: "Chưa lưu được. Bạn kiểm tra mạng rồi bấm Lưu lại nhé, phần vừa sửa vẫn còn trên trang." });
      }
    });
  };

  const tool = (label: string, title: string, onClick: () => void, o: { off?: boolean; del?: boolean } = {}) => (
    <button type="button" className={`${css.tool} ${o.del ? css.del : ""}`} aria-label={title} title={title} disabled={o.off} onClick={onClick}>
      {label}
    </button>
  );

  const link = priceLink(site, saved.slug, otherSlugs);

  return (
    <div className="space-y-5" ref={root}>
      <p className="text-sm text-muted">Bấm vào chữ nào để sửa chữ đó. Ô để trống thì khách không nhìn thấy. Sửa xong nhớ bấm Lưu.</p>

      <PriceSheetView
        sheet={v.sheet}
        intro={v.intro}
        edit={{
          text: (path, value, hint) => {
            const line = path.match(/^s\.(\d+)\.b\.(\d+)\.i\.(\d+)$/);
            return (
              <span className={css.cell}>
                <span aria-hidden="true">{(value || hint) + "\u200b"}</span>
                <textarea
                  rows={1}
                  data-path={path}
                  aria-label={hint}
                  placeholder={hint}
                  value={value}
                  onFocus={() => setActive(path)}
                  onChange={(e) => change((d) => write(d, path, path === "intro" ? e.target.value : e.target.value.replace(/\s*\n\s*/g, " ")))}
                  onKeyDown={(e) => {
                    // Đang gõ dấu tiếng Việt thì Enter là của bộ gõ
                    if (e.key !== "Enter" || path === "intro" || e.nativeEvent.isComposing) return;
                    e.preventDefault();
                    if (line) addLine(+line[1], +line[2], +line[3] + 1);
                  }}
                />
              </span>
            );
          },
          line: (s, b, i) => {
            if (active !== `s.${s}.b.${b}.i.${i}`) return null;
            const n = v.sheet.sections[s].blocks[b].items.length;
            const go = (d: -1 | 1) => changeSheet((all) => swap(all[s].blocks[b].items, i, d), `s.${s}.b.${b}.i.${i + d}`);
            return (
              <span className={css.float}>
                {tool("↑", "Đưa dòng lên", () => go(-1), { off: i === 0 })}
                {tool("↓", "Đưa dòng xuống", () => go(1), { off: i === n - 1 })}
                {tool("Xoá dòng", "Xoá dòng này", () => (setActive(""), changeSheet((all) => all[s].blocks[b].items.splice(i, 1))), { del: true })}
              </span>
            );
          },
          blockBar: (s, b) => {
            const { kind, blocks } = v.sheet.sections[s];
            const word = WORD[kind];
            const name = blocks[b].name || `${word} này`;
            const go = (d: -1 | 1) => (setActive(""), changeSheet((all) => swap(all[s].blocks, b, d)));
            return (
              <div className={css.bar}>
                {tool("+ Thêm dòng", `Thêm dòng vào ${name}`, () => addLine(s, b, blocks[b].items.length))}
                {kind !== "fees" && (
                  <>
                    {tool("←", `Đưa ${name} lên trước`, () => go(-1), { off: b === 0 })}
                    {tool("→", `Đưa ${name} ra sau`, () => go(1), { off: b === blocks.length - 1 })}
                    {tool(
                      `Xoá ${word}`,
                      `Xoá ${name}`,
                      () => {
                        if (!confirm(`Xoá ${name}?`)) return;
                        setActive("");
                        changeSheet((all) => all[s].blocks.splice(b, 1));
                      },
                      { del: true },
                    )}
                  </>
                )}
              </div>
            );
          },
          sectionBar: (s) => {
            const { kind, title, blocks } = v.sheet.sections[s];
            const name = title || "phần này";
            const go = (d: -1 | 1) => (setActive(""), changeSheet((all) => swap(all, s, d)));
            return (
              <div className={css.bar}>
                {(kind !== "fees" || blocks.length === 0) &&
                  tool(`+ Thêm ${WORD[kind]}`, `Thêm ${WORD[kind]} vào ${name}`, () =>
                    changeSheet((all) => all[s].blocks.push(block(kind)), `s.${s}.b.${blocks.length}.${kind === "fees" ? "sub" : "name"}`),
                  )}
                {tool("↑", `Đưa phần ${name} lên`, () => go(-1), { off: s === 0 })}
                {tool("↓", `Đưa phần ${name} xuống`, () => go(1), { off: s === v.sheet.sections.length - 1 })}
                {tool(
                  "Xoá phần",
                  `Xoá phần ${name}`,
                  () => {
                    if (!confirm(`Xoá cả phần ${name} và mọi nội dung bên trong?`)) return;
                    setActive("");
                    changeSheet((all) => all.splice(s, 1));
                  },
                  { del: true },
                )}
              </div>
            );
          },
          footer: (
            <div className={css.addAll}>
              <div className={`${css.wrap} ${css.bar}`} style={{ marginTop: 0 }}>
                <span>Thêm phần mới ở cuối:</span>
                {tool("+ Phần gói chụp", "Thêm phần gói chụp", () => addSection("packages"))}
                {tool("+ Phần danh sách phí", "Thêm phần danh sách phí", () => addSection("fees"))}
                {tool("+ Phần ghi chú", "Thêm phần ghi chú", () => addSection("terms"))}
              </div>
            </div>
          ),
        }}
      />

      <section className="card grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
        <label className="block">
          <span className="label">Tên trong mục Báo giá *</span>
          <input className="field" value={v.name} onChange={(e) => change((d) => void (d.name = e.target.value))} />
        </label>
        <label className="block">
          <span className="label">Đuôi link gửi khách</span>
          <input className="field" value={v.slug} onChange={(e) => change((d) => void (d.slug = e.target.value))} />
          {v.slug.trim() !== saved.slug && (
            <span className="mt-1 block text-xs text-warn">Đổi đuôi link thì các link cũ đã gửi khách sẽ không mở được nữa.</span>
          )}
        </label>
        <form action={deletePriceListAction}>
          <input type="hidden" name="id" value={id} />
          <ConfirmButton message={`Xoá bảng giá ${saved.name}? Link đã gửi khách sẽ không mở được nữa.`} className="btn btn-danger btn-sm">
            Xoá bảng giá
          </ConfirmButton>
        </form>
      </section>

      {/* Chừa chỗ bên phải trên điện thoại cho nút tròn + của MTK Manager */}
      <div className="card sticky bottom-20 z-20 flex flex-wrap items-center gap-2 p-3 pr-20 max-sm:gap-1.5 shadow-lg lg:bottom-4 lg:pr-3">
        <button type="button" className="btn btn-primary max-sm:px-3 max-sm:text-sm" onClick={save} disabled={saving || !dirty}>
          {saving ? "Đang lưu…" : dirty ? "Lưu" : "Đã lưu"}
        </button>
        <a href={`/bang-gia/${saved.slug}`} target="_blank" rel="noopener" className="btn btn-ghost max-sm:px-3 max-sm:text-sm">
          Xem thử
        </a>
        <CopyButton text={link} label="Copy link" className="btn btn-ghost max-sm:px-3 max-sm:text-sm" />
        <p aria-live="polite" className={`text-sm ${status.error ? "w-full text-danger" : "text-muted"}`}>
          {status.error ?? (dirty ? "Có phần chưa lưu" : status.ok ? "Khách mở link sẽ thấy bản này" : "")}
        </p>
      </div>
    </div>
  );
}
