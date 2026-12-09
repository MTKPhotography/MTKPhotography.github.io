import type { Metadata } from "next";
import { AlbumForm } from "@/components/album-form";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Tạo album" };

export default function NewAlbumPage() {
  return (
    <div className="max-w-3xl">
      <PageHeader eyebrow="Giao ảnh cho khách" title="Tạo album" />
      <AlbumForm />
    </div>
  );
}
