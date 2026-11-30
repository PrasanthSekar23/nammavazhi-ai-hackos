import { handleTeachBack } from "@/server/teach-back";

export const dynamic = "force-dynamic";

/** Teach-back evaluation (Round 2): rule-based by default; a reasoning model only when approved and configured. */
export function POST(request: Request): Promise<Response> {
  return handleTeachBack(request);
}
