"use client";

import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Modal } from "@/components/ui/modal";
import { Alert } from "@/components/ui/alert";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type OrgRole } from "@/lib/roles";
import { formatDate } from "@/lib/format";
import { inviteSchema, type InviteInput } from "../schemas";
import { inviteMemberAction } from "../actions";

export function InviteMemberDialog({ roles }: { roles: OrgRole[] }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [result, setResult] = useState<{ link: string; expiresAt: string; email: string }>();
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();
  const options = roles.filter((r) => r !== "owner");
  const { register, handleSubmit, reset, control, formState: { errors } } = useForm<InviteInput, unknown, z.output<typeof inviteSchema>>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { email: "", role: (options.includes("viewer") ? "viewer" : options[0]) as InviteInput["role"] },
  });
  const role = useWatch({ control, name: "role" });

  const close = () => {
    setOpen(false);
    setResult(undefined);
    setError(undefined);
    setCopied(false);
    reset();
  };

  const onSubmit = handleSubmit((values) => {
    setError(undefined);
    startTransition(async () => {
      const res = await inviteMemberAction(values);
      if (res.ok) setResult({ ...res.data, email: values.email });
      else setError(res.error);
    });
  });

  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={!options.length}><UserPlus className="size-4" /> Convidar usuário</Button>
      <Modal open={open} onClose={close} title={result ? "Convite criado" : "Convidar usuário"}
        description={result ? undefined : "O convidado receberá acesso com o perfil escolhido."}
        footer={result ? <Button onClick={close}>Concluir</Button> : (
          <>
            <Button variant="secondary" onClick={close}>Cancelar</Button>
            <Button type="submit" form="invite-form" loading={pending}>Gerar convite</Button>
          </>
        )}
      >
        {result ? (
          <div className="space-y-3">
            <Alert tone="success">
              Envie o link abaixo para <strong>{result.email}</strong>. Ele é pessoal, de uso único e válido até {formatDate(result.expiresAt)}.
              Se o convidado já tiver conta, ele também verá o convite nas notificações.
            </Alert>
            <div className="flex gap-2">
              <Input readOnly value={result.link} aria-label="Link do convite" onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
              <Button variant="secondary" onClick={async () => { await navigator.clipboard.writeText(result.link); setCopied(true); }} aria-label="Copiar link">
                {copied ? <Check className="size-4 text-brand-600" /> : <Copy className="size-4" />}
              </Button>
            </div>
            <p className="text-xs text-ink-subtle">Por segurança, o link não poderá ser exibido novamente. Se necessário, gere um novo convite.</p>
          </div>
        ) : (
          <form id="invite-form" onSubmit={onSubmit} className="space-y-4" noValidate>
            {error && <Alert tone="error">{error}</Alert>}
            <FormField label="E-mail" htmlFor="invite-email" error={errors.email?.message} required>
              <Input id="invite-email" type="email" autoFocus invalid={!!errors.email} {...register("email")} />
            </FormField>
            <FormField label="Perfil de acesso" htmlFor="invite-role" error={errors.role?.message} hint={role ? ROLE_DESCRIPTIONS[role] : undefined} required>
              <Select id="invite-role" {...register("role")}>
                {options.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </Select>
            </FormField>
          </form>
        )}
      </Modal>
    </>
  );
}
