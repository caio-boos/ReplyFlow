import { NextRequest, NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { decrypt } from "@/lib/crypto/encryption";
import {
  exchangeShopifyCode,
  shopifyTokenFields,
  type ShopifyTokenResponse,
} from "@/lib/shopify/token";
import crypto from "crypto";

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const code = searchParams.get("code");
  const shop = searchParams.get("shop");
  const state = searchParams.get("state");
  const hmac = searchParams.get("hmac");

  const errorRedirect = (reason: string) =>
    NextResponse.redirect(
      new URL(`/accounts?shopify=error&reason=${reason}`, req.nextUrl.origin),
    );

  if (!code || !shop || !state || !hmac) return errorRedirect("missing_params");

  // Decode state → accountId
  let accountId: string;
  try {
    accountId = Buffer.from(state, "base64url").toString("utf8");
    if (!accountId) throw new Error("empty accountId");
  } catch {
    return errorRedirect("invalid_state");
  }

  // Load per-account credentials from Firestore
  const db = getAdminDb();
  const doc = await db.collection("accounts").doc(accountId).get();
  if (!doc.exists) return errorRedirect("account_not_found");

  const data = doc.data()!;
  const clientId = data.shopifyClientId as string | null;
  const encryptedSecret = data.encryptedShopifyClientSecret as string | null;

  if (!clientId || !encryptedSecret)
    return errorRedirect("missing_credentials");

  let clientSecret: string;
  try {
    clientSecret = decrypt(encryptedSecret);
  } catch {
    return errorRedirect("invalid_secret");
  }

  // Verify Shopify HMAC signature using per-account secret
  const params = new URLSearchParams(searchParams);
  params.delete("hmac");
  params.sort();
  const digest = crypto
    .createHmac("sha256", clientSecret)
    .update(params.toString())
    .digest("hex");
  if (digest !== hmac) return errorRedirect("invalid_hmac");

  // Exchange code for an expiring offline access token (+ refresh token)
  let tokenData: ShopifyTokenResponse;
  try {
    tokenData = await exchangeShopifyCode(shop, clientId, clientSecret, code);
  } catch (err) {
    console.error("[shopify/callback]", err);
    return errorRedirect("token_exchange_failed");
  }

  await db
    .collection("accounts")
    .doc(accountId)
    .update({
      shopifyDomain: shop,
      ...shopifyTokenFields(tokenData),
    });

  return NextResponse.redirect(
    new URL("/accounts?shopify=connected", req.nextUrl.origin),
  );
}
