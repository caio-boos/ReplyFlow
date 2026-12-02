"use client";

import { useEffect, useRef } from "react";
import { EditorState, StateEffect, type Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
  keymap,
  placeholder as placeholderExt,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { tags as t } from "@lezer/highlight";
import { WIKILINK_RE, parseWikiLink } from "@/lib/notebook/links";

export interface MarkdownEditorProps {
  /** Troca de documento (ex.: id da nota) — recria o estado do editor. */
  docKey: string;
  initialValue: string;
  /** Títulos existentes — usados para links resolvidos e autocomplete de [[. */
  noteTitles: string[];
  placeholder?: string;
  onChange: (value: string) => void;
  onOpenLink: (title: string) => void;
}


const refreshEffect = StateEffect.define<null>();
const hideMark = Decoration.replace({});

class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-md-bullet";
    span.textContent = "•";
    return span;
  }
}

class CheckboxWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly markerFrom: number,
  ) {
    super();
  }
  eq(other: CheckboxWidget) {
    return other.checked === this.checked && other.markerFrom === this.markerFrom;
  }
  toDOM(view: EditorView) {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = this.checked;
    box.className = "cm-md-checkbox";
    box.addEventListener("mousedown", (e) => e.preventDefault());
    box.addEventListener("click", (e) => {
      e.preventDefault();
      // "[ ]" ↔ "[x]": troca apenas o caractere do meio.
      view.dispatch({
        changes: { from: this.markerFrom + 1, to: this.markerFrom + 2, insert: this.checked ? " " : "x" },
      });
    });
    return box;
  }
  ignoreEvent() {
    return false;
  }
}

function activeLines(state: EditorState): Set<number> {
  const lines = new Set<number>();
  for (const r of state.selection.ranges) {
    const a = state.doc.lineAt(r.from).number;
    const b = state.doc.lineAt(r.to).number;
    for (let i = a; i <= b; i++) lines.add(i);
  }
  return lines;
}

function isInCode(state: EditorState, pos: number): boolean {
  let node = syntaxTree(state).resolveInner(pos, 1);
  for (;;) {
    if (node.name === "InlineCode" || node.name === "FencedCode" || node.name === "CodeBlock") return true;
    if (!node.parent) return false;
    node = node.parent;
  }
}

function buildDecorations(view: EditorView, titles: Set<string>): DecorationSet {
  const { state } = view;
  const { doc } = state;
  const active = activeLines(state);
  const isActive = (pos: number) => active.has(doc.lineAt(pos).number);
  const ranges: Range<Decoration>[] = [];

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter(node) {
        if (isActive(node.from)) return;
        const parent = node.node.parent;
        switch (node.name) {
          case "HeaderMark": {
            if (!parent?.name.startsWith("ATXHeading")) break;
            if (node.from === parent.from) {
              const end = doc.sliceString(node.to, node.to + 1) === " " ? node.to + 1 : node.to;
              ranges.push(hideMark.range(node.from, end));
            } else {
              // Marca de fechamento opcional ("## Título ##").
              ranges.push(hideMark.range(Math.max(parent.from, node.from - 1), node.to));
            }
            break;
          }
          case "EmphasisMark":
          case "StrikethroughMark":
            ranges.push(hideMark.range(node.from, node.to));
            break;
          case "CodeMark":
            if (parent?.name === "InlineCode") ranges.push(hideMark.range(node.from, node.to));
            break;
          case "ListMark": {
            const task = node.node.nextSibling;
            const marker = task?.name === "Task" ? task.firstChild : null;
            if (marker?.name === "TaskMarker") {
              const checked = /x/i.test(doc.sliceString(marker.from, marker.to));
              ranges.push(
                Decoration.replace({ widget: new CheckboxWidget(checked, marker.from) }).range(node.from, marker.to),
              );
            } else if (parent?.parent?.name === "BulletList") {
              ranges.push(Decoration.replace({ widget: new BulletWidget() }).range(node.from, node.to));
            }
            break;
          }
        }
      },
    });

    const text = doc.sliceString(from, to);
    for (const m of text.matchAll(WIKILINK_RE)) {
      const start = from + m.index!;
      const end = start + m[0].length;
      if (isInCode(state, start)) continue;
      const { target, alias } = parseWikiLink(m[1]);
      if (!target) continue;
      const resolved = titles.has(target.toLocaleLowerCase());
      const mark = Decoration.mark({
        class: resolved ? "cm-wikilink" : "cm-wikilink cm-wikilink-unresolved",
        attributes: { "data-target": target },
      });
      if (isActive(start)) {
        ranges.push(mark.range(start, end));
        continue;
      }
      // Fora da linha do cursor: mostra só o texto (ou o apelido), como no Obsidian.
      const pipe = alias ? m[0].indexOf("|") : -1;
      const textFrom = pipe >= 0 ? start + pipe + 1 : start + 2;
      ranges.push(hideMark.range(start, textFrom));
      ranges.push(mark.range(textFrom, end - 2));
      ranges.push(hideMark.range(end - 2, end));
    }
  }

  return Decoration.set(ranges, true);
}

function livePreview(getTitles: () => Set<string>) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = buildDecorations(view, getTitles());
      }
      update(u: ViewUpdate) {
        if (
          u.docChanged ||
          u.viewportChanged ||
          u.selectionSet ||
          syntaxTree(u.startState) !== syntaxTree(u.state) ||
          u.transactions.some((tr) => tr.effects.some((e) => e.is(refreshEffect)))
        ) {
          this.decorations = buildDecorations(u.view, getTitles());
        }
      }
    },
    { decorations: (v) => v.decorations },
  );
}

