#!/usr/bin/env node
/**
 * Remove de `page_visits` as visitas falsas gravadas por scanners de link de
 * e-mail (abrem cada link das campanhas num navegador automatizado) antes de o
 * tracker passar a exigir interação humana.
 *
 * Assinatura (todas as condições):
 *  - desktop, tela 1920x1080, sem referrer;
 *  - utm_source contendo "klaviyo";
 *  - sem conversão (resultado "lendo" ou "abandonou") e sem pedido;
 *  - criada antes de --before (padrão: agora).
 *
 * Por padrão roda em modo simulação (dry-run). Para apagar, use --apply.
 *
 *   pnpm analytics:cleanup-bots                                   # relatório
 *   pnpm analytics:cleanup-bots -- --apply                        # apaga
 *   pnpm analytics:cleanup-bots -- --before=2026-12-07T15:00:00Z  # limite de data
 */
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const APPLY = process.argv.includes("--apply");
const beforeArg = process.argv.find((a) => a.startsWith("--before="))?.slice("--before=".length);
const before = beforeArg ? new Date(beforeArg) : new Date();
if (Number.isNaN(before.getTime())) {
  console.error("Data inválida em --before.");
  process.exit(1);
}

initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  }),
});
const db = getFirestore();

function isScannerVisit(v) {
  return (
    v.device === "desktop" &&
    v.screen === "1920x1080" &&
    !v.referrer &&
    /klaviyo/i.test(v.utmSource ?? "") &&
    (v.outcome === "reading" || v.outcome === "abandoned") &&
    !v.orderId
  );
}

const snap = await db
  .collection("page_visits")
  .where("createdAt", "<", before)
  .select("device", "screen", "referrer", "utmSource", "outcome", "orderId", "accountId", "createdAt")
  .get();

const matches = snap.docs.filter((d) => isScannerVisit(d.data()));
const byAccount = {};
const byDay = {};
for (const d of matches) {
  const v = d.data();
  byAccount[v.accountId ?? "(sem loja)"] = (byAccount[v.accountId ?? "(sem loja)"] ?? 0) + 1;
  const day = v.createdAt.toDate().toISOString().slice(0, 10);
  byDay[day] = (byDay[day] ?? 0) + 1;
}

console.log(`Visitas analisadas: ${snap.size}`);
console.log(`Visitas de scanner encontradas: ${matches.length}`);
console.log("Por loja:", byAccount);
console.log("Por dia (UTC):", byDay);

if (!APPLY) {
  console.log("\nModo simulação: nada foi apagado. Rode com --apply para apagar.");
  process.exit(0);
}

const writer = db.bulkWriter();
for (const d of matches) writer.delete(d.ref);
await writer.close();
console.log(`\nApagadas: ${matches.length}`);
