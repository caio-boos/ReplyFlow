"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useConfirm } from "../ConfirmDialog";
import { useFormat, useT } from "@/lib/i18n/client";
import { WIKILINK_RE, linkTargets, parseWikiLink, rewriteLinks } from "@/lib/notebook/links";
import type { NotebookNoteDoc } from "@/lib/types";

// CodeMirror depende do DOM — carregado apenas no cliente.
const MarkdownEditor = dynamic(() => import("./MarkdownEditor"), { ssr: false });

type Note = Omit<NotebookNoteDoc, "ownerUid" | "createdBy">;
type SaveState = "idle" | "saving" | "saved" | "error";

const SAVE_DELAY_MS = 700;
const LAST_NOTE_KEY = "replyflow.notebook.last";

function nowTs() {
  return { seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 };
}

/** Linha onde a nota cita o título — usada como contexto nas menções. */
function mentionSnippet(content: string, titleLower: string): string {
  for (const line of content.split("\n")) {
    for (const m of line.matchAll(WIKILINK_RE)) {
      if (parseWikiLink(m[1]).target.toLocaleLowerCase() === titleLower) {
        const trimmed = line.trim();
        return trimmed.length > 160 ? `${trimmed.slice(0, 157)}…` : trimmed;
      }
    }
  }
  return "";
}

