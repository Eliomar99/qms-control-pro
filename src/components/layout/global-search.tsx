"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, HardHat, Loader2, Search, User } from "lucide-react";
import { cn } from "@/lib/utils";

interface Result { kind: "project" | "document" | "member"; id: string; title: string; subtitle: string | null; href: string }
const ICONS = { project: HardHat, document: FileText, member: User };
const KIND_LABEL = { project: "Obra", document: "Documento", member: "Usuário" };
// As telas de detalhe de obras e documentos chegam nos próximos módulos;
// até lá o resultado é exibido, mas não navega para uma rota inexistente.
const NAVIGABLE = new Set<Result["kind"]>(["member"]);

export function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Result[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "error" | "done">("idle");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const controller = useRef<AbortController>(undefined);

  // Busca com debounce disparada pela digitação (sem setState dentro de efeitos).
  const search = (value: string) => {
    setQ(value);
    setOpen(true);
    clearTimeout(timer.current);
    controller.current?.abort();
    const term = value.trim();
    if (term.length < 2) {
      setResults([]);
      setState("idle");
      return;
    }
    setState("loading");
    timer.current = setTimeout(async () => {
      const c = new AbortController();
      controller.current = c;
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: c.signal });
        if (!res.ok) throw new Error();
        const json = (await res.json()) as { results: Result[] };
        setResults(json.results);
        setActive(0);
        setState("done");
      } catch (e) {
        if ((e as Error).name !== "AbortError") setState("error");
      }
    }, 250);
  };

  const go = (r: Result) => {
    if (!NAVIGABLE.has(r.kind)) return;
    setOpen(false);
    search("");
    router.push(r.href);
  };

  return (
    <div className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden />
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => search(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          if (e.key === "Enter" && results[active]) go(results[active]);
          if (e.key === "Escape") inputRef.current?.blur();
        }}
        placeholder="Buscar obras, documentos, usuários…"
        aria-label="Busca global"
        role="combobox"
        aria-expanded={open && q.trim().length >= 2}
        aria-controls="global-search-results"
        className="h-9 w-full rounded-lg border border-line bg-surface pl-9 pr-14 text-sm placeholder:text-ink-subtle focus:border-brand-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-600/20"
      />
      <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-white px-1.5 text-[10px] text-ink-subtle sm:block">Ctrl K</kbd>
      {open && q.trim().length >= 2 && (
        <div id="global-search-results" role="listbox" className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-xl border border-line bg-white shadow-xl animate-fade-in">
          {state === "loading" && <p className="flex items-center gap-2 px-4 py-3 text-sm text-ink-muted"><Loader2 className="size-4 animate-spin" /> Buscando…</p>}
          {state === "error" && <p className="px-4 py-3 text-sm text-red-600">Não foi possível realizar a busca.</p>}
          {state === "done" && results.length === 0 && <p className="px-4 py-3 text-sm text-ink-muted">Nenhum resultado para “{q.trim()}”.</p>}
          {state === "done" && results.length > 0 && (
            <ul className="max-h-80 overflow-y-auto py-1">
              {results.map((r, i) => {
                const Icon = ICONS[r.kind];
                return (
                  <li key={`${r.kind}-${r.id}`} role="option" aria-selected={i === active}>
                    <button onMouseDown={(e) => e.preventDefault()} onClick={() => go(r)} onMouseEnter={() => setActive(i)} className={cn("flex w-full items-center gap-3 px-4 py-2 text-left", i === active && "bg-brand-50")}>
                      <Icon className="size-4 text-brand-600" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{r.title}</span>
                        {r.subtitle && <span className="block truncate text-xs text-ink-muted">{r.subtitle}</span>}
                      </span>
                      <span className="text-[11px] text-ink-subtle">{KIND_LABEL[r.kind]}{!NAVIGABLE.has(r.kind) && " · em breve"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
