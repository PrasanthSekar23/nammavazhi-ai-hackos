import { NextResponse } from "next/server";
import { describeProviders } from "@/providers/registry";
import { liveGuards } from "@/server/live-budget";
import { getProviders, getRuntimeConfig } from "@/server/runtime";

export const dynamic = "force-dynamic";

/**
 * Reports which provider implementations are active and, in live mode, the estimated spend
 * against the approved credit limit. Never includes credentials or their status.
 */
export function GET() {
  const config = getRuntimeConfig();
  return NextResponse.json(
    {
      status: "ok",
      phase: "round-2",
      ...describeProviders(getProviders()),
      ...(config.mode === "live" ? { liveBudget: liveGuards(config.liveCreditLimit).budget.status() } : {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
