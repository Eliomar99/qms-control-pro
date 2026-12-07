"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus, Trash2, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { updateLogoAction } from "../actions";

const ACCEPTED = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;

export function LogoUploader({ orgId, logoUrl, canEdit }: { orgId: string; logoUrl: string | null; canEdit: boolean }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(logoUrl);
  const [pending, startTransition] = useTransition();

  const upload = (file: File) => {
    if (!ACCEPTED.includes(file.type)) return toast("error", "Formato inválido. Use PNG, JPG ou WEBP.");
    if (file.size > MAX_BYTES) return toast("error", "O arquivo deve ter no máximo 2 MB.");
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${orgId}/logo-${crypto.randomUUID()}.${ext}`;
    startTransition(async () => {
      // Upload direto ao Storage: a política RLS garante que só administradores da empresa gravem na pasta dela.
      const { error } = await createClient().storage.from("organization-logos").upload(path, file, { contentType: file.type, upsert: false });
      if (error) return toast("error", "Não foi possível enviar o arquivo.");
      const res = await updateLogoAction(path);
      if (!res.ok) return toast("error", res.error);
      setPreview(URL.createObjectURL(file));
      toast("success", res.message ?? "Logo atualizado.");
    });
  };

  return (
    <div className="flex items-center gap-4">
      <div className="flex size-20 items-center justify-center overflow-hidden rounded-xl border border-line bg-surface">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL assinada temporária do Storage
          <img src={preview} alt="Logo da empresa" className="size-full object-contain" />
        ) : (
          <Building2 className="size-8 text-ink-subtle" aria-hidden />
        )}
      </div>
      {canEdit && (
        <div className="space-y-2">
          <input ref={input} type="file" accept={ACCEPTED.join(",")} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" loading={pending} onClick={() => input.current?.click()}><ImagePlus className="size-4" /> Enviar logo</Button>
            {preview && (
              <Button variant="ghost" size="sm" disabled={pending} onClick={() => startTransition(async () => {
                const res = await updateLogoAction(null);
                if (res.ok) { setPreview(null); toast("success", res.message ?? "Logo removido."); } else toast("error", res.error);
              })}><Trash2 className="size-4" /> Remover</Button>
            )}
          </div>
          <p className="text-xs text-ink-subtle">PNG, JPG ou WEBP · até 2 MB</p>
        </div>
      )}
    </div>
  );
}
