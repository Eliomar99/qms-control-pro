import Link from "next/link";

export function Pagination({ total, page, pageSize, href, noun = "registro(s)" }: {
  total: number;
  page: number;
  pageSize: number;
  href: (page: number) => string;
  noun?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex items-center justify-between border-t border-line px-4 py-3 text-xs text-ink-muted">
      <span>{total} {noun} · página {Math.min(page, pages)} de {pages}</span>
      <div className="flex gap-2">
        {page > 1 && <Link href={href(page - 1)} className="rounded-md border border-line px-3 py-1.5 hover:bg-brand-50">Anterior</Link>}
        {page < pages && <Link href={href(page + 1)} className="rounded-md border border-line px-3 py-1.5 hover:bg-brand-50">Próxima</Link>}
      </div>
    </div>
  );
}
