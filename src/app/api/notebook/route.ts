import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { getT } from "@/lib/i18n/server";
import {
  MAX_CONTENT,
  NOTES_COLLECTION,
  readJson,
  requireNotebookAccess,
  serializeNote,
  titleKey,
  validateTitle,
} from "@/lib/notebook/server";

export async function GET() {
  const auth = await requireNotebookAccess();
  if ("error" in auth) return auth.error;

  // Igualdade simples — ordenação em código para não exigir índice composto.
  const snap = await getAdminDb()
    .collection(NOTES_COLLECTION)
    .where("ownerUid", "==", auth.session.uid)
    .get();

  const notes = snap.docs
    .map((d) => serializeNote(d.id, d.data()))
    .sort(
      (a, b) =>
        (b.updatedAt?.seconds ?? b.createdAt?.seconds ?? 0) -
        (a.updatedAt?.seconds ?? a.createdAt?.seconds ?? 0),
    );

  return NextResponse.json({ notes });
}

export async function POST(req: NextRequest) {
  const auth = await requireNotebookAccess();
  if ("error" in auth) return auth.error;

  const t = await getT("notebook");
  const body = await readJson(req);
  if (!body) return NextResponse.json({ error: t("api.invalidBody") }, { status: 400 });

  const parsed = validateTitle(body.title);
  if ("error" in parsed) return NextResponse.json({ error: t(`api.${parsed.error}`) }, { status: 400 });

  const content = typeof body.content === "string" ? body.content : "";
  if (content.length > MAX_CONTENT)
    return NextResponse.json({ error: t("api.contentTooLong") }, { status: 413 });

  const db = getAdminDb();
  const { uid, actorUid, email } = auth.session;
  const duplicate = await db
    .collection(NOTES_COLLECTION)
    .where("ownerUid", "==", uid)
    .where("titleLower", "==", titleKey(parsed.title))
    .limit(1)
    .get();
  if (!duplicate.empty)
    return NextResponse.json({ error: t("api.titleTaken") }, { status: 409 });

  const ref = db.collection(NOTES_COLLECTION).doc();
  const data = {
    ownerUid: uid,
    title: parsed.title,
    titleLower: titleKey(parsed.title),
    content,
    createdBy: actorUid,
    createdByEmail: email ?? null,
    updatedByEmail: email ?? null,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
  await ref.set(data);

  const now = { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 };
  return NextResponse.json(
    { note: { ...serializeNote(ref.id, data), createdAt: now, updatedAt: now } },
    { status: 201 },
  );
}
