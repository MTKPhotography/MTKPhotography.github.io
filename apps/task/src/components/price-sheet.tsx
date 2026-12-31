import "@fontsource-variable/hanken-grotesk/wght.css";
import "@fontsource-variable/imbue/standard.css";
import type { CSSProperties, ReactNode } from "react";
import type { PriceSheet } from "@/db/schema";
import css from "./price-sheet.module.css";

/** Trang sửa truyền vào đây để thay chữ bằng ô gõ được và thêm các nút. Trang khách không truyền gì. */
export type SheetEdit = {
  /** path: vị trí của ô trong bảng giá, vd "s.0.b.1.name" hoặc "s.0.b.1.i.2" */
  text: (path: string, value: string, hint: string) => ReactNode;
  line: (s: number, b: number, i: number) => ReactNode;
  blockBar: (s: number, b: number) => ReactNode;
  sectionBar: (s: number) => ReactNode;
  footer: ReactNode;
};

const two = (n: number) => String(n).padStart(2, "0");

/** Bố cục bảng giá dạng trang, dùng chung cho trang khách xem và trang sửa trong MTK Manager. */
export function PriceSheetView({ sheet, intro, edit, page }: { sheet: PriceSheet; intro: string; edit?: SheetEdit; page?: boolean }) {
  const t = (path: string, value: string, hint: string): ReactNode => (edit ? edit.text(path, value, hint) : value);
  const show = (value: string) => Boolean(edit || value);
  // Số thứ tự chỉ đánh cho phần có giá, không đánh cho phần ghi chú
  const numbers = sheet.sections.map((s, i) => (s.kind === "terms" ? "" : two(sheet.sections.slice(0, i + 1).filter((x) => x.kind !== "terms").length)));

  return (
    <div className={[css.sheet, page && css.page, edit && css.edit].filter(Boolean).join(" ")}>
      <header className={css.head}>
        <div className={css.wrap}>
          {show(sheet.brand) && <p className={css.brand}>{t("brand", sheet.brand, "Tên thương hiệu")}</p>}
          <h1>{t("heading", sheet.heading, "Tên trang")}</h1>
          {show(intro) && <p className={css.intro}>{t("intro", intro, "Lời giới thiệu (không bắt buộc)")}</p>}
        </div>
      </header>

      {sheet.sections.map((s, si) => {
        const at = `s.${si}`;
        return (
          <section key={si} className={`${css.section} ${s.kind === "fees" ? css.fees : s.kind === "terms" ? css.terms : ""}`}>
            <div className={`${css.wrap} ${css.cols}`}>
              <div className={css.left}>
                {numbers[si] && <div className={css.num}>{numbers[si]}</div>}
                {show(s.title) && <h2 className={s.note ? css.small : undefined}>{t(`${at}.title`, s.title, "Tên phần")}</h2>}
                {show(s.note) && <p className={css.note}>{t(`${at}.note`, s.note, "Ghi chú nhỏ (không bắt buộc)")}</p>}
                {edit?.sectionBar(si)}
              </div>

              {s.kind === "packages" && (
                <div className={`${css.right} ${css.grid}`}>
                  {s.blocks.map((b, bi) => (
                    <article key={bi} className={css.pkg}>
                      <header className={css.pkgHead}>
                        <div style={edit && { flex: 1 }}>
                          <h3>{t(`${at}.b.${bi}.name`, b.name, "Tên gói")}</h3>
                          {show(b.sub) && <p className={css.sub}>{t(`${at}.b.${bi}.sub`, b.sub, "Dòng nhỏ (không bắt buộc)")}</p>}
                        </div>
                        {show(b.price || b.tag) && (
                          <div className={css.money}>
                            <div className={css.price}>{t(`${at}.b.${bi}.price`, b.price, "Giá")}</div>
                            {show(b.tag) && <div className={css.tag}>{t(`${at}.b.${bi}.tag`, b.tag, "Nhãn (tuỳ chọn)")}</div>}
                          </div>
                        )}
                      </header>
                      <ul className={css.items}>
                        {b.items.map((it, i) => (
                          <li key={i}>
                            {t(`${at}.b.${bi}.i.${i}`, it, "Nội dung")}
                            {edit?.line(si, bi, i)}
                          </li>
                        ))}
                      </ul>
                      {edit?.blockBar(si, bi)}
                    </article>
                  ))}
                </div>
              )}

              {s.kind === "fees" && (
                <div className={`${css.right} ${css.feeBox}`}>
                  {s.blocks.slice(0, 1).map((b, bi) => {
                    const half = Math.floor(b.items.length / 2);
                    return (
                      <div key={bi}>
                        {show(b.sub) && <p className={`${css.sub} ${css.feeLabel}`}>{t(`${at}.b.${bi}.sub`, b.sub, "Nhãn, vd: CÁC TÙY CHỌN")}</p>}
                        <ul className={`${css.items} ${css.feeItems}`}>
                          {b.items.map((it, i) => (
                            <li key={i} style={{ "--c": i < half ? 1 : 2, "--r": (i < half ? i : i - half) + 1 } as CSSProperties}>
                              {t(`${at}.b.${bi}.i.${i}`, it, "Khoản phí và giá")}
                              {edit?.line(si, bi, i)}
                            </li>
                          ))}
                        </ul>
                        {edit?.blockBar(si, bi)}
                      </div>
                    );
                  })}
                </div>
              )}

              {s.kind === "terms" && (
                <div className={`${css.right} ${css.grid}`}>
                  {s.blocks.map((b, bi) => (
                    <div key={bi} className={css.term}>
                      {show(b.name) && <h3>{t(`${at}.b.${bi}.name`, b.name, "Tên mục")}</h3>}
                      {b.items.map((it, i) => (
                        <p key={i}>
                          {t(`${at}.b.${bi}.i.${i}`, it, "Nội dung")}
                          {edit?.line(si, bi, i)}
                        </p>
                      ))}
                      {edit?.blockBar(si, bi)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        );
      })}
      {edit?.footer}
    </div>
  );
}
