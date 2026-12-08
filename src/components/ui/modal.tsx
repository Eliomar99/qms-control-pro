"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/** Modal acessível baseado em <dialog> (foco, ESC e backdrop nativos). */
const SIZES = { md: "w-[min(92vw,30rem)]", lg: "w-[min(94vw,44rem)]", xl: "w-[min(96vw,64rem)]" } as const;

export function Modal({ open, onClose, title, description, children, footer, size = "md" }: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof SIZES;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby={titleId}
      className={`m-auto ${SIZES[size]} max-h-[92vh] rounded-xl border border-line bg-white p-0 text-ink shadow-xl backdrop:bg-brand-900/40 open:flex open:flex-col open:animate-fade-in`}
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <h2 id={titleId} className="text-base font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-ink-muted">{description}</p>}
        </div>
        <button type="button" onClick={onClose} className="rounded-md p-1 text-ink-subtle hover:bg-surface hover:text-ink" aria-label="Fechar">
          <X className="size-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      {footer && <div className="flex justify-end gap-2 border-t border-line bg-surface/60 px-5 py-3">{footer}</div>}
    </dialog>
  );
}
