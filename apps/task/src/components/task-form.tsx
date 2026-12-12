"use client";

import { useActionState, useState, useTransition } from "react";
import { deleteTask, saveTask } from "@/app/actions";
import type { Person, Task, TaskGroup } from "@/db/schema";
import { PACKAGE_KIND_LABEL, PACKAGE_KINDS, type PackageKind, type TaskKind } from "@/lib/task-kinds";
import { IconTrash } from "./icons";
import { MoneyInput } from "./money-input";

export type PartnerOption = { id: string; shopName: string; rateTraditional: number; rateReportage: number };

const DURATIONS = [
  { v: "", l: "1 giờ (mặc định)" },
  { v: "30", l: "30 phút" },
  { v: "90", l: "1,5 giờ" },
  { v: "120", l: "2 giờ" },
  { v: "180", l: "3 giờ" },
  { v: "240", l: "4 giờ" },
  { v: "360", l: "6 giờ" },
  { v: "480", l: "Cả buổi (8 giờ)" },
];

export function TaskForm({
  task,
  groups,
  people,
  next,
  defaultDate,
  partners = [],
  defaultPartnerId,
  linkedToContract = false,
}: {
  task?: Task | null;
  groups: TaskGroup[];
  people: Person[];
  next?: string;
  defaultDate?: string;
  partners?: PartnerOption[];
  defaultPartnerId?: string;
  /** Việc là buổi chụp của hợp đồng: tiền đã tính trong hợp đồng nên không có ô đơn giá */
  linkedToContract?: boolean;
}) {
  const [state, action, saving] = useActionState(saveTask, undefined);
  const [kind, setKind] = useState<TaskKind>(task?.kind ?? (defaultPartnerId ? "partner" : "studio"));
  const [partnerId, setPartnerId] = useState(task?.partnerId ?? defaultPartnerId ?? "");
  const [packageKind, setPackageKind] = useState<PackageKind | "">(task?.packageKind ?? "");
  const [price, setPrice] = useState(task?.price ?? 0);
  const [crewFee, setCrewFee] = useState(task?.crewFee ?? 0);
  const assigneeName = people.find((p) => p.id === task?.assigneeId)?.name ?? "";
  const isPartner = kind === "partner";

  const rateFor = (pid: string, pk: PackageKind | "") => {
    const p = partners.find((x) => x.id === pid);
    if (!p || !pk) return 0;
    return pk === "truyen_thong" ? p.rateTraditional : p.rateReportage;
  };
  /** Chọn tiệm / gói thì tự điền đơn giá theo trang Đối tác (vẫn sửa tay được). */
  const pickPartner = (pid: string, pk: PackageKind | "") => {
    setPartnerId(pid);
    setPackageKind(pk);
    const r = rateFor(pid, pk);
    if (r) setPrice(r);
  };
  const [groupId, setGroupId] = useState(task?.groupId ? String(task.groupId) : "");
  const [hasDate, setHasDate] = useState(Boolean(task?.dueDate ?? defaultDate));
  const [deleting, startDelete] = useTransition();
  const durationKnown = DURATIONS.some((d) => d.v === String(task?.durationMinutes ?? ""));

  return (
    <form action={action} className="flex flex-col gap-5">
      {task && <input type="hidden" name="id" value={task.id} />}
      {next && <input type="hidden" name="next" value={next} />}
      <input type="hidden" name="groupId" value={groupId} />
      <input type="hidden" name="kind" value={kind} />

      {!linkedToContract && (
        <div role="radiogroup" aria-label="Loại công việc" className="grid grid-cols-2 gap-2 rounded-2xl border border-line bg-surface p-1.5">
          {(
            [
              ["partner", "Việc cho đối tác", "Tiệm thuê MTK chụp"],
              ["studio", "Việc của tiệm", "Khách của MTK"],
            ] as const
          ).map(([k, label, sub]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={kind === k}
              onClick={() => setKind(k)}
              className={`rounded-xl px-3 py-2.5 text-left transition-colors ${kind === k ? "bg-inv text-on-inv" : "hover:bg-bg-alt"}`}
            >
              <span className="block text-sm font-semibold">{label}</span>
              <span className={`block text-xs ${kind === k ? "opacity-75" : "text-muted"}`}>{sub}</span>
            </button>
          ))}
        </div>
      )}

      {isPartner && (
        <fieldset className="card grid gap-4 p-4 sm:grid-cols-2">
          <legend className="sr-only">Đối tác</legend>
          <div>
            <label className="label" htmlFor="partnerId">Đối tác (tiệm) *</label>
            <select id="partnerId" name="partnerId" value={partnerId} onChange={(e) => pickPartner(e.target.value, packageKind)} required className="field">
              <option value="">— Chọn tiệm —</option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>{p.shopName}</option>
              ))}
            </select>
            {partners.length === 0 && <p className="mt-1 text-xs text-muted">Chưa có đối tác. Thêm ở mục Đối tác trước.</p>}
          </div>
          <div>
            <span className="label">Gói</span>
            <input type="hidden" name="packageKind" value={packageKind} />
            <div className="flex gap-2">
              {PACKAGE_KINDS.map((pk) => (
                <button
                  key={pk}
                  type="button"
                  onClick={() => pickPartner(partnerId, packageKind === pk ? "" : pk)}
                  className={`btn btn-sm flex-1 border ${packageKind === pk ? "bg-inv text-on-inv" : "border-line"}`}
                >
                  {PACKAGE_KIND_LABEL[pk]}
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="price">Đơn giá (tiệm trả MTK)</label>
            <MoneyInput id="price" name="price" value={price} onChange={setPrice} placeholder="Tự điền khi chọn gói" />
            <p className="mt-1 text-xs text-muted">Tự ghi vào công nợ của tiệm. Cộng vào doanh thu tháng khi tiệm đã thanh toán show này.</p>
            <PaidToggle defaultChecked={Boolean(task?.paidAt)} />
          </div>
        </fieldset>
      )}

      <div>
        <label className="label" htmlFor="title">{isPartner ? "Tên show (không bắt buộc)" : "Công việc *"}</label>
        <input
          id="title"
          name="title"
          required={!isPartner}
          defaultValue={task?.title ?? ""}
          placeholder={isPartner ? "Bỏ trống để tự đặt, VD: Phóng sự – Áo cưới Hoa Mai" : "VD: Chụp pre-wedding Hồ Trị An - Lan & Minh"}
          className="field text-base font-medium"
        />
      </div>

      <div className={isPartner ? "hidden" : ""}>
        <span className="label">Nhóm việc</span>
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => {
            const active = groupId === String(g.id);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroupId(active ? "" : String(g.id))}
                className="chip border px-3 py-1.5 text-[0.82rem]"
                style={
                  active
                    ? { background: g.color, color: "#fff", borderColor: g.color }
                    : { borderColor: "var(--color-line)", color: g.color }
                }
              >
                {g.name}
              </button>
            );
          })}
        </div>
      </div>

      <fieldset className="card grid gap-4 p-4 sm:grid-cols-3">
        <legend className="sr-only">Hạn</legend>
        <div>
          <label className="label" htmlFor="dueDate">Ngày</label>
          <input
            id="dueDate"
            name="dueDate"
            type="date"
            defaultValue={task?.dueDate ?? defaultDate ?? ""}
            onChange={(e) => setHasDate(Boolean(e.target.value))}
            className="field"
          />
        </div>
        <div>
          <label className="label" htmlFor="dueTime">Giờ (không bắt buộc)</label>
          <input id="dueTime" name="dueTime" type="time" defaultValue={task?.dueTime ?? ""} disabled={!hasDate} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="durationMinutes">Thời lượng</label>
          <select
            id="durationMinutes"
            name="durationMinutes"
            defaultValue={task?.durationMinutes ? String(task.durationMinutes) : ""}
            disabled={!hasDate}
            className="field"
          >
            {!durationKnown && task?.durationMinutes && (
              <option value={String(task.durationMinutes)}>{task.durationMinutes} phút</option>
            )}
            {DURATIONS.map((d) => (
              <option key={d.v} value={d.v}>{d.l}</option>
            ))}
          </select>
        </div>
      </fieldset>

      {!isPartner && (
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="customerName">Khách hàng</label>
          <input id="customerName" name="customerName" defaultValue={task?.customerName ?? ""} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="phone">Số điện thoại</label>
          <input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={task?.phone ?? ""} className="field" />
        </div>
        <fieldset className="card grid gap-3 p-4">
          <legend className="px-1 text-sm font-semibold">Cô dâu (Bride)</legend>
          <input name="brideName" aria-label="Tên cô dâu" defaultValue={task?.brideName ?? ""} placeholder="Tên cô dâu" className="field" />
          <input name="bridePhone" aria-label="SĐT cô dâu" type="tel" inputMode="tel" defaultValue={task?.bridePhone ?? ""} placeholder="Số điện thoại" className="field" />
          <input name="brideAddress" aria-label="Địa chỉ nhà cô dâu" defaultValue={task?.brideAddress ?? ""} placeholder="Địa chỉ / vị trí nhà cô dâu" className="field" />
        </fieldset>
        <fieldset className="card grid gap-3 p-4">
          <legend className="px-1 text-sm font-semibold">Chú rể (Groom)</legend>
          <input name="groomName" aria-label="Tên chú rể" defaultValue={task?.groomName ?? ""} placeholder="Tên chú rể" className="field" />
          <input name="groomPhone" aria-label="SĐT chú rể" type="tel" inputMode="tel" defaultValue={task?.groomPhone ?? ""} placeholder="Số điện thoại" className="field" />
          <input name="groomAddress" aria-label="Địa chỉ nhà chú rể" defaultValue={task?.groomAddress ?? ""} placeholder="Địa chỉ / vị trí nhà chú rể" className="field" />
        </fieldset>
        {!linkedToContract && (
          <div className="sm:col-span-2">
            <label className="label" htmlFor="price">Đơn giá</label>
            <MoneyInput id="price" name="price" value={price} onChange={setPrice} placeholder="VD: 8.000.000" />
            <p className="mt-1 text-xs text-muted">Cộng vào doanh thu tháng có ngày chụp khi khách đã thanh toán.</p>
            <PaidToggle defaultChecked={Boolean(task?.paidAt)} />
          </div>
        )}
      </div>
      )}

      <div>
        <label className="label" htmlFor="address">{isPartner ? "Địa chỉ" : "Địa điểm chụp khác (nếu có)"}</label>
        <input id="address" name="address" defaultValue={task?.address ?? ""} placeholder="Nơi chụp, nơi giao ảnh..." className="field" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="grid gap-4 sm:col-span-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="assigneeName">Người phụ trách (thợ)</label>
            <input
              id="assigneeName"
              name="assigneeName"
              list="people-names"
              autoComplete="off"
              defaultValue={assigneeName}
              placeholder="Gõ tên thợ, để trống nếu chưa giao"
              className="field"
            />
            <datalist id="people-names">
              {people
                .filter((p) => p.active)
                .map((p) => (
                  <option key={p.id} value={p.name}>{p.role ?? ""}</option>
                ))}
            </datalist>
          </div>
          <div>
            <label className="label" htmlFor="crewFee">Lương thợ</label>
            <MoneyInput id="crewFee" name="crewFee" value={crewFee} onChange={setCrewFee} placeholder="VD: 800.000" />
            <p className="mt-1 text-xs text-muted">Bấm Xong thì cộng vào mục Lương còn nợ.</p>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="status">Trạng thái</label>
          <select id="status" name="status" defaultValue={task?.status ?? "todo"} className="field">
            <option value="todo">Chờ làm</option>
            <option value="doing">Đang làm</option>
            <option value="done">Xong</option>
            <option value="cancelled">Đã huỷ</option>
          </select>
        </div>
        <div>
          <label className="label" htmlFor="priority">Mức độ</label>
          <select id="priority" name="priority" defaultValue={task?.priority ?? "normal"} className="field">
            <option value="normal">Bình thường</option>
            <option value="high">Gấp</option>
          </select>
        </div>
      </div>

      <div>
        <label className="label" htmlFor="description">Ghi chú</label>
        <textarea
          id="description"
          name="description"
          rows={5}
          defaultValue={task?.description ?? ""}
          placeholder="Gói chụp, giá, đã cọc, trang phục, yêu cầu riêng..."
          className="field"
        />
      </div>

      {state?.error && <p className="rounded-xl bg-danger-bg px-3 py-2 text-sm text-danger">{state.error}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="btn btn-primary min-w-36" disabled={saving}>
          {saving ? "Đang lưu..." : task ? "Lưu thay đổi" : "Thêm công việc"}
        </button>
        {task && (
          <button
            type="button"
            className="btn btn-danger ml-auto"
            disabled={deleting}
            onClick={() => {
              if (confirm("Xoá công việc này? Sự kiện trên Google Calendar (nếu có) cũng bị xoá.")) {
                startDelete(() => deleteTask(task.id));
              }
            }}
          >
            <IconTrash size={16} /> Xoá
          </button>
        )}
      </div>
    </form>
  );
}

/** Ô tích "Đã thanh toán": chưa tích thì show nằm ở mục Chưa thanh toán trên Tổng quan. */
function PaidToggle({ defaultChecked }: { defaultChecked: boolean }) {
  return (
    <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-sm has-[:checked]:border-ok has-[:checked]:bg-ok-bg">
      <input type="checkbox" name="paid" defaultChecked={defaultChecked} className="h-5 w-5 accent-[var(--color-ok)]" />
      <span>
        <strong className="font-semibold">Đã thanh toán</strong>
        <span className="block text-xs text-muted">Chưa tích thì show nằm ở mục &quot;Chưa thanh toán&quot; trên Tổng quan</span>
      </span>
    </label>
  );
}
