import type { Metadata } from "next";
import { FilesPage } from "@/features/files/FilesPage";

export const metadata: Metadata = { title: "파일" };

/** /files — open a folder on this Mac and read or edit its files (Chromium browsers only). */
export default function Page() {
  return <FilesPage />;
}
