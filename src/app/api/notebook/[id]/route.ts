import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import { getT } from "@/lib/i18n/server";
import {
  MAX_CONTENT,
  NOTES_COLLECTION,
  readJson,
  requireNotebookAccess,
  rewriteLinks,
  titleKey,
  validateTitle,
} from "@/lib/notebook/server";

type Ctx = { params: Promise<{ id: string }> };

/** Firestore limita um batch a 500 operações. */
const BATCH_LIMIT = 450;

async function loadOwned(id: string, workspaceUid: string) {
  const ref = getAdminDb().collection(NOTES_COLLECTION).doc(id);
  const doc = await ref.get();
  // Nota de outro workspace é tratada como inexistente.
  if (!doc.exists || doc.data()?.ownerUid !== workspaceUid) return null;
  return { ref, data: doc.data()! };
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const auth = await requireNotebookAccess();
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const t = await getT("notebook");
  const body = await readJson(req);
  if (!body) return NextResponse.json({ error: t("api.invalidBody") }, { status: 400 });

  const owned = await loadOwned(id, auth.session.uid);
  if (!owned)
    return NextResponse.json({ error: (await getT("common"))("states.notFound") }, { status: 404 });

  const db = getAdminDb();
  const update: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
    updatedByEmail: auth.session.email ?? null,
  };

  if ("content" in body) {
    if (typeof body.content !== "string")
      return NextResponse.json({ error: t("api.invalidBody") }, { status: 400 });
    if (body.content.length > MAX_CONTENT)
      return NextResponse.json({ error: t("api.contentTooLong") }, { status: 413 });
    update.content = body.content;
  }

  const oldTitle = owned.data.title as string;
  let renamedTo: string | null = null;
  if ("title" in body) {
    const parsed = validateTitle(body.title);
    if ("error" in parsed)
      return NextResponse.json({ error: t(`api.${parsed.error}`) }, { status: 400 });

    if (parsed.title !== oldTitle) {
      if (titleKey(parsed.title) !== titleKey(oldTitle)) {
        const duplicate = await db
          .collection(NOTES_COLLECTION)
          .where("ownerUid", "==", auth.session.uid)
          .where("titleLower", "==", titleKey(parsed.title))
          .limit(1)
          .get();
        if (!duplicate.empty)
          return NextResponse.json({ error: t("api.titleTaken") }, { status: 409 });
      }
      update.title = parsed.title;
      update.titleLower = titleKey(parsed.title);
      renamedTo = parsed.title;
    }
  }

  await owned.ref.update(update);

  // Como no Obsidian: renomear atualiza os [[links]] nas outras notas.
  let updatedLinks = 0;
  if (renamedTo) {
    const snap = await db
      .collection(NOTES_COLLECTION)
      .where("ownerUid", "==", auth.session.uid)
      .get();
    let batch = db.batch();
    let pending = 0;
    for (const doc of snap.docs) {
      const source =
        doc.id === id && typeof update.content === "string"
          ? (update.content as string)
          : ((doc.data().content as string) ?? "");
      const next = rewriteLinks(source, oldTitle, renamedTo);
      if (next === null) continue;
      batch.update(doc.ref, { content: next });
      updatedLinks++;
      if (++pending >= BATCH_LIMIT) {
        await batch.commit();
        batch = db.batch();
        pending = 0;
      }
    }
    if (pending > 0) await batch.commit();
  }

  return NextResponse.json({ ok: true, updatedLinks });
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const auth = await requireNotebookAccess();
  if ("error" in auth) return auth.error;

  const { id } = await params;
  const owned = await loadOwned(id, auth.session.uid);
  if (!owned)
    return NextResponse.json({ error: (await getT("common"))("states.notFound") }, { status: 404 });

  await owned.ref.delete();
  return NextResponse.json({ ok: true });
}
