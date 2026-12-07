import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext } from "@/server/auth/session";
import { globalSearch } from "@/server/repositories/search";
import { errorMessage } from "@/lib/errors";

const querySchema = z.string().trim().min(2).max(80);

export async function GET(request: NextRequest) {
  const ctx = await getOrgContext();
  if (!ctx) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const parsed = querySchema.safeParse(request.nextUrl.searchParams.get("q") ?? "");
  if (!parsed.success) return NextResponse.json({ results: [] });

  try {
    const results = await globalSearch(await createClient(), ctx.organization.id, parsed.data);
    return NextResponse.json({ results }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: errorMessage(e) }, { status: 500 });
  }
}
