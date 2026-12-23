import { describe, expect, it } from "vitest";
import { sourceLines } from "./sourceLines.ts";

describe("the lines a converted program's lines came from, read from its source map", () => {
  it("gives the line of the program as written for each line of the JavaScript", () => {
    // What TypeScript made of an eleven-line program: a four-line interface and a blank line
    // are gone, and a line has been added at the top.
    //
    //    program as written                         JavaScript
    //  1 interface Sighting {                     1 "use strict";
    //  2   bearing: number;                       2 const last = { bearing: 0 };
    //  3 }                                        3 log("ready");
    //  4                                          4 onTick(() => {
    //  5 const last: Sighting = { bearing: 0 };   5     log("tick", last.bearing);
    //  6 log("ready");                            6 });
    //  7
    //  8 onTick(() => {
    //  9   log("tick", last.bearing);
    // 10 });
    const map = {
      version: 3,
      file: "program.js",
      sources: ["../program.ts"],
      names: [],
      mappings:
        ";AAIA,MAAM,IAAI,GAAa,EAAE,OAAO,EAAE,CAAC,EAAE,CAAC;AACtC,GAAG,CAAC,OAAO,CAAC,CAAC;AAEb,MAAM,CAAC,GAAG,EAAE;IACV,GAAG,CAAC,MAAM,EAAE,IAAI,CAAC,OAAO,CAAC,CAAC;AAC5B,CAAC,CAAC,CAAC",
    };
    expect(sourceLines(JSON.stringify(map))).toEqual([null, 5, 6, 8, 9, 10]);
  });
});
