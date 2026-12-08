import type { Database } from "@/types/database";

type Enums = Database["public"]["Enums"];
export type InspectionStatus = Enums["inspection_status"];
export type InspectionResult = Enums["inspection_result"];
export type ItemResult = Enums["inspection_item_result"];
type Tone = "neutral" | "brand" | "lime" | "accent" | "danger";

export const INSPECTION_TYPES = [
  "concrete", "formwork", "reinforcement", "masonry", "finishing", "waterproofing",
  "electrical", "plumbing", "safety", "materials", "other",
] as const;
export type InspectionType = (typeof INSPECTION_TYPES)[number];

export const INSPECTION_TYPE_LABELS: Record<InspectionType, string> = {
  concrete: "Concretagem",
  formwork: "Fôrmas e escoramento",
  reinforcement: "Armação",
  masonry: "Alvenaria",
  finishing: "Acabamento",
  waterproofing: "Impermeabilização",
  electrical: "Instalações elétricas",
  plumbing: "Instalações hidráulicas",
  safety: "Segurança do trabalho",
  materials: "Recebimento de materiais",
  other: "Outra",
};

export const INSPECTION_STATUSES = ["scheduled", "in_progress", "completed", "canceled"] as const satisfies readonly InspectionStatus[];
export const INSPECTION_STATUS_LABELS: Record<InspectionStatus, string> = {
  scheduled: "Programada",
  in_progress: "Em execução",
  completed: "Concluída",
  canceled: "Cancelada",
};
export const INSPECTION_STATUS_TONES: Record<InspectionStatus, Tone> = {
  scheduled: "neutral",
  in_progress: "accent",
  completed: "brand",
  canceled: "neutral",
};
export const INSPECTION_RESULT_LABELS: Record<InspectionResult, string> = { approved: "Aprovada", rejected: "Reprovada" };
export const INSPECTION_RESULT_TONES: Record<InspectionResult, Tone> = { approved: "lime", rejected: "danger" };

export const ITEM_RESULTS = ["conforming", "nonconforming", "not_applicable"] as const satisfies readonly ItemResult[];
export const ITEM_RESULT_LABELS: Record<ItemResult, string> = {
  pending: "Pendente",
  conforming: "Conforme",
  nonconforming: "Não conforme",
  not_applicable: "Não se aplica",
};
export const ITEM_RESULT_TONES: Record<ItemResult, Tone> = {
  pending: "neutral",
  conforming: "lime",
  nonconforming: "danger",
  not_applicable: "neutral",
};

/** Checklists sugeridos (ponto de partida editável; o usuário ajusta os itens). */
export const CHECKLIST_TEMPLATES: Partial<Record<InspectionType, { description: string; criterion?: string }[]>> = {
  concrete: [
    { description: "Nota fiscal e traço conferem com o pedido", criterion: "fck e slump conforme projeto" },
    { description: "Abatimento (slump test) dentro da especificação", criterion: "Valor especificado ± tolerância" },
    { description: "Moldagem de corpos de prova", criterion: "NBR 5738" },
    { description: "Lançamento e adensamento sem segregação" },
    { description: "Cura iniciada após a concretagem", criterion: "Mínimo de 7 dias de cura úmida" },
  ],
  formwork: [
    { description: "Dimensões e prumo das fôrmas conforme projeto" },
    { description: "Escoramento contraventado e apoiado em base firme" },
    { description: "Estanqueidade das juntas" },
    { description: "Aplicação de desmoldante" },
  ],
  reinforcement: [
    { description: "Bitolas e quantidades conforme projeto" },
    { description: "Espaçamento entre barras", criterion: "Tolerância de ± 1 cm" },
    { description: "Cobrimento garantido por espaçadores", criterion: "Conforme classe de agressividade" },
    { description: "Armaduras limpas e sem corrosão" },
  ],
  masonry: [
    { description: "Prumo e nível das fiadas", criterion: "Desvio máximo de 3 mm/m" },
    { description: "Espessura das juntas de argamassa", criterion: "10 mm ± 3 mm" },
    { description: "Amarração nos encontros e vergas/contravergas executadas" },
  ],
  waterproofing: [
    { description: "Superfície limpa, seca e regularizada" },
    { description: "Número de demãos / camadas conforme especificação" },
    { description: "Teste de estanqueidade (lâmina d'água 72 h)" },
  ],
  safety: [
    { description: "Uso de EPI pelos trabalhadores" },
    { description: "Guarda-corpos e proteções coletivas instalados" },
    { description: "Sinalização e isolamento de áreas de risco" },
    { description: "Documentação de trabalho em altura (PT/APR)" },
  ],
  materials: [
    { description: "Nota fiscal confere com o pedido de compra" },
    { description: "Certificado de qualidade do lote" },
    { description: "Integridade da embalagem e do material" },
    { description: "Armazenamento adequado após o recebimento" },
  ],
};
