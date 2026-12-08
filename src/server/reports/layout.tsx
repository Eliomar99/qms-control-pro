import "server-only";
import type { ReactNode } from "react";
import { Document, Font, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { pdfText } from "./pdf-text";

// Sem hifenização automática (regras do inglês quebram palavras em português).
Font.registerHyphenationCallback((word) => [word]);

/** Imagem já baixada sob o RLS do usuário (PNG ou JPEG: formatos suportados pelo PDF). */
export interface PdfImage {
  data: Buffer;
  format: "png" | "jpg";
}

export interface ReportPhoto {
  image: PdfImage | null;
  fileName: string;
  caption: string | null;
}

export interface ReportHeader {
  orgName: string;
  orgDetail: string | null;
  logo: PdfImage | null;
  kind: string;
  code: string;
  title: string;
  status: string;
  generatedBy: string;
  generatedAt: string;
}

export const COLORS = {
  brand: "#153D32",
  brandMid: "#247653",
  ink: "#1C2925",
  muted: "#5B6B64",
  line: "#D9E1DD",
  surface: "#F5F7F6",
  danger: "#B42318",
  accent: "#C9650E",
};

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 56, paddingHorizontal: 36, fontFamily: "Helvetica", fontSize: 9.5, color: COLORS.ink, lineHeight: 1.35 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 2, borderBottomColor: COLORS.brand, paddingBottom: 10, marginBottom: 14 },
  orgBox: { flexDirection: "row", alignItems: "center", gap: 8, maxWidth: "60%" },
  logo: { width: 42, height: 42, objectFit: "contain" },
  orgName: { fontSize: 11, fontFamily: "Helvetica-Bold", color: COLORS.brand },
  orgDetail: { fontSize: 8, color: COLORS.muted },
  kind: { fontSize: 8, color: COLORS.muted, textAlign: "right", textTransform: "uppercase", letterSpacing: 0.6 },
  code: { fontSize: 12, fontFamily: "Helvetica-Bold", textAlign: "right" },
  title: { fontSize: 15, fontFamily: "Helvetica-Bold", color: COLORS.ink, lineHeight: 1.25, marginBottom: 6 },
  status: { alignSelf: "flex-start", fontSize: 8.5, fontFamily: "Helvetica-Bold", color: COLORS.brand, backgroundColor: "#E7F3EC", paddingVertical: 2, paddingHorizontal: 6, borderRadius: 3, marginBottom: 12 },
  section: { marginBottom: 14 },
  sectionTitle: { fontSize: 10, fontFamily: "Helvetica-Bold", color: COLORS.brand, borderBottomWidth: 0.75, borderBottomColor: COLORS.line, paddingBottom: 3, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.4 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  field: { width: "33.33%", paddingRight: 8, marginBottom: 6 },
  fieldWide: { width: "100%", marginBottom: 6 },
  label: { fontSize: 7.5, color: COLORS.muted, textTransform: "uppercase", letterSpacing: 0.3 },
  value: { fontSize: 9.5 },
  empty: { fontSize: 9.5, color: COLORS.muted, fontFamily: "Helvetica-Oblique" },
  tableHead: { flexDirection: "row", backgroundColor: COLORS.surface, borderBottomWidth: 0.75, borderBottomColor: COLORS.line, paddingVertical: 4 },
  tableRow: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: COLORS.line, paddingVertical: 4 },
  th: { fontSize: 7.5, fontFamily: "Helvetica-Bold", color: COLORS.muted, textTransform: "uppercase", paddingHorizontal: 4 },
  td: { fontSize: 9, paddingHorizontal: 4 },
  photos: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  photo: { width: 120 },
  photoImg: { width: 120, height: 90, objectFit: "cover", borderRadius: 2, borderWidth: 0.5, borderColor: COLORS.line },
  photoMissing: { width: 120, height: 90, backgroundColor: COLORS.surface, borderRadius: 2, justifyContent: "center", alignItems: "center", padding: 4 },
  photoCaption: { fontSize: 7, color: COLORS.muted, marginTop: 2 },
  footer: { position: "absolute", bottom: 24, left: 36, right: 36, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: COLORS.muted, borderTopWidth: 0.5, borderTopColor: COLORS.line, paddingTop: 6 },
  signatures: { flexDirection: "row", gap: 24, marginTop: 28 },
  signature: { flex: 1, borderTopWidth: 0.75, borderTopColor: COLORS.ink, paddingTop: 4, fontSize: 8, color: COLORS.muted, textAlign: "center" },
});

