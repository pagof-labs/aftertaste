// The code editor of the game scripts, made with CodeMirror: it knows the comments, the breakpoints and which lines were run
import { autocompletion, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { search, searchKeymap } from "@codemirror/search";
import { Annotation, EditorState, RangeSet, StateEffect, StateField, Transaction } from "@codemirror/state";
import { Decoration, drawSelection, EditorView, gutter, GutterMarker, keymap, lineNumbers } from "@codemirror/view";
import { parseScript } from "../../../../core/script/game-script.js";

const createMarker = (className, text, label) =>
  new (class extends GutterMarker {
    toDOM() {
      const element = document.createElement("span");
      element.className = className;
      element.textContent = text;
      element.title = label;
      return element;
    }
  })();

// breakpoints //////////////////////////////////////////////////////////////////////////////////////////////////////////

const breakpointMarker = createMarker("cm-breakpoint", "●", "Breakpoint");
const setBreakpoints = StateEffect.define(); // the numbers of the lines

/** They move with their lines while the text is edited */
const breakpointField = StateField.define({
  create: () => RangeSet.empty,
  update(set, transaction) {
    set = set.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (!effect.is(setBreakpoints)) continue;
      const { doc } = transaction.state;
      const lines = [...new Set(effect.value)].filter((line) => line >= 1 && line <= doc.lines).sort((a, b) => a - b);
      set = RangeSet.of(lines.map((line) => breakpointMarker.range(doc.line(line).from)));
    }
    return set;
  },
});

function getBreakpoints(state) {
  const lines = new Set();
  state.field(breakpointField).between(0, state.doc.length, (from) => void lines.add(state.doc.lineAt(from).number));
  return [...lines];
}

/** Only where there is a command: the others would never be reached */
function toggleBreakpoint(view, { from }) {
  const { number } = view.state.doc.lineAt(from);
  const lines = getBreakpoints(view.state);
  if (lines.includes(number)) {
    view.dispatch({ effects: setBreakpoints.of(lines.filter((line) => line !== number)) });
  } else if (parseScript(view.state.doc.toString()).some(({ line }) => line === number)) {
    view.dispatch({ effects: setBreakpoints.of([...lines, number]) });
  }
  return true;
}

/**
 * Runs the command under the cursor, and goes to the next line, which is added at the end of the script. A line without a
 * command is only left. If the command cannot be run now, the cursor stays there
 */
const createRunLine = (onRunLine) => (view) => {
  const { doc, selection } = view.state;
  const { number, text, to } = doc.lineAt(selection.main.head);
  const hasCommand = parseScript(doc.toString()).some(({ line }) => line === number);
  if (hasCommand && !onRunLine(number)) return true;
  const isLast = number === doc.lines;
  if (isLast && !text.trim()) return true;
  view.dispatch({
    changes: isLast ? { from: to, insert: view.state.lineBreak } : [],
    selection: { anchor: to + 1 },
    scrollIntoView: true,
    userEvent: isLast ? "input" : "select",
  });
  return true;
};

// a change of the text which does not come from the user
const isExternal = Annotation.define();

// what was run /////////////////////////////////////////////////////////////////////////////////////////////////////////

const doneMarker = createMarker("cm-done", "✓", "Executed");
const failedMarker = createMarker("cm-failed", "✗", "Failed");
const unexpectedMarker = createMarker("cm-unexpected", "✓", "Executed, but it had to fail");
const setProgress = StateEffect.define(); // { next, done, failed, unexpected }: the numbers of the lines

const progressField = StateField.define({
  create: () => ({ next: null, done: [], failed: [], unexpected: [] }),
  update: (progress, { effects }) => effects.findLast((effect) => effect.is(setProgress))?.value ?? progress,
});

const progressGutter = gutter({
  class: "cm-progress",
  lineMarker(view, { from }) {
    const { number } = view.state.doc.lineAt(from);
    const { done, failed, unexpected } = view.state.field(progressField);
    if (failed.includes(number)) return failedMarker;
    if (unexpected.includes(number)) return unexpectedMarker;
    return done.includes(number) ? doneMarker : null;
  },
  lineMarkerChange: ({ startState, state }) => startState.field(progressField) !== state.field(progressField),
  initialSpacer: () => doneMarker,
});

// the look of the lines ////////////////////////////////////////////////////////////////////////////////////////////////

const commentMark = Decoration.mark({ class: "cm-comment" }); // after a command

const lineClasses = EditorView.decorations.compute(["doc", progressField], (state) => {
  const { next, failed, unexpected } = state.field(progressField);
  const ranges = [];
  for (let number = 1; number <= state.doc.lines; number++) {
    const line = state.doc.line(number);
    const classes = [
      line.text.trim().startsWith("#") && "cm-comment",
      number === next && "cm-next",
      failed.includes(number) && "cm-failed-line",
      unexpected.includes(number) && "cm-unexpected-line",
    ].filter(Boolean);
    if (classes.length > 0) ranges.push(Decoration.line({ class: classes.join(" ") }).range(line.from));
    const comment = line.text.indexOf("#");
    if (comment > 0) ranges.push(commentMark.range(line.from + comment, line.to));
  }
  return Decoration.set(ranges);
});

