import { NextRequest } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { resolveShopOwner } from "@/lib/analytics/shops";
import {
  MAX_PAYLOAD_BYTES,
  PAGE_VISITS_COLLECTION,
  isBotUserAgent,
  mergeVisit,
  sanitizePayload,
  storedFromData,
  visitFromPayload,
} from "@/lib/analytics/visits";

// Endpoint público do tracker.js (lojas Shopify em qualquer domínio).
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Max-Age": "86400",
};

function reply(status: number, body?: object) {
  if (!body) return new Response(null, { status, headers: CORS_HEADERS });
  return Response.json(body, { status, headers: CORS_HEADERS });
}

export function OPTIONS() {
  return reply(204);
}

export async function POST(req: NextRequest) {
  // Responde normalmente para não sinalizar o bloqueio, mas não grava nada.
  if (isBotUserAgent(req.headers.get("user-agent"))) return reply(204);

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_PAYLOAD_BYTES) return reply(413, { error: "payload_too_large" });

  let raw: unknown;
  try {
    // sendBeacon envia text/plain (evita preflight); fetch pode enviar JSON.
    const text = await req.text();
    if (text.length > MAX_PAYLOAD_BYTES) return reply(413, { error: "payload_too_large" });
    raw = JSON.parse(text);
  } catch {
    return reply(400, { error: "invalid_json" });
  }

  const result = sanitizePayload(raw);
  if (!result.ok) return reply(400, { error: result.error });
  const payload = result.payload;

  try {
    const db = getAdminDb();
    const ref = db.collection(PAGE_VISITS_COLLECTION).doc(payload.visitId);
    const owner = await resolveShopOwner(db, payload.shop).catch((err) => {
      console.error("[track] shop lookup failed", err);
      return null;
    });

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const now = new Date();
      if (!snap.exists) {
        tx.set(ref, {
          ...visitFromPayload(payload),
          accountId: owner?.accountId ?? null,
          ownerId: owner?.ownerId ?? null,
          createdAt: now,
          updatedAt: now,
        });
        return;
      }
      const data = snap.data() ?? {};
      const merged = mergeVisit(storedFromData(data), payload);
      tx.update(ref, {
        ...merged,
        // Loja cadastrada depois da primeira visita: vincula agora.
        ...(!data.accountId && owner
          ? { accountId: owner.accountId, ownerId: owner.ownerId }
          : {}),
        updatedAt: now,
      });
    });
  } catch (err) {
    console.error("[track] upsert failed", err);
    return reply(500, { error: "internal_error" });
  }

  return reply(204);
}
