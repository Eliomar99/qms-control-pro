"use client";

import { useRouter } from "next/navigation";
import { Archive } from "lucide-react";
import { obsoleteDocumentAction } from "../actions";
import { ReasonDialog } from "@/components/ui/reason-dialog";

export function ObsoleteDocumentButton({ documentId }: { documentId: string }) {
  const router = useRouter();
  return (
    <ReasonDialog triggerSize="md" trigger={<><Archive className="size-4" /> Tornar obsoleto</>} title="Tornar documento obsoleto"
      description="O documento deixa de ser vigente e fica somente leitura. Todo o histórico é preservado."
      label="Motivo" confirmLabel="Tornar obsoleto" confirmVariant="danger"
      onConfirm={(reason) => obsoleteDocumentAction(documentId, reason)} onDone={() => router.refresh()} />
  );
}
