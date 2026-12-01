import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getAdminDb } from "@/lib/firebase/admin";
import { getOwnedAccountIds } from "@/lib/auth/owned-accounts";
import { getT } from "@/lib/i18n/server";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getSession();
  const t = await getT("compose");
  const tc = await getT("common");
  if (!session)
    return NextResponse.json(
      { error: tc("states.unauthorized") },
      { status: 401 },
    );

  const { id } = await params;
  const db = getAdminDb();

  const doc = await db.collection("templateLibrary").doc(id).get();
  if (!doc.exists)
    return NextResponse.json(
      { error: t("api.templateNotFound") },
      { status: 404 },
    );

  const data = doc.data()!;
  const ownedIds = await getOwnedAccountIds(db, session.uid);
  if (!ownedIds.includes(data.accountId))
    return NextResponse.json({ error: tc("states.forbidden") }, { status: 403 });

  const { accountId, type, config } = data;

  // Transaction: deactivate all templates of same type+account, activate this one,
  // and write config to the active store (for backward compat with send/cron routes)
  await db.runTransaction(async (tx) => {
    // Deactivate others
    const others = await db
      .collection("templateLibrary")
      .where("accountId", "==", accountId)
      .where("type", "==", type)
      .where("isActive", "==", true)
      .get();

    for (const other of others.docs) {
      if (other.id !== id) tx.update(other.ref, { isActive: false });
    }

    // Activate this one
    tx.update(db.collection("templateLibrary").doc(id), { isActive: true });

    // Update active store for backward compat
    const activeCollection =
      type === "reply" ? "replyTemplates" : "remarketingTemplates";
    // Substitui (sem merge) para não sobrar campos do template anterior
    tx.set(db.collection(activeCollection).doc(accountId), config);
  });

  return NextResponse.json({ success: true });
}
