import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { errorMessage } from "@/lib/errors";
import type { Permission } from "@/lib/roles";
import { getOrgContext } from "@/server/auth/session";
import { getNc } from "@/server/repositories/non-conformities";
import { getInspection } from "@/server/repositories/inspections";
import { getAudit } from "@/server/repositories/internal-audits";
import { logReport } from "@/server/reports/data";
import { ncReport } from "@/server/reports/nc-report";
import { inspectionReport } from "@/server/reports/inspection-report";
import { auditReport } from "@/server/reports/audit-report";

const KINDS = {
  "non-conformities": { permission: "ncs.read", entity: "non_conformity" },
  inspections: { permission: "inspections.read", entity: "inspection" },
  "internal-audits": { permission: "quality_audits.read", entity: "quality_audit" },
} as const satisfies Record<string, { permission: Permission; entity: string }>;

const paramsSchema = z.object({ kind: z.enum(Object.keys(KINDS) as [keyof typeof KINDS]), id: z.uuid() });

/**
 * Relatório em PDF gerado sob demanda, com os dados lidos sob o RLS do usuário.
 * A geração fica registrada na trilha de auditoria.
 */
export async function GET(_request: NextRequest, { params }: RouteContext<"/api/reports/[kind]/[id]">) {
  const ctx = await getOrgContext();
  if (!ctx) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return NextResponse.json({ error: "Relatório não encontrado." }, { status: 404 });
  const { kind, id } = parsed.data;
  const cfg = KINDS[kind];
  if (!ctx.permissions.has(cfg.permission)) return NextResponse.json({ error: "Sem permissão." }, { status: 403 });

  try {
    const supabase = await createClient();
    const orgId = ctx.organization.id;
    let doc: React.ReactElement | null = null;
    let code = "";
    if (kind === "non-conformities") {
      const nc = await getNc(supabase, orgId, id);
      if (nc) { doc = await ncReport(supabase, ctx, nc); code = nc.code; }
    } else if (kind === "inspections") {
      const ins = await getInspection(supabase, orgId, id);
      if (ins) { doc = await inspectionReport(supabase, ctx, ins); code = ins.code; }
    } else {
      const audit = await getAudit(supabase, orgId, id);
      if (audit) { doc = await auditReport(supabase, ctx, audit); code = audit.code; }
    }
    if (!doc) return NextResponse.json({ error: "Registro não encontrado." }, { status: 404 });

    const pdf = await renderToBuffer(doc as Parameters<typeof renderToBuffer>[0]);
    await logReport(supabase, orgId, cfg.entity, id);
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${code}.pdf"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 500 });
  }
}
