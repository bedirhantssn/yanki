import { NextResponse } from "next/server";
import { requireMember } from "@/lib/space-access";
import { PERM } from "@/lib/permissions";
import { listAudit } from "@/lib/audit";

/** Denetim kaydı (son 50; ?before=<kimlik> ile daha eskiler). */
export async function GET(req: Request, ctx: RouteContext<"/api/spaces/[id]/audit">) {
  const a = await requireMember((await ctx.params).id, PERM.VIEW_AUDIT_LOG);
  if (a.error) return a.error;
  return NextResponse.json({ items: await listAudit(a.space.id, Number(new URL(req.url).searchParams.get("before")) || null) });
}