const theme = EditorView.theme(
  {
    "&": { height: "100%", backgroundColor: "#202020", color: "#f8f9fa", fontSize: "14px" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": { fontFamily: "var(--bs-font-monospace)" },
    ".cm-gutters": { backgroundColor: "#181818", color: "#868e96", border: "none" },
    ".cm-breakpoints": { width: "18px", cursor: "pointer" },
    ".cm-breakpoint": { color: "#dc3545", paddingLeft: "3px" },
    ".cm-progress": { width: "18px" },
    ".cm-done": { color: "#51cf66" },
    ".cm-failed": { color: "#ff6b78" },
    ".cm-unexpected": { color: "#51cf66" },
    ".cm-comment": { color: "#868e96", fontStyle: "italic" },
    ".cm-next": { backgroundColor: "#0d6efd55" },
    ".cm-failed-line": { backgroundColor: "#dc354555" },
    ".cm-unexpected-line": { backgroundColor: "#19875466" },
    ".cm-cursor": { borderLeftColor: "#f8f9fa" },
    ".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
      backgroundColor: "#0d6efd77",
    },
  },
  { dark: true }
);

// suggestions //////////////////////////////////////////////////////////////////////////////////////////////////////////

const createCompletion = (getWords) => (context) => {
  const line = context.state.doc.lineAt(context.pos);
  if (line.text.slice(0, context.pos - line.from).includes("#")) return null;
  const typed = context.matchBefore(/[^\s@]+$/);
  if (!typed && !context.explicit) return null;
  return {
    from: typed?.from ?? context.pos,
    options: getWords().map(({ text, detail }) => ({ label: text, detail })),
    validFor: /^\S*$/,
  };
};

/**
 * @param {HTMLElement} parent
 * @param {Object} options
 * @param {boolean} [options.hasProgress] - Whether showProgress is used
 * @param {string} options.label - For screen readers
 * @param {() => Array<{ text: string, detail: string }>} [options.getWords] - For the suggestions
 * @param {(line: number) => boolean} [options.onRunLine] - For Alt+Enter. Returns whether the command could be run
 * @param {(text: string) => void} [options.onChange]
 * @param {(lines: number[]) => void} [options.onBreakpoints]
 */
export function createScriptEditor(
  parent,
  {
    text,
    breakpoints,
    hasProgress = false,
    label,
    getWords = () => [],
    onRunLine = null,
    onChange = () => {},
    onBreakpoints = () => {},
  }
) {
  const extensions = [
    breakpointField,
    gutter({
      class: "cm-breakpoints",
      markers: (view) => view.state.field(breakpointField),
      initialSpacer: () => breakpointMarker,
      domEventHandlers: { mousedown: toggleBreakpoint },
    }),
    lineNumbers({ domEventHandlers: { mousedown: toggleBreakpoint } }),
    lineClasses,
    progressField,
    theme,
    EditorView.contentAttributes.of({ "aria-label": label }),
    search({ top: true }),
    EditorView.updateListener.of((update) => {
      if (update.transactions.some((transaction) => transaction.annotation(isExternal))) return;
      if (update.docChanged) onChange(update.state.doc.toString());
      if (update.startState.field(breakpointField) !== update.state.field(breakpointField)) {
        onBreakpoints(getBreakpoints(update.state));
      }
    }),
    ...(hasProgress ? [progressGutter] : []),
    drawSelection(),
    history(),
    EditorState.languageData.of(() => [{ commentTokens: { line: "#" } }]),
    autocompletion({ override: [createCompletion(getWords)], icons: false }),
    // Option+Enter on a Mac
    keymap.of(onRunLine ? [{ key: "Alt-Enter", run: createRunLine(onRunLine) }] : []),
    keymap.of([...completionKeymap, ...defaultKeymap, ...historyKeymap, ...searchKeymap]),
  ];
  const view = new EditorView({ parent, state: EditorState.create({ doc: text, extensions }) });
  view.dispatch({ effects: setBreakpoints.of(breakpoints), annotations: isExternal.of(true) });

  let shownNext = null;
  return {
    focus: () => view.focus(),
    destroy: () => view.destroy(),
    /** Shows a text which was not changed here. Only what is different is replaced, so the cursor stays where it is */
    setText(newText, newBreakpoints) {
      const oldText = view.state.doc.toString();
      if (newText === oldText) return;
      const shortest = Math.min(oldText.length, newText.length);
      let start = 0;
      while (start < shortest && oldText[start] === newText[start]) start++;
      let end = 0;
      while (end < shortest - start && oldText.at(-1 - end) === newText.at(-1 - end)) end++;
      view.dispatch({
        changes: { from: start, to: oldText.length - end, insert: newText.slice(start, newText.length - end) },
        effects: setBreakpoints.of(newBreakpoints),
        annotations: [isExternal.of(true), Transaction.addToHistory.of(false)],
      });
    },
    /** Marks the lines. The next one is brought into view when it changes, unless the user is writing */
    showProgress(progress) {
      const effects = [setProgress.of(progress)];
      if (progress.next !== shownNext && !view.hasFocus && progress.next <= view.state.doc.lines) {
        effects.push(EditorView.scrollIntoView(view.state.doc.line(progress.next).from, { y: "nearest", yMargin: 30 }));
      }
      shownNext = progress.next;
      view.dispatch({ effects });
    },
  };
}
