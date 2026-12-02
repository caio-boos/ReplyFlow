import type { Firestore } from "firebase-admin/firestore";
import { normalizeShop } from "./visits";

interface ShopOwner {
  accountId: string;
  ownerId: string;
}

const TTL_MS = 5 * 60 * 1000;
let cache: { at: number; map: Map<string, ShopOwner> } | null = null;
let loading: Promise<Map<string, ShopOwner>> | null = null;

async function loadMap(db: Firestore): Promise<Map<string, ShopOwner>> {
  const snap = await db.collection("accounts").select("shopifyDomain", "userId").get();
  const map = new Map<string, ShopOwner>();
  for (const d of snap.docs) {
    const domain = normalizeShop(d.get("shopifyDomain"));
    const ownerId = d.get("userId");
    if (!domain || typeof ownerId !== "string" || map.has(domain)) continue;
    map.set(domain, { accountId: d.id, ownerId });
  }
  return map;
}

/**
 * Loja cadastrada com o domínio informado (`Shopify.shop`). Mapa em memória
 * com TTL curto para não ler `accounts` a cada evento do tracker.
 */
export async function resolveShopOwner(db: Firestore, shop: string): Promise<ShopOwner | null> {
  const now = Date.now();
  if (!cache || now - cache.at > TTL_MS) {
    loading ??= loadMap(db).finally(() => {
      loading = null;
    });
    cache = { at: now, map: await loading };
  }
  return cache.map.get(normalizeShop(shop)) ?? null;
}
