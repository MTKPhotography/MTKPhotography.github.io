"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { moveBookingAction } from "@/app/v2-actions";
import { IconClock, IconPin, IconPlus } from "@/components/icons";
import type { BoardCard } from "@/lib/v2/bookings";

type Col = { id: number; name: string; color: string; isDelivered: boolean };
const vnd = new Intl.NumberFormat("vi-VN");
const WD = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function dayLabel(d: string | null) {
  if (!d) return "Chưa có ngày";
  const dt = new Date(`${d}T00:00:00`);
  return `${WD[dt.getDay()]}, ${dt.getDate()} thg ${dt.getMonth() + 1}`;
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function CardBody({ c, color }: { c: BoardCard; color?: string }) {
  const due = c.total - c.paid;
  return (
    <>
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <span className="font-medium" style={{ color }}>{dayLabel(c.date)}</span>
        {c.kind === "partner" && <span className="chip px-2 py-0 text-[0.65rem]">Đối tác</span>}
      </div>
      <p className="mt-1 leading-snug font-semibold">{c.title}</p>
      {c.clientName && <p className="text-sm text-muted">{c.clientName}</p>}
      {(c.time || c.address) && (
        <div className="mt-2 space-y-0.5 text-xs text-muted">
          {c.time && (
            <p className="flex items-center gap-1.5">
              <IconClock size={13} /> {c.time}
              {c.endTime ? `–${c.endTime}` : ""}
              {c.sessions > 1 ? ` · ${c.sessions} buổi` : ""}
            </p>
          )}
          {c.address && (
            <p className="flex items-center gap-1.5 truncate">
              <IconPin size={13} /> <span className="truncate">{c.address}</span>
            </p>
          )}
        </div>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        {c.total > 0 ? (
          due <= 0 ? (
            <span className="text-xs font-medium text-ok">Đã thanh toán · {vnd.format(c.total)} ₫</span>
          ) : c.paid > 0 ? (
            <span className="text-xs font-medium text-warn">Đã cọc · còn {vnd.format(due)} ₫</span>
          ) : (
            <span className="text-xs font-medium text-danger">Chưa thanh toán · {vnd.format(c.total)} ₫</span>
          )
        ) : (
          <span className="text-xs text-muted">Chưa có giá</span>
        )}
        {c.assignee && (
          <span
            title={c.assignee.name}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-bg-alt text-[0.65rem] font-bold"
            style={c.assignee.color ? { background: c.assignee.color, color: "#09090b" } : undefined}
          >
            {initials(c.assignee.name)}
          </span>
        )}
      </div>
    </>
  );
}

function SortableCard({ c, color }: { c: BoardCard; color: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: c.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.35 : 1 }}
      {...attributes}
      {...listeners}
      className="touch-manipulation select-none"
    >
      <Link
        href={`/lich-chup/${c.id}`}
        draggable={false}
        className="block rounded-2xl border border-line bg-surface p-3 transition-colors hover:border-line-hover"
        style={{ borderLeft: `3px solid ${color}` }}
      >
        <CardBody c={c} color={color} />
      </Link>
    </div>
  );
}

function Column({ col, cards, canCreate }: { col: Col; cards: BoardCard[]; canCreate: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col-${col.id}` });
  const sum = cards.reduce((a, c) => a + c.total, 0);
  return (
    <section className="flex w-[82vw] max-w-[19rem] shrink-0 snap-start flex-col sm:w-72 xl:w-auto xl:max-w-none xl:min-w-56 xl:flex-1 xl:shrink">
      <header className="mb-2 flex items-center justify-between gap-2 px-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: col.color }} />
          <h2 className="truncate text-sm font-semibold">{col.name}</h2>
          <span className="rounded-full bg-bg-alt px-2 text-xs">{cards.length}</span>
        </div>
        {canCreate && (
          <Link href={`/lich-chup/moi?milestone=${col.id}`} className="rounded-lg p-1 text-muted hover:bg-bg-alt hover:text-ink" aria-label={`Tạo lịch chụp trong cột ${col.name}`}>
            <IconPlus size={17} />
          </Link>
        )}
      </header>
      {sum > 0 && <p className="mb-2 px-1 text-xs text-muted">{vnd.format(sum)} ₫{col.isDelivered ? " · tính vào Đã thu" : ""}</p>}
      <div
        ref={setNodeRef}
        className={`flex min-h-40 flex-1 flex-col gap-2 rounded-2xl border border-dashed p-2 transition-colors ${isOver ? "border-accent bg-accent/5" : "border-transparent bg-bg-alt/50"}`}
      >
        <SortableContext items={cards.map((c) => c.id)} strategy={verticalListSortingStrategy}>
          {cards.map((c) => (
            <SortableCard key={c.id} c={c} color={col.color} />
          ))}
        </SortableContext>
        {cards.length === 0 && <p className="m-auto px-4 py-6 text-center text-xs text-muted">Kéo lịch chụp vào đây</p>}
      </div>
    </section>
  );
}

export function KanbanBoard({ milestones, cards: initial, canCreate }: { milestones: Col[]; cards: BoardCard[]; canCreate: boolean }) {
  const router = useRouter();
  const [, start] = useTransition();
  const first = milestones[0]?.id ?? 0;
  const group = (list: BoardCard[]) => {
    const m = new Map<number, BoardCard[]>(milestones.map((c) => [c.id, []]));
    for (const c of list) (m.get(c.milestoneId ?? first) ?? m.get(first))?.push(c);
    return m;
  };
  const [cols, setCols] = useState(() => group(initial));
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    // Dữ liệu mới từ máy chủ (sau khi lưu / lọc): cập nhật bảng.
    setSeen(initial);
    setCols(group(initial));
  }
  const [activeId, setActiveId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [startCol, setStartCol] = useState<number | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const colOf = (id: string): number | null => {
    if (id.startsWith("col-")) return Number(id.slice(4));
    for (const [k, list] of cols) if (list.some((c) => c.id === id)) return k;
    return null;
  };
  const active = useMemo(() => [...cols.values()].flat().find((c) => c.id === activeId) ?? null, [cols, activeId]);

  const onStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id));
    setStartCol(colOf(String(e.active.id)));
  };
  const onOver = (e: DragOverEvent) => {
    const from = colOf(String(e.active.id));
    const to = e.over ? colOf(String(e.over.id)) : null;
    if (from === null || to === null || from === to) return;
    setCols((prev) => {
      const next = new Map(prev);
      const src = [...next.get(from)!];
      const dst = [...next.get(to)!];
      const i = src.findIndex((c) => c.id === e.active.id);
      const [card] = src.splice(i, 1);
      const overIndex = dst.findIndex((c) => c.id === e.over!.id);
      dst.splice(overIndex >= 0 ? overIndex : dst.length, 0, { ...card, milestoneId: to });
      next.set(from, src);
      next.set(to, dst);
      return next;
    });
  };
  const onEnd = (e: DragEndEvent) => {
    const id = String(e.active.id);
    setActiveId(null);
    const col = colOf(id);
    if (col === null || !e.over) return;
    let list = cols.get(col)!;
    const oldIndex = list.findIndex((c) => c.id === id);
    const overIndex = list.findIndex((c) => c.id === e.over!.id);
    if (overIndex >= 0 && overIndex !== oldIndex) {
      list = arrayMove(list, oldIndex, overIndex);
      setCols((prev) => new Map(prev).set(col, list));
    }
    if (col === startCol && (overIndex < 0 || overIndex === oldIndex)) return;
    const target = milestones.find((m) => m.id === col);
    start(async () => {
      const res = await moveBookingAction(id, col, list.map((c) => c.id));
      if (res && "error" in res && res.error) {
        setToast(res.error);
        setCols(group(initial));
      } else if (res && "gained" in res && res.gained) {
        setToast(
          res.gained > 0
            ? `Đã giao: cộng ${vnd.format(res.gained)} ₫ vào Đã thu`
            : `Chuyển khỏi ${milestones.find((m) => m.id === startCol)?.name ?? "Đã giao"}: trừ ${vnd.format(-res.gained)} ₫ khỏi Đã thu`,
        );
      } else if (target) setToast(`Đã chuyển sang ${target.name}`);
      router.refresh();
      setTimeout(() => setToast(null), 3500);
    });
  };

  return (
    <>
      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onStart} onDragOver={onOver} onDragEnd={onEnd} onDragCancel={() => setActiveId(null)}>
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-6 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
          {milestones.map((m) => (
            <Column key={m.id} col={m} cards={cols.get(m.id) ?? []} canCreate={canCreate} />
          ))}
        </div>
        <DragOverlay>
          {active && (
            <div className="w-72 rotate-2 rounded-2xl border border-accent bg-surface p-3 shadow-2xl shadow-black/40">
              <CardBody c={active} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
      {toast && (
        <div role="status" className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2 rounded-full bg-inv px-4 py-2 text-sm font-medium text-on-inv shadow-lg lg:bottom-8">
          {toast}
        </div>
      )}
    </>
  );
}
