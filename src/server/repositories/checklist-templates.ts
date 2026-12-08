import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { AppError, toAppError } from "@/lib/errors";
import type { TemplateValues } from "@/features/checklist-templates/schemas";

export interface TemplateListItem {
  id: string;
  name: string;
  inspection_type: string | null;
  description: string | null;
  is_active: boolean;
  updated_at: string;
  itemCount: number;
}

export interface TemplateItem {
  id: string;
  position: number;
  description: string;
  criterion: string | null;
}

export interface TemplateDetail extends Omit<TemplateListItem, "itemCount"> {
  items: TemplateItem[];
}

export async function listTemplates(supabase: ServerSupabase, orgId: string, opts: { activeOnly?: boolean } = {}): Promise<TemplateListItem[]> {
  let query = supabase
    .from("checklist_templates")
    .select("id, name, inspection_type, description, is_active, updated_at, items:checklist_template_items(count)")
    .eq("organization_id", orgId);
  if (opts.activeOnly) query = query.eq("is_active", true);
  const { data, error } = await query.order("name");
  if (error) throw toAppError(error, "templates.list");
  return (data ?? []).map(({ items, ...t }) => ({ ...t, itemCount: (items as unknown as { count: number }[])[0]?.count ?? 0 }));
}

export async function getTemplate(supabase: ServerSupabase, orgId: string, id: string): Promise<TemplateDetail | null> {
  const { data, error } = await supabase
    .from("checklist_templates")
    .select("id, name, inspection_type, description, is_active, updated_at, items:checklist_template_items(id, position, description, criterion)")
    .eq("organization_id", orgId)
    .eq("id", id)
    .order("position", { referencedTable: "items" })
    .order("created_at", { referencedTable: "items" })
    .maybeSingle();
  if (error) throw toAppError(error, "templates.get");
  return data as TemplateDetail | null;
}

export async function createTemplate(supabase: ServerSupabase, orgId: string, v: TemplateValues, items: { description: string; criterion: string | null }[] = []) {
  const { data, error } = await supabase.from("checklist_templates").insert({ organization_id: orgId, ...v }).select("id").single();
  if (error) throw toAppError(error, "templates.create");
  if (items.length) await addTemplateItems(supabase, orgId, data.id, items);
  return data.id;
}

export async function updateTemplate(supabase: ServerSupabase, orgId: string, id: string, v: TemplateValues) {
  const { data, error } = await supabase.from("checklist_templates").update(v).eq("organization_id", orgId).eq("id", id).select("id");
  if (error) throw toAppError(error, "templates.update");
  if (!data.length) throw new AppError("Modelo não encontrado ou sem permissão para alterá-lo.", "forbidden");
}

export async function deleteTemplate(supabase: ServerSupabase, orgId: string, id: string) {
  const { data, error } = await supabase.from("checklist_templates").delete().eq("organization_id", orgId).eq("id", id).select("id");
  if (error) throw toAppError(error, "templates.delete");
  if (!data.length) throw new AppError("Modelo não encontrado ou sem permissão para excluí-lo.", "forbidden");
}

export async function addTemplateItems(supabase: ServerSupabase, orgId: string, templateId: string, items: { description: string; criterion: string | null }[]) {
  const { data: last } = await supabase
    .from("checklist_template_items").select("position").eq("template_id", templateId).order("position", { ascending: false }).limit(1);
  const base = last?.[0]?.position ?? 0;
  const { error } = await supabase
    .from("checklist_template_items")
    .insert(items.map((it, i) => ({ organization_id: orgId, template_id: templateId, position: base + i + 1, ...it })));
  if (error) throw toAppError(error, "templates.addItems");
}

export async function deleteTemplateItem(supabase: ServerSupabase, orgId: string, itemId: string): Promise<string> {
  const { data, error } = await supabase
    .from("checklist_template_items").delete().eq("organization_id", orgId).eq("id", itemId).select("template_id");
  if (error) throw toAppError(error, "templates.deleteItem");
  if (!data.length) throw new AppError("Item não encontrado ou sem permissão.", "forbidden");
  return data[0].template_id;
}

/** Troca o item de posição com o vizinho (renumerando a lista). Retorna o modelo. */
export async function moveTemplateItem(supabase: ServerSupabase, orgId: string, itemId: string, direction: "up" | "down"): Promise<string> {
  const { data: item } = await supabase.from("checklist_template_items").select("template_id").eq("organization_id", orgId).eq("id", itemId).maybeSingle();
  if (!item) throw new AppError("Item não encontrado.", "not_found");
  const { data: list, error } = await supabase
    .from("checklist_template_items").select("id, position").eq("template_id", item.template_id).order("position").order("created_at");
  if (error) throw toAppError(error, "templates.listItems");
  const ids = list.map((r) => r.id);
  const i = ids.indexOf(itemId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= ids.length) return item.template_id;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  for (const [idx, id] of ids.entries()) {
    if (list.find((r) => r.id === id)!.position === idx + 1) continue;
    const { data, error: upError } = await supabase.from("checklist_template_items").update({ position: idx + 1 }).eq("id", id).select("id");
    if (upError) throw toAppError(upError, "templates.move");
    if (!data.length) throw new AppError("Sem permissão para alterar o modelo.", "forbidden");
  }
  return item.template_id;
}

export async function applyTemplate(supabase: ServerSupabase, inspectionId: string, templateId: string): Promise<number> {
  const { data, error } = await supabase.rpc("apply_checklist_template", { p_inspection_id: inspectionId, p_template_id: templateId });
  if (error) throw toAppError(error, "templates.apply");
  return data;
}