export default function NotebookClient() {
  const t = useT("notebook");
  const tc = useT("common");
  const f = useFormat();
  const openConfirm = useConfirm();

  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [draftTitle, setDraftTitle] = useState("");
  const [editorRev, setEditorRev] = useState(0);
  const [listOpen, setListOpen] = useState(false);

  const notesRef = useRef<Note[]>([]);
  const pending = useRef<{ id: string; content: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    notesRef.current = notes;
  }, [notes]);

  const selected = notes.find((n) => n.id === selectedId) ?? null;

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    setListOpen(false);
    const note = notesRef.current.find((n) => n.id === id);
    setDraftTitle(note?.title ?? "");
    if (id) localStorage.setItem(LAST_NOTE_KEY, id);
    else localStorage.removeItem(LAST_NOTE_KEY);
  }, []);

  // ─── Carregamento ──────────────────────────────────────────────────────────
  useEffect(() => {
    fetch("/api/notebook", { credentials: "include" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        const list: Note[] = data.notes ?? [];
        notesRef.current = list;
        setNotes(list);
        const last = localStorage.getItem(LAST_NOTE_KEY);
        const initial = list.find((n) => n.id === last);
        if (initial) {
          setSelectedId(initial.id);
          setDraftTitle(initial.title);
        }
      })
      .catch((err) => toast.error(err instanceof Error && err.message ? err.message : tc("states.error")))
      .finally(() => setLoading(false));
  }, [tc]);

  // ─── Salvamento automático ─────────────────────────────────────────────────
  const flush = useCallback(
    async (keepalive = false) => {
      const job = pending.current;
      if (!job) return true;
      clearTimeout(job.timer);
      pending.current = null;
      setSaveState("saving");
      try {
        const res = await fetch(`/api/notebook/${job.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: job.content }),
          keepalive,
        });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error);
        if (!pending.current) setSaveState("saved");
        return true;
      } catch (err) {
        setSaveState("error");
        toast.error(err instanceof Error && err.message ? err.message : t("saveError"));
        return false;
      }
    },
    [t],
  );

  useEffect(() => {
    const onUnload = () => {
      if (pending.current) flush(true);
    };
    window.addEventListener("beforeunload", onUnload);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      onUnload();
    };
  }, [flush]);

  const handleContentChange = useCallback(
    (content: string) => {
      const id = selectedId;
      if (!id) return;
      setNotes((list) => list.map((n) => (n.id === id ? { ...n, content, updatedAt: nowTs() } : n)));
      if (pending.current && pending.current.id !== id) flush();
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = { id, content, timer: setTimeout(() => flush(), SAVE_DELAY_MS) };
      setSaveState("saving");
    },
    [selectedId, flush],
  );

  // ─── Criação / navegação por links ─────────────────────────────────────────
  const createNote = useCallback(
    async (title?: string) => {
      await flush();
      const taken = new Set(notesRef.current.map((n) => n.title.toLocaleLowerCase()));
      let name = title?.trim() || t("untitled");
      if (!title) {
        for (let i = 2; taken.has(name.toLocaleLowerCase()); i++) name = `${t("untitled")} ${i}`;
      }
      const res = await fetch("/api/notebook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: name, content: "" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error ?? tc("states.error"));
        return;
      }
      const note: Note = data.note;
      notesRef.current = [note, ...notesRef.current];
      setNotes(notesRef.current);
      setSearch("");
      select(note.id);
      if (!title) requestAnimationFrame(() => titleInputRef.current?.select());
    },
    [flush, select, t, tc],
  );

  const openLink = useCallback(
    async (target: string) => {
      const existing = notesRef.current.find(
        (n) => n.title.toLocaleLowerCase() === target.toLocaleLowerCase(),
      );
      if (existing) {
        await flush();
        select(existing.id);
      } else {
        // Como no Obsidian: link para nota inexistente cria a nota.
        await createNote(target);
      }
    },
    [createNote, flush, select],
  );

  // ─── Renomear / excluir ────────────────────────────────────────────────────
  async function commitTitle() {
    if (!selected) return;
    const next = draftTitle.trim().replace(/\s+/g, " ");
    if (!next || next === selected.title) {
      setDraftTitle(selected.title);
      return;
    }
    await flush();
    const res = await fetch(`/api/notebook/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: next }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      toast.error(data.error ?? tc("states.error"));
      setDraftTitle(selected.title);
      return;
    }
    const oldTitle = selected.title;
    let selfRewritten = false;
    const list = notesRef.current.map((n) => {
      const content = rewriteLinks(n.content, oldTitle, next);
      if (n.id === selected.id && content !== null) selfRewritten = true;
      return {
        ...n,
        ...(n.id === selected.id ? { title: next, updatedAt: nowTs() } : {}),
        ...(content !== null ? { content } : {}),
      };
    });
    notesRef.current = list;
    setNotes(list);
    setDraftTitle(next);
    // O servidor reescreveu links na própria nota: recarrega o editor.
    if (selfRewritten) setEditorRev((r) => r + 1);
    if (data.updatedLinks > (selfRewritten ? 1 : 0))
      toast.success(t("linksUpdated", { count: data.updatedLinks - (selfRewritten ? 1 : 0) }));
  }

  async function closeNote() {
    await flush();
    select(null);
  }

  async function deleteNote(note: Note) {
    const confirmed = await openConfirm({
      title: t("deleteConfirm.title"),
      description: t("deleteConfirm.description", { title: note.title }),
      confirmLabel: tc("actions.delete"),
      danger: true,
    });
    if (!confirmed) return;
    if (pending.current?.id === note.id) {
      clearTimeout(pending.current.timer);
      pending.current = null;
    }
    const res = await fetch(`/api/notebook/${note.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error((await res.json().catch(() => ({}))).error ?? tc("states.error"));
      return;
    }
    const list = notesRef.current.filter((n) => n.id !== note.id);
    notesRef.current = list;
    setNotes(list);
    if (note.id === selectedId) {
      setSaveState("idle");
      select(null);
    }
  }

  // ─── Derivados ─────────────────────────────────────────────────────────────
  const titles = useMemo(() => notes.map((n) => n.title), [notes]);

  const visibleNotes = useMemo(() => {
    const q = search.trim().toLocaleLowerCase();
    const list = q
      ? notes.filter(
          (n) => n.title.toLocaleLowerCase().includes(q) || n.content.toLocaleLowerCase().includes(q),
        )
      : notes;
    return sortedTitles(list);
  }, [notes, search]);

  const backlinks = useMemo(() => {
    if (!selected) return [];
    const key = selected.title.toLocaleLowerCase();
    return notes
      .filter((n) => n.id !== selected.id && linkTargets(n.content).has(key))
      .map((n) => ({ note: n, snippet: mentionSnippet(n.content, key) }));
  }, [notes, selected]);

  // ─── UI ────────────────────────────────────────────────────────────────────
  const sidebar = (
    <aside
      className={`${
        listOpen ? "flex" : "hidden"
      } md:flex absolute md:static inset-0 z-20 w-full md:w-64 shrink-0 flex-col bg-gray-900 md:bg-gray-900/60 border-r border-white/6`}
    >
      <div className="px-3 pt-4 pb-3 space-y-2.5 border-b border-white/5">
        <div className="flex items-center justify-between">
          <h1 className="text-sm font-semibold text-gray-100">{t("title")}</h1>
          <div className="flex items-center gap-1">
            <button
              onClick={() => createNote()}
              title={t("newNote")}
              aria-label={t("newNote")}
              className="w-7 h-7 flex items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-white/8 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"
                />
              </svg>
            </button>
            <button
              onClick={() => setListOpen(false)}
              aria-label={tc("actions.close")}
              className="md:hidden w-7 h-7 flex items-center justify-center rounded-md text-gray-400 hover:text-white hover:bg-white/8"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className="w-full bg-gray-800/60 border border-white/8 rounded-md px-2.5 py-1.5 text-xs text-gray-200 placeholder-gray-600 focus:outline-none focus:ring-1 focus:ring-violet-500"
        />
      </div>

      <nav className="flex-1 overflow-y-auto py-1.5">
        {loading ? (
          <p className="px-4 py-3 text-xs text-gray-600">{t("loading")}</p>
        ) : visibleNotes.length === 0 ? (
          <p className="px-4 py-3 text-xs text-gray-600">{notes.length ? t("noResults") : t("empty")}</p>
        ) : (
          visibleNotes.map((n) => (
            <div
              key={n.id}
              className={`group mx-1.5 flex items-center rounded-md transition-colors ${
                n.id === selectedId
                  ? "bg-violet-500/15 text-violet-200"
                  : "text-gray-400 hover:bg-white/5 hover:text-gray-200"
              }`}
            >
              <button
                onClick={async () => {
                  await flush();
                  select(n.id);
                }}
                className="flex-1 min-w-0 text-left pl-3 pr-1 py-1.5 text-[13px] truncate"
              >
                {n.title}
              </button>
              <button
                onClick={() => deleteNote(n)}
                title={t("delete")}
                aria-label={`${t("delete")}: ${n.title}`}
                className="shrink-0 mr-1 w-6 h-6 flex items-center justify-center rounded text-gray-500 hover:text-red-400 hover:bg-red-500/10 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={1.75}
                    d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
                  />
                </svg>
              </button>
            </div>
          ))
        )}
      </nav>
    </aside>
  );

  return (
    <div className="relative flex h-full">
      {sidebar}

      <section className="flex-1 min-w-0 flex flex-col">
        {/* Barra superior */}
        <div className="h-11 shrink-0 flex items-center gap-2 px-3 md:px-5 border-b border-white/5">
          <button
            onClick={() => setListOpen(true)}
            className="md:hidden flex items-center gap-1.5 text-xs text-gray-400 hover:text-white"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
            </svg>
            {t("openList")}
          </button>
          <div className="flex-1 min-w-0 text-[11px] text-gray-600 truncate">
            {selected &&
              (saveState === "saving"
                ? t("saving")
                : saveState === "error"
                ? t("saveError")
                : selected.updatedAt && selected.updatedByEmail
                ? t("lastEdited", { time: f.relative(selected.updatedAt.seconds), email: selected.updatedByEmail })
                : saveState === "saved"
                ? t("saved")
                : "")}
          </div>
          {selected && (
            <button
              onClick={() => deleteNote(selected)}
              title={t("delete")}
              aria-label={t("delete")}
              className="w-7 h-7 flex items-center justify-center rounded-md text-gray-600 hover:text-red-400 hover:bg-red-500/10 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.75}
                  d="M14.74 9l-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 01-2.244 2.077H8.084a2.25 2.25 0 01-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 00-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 013.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 00-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 00-7.5 0"
                />
              </svg>
            </button>
          )}
          {selected && (
            <button
              onClick={closeNote}
              title={t("closeNote")}
              aria-label={t("closeNote")}
              className="w-7 h-7 flex items-center justify-center rounded-md text-gray-500 hover:text-white hover:bg-white/8 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>

        {/* Nota */}
        <div className="flex-1 overflow-y-auto">
          {selected ? (
            <div className="max-w-3xl mx-auto px-5 md:px-10 pt-8 pb-16 text-gray-200">
              <input
                ref={titleInputRef}
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    (e.target as HTMLInputElement).blur();
                  } else if (e.key === "Escape") {
                    setDraftTitle(selected.title);
                  }
                }}
                placeholder={t("titlePlaceholder")}
                aria-label={t("titlePlaceholder")}
                className="w-full bg-transparent text-3xl font-bold text-gray-100 placeholder-gray-700 focus:outline-none mb-4"
              />
              <MarkdownEditor
                docKey={`${selected.id}:${editorRev}`}
                initialValue={selected.content}
                noteTitles={titles}
                placeholder={t("editorPlaceholder")}
                onChange={handleContentChange}
                onOpenLink={openLink}
              />

              <div className="mt-6 pt-4 border-t border-white/6">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500 mb-2">
                  {t("backlinks")} {backlinks.length > 0 && <span className="text-gray-600">({backlinks.length})</span>}
                </p>
                {backlinks.length === 0 ? (
                  <p className="text-xs text-gray-600">{t("noBacklinks")}</p>
                ) : (
                  <ul className="space-y-1">
                    {backlinks.map(({ note, snippet }) => (
                      <li key={note.id}>
                        <button
                          onClick={() => openLink(note.title)}
                          className="w-full text-left rounded-md px-2.5 py-1.5 hover:bg-white/5 transition-colors"
                        >
                          <span className="block text-sm text-violet-300">{note.title}</span>
                          {snippet && <span className="block text-xs text-gray-500 truncate">{snippet}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            !loading && (
              <div className="h-full flex flex-col items-center justify-center gap-3 text-center px-6">
                <p className="text-sm text-gray-500">{notes.length ? t("noSelection") : t("empty")}</p>
                <button
                  onClick={() => createNote()}
                  className="px-3.5 py-2 bg-violet-600 hover:bg-violet-500 rounded-lg text-xs font-medium text-white transition-colors"
                >
                  {t("newNote")}
                </button>
              </div>
            )
          )}
        </div>
      </section>
    </div>
  );
}

function sortedTitles(list: Note[]): Note[] {
  return [...list].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base" }));
}
