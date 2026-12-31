import { asc, eq, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { addOns, availability, items, people, servicePackages, timeOff, type AddOn, type ServicePackage } from "@/db/schema";
import {
  addTimeOffAction,
  deleteAddOnAction,
  deletePackageAction,
  deleteTimeOffAction,
  saveAddOnAction,
  saveAvailabilityAction,
  savePackageAction,
} from "@/app/catalog-actions";
import { ConfirmButton } from "@/components/confirm-button";
import { MoneyField } from "@/components/v2/money-field";
import { Avatar, Empty } from "@/components/ui/kit";
import { addDays, todayYmd } from "@/lib/dates";
import { formatVnd } from "@/lib/money";

const minutes = (m: number) => (m % 60 ? `${Math.floor(m / 60) ? `${Math.floor(m / 60)} giờ ` : ""}${m % 60} phút` : `${m / 60} giờ`);

// ======================= Gói chụp =======================

function PackageForm({ p, extras }: { p?: ServicePackage; extras: AddOn[] }) {
  return (
    <form action={savePackageAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={p?.id ?? ""} />
      <label className="sm:col-span-2">
        <span className="label">Tên gói *</span>
        <input name="name" className="field" defaultValue={p?.name ?? ""} required maxLength={120} placeholder="Phóng sự cưới trọn gói" />
      </label>
      <label className="sm:col-span-2">
        <span className="label">Mô tả (hiện cho khách trên trang đặt lịch)</span>
        <textarea name="description" className="field min-h-20" defaultValue={p?.description ?? ""} maxLength={2000} />
      </label>
      <label>
        <span className="label">Giá</span>
        <MoneyField name="defaultPrice" defaultValue={p?.defaultPrice ?? 0} />
      </label>
      <label>
        <span className="label">Thời lượng (phút)</span>
        <input name="durationMinutes" type="number" min={15} max={1440} step={15} className="field" defaultValue={p?.durationMinutes ?? 60} />
      </label>
      <label>
        <span className="label">Địa điểm</span>
        <select name="locationMode" className="field" defaultValue={p?.locationMode ?? "single"}>
          <option value="single">Một địa điểm</option>
          <option value="bride_groom">Nhà cô dâu + nhà chú rể</option>
        </select>
      </label>
      <label>
        <span className="label">Địa điểm điền sẵn</span>
        <input name="defaultLocation" className="field" defaultValue={p?.defaultLocation ?? ""} maxLength={300} placeholder="Studio MTK" />
      </label>
      <fieldset className="flex flex-col gap-2 text-sm sm:col-span-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="showOnBooking" defaultChecked={p?.showOnBooking ?? false} /> Hiện trên form đặt lịch của website
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="customerPicksTime" defaultChecked={p?.customerPicksTime ?? true} /> Khách tự chọn giờ (tắt: khách chỉ chọn ngày, studio gọi lại chốt giờ)
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="splittable" defaultChecked={p?.splittable ?? false} /> Gói có thể chia nhiều buổi
        </label>
      </fieldset>
      <label className="sm:col-span-2">
        <span className="label">Chăm sóc lại sau cưới (nhắc 6 tháng, 1 năm, dịp Tết)</span>
        <select name="careFollowUp" className="field" defaultValue={p?.careFollowUp ?? "auto"}>
          <option value="auto">Tự nhận theo tên gói (cưới, pre-wedding, phóng sự, đính hôn…)</option>
          <option value="yes">Có, luôn nhắc chăm sóc lại</option>
          <option value="no">Không nhắc</option>
        </select>
      </label>
      <label>
        <span className="label">Đặt trước ít nhất (ngày)</span>
        <input name="minNoticeDays" type="number" min={0} max={365} className="field" defaultValue={p?.minNoticeDays ?? 1} />
      </label>
      <label>
        <span className="label">Đặt xa nhất (ngày tới)</span>
        <input name="maxAdvanceDays" type="number" min={1} max={730} className="field" defaultValue={p?.maxAdvanceDays ?? 365} />
      </label>
      {extras.length > 0 && (
        <fieldset className="sm:col-span-2">
          <span className="label">Dịch vụ thêm khách được chọn kèm</span>
          <div className="flex flex-wrap gap-2">
            {extras.map((x) => (
              <label key={x.id} className="chip cursor-pointer gap-1.5">
                <input type="checkbox" name="addOnIds" value={x.id} defaultChecked={p?.addOnIds.includes(x.id)} />
                {x.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {p && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="hidden" name="active" value="off" />
          <input type="checkbox" name="active" value="on" defaultChecked={p.active} /> Đang dùng (bỏ chọn để ẩn khỏi form tạo lịch chụp)
        </label>
      )}
      <button className="btn btn-primary sm:col-span-2">{p ? "Lưu gói" : "Thêm gói"}</button>
    </form>
  );
}

export async function PackagesSection() {
  const db = await getDb();
  const [list, extras] = await Promise.all([db.select().from(servicePackages).orderBy(asc(servicePackages.sortOrder), asc(servicePackages.id)), db.select().from(addOns).orderBy(asc(addOns.sortOrder))]);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Gói chụp dùng khi tạo lịch chụp (tự điền giá, thời lượng, địa điểm) và hiện trên form đặt lịch của website nếu bật.</p>
      <details className="card p-4" open={list.length === 0}>
        <summary className="cursor-pointer font-semibold">+ Thêm gói chụp</summary>
        <div className="mt-4">
          <PackageForm extras={extras} />
        </div>
      </details>
      {list.map((p) => (
        <details key={p.id} className={`card p-4 ${p.active ? "" : "opacity-60"}`}>
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
            <span>
              <span className="block font-semibold">{p.name}</span>
              <span className="text-xs text-muted">
                {minutes(p.durationMinutes)}
                {p.defaultLocation && ` · ${p.defaultLocation}`}
                {p.showOnBooking && " · trên website"}
                {!p.active && " · đã ẩn"}
              </span>
            </span>
            <span className="font-semibold tabular-nums">{formatVnd(p.defaultPrice)}</span>
          </summary>
          <div className="mt-4 border-t border-line pt-4">
            <PackageForm p={p} extras={extras} />
            <form action={deletePackageAction.bind(null, p.id)} className="mt-3">
              <ConfirmButton message={`Xoá gói "${p.name}"? Lịch chụp cũ vẫn giữ tên gói.`} className="text-sm text-danger">
                Xoá gói
              </ConfirmButton>
            </form>
          </div>
        </details>
      ))}
    </div>
  );
}

// ======================= Dịch vụ thêm =======================

function AddOnForm({ x, stock }: { x?: AddOn; stock: { id: number; name: string }[] }) {
  return (
    <form action={saveAddOnAction} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="id" value={x?.id ?? ""} />
      <label>
        <span className="label">Tên *</span>
        <input name="name" className="field" defaultValue={x?.name ?? ""} required maxLength={120} placeholder="Album in 30x30, thêm 1 giờ chụp…" />
      </label>
      <label>
        <span className="label">Đơn vị</span>
        <input name="unit" className="field" defaultValue={x?.unit ?? "lần"} maxLength={20} />
      </label>
      <label className="sm:col-span-2">
        <span className="label">Mô tả</span>
        <input name="description" className="field" defaultValue={x?.description ?? ""} maxLength={1000} />
      </label>
      <label>
        <span className="label">Giá bán / đơn vị</span>
        <MoneyField name="price" defaultValue={x?.price ?? 0} />
      </label>
      <label>
        <span className="label">Chi phí studio / đơn vị</span>
        <MoneyField name="cost" defaultValue={x?.cost ?? 0} />
      </label>
      <label>
        <span className="label">Số lượng tối đa khách chọn</span>
        <input name="maxQty" type="number" min={1} max={100} className="field" defaultValue={x?.maxQty ?? 1} />
      </label>
      <label>
        <span className="label">Cộng thêm thời gian (phút)</span>
        <input name="extraMinutes" type="number" min={0} max={600} step={15} className="field" defaultValue={x?.extraMinutes ?? 0} />
      </label>
      {stock.length > 0 && (
        <label className="sm:col-span-2">
          <span className="label">Gắn món đồ trong Kho đồ (để biết đồ đang bận)</span>
          <select name="itemId" className="field" defaultValue={x?.itemId ?? ""}>
            <option value="">Không gắn</option>
            {stock.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {x && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="hidden" name="active" value="off" />
          <input type="checkbox" name="active" value="on" defaultChecked={x.active} /> Đang dùng
        </label>
      )}
      <button className="btn btn-primary sm:col-span-2">{x ? "Lưu" : "Thêm dịch vụ"}</button>
    </form>
  );
}

export async function AddOnsSection() {
  const db = await getDb();
  const [list, stock] = await Promise.all([db.select().from(addOns).orderBy(asc(addOns.sortOrder), asc(addOns.id)), db.select({ id: items.id, name: items.name }).from(items).orderBy(asc(items.name))]);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">Dịch vụ bán kèm buổi chụp. Chi phí studio được trừ khi tính thu nhập ròng.</p>
      <details className="card p-4" open={list.length === 0}>
        <summary className="cursor-pointer font-semibold">+ Thêm dịch vụ</summary>
        <div className="mt-4">
          <AddOnForm stock={stock} />
        </div>
      </details>
      {list.map((x) => (
        <details key={x.id} className={`card p-4 ${x.active ? "" : "opacity-60"}`}>
          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
            <span>
              <span className="block font-semibold">{x.name}</span>
              <span className="text-xs text-muted">
                Chi phí {formatVnd(x.cost)} / {x.unit}
                {x.maxQty > 1 && ` · tối đa ${x.maxQty}`}
              </span>
            </span>
            <span className="font-semibold tabular-nums">
              {formatVnd(x.price)} / {x.unit}
            </span>
          </summary>
          <div className="mt-4 border-t border-line pt-4">
            <AddOnForm x={x} stock={stock} />
            <form action={deleteAddOnAction.bind(null, x.id)} className="mt-3">
              <ConfirmButton message={`Xoá "${x.name}"? Lịch chụp đã có vẫn giữ dòng dịch vụ.`} className="text-sm text-danger">
                Xoá dịch vụ
              </ConfirmButton>
            </form>
          </div>
        </details>
      ))}
      {list.length === 0 && <Empty title="Chưa có dịch vụ thêm">Ví dụ: in album, thêm giờ chụp, makeup người nhà, thuê váy.</Empty>}
    </div>
  );
}

// ======================= Lịch làm việc =======================

const WD = ["", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];

export async function AvailabilitySection() {
  const db = await getDb();
  const today = todayYmd();
  const [staff, rows, off] = await Promise.all([
    db.select().from(people).where(eq(people.active, true)).orderBy(asc(people.name)),
    db.select().from(availability),
    db.select().from(timeOff).where(gte(timeOff.toDate, addDays(today, -7))).orderBy(asc(timeOff.fromDate)),
  ]);
  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">
        Giờ làm hằng tuần của từng người. Dùng để cảnh báo &quot;Không ai rảnh&quot; khi tạo lịch chụp và để website chỉ cho khách chọn giờ còn trống. Chưa đặt lịch cho ai thì MTK Manager không cảnh báo.
      </p>
      {staff.map((p) => {
        const mine = rows.filter((r) => r.personId === p.id);
        const set = mine.length > 0;
        return (
          <details key={p.id} className="card p-4">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-semibold">
                <Avatar name={p.name} color={p.color} />
                {p.name}
              </span>
              <span className="text-xs text-muted">
                {set
                  ? mine
                      .filter((r) => r.enabled)
                      .sort((a, b) => a.weekday - b.weekday)
                      .map((r) => `${WD[r.weekday].replace("Thứ ", "T").replace("Chủ nhật", "CN")} ${r.start}–${r.end}`)
                      .join(" · ") || "Nghỉ cả tuần"
                  : "Chưa đặt"}
              </span>
            </summary>
            <form action={saveAvailabilityAction} className="mt-4 flex flex-col gap-2 border-t border-line pt-4">
              <input type="hidden" name="personId" value={p.id} />
              {[1, 2, 3, 4, 5, 6, 7].map((wd) => {
                const r = mine.find((x) => x.weekday === wd);
                return (
                  <div key={wd} className="flex flex-wrap items-center gap-2 text-sm">
                    <label className="flex w-28 items-center gap-2">
                      <input type="checkbox" name={`on${wd}`} defaultChecked={r ? r.enabled : !set && wd <= 6} />
                      {WD[wd]}
                    </label>
                    <input type="time" name={`start${wd}`} defaultValue={r?.start ?? "08:00"} className="field w-auto" aria-label={`${WD[wd]} bắt đầu`} />
                    <span className="text-muted">–</span>
                    <input type="time" name={`end${wd}`} defaultValue={r?.end ?? "18:00"} className="field w-auto" aria-label={`${WD[wd]} kết thúc`} />
                  </div>
                );
              })}
              <button className="btn btn-primary mt-2 self-start">Lưu lịch của {p.name}</button>
            </form>
          </details>
        );
      })}

      <section className="card p-4 sm:p-5">
        <h2 className="mb-3 font-semibold">Ngày nghỉ</h2>
        <ul className="mb-4 flex flex-col gap-2 text-sm">
          {off.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-2 rounded-xl bg-bg-alt px-3 py-2">
              <span>
                <span className="font-medium">{staff.find((s) => s.id === o.personId)?.name ?? "—"}</span> · {o.fromDate.split("-").reverse().join("/")}
                {o.toDate !== o.fromDate && ` → ${o.toDate.split("-").reverse().join("/")}`}
                {o.note && <span className="text-muted"> · {o.note}</span>}
              </span>
              <form action={deleteTimeOffAction.bind(null, o.id)}>
                <button className="px-1.5 text-muted hover:text-danger" aria-label="Xoá">
                  ×
                </button>
              </form>
            </li>
          ))}
          {off.length === 0 && <li className="text-muted">Chưa có ngày nghỉ sắp tới.</li>}
        </ul>
        <form action={addTimeOffAction} className="grid gap-2 sm:grid-cols-[1fr_auto_auto_1fr_auto]">
          <select name="personId" className="field" required aria-label="Người nghỉ">
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input type="date" name="from" className="field" required defaultValue={today} aria-label="Từ ngày" />
          <input type="date" name="to" className="field" aria-label="Đến ngày" />
          <input name="note" className="field" placeholder="Lý do (không bắt buộc)" maxLength={200} />
          <button className="btn btn-ghost">Thêm</button>
        </form>
      </section>
    </div>
  );
}
