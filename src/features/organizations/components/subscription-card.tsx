import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { formatBytes, formatCurrencyCents, formatDate } from "@/lib/format";

const STATUS: Record<string, { label: string; tone: "brand" | "lime" | "accent" | "danger" }> = {
  trialing: { label: "Em teste", tone: "lime" },
  active: { label: "Ativa", tone: "brand" },
  past_due: { label: "Pagamento pendente", tone: "accent" },
  canceled: { label: "Cancelada", tone: "danger" },
  incomplete: { label: "Incompleta", tone: "danger" },
};

interface Props {
  subscription: {
    status: string;
    trial_ends_at: string | null;
    current_period_end: string | null;
    plan: { name: string; price_cents: number; max_users: number | null; max_projects: number | null; max_storage_mb: number | null } | null;
  } | null;
  usage: { members: number; projects: number; storageBytes: number | null };
}

function Usage({ label, used, max, format = String }: { label: string; used: number; max: number | null; format?: (n: number) => string }) {
  const pct = max ? Math.min(100, Math.round((used / max) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs"><span className="text-ink-muted">{label}</span><span className="tabular-nums font-medium">{format(used)} / {max === null ? "ilimitado" : format(max)}</span></div>
      {max && <div className="mt-1.5 h-1.5 rounded-full bg-surface"><div className={pct >= 90 ? "h-full rounded-full bg-accent" : "h-full rounded-full bg-brand-600"} style={{ width: `${pct}%` }} /></div>}
    </div>
  );
}

export function SubscriptionCard({ subscription, usage }: Props) {
  const st = subscription ? STATUS[subscription.status] : undefined;
  return (
    <Card id="assinatura">
      <CardHeader title="Assinatura" description="Plano contratado e consumo de licenças" action={st && <Badge tone={st.tone}>{st.label}</Badge>} />
      <CardBody className="space-y-4">
        {!subscription?.plan ? (
          <p className="text-sm text-ink-muted">Nenhuma assinatura encontrada.</p>
        ) : (
          <>
            <div>
              <p className="text-lg font-semibold">{subscription.plan.name}</p>
              <p className="text-sm text-ink-muted">{formatCurrencyCents(subscription.plan.price_cents)} / mês</p>
              {subscription.status === "trialing" && subscription.trial_ends_at && <p className="mt-1 text-xs text-ink-muted">Teste até {formatDate(subscription.trial_ends_at)}</p>}
              {subscription.status === "active" && subscription.current_period_end && <p className="mt-1 text-xs text-ink-muted">Próxima renovação em {formatDate(subscription.current_period_end)}</p>}
            </div>
            <Usage label="Usuários (inclui convites pendentes no momento do convite)" used={usage.members} max={subscription.plan.max_users} />
            <Usage label="Obras" used={usage.projects} max={subscription.plan.max_projects} />
            {usage.storageBytes !== null && (
              <Usage label="Armazenamento (documentos e evidências)" used={usage.storageBytes} format={formatBytes}
                max={subscription.plan.max_storage_mb === null ? null : subscription.plan.max_storage_mb * 1024 * 1024} />
            )}
            <p className="border-t border-line pt-3 text-xs text-ink-subtle">A contratação e troca de plano por meio de gateway de pagamento serão habilitadas na etapa de cobrança.</p>
          </>
        )}
      </CardBody>
    </Card>
  );
}
