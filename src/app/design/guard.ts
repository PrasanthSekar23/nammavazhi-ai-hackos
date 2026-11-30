import "server-only";
import { notFound } from "next/navigation";
import { getRuntimeConfig } from "@/server/runtime";

/** The design preview is development-only: 404 unless NAMMAVAZHI_DESIGN_PREVIEW=1. */
export function requireDesignPreview(): void {
  if (!getRuntimeConfig().designPreview) notFound();
}
