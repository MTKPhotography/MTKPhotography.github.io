"use client";

import { useActionState, useState, useTransition } from "react";
import { deleteTask, saveTask } from "@/app/actions";
import type { Person, Task, TaskGroup } from "@/db/schema";
import { IconTrash } from "./icons";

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
}: {
  task?: Task | null;
  groups: TaskGroup[];
  people: Person[];
  next?: string;
  defaultDate?: string;
}) {
  const [state, action, saving] = useActionState(saveTask, undefined);
  const [groupId, setGroupId] = useState(task?.groupId ? String(task.groupId) : "");
  const [hasDate, setHasDate] = useState(Boolean(task?.dueDate ?? defaultDate));
  const [deleting, startDelete] = useTransition();
  const durationKnown = DURATIONS.some((d) => d.v === String(task?.durationMinutes ?? ""));

  return (
    <form action={action} className="flex flex-col gap-5">
      {task && <input type="hidden" name="id" value={task.id} />}
      {next && <input type="hidden" name="next" value={next} />}
      <input type="hidden" name="groupId" value={groupId} />

      <div>
        <label className="label" htmlFor="title">Công việc *</label>
        <input
          id="title"
          name="title"
          required
          defaultValue={task?.title ?? ""}
          placeholder="VD: Chụp pre-wedding Hồ Trị An - Lan & Minh"
          className="field text-base font-medium"
          autoFocus={!task}
        />
      </div>

      <div>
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

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor="customerName">Khách hàng</label>
          <input id="customerName" name="customerName" defaultValue={task?.customerName ?? ""} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="phone">Số điện thoại</label>
          <input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={task?.phone ?? ""} className="field" />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="address">Địa chỉ</label>
        <input id="address" name="address" defaultValue={task?.address ?? ""} placeholder="Nơi chụp, nơi giao ảnh..." className="field" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="assigneeId">Người phụ trách</label>
          <select id="assigneeId" name="assigneeId" defaultValue={task?.assigneeId ? String(task.assigneeId) : ""} className="field">
            <option value="">— Chưa giao —</option>
            {people
              .filter((p) => p.active || p.id === task?.assigneeId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}{p.role ? ` · ${p.role}` : ""}
                </option>
              ))}
          </select>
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

      {state?.error && <p className="rounded-md bg-[#ecd9d5] px-3 py-2 text-sm text-danger">{state.error}</p>}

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
