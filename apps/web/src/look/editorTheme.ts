import type { editor } from "monaco-editor";
import { INTERFACE } from "./theme.ts";

// The code editor's colours: the game's blue-grey, kept calm for long spells of coding. The words of a program are
// in soft colours, with nothing glowing and no grid, so that problems and a highlighted line are what stand out.

const PLAIN = "#d6e0ea";
const COMMENT = "#97abbf";
const KEYWORD = "#8fb8ff";
const NUMBER = "#f0c48a";
const SIGN = "#b4c3d2";
/** Dark enough that a comment can still be read with the selection behind it. */
const SELECTION = "#223c55";
const NONE = "#00000000";

/** Monaco takes a word's colour without its #. */
const word = (token: string, colour: string) => ({ token, foreground: colour.slice(1) });

export const editorTheme: editor.IStandaloneThemeData = {
  base: "vs-dark",
  inherit: true,
  rules: [
    word("", PLAIN),
    word("comment", COMMENT),
    word("keyword", KEYWORD),
    word("type.identifier", "#8fd6d0"),
    word("string", "#a8d8a0"),
    word("string.escape", "#cfe3a0"),
    word("regexp", "#cfe3a0"),
    word("number", NUMBER),
    word("delimiter", SIGN),
  ],
  colors: {
    foreground: INTERFACE.text,
    focusBorder: INTERFACE.highlight,
    "editor.background": "#0d1420",
    "editor.foreground": PLAIN,
    "editorCursor.foreground": INTERFACE.highlight,
    "editorLineNumber.foreground": "#74889e",
    "editorLineNumber.activeForeground": INTERFACE.text,
    "editor.lineHighlightBackground": INTERFACE.head,
    "editor.lineHighlightBorder": NONE,
    "editor.selectionBackground": SELECTION,
    "editor.inactiveSelectionBackground": "#1c3147",
    "editor.selectionHighlightBackground": `${SELECTION}80`,
    "editor.wordHighlightBackground": `${SELECTION}80`,
    "editor.wordHighlightStrongBackground": "#35597a80",
    "editor.findMatchBackground": "#6b5a1f",
    "editor.findMatchHighlightBackground": "#6b5a1f80",
    "editorBracketMatch.background": `${SELECTION}80`,
    "editorBracketMatch.border": INTERFACE.edge,
    // Brackets by how deep they are, in colours the words already have.
    "editorBracketHighlight.foreground1": SIGN,
    "editorBracketHighlight.foreground2": KEYWORD,
    "editorBracketHighlight.foreground3": NUMBER,
    "editorBracketHighlight.unexpectedBracket.foreground": INTERFACE.dangerText,
    "editorIndentGuide.background1": "#1c2a3b",
    "editorIndentGuide.activeBackground1": INTERFACE.edge,
    "editorError.foreground": INTERFACE.danger,
    "editorWarning.foreground": INTERFACE.warning,
    "editorOverviewRuler.border": NONE,
    "editorWidget.background": INTERFACE.head,
    "editorWidget.border": INTERFACE.edge,
    "editorHoverWidget.background": INTERFACE.head,
    "editorHoverWidget.border": INTERFACE.edge,
    "editorSuggestWidget.selectedBackground": INTERFACE.chosen,
    "editorSuggestWidget.highlightForeground": INTERFACE.highlight,
    "editorSuggestWidget.focusHighlightForeground": INTERFACE.highlight,
    "list.hoverBackground": INTERFACE.raised,
    "list.activeSelectionBackground": INTERFACE.chosen,
    "list.focusBackground": INTERFACE.chosen,
    "list.highlightForeground": INTERFACE.highlight,
    "input.background": INTERFACE.page,
    "input.border": INTERFACE.edge,
    "inputOption.activeBackground": INTERFACE.chosen,
    "inputOption.activeBorder": INTERFACE.highlight,
    "menu.background": INTERFACE.head,
    "menu.selectionBackground": INTERFACE.chosen,
    "textLink.foreground": INTERFACE.highlight,
    "scrollbar.shadow": NONE,
    "scrollbarSlider.background": `${INTERFACE.edge}80`,
    "scrollbarSlider.hoverBackground": `${INTERFACE.edge}cc`,
    "scrollbarSlider.activeBackground": INTERFACE.edge,
  },
};
