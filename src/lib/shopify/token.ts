import { getAdminDb } from "@/lib/firebase/admin";
import { encrypt, decrypt } from "@/lib/crypto/encryption";
import type { DocumentData } from "firebase-admin/firestore";

/** Refresh a bit before the 1h expiry so in-flight requests don't hit a dead token. */
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

export interface ShopifyTokenResponse {
  access_token: string;
  scope?: string;
  expires_in?: number;
  refresh_token?: string;
  refresh_token_expires_in?: number;
}

export class ShopifyTokenError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ShopifyTokenError";
  }
}

function shopHost(domain: string): string {
  return domain.includes("myshopify.com") ? domain : `${domain}.myshopify.com`;
}

/** Firestore fields to persist for a token response (expiring offline token + refresh token). */
export function shopifyTokenFields(res: ShopifyTokenResponse): Record<string, unknown> {
  const now = Date.now();
  return {
    encryptedShopifyToken: encrypt(res.access_token),
    encryptedShopifyRefreshToken: res.refresh_token ? encrypt(res.refresh_token) : null,
    shopifyTokenExpiresAt: res.expires_in ? now + res.expires_in * 1000 : null,
    shopifyRefreshTokenExpiresAt: res.refresh_token_expires_in
      ? now + res.refresh_token_expires_in * 1000
      : null,
  };
}

/** Fields to clear when the Shopify connection is removed or no longer valid. */
export const CLEARED_SHOPIFY_TOKEN_FIELDS = {
  encryptedShopifyToken: null,
  encryptedShopifyRefreshToken: null,
  shopifyTokenExpiresAt: null,
  shopifyRefreshTokenExpiresAt: null,
};

/** Exchanges an OAuth authorization code for an expiring offline access token. */
export async function exchangeShopifyCode(
  shop: string,
  clientId: string,
  clientSecret: string,
  code: string,
): Promise<ShopifyTokenResponse> {
  const res = await fetch(`https://${shopHost(shop)}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: JSON.stringify({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      expiring: 1,
    }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new ShopifyTokenError(`Shopify token exchange failed (${res.status}): ${body}`, res.status);
  }
  const json = (await res.json()) as ShopifyTokenResponse;
  if (!json.access_token) throw new ShopifyTokenError("Shopify returned no access_token", 500);
  return json;
}

const inflight = new Map<string, Promise<string>>();

async function refreshToken(accountId: string): Promise<string> {
  const db = getAdminDb();
  const ref = db.collection("accounts").doc(accountId);
  // Re-read so we use the latest refresh token (another worker may have rotated it)
  const snap = await ref.get();
  const data = snap.data();
  if (!data?.encryptedShopifyToken) throw new ShopifyTokenError("Shopify not connected", 400);

  const expiresAt = data.shopifyTokenExpiresAt as number | null | undefined;
  if (!expiresAt || expiresAt - REFRESH_MARGIN_MS > Date.now()) {
    return decrypt(data.encryptedShopifyToken);
  }

  if (!data.encryptedShopifyRefreshToken || !data.shopifyClientId || !data.encryptedShopifyClientSecret) {
    throw new ShopifyTokenError("Shopify token expired and cannot be refreshed — reconnect the store", 401);
  }

  const res = await fetch(`https://${shopHost(data.shopifyDomain)}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: JSON.stringify({
      client_id: data.shopifyClientId,
      client_secret: decrypt(data.encryptedShopifyClientSecret),
      grant_type: "refresh_token",
      refresh_token: decrypt(data.encryptedShopifyRefreshToken),
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    // 400/401 are terminal per Shopify docs: the merchant must reconnect
    if (res.status === 400 || res.status === 401) {
      await ref.update(CLEARED_SHOPIFY_TOKEN_FIELDS);
    }
    throw new ShopifyTokenError(`Shopify token refresh failed (${res.status}): ${body}`, res.status);
  }

  const json = (await res.json()) as ShopifyTokenResponse;
  if (!json.access_token) throw new ShopifyTokenError("Shopify returned no access_token", 500);
  await ref.update(shopifyTokenFields(json));
  return json.access_token;
}

/**
 * Returns a valid Shopify Admin API access token for the account, refreshing the
 * expiring offline token (and persisting the rotated pair) when it's about to expire.
 */
export async function getShopifyAccessToken(accountId: string, data: DocumentData): Promise<string> {
  if (!data.encryptedShopifyToken) throw new ShopifyTokenError("Shopify not connected", 400);

  const expiresAt = data.shopifyTokenExpiresAt as number | null | undefined;
  // Legacy non-expiring tokens have no expiry stored
  if (!expiresAt || expiresAt - REFRESH_MARGIN_MS > Date.now()) {
    return decrypt(data.encryptedShopifyToken);
  }

  let pending = inflight.get(accountId);
  if (!pending) {
    pending = refreshToken(accountId).finally(() => inflight.delete(accountId));
    inflight.set(accountId, pending);
  }
  return pending;
}
