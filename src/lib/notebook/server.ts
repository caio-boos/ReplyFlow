import "server-only";
import { NextRequest, NextResponse } from "next/server";
import type { DocumentData } from "firebase-admin/firestore";
import { getSession } from "@/lib/auth/session";
import { hasAccess } from "@/lib/auth/permissions";
import { getT } from "@/lib/i18n/server";

export { rewriteLinks } from "./links";

export const NOTES_COLLECTION = "notebookNotes";
export const MAX_TITLE = 120;
export const MAX_CONTENT = 200_000;
/** Caracteres que quebrariam a sintaxe [[Título|alias#seção]]. */
const INVALID_TITLE = /[[\]|#^\\/]/;

export type TitleError = "titleRequired" | "titleInvalid" | "titleTooLong";

export function validateTitle(value: unknown): { title: string } | { error: TitleError } {
  const title = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!title) return { error: "titleRequired" };
  if (title.length > MAX_TITLE) return { error: "titleTooLong" };
  if (INVALID_TITLE.test(title)) return { error: "titleInvalid" };
  return { title };
}

export function titleKey(title: string): string {
  return title.trim().toLocaleLowerCase();
}

function serializeTimestamp(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const ts = value as { seconds?: number; _seconds?: number };
  return { seconds: ts.seconds ?? ts._seconds ?? 0, nanoseconds: 0 };
}

export function serializeNote(id: string, data: DocumentData) {
  return {
    id,
    title: data.title as string,
    content: (data.content as string) ?? "",
    createdByEmail: (data.createdByEmail as string | null) ?? null,
    updatedByEmail: (data.updatedByEmail as string | null) ?? null,
    createdAt: serializeTimestamp(data.createdAt),
    updatedAt: serializeTimestamp(data.updatedAt),
  };
}

/** Sessão com acesso ao Caderno ou a resposta de erro adequada. */
export async function requireNotebookAccess() {
  const session = await getSession();
  if (!session) {
    const tc = await getT("common");
    return { error: NextResponse.json({ error: tc("states.unauthorized") }, { status: 401 }) };
  }
  if (!hasAccess("notebook", session.isOwner, session.permissions)) {
    const tc = await getT("common");
    return { error: NextResponse.json({ error: tc("states.forbidden") }, { status: 403 }) };
  }
  return { session };
}

export async function readJson(req: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const body = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}