const highlight = HighlightStyle.define([
  { tag: t.heading1, fontSize: "1.75em", fontWeight: "700", lineHeight: "1.3" },
  { tag: t.heading2, fontSize: "1.45em", fontWeight: "700", lineHeight: "1.3" },
  { tag: t.heading3, fontSize: "1.2em", fontWeight: "650" },
  { tag: [t.heading4, t.heading5, t.heading6], fontSize: "1.05em", fontWeight: "650" },
  { tag: t.strong, fontWeight: "700" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through", opacity: "0.6" },
  { tag: t.link, color: "#818cf8" },
  { tag: t.url, color: "#6b7280" },
  {
    tag: t.monospace,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
    fontSize: "0.88em",
    backgroundColor: "rgba(128,128,128,0.14)",
    borderRadius: "4px",
  },
  { tag: t.quote, opacity: "0.75", fontStyle: "italic" },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: "#6b7280" },
]);

const theme = EditorView.theme({
  "&": { fontSize: "15px", color: "inherit", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "inherit", lineHeight: "1.7", overflow: "visible" },
  ".cm-content": { padding: "4px 0 6rem", caretColor: "#a78bfa" },
  ".cm-line": { padding: "0" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#a78bfa", borderLeftWidth: "2px" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
    backgroundColor: "rgba(139,92,246,0.28) !important",
  },
  ".cm-placeholder": { color: "#6b7280", fontStyle: "italic" },
  ".cm-wikilink": { color: "#a78bfa", cursor: "pointer" },
  ".cm-wikilink:hover": { textDecoration: "underline" },
  ".cm-wikilink-unresolved": { opacity: "0.6" },
  ".cm-md-bullet": { color: "#6b7280", padding: "0 0.35em 0 0.1em" },
  ".cm-md-checkbox": {
    width: "14px",
    height: "14px",
    margin: "0 0.45em 0 0",
    verticalAlign: "-2px",
    accentColor: "#8b5cf6",
    cursor: "pointer",
  },
  ".cm-tooltip": {
    backgroundColor: "#111827",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: "8px",
    overflow: "hidden",
  },
  ".cm-tooltip-autocomplete > ul > li": { padding: "4px 10px", color: "#d1d5db", fontSize: "13px" },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": { backgroundColor: "#7c3aed", color: "#fff" },
});

export default function MarkdownEditor({
  docKey,
  initialValue,
  noteTitles,
  placeholder,
  onChange,
  onOpenLink,
}: MarkdownEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const titlesRef = useRef<{ list: string[]; set: Set<string> }>({ list: [], set: new Set() });
  const onChangeRef = useRef(onChange);
  const onOpenLinkRef = useRef(onOpenLink);

  useEffect(() => {
    onChangeRef.current = onChange;
    onOpenLinkRef.current = onOpenLink;
  });

  useEffect(() => {
    titlesRef.current = {
      list: noteTitles,
      set: new Set(noteTitles.map((title) => title.toLocaleLowerCase())),
    };
    viewRef.current?.dispatch({ effects: refreshEffect.of(null) });
  }, [noteTitles]);

  // O editor é não controlado: o conteúdo só é reiniciado quando a nota muda.
  useEffect(() => {
    if (!hostRef.current) return;

    const wikiCompletion = (ctx: CompletionContext): CompletionResult | null => {
      const match = ctx.matchBefore(/\[\[[^[\]|#\n]*$/);
      if (!match) return null;
      const closed = ctx.state.sliceDoc(ctx.pos, ctx.pos + 2) === "]]";
      const options: Completion[] = titlesRef.current.list.map((title) => ({
        label: title,
        type: "text",
        apply: closed ? title : `${title}]]`,
      }));
      return { from: match.from + 2, options, validFor: /^[^[\]|#\n]*$/ };
    };

    const view = new EditorView({
      parent: hostRef.current,
      state: EditorState.create({
        doc: initialValue,
        extensions: [
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          markdown({ base: markdownLanguage }),
          syntaxHighlighting(highlight),
          EditorView.lineWrapping,
          placeholderExt(placeholder ?? ""),
          autocompletion({ override: [wikiCompletion], icons: false }),
          livePreview(() => titlesRef.current.set),
          theme,
          EditorView.updateListener.of((u) => {
            if (u.docChanged) onChangeRef.current(u.state.doc.toString());
          }),
          EditorView.domEventHandlers({
            mousedown(event, v) {
              const el = (event.target as HTMLElement).closest<HTMLElement>(".cm-wikilink");
              if (!el?.dataset.target) return false;
              const pos = v.posAtDOM(el);
              const lineIsRaw = activeLines(v.state).has(v.state.doc.lineAt(pos).number);
              // Na linha em edição o clique posiciona o cursor; Cmd/Ctrl+clique abre.
              if (lineIsRaw && !(event.metaKey || event.ctrlKey)) return false;
              event.preventDefault();
              onOpenLinkRef.current(el.dataset.target);
              return true;
            },
          }),
        ],
      }),
    });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // initialValue/placeholder são lidos apenas quando a nota muda (docKey).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docKey]);

  return <div ref={hostRef} />;
}