export function ReportDocument({ header, children }: { header: ReportHeader; children: ReactNode }) {
  return (
    <Document title={`${header.code} — ${pdfText(header.title)}`} author={pdfText(header.orgName)} creator="QMS CONTROL PRO" producer="QMS CONTROL PRO" language="pt-BR">
      <Page size="A4" style={s.page} wrap>
        <View style={s.header} fixed>
          <View style={s.orgBox}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do PDF não tem atributo alt */}
            {header.logo && <Image src={header.logo} style={s.logo} />}
            <View>
              <Text style={s.orgName}>{pdfText(header.orgName)}</Text>
              {header.orgDetail && <Text style={s.orgDetail}>{pdfText(header.orgDetail)}</Text>}
            </View>
          </View>
          <View>
            <Text style={s.kind}>{header.kind}</Text>
            <Text style={s.code}>{header.code}</Text>
          </View>
        </View>
        <Text style={s.title}>{pdfText(header.title)}</Text>
        <Text style={s.status}>{pdfText(header.status)}</Text>
        {children}
        <View style={s.footer} fixed>
          <Text>{pdfText(`QMS CONTROL PRO · Gerado por ${header.generatedBy} em ${header.generatedAt}`)}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export function Section({ title, children, breakable = true }: { title: string; children: ReactNode; breakable?: boolean }) {
  return (
    <View style={s.section} wrap={breakable}>
      <Text style={s.sectionTitle} minPresenceAhead={40}>{title}</Text>
      {children}
    </View>
  );
}

export function Fields({ items }: { items: { label: string; value: string | null | undefined; wide?: boolean }[] }) {
  return (
    <View style={s.grid}>
      {items.map((f) => (
        <View key={f.label} style={f.wide ? s.fieldWide : s.field}>
          <Text style={s.label}>{f.label}</Text>
          {f.value ? <Text style={s.value}>{pdfText(f.value)}</Text> : <Text style={s.empty}>—</Text>}
        </View>
      ))}
    </View>
  );
}

export function Paragraph({ children, empty = "Não registrado." }: { children: string | null | undefined; empty?: string }) {
  return children ? <Text style={s.value}>{pdfText(children)}</Text> : <Text style={s.empty}>{empty}</Text>;
}

export interface Column<T> {
  header: string;
  width: string;
  render: (row: T, index: number) => ReactNode;
}

export function Table<T>({ columns, rows, empty }: { columns: Column<T>[]; rows: T[]; empty: string }) {
  if (!rows.length) return <Text style={s.empty}>{empty}</Text>;
  return (
    <View>
      <View style={s.tableHead} fixed>
        {columns.map((c) => <Text key={c.header} style={[s.th, { width: c.width }]}>{c.header}</Text>)}
      </View>
      {rows.map((r, i) => (
        <View key={i} style={s.tableRow} wrap={false}>
          {columns.map((c) => <View key={c.header} style={{ width: c.width }}>{c.render(r, i)}</View>)}
        </View>
      ))}
    </View>
  );
}

export function Cell({ children, bold, color }: { children: string | null | undefined; bold?: boolean; color?: string }) {
  return <Text style={[s.td, bold ? { fontFamily: "Helvetica-Bold" } : {}, color ? { color } : {}]}>{pdfText(children) || "—"}</Text>;
}

export function Photos({ photos }: { photos: ReportPhoto[] }) {
  if (!photos.length) return null;
  return (
    <View style={s.photos}>
      {photos.map((p, i) => (
        <View key={i} style={s.photo} wrap={false}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do PDF não tem atributo alt */}
          {p.image ? <Image src={p.image} style={s.photoImg} /> : (
            <View style={s.photoMissing}><Text style={s.photoCaption}>{pdfText(`${p.fileName} (disponível no sistema)`)}</Text></View>
          )}
          <Text style={s.photoCaption}>{pdfText(p.caption ?? p.fileName)}</Text>
        </View>
      ))}
    </View>
  );
}

export function Signatures({ roles }: { roles: string[] }) {
  return (
    <View style={s.signatures} wrap={false}>
      {roles.map((r) => <Text key={r} style={s.signature}>{r}</Text>)}
    </View>
  );
}

export const textStyles = s;
