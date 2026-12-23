const BASE64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** The numbers packed into one segment of a source map's mappings. */
function numbersIn(segment: string): number[] {
  const numbers: number[] = [];
  let value = 0;
  let shift = 0;
  for (const character of segment) {
    const digit = BASE64.indexOf(character);
    if (digit < 0) throw new Error("The source map could not be read.");
    value += (digit & 31) << shift;
    if (digit & 32) shift += 5;
    else {
      // The lowest bit carries the sign.
      numbers.push(value & 1 ? -(value >> 1) : value >> 1);
      value = shift = 0;
    }
  }
  return numbers;
}

/**
 * Reads a source map (version 3, as JSON text) into the line of the program as written that
 * each line of the JavaScript came from, first line first: the line its first mapped piece
 * came from, or null for a line the conversion added.
 */
export function sourceLines(sourceMap: string): (number | null)[] {
  const { mappings } = JSON.parse(sourceMap) as { mappings: string };
  // A segment gives its line in the source as a step from the segment before it, across the whole map.
  let sourceLine = 0;
  return mappings.split(";").map((line) => {
    let first: number | null = null;
    for (const segment of line.split(",")) {
      const numbers = numbersIn(segment);
      // A segment of one number places a piece of JavaScript that came from nowhere.
      if (numbers.length < 4) continue;
      sourceLine += numbers[2]!;
      first ??= sourceLine + 1;
    }
    return first;
  });
}
