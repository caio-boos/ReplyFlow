/**
 * Normalizes whatever the merchant pastes (handle, myshopify domain, admin URL)
 * into the canonical `handle.myshopify.com` used by OAuth. Returns null when the
 * input can't be mapped (e.g. a custom storefront domain).
 */
export function normalizeShopDomain(input: string): string | null {
  const value = input.trim().toLowerCase();
  if (!value) return null;

  const admin = value.match(/admin\.shopify\.com\/store\/([a-z0-9][a-z0-9-]*)/);
  if (admin) return `${admin[1]}.myshopify.com`;

  const host = value.replace(/^https?:\/\//, "").split(/[/?#]/)[0];
  if (/^[a-z0-9][a-z0-9-]*$/.test(host)) return `${host}.myshopify.com`;
  if (/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(host)) return host;
  return null;
}

export function shopHandle(domain: string | null | undefined): string | null {
  return domain?.replace(/\.myshopify\.com$/i, "") || null;
}

/** Page in the store admin where custom apps are created. */
export function shopifyAppsUrl(domain: string | null | undefined): string {
  const handle = shopHandle(domain);
  return handle
    ? `https://admin.shopify.com/store/${handle}/settings/apps/development`
    : "https://admin.shopify.com";
}
