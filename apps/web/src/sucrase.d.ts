// Sucrase's own files, one by one. Its package offers no way to its parser, which finds the barred
// syntax, and does not say what type these files have. All come from its CommonJS build: the one
// that Node can load too, so that a program is converted by the same code wherever that is done.
declare module "sucrase/dist/index.js" {
  export { transform } from "sucrase";
}
declare module "sucrase/dist/parser/index.js" {
  export { parse } from "sucrase/dist/types/parser/index";
}
declare module "sucrase/dist/parser/tokenizer/index.js" {
  export { IdentifierRole } from "sucrase/dist/types/parser/tokenizer/index";
}
declare module "sucrase/dist/parser/tokenizer/keywords.js" {
  export { ContextualKeyword } from "sucrase/dist/types/parser/tokenizer/keywords";
}
declare module "sucrase/dist/parser/tokenizer/types.js" {
  export { TokenType } from "sucrase/dist/types/parser/tokenizer/types";
}
