/** A part of a kind of value: one of the things it holds. */
export interface ApiMember {
  name: string;
  /** The part as it is declared: its name and what kind of thing it is. */
  signature: string;
  /** What the declarations say of it; empty if they say nothing. */
  doc: string;
}

/** One thing a program can use. */
export interface ApiEntry {
  /** A function to call, a value to read, or a kind of value that functions and readings hand over. */
  kind: "function" | "value" | "type";
  name: string;
  /** How it is declared, without the words that only the compiler needs. */
  signature: string;
  doc: string;
  /** The parts of a kind of value; none for anything else. */
  members: ApiMember[];
}

/** A section of the declarations, under the title they give it. */
export interface ApiSection {
  title: string;
  entries: ApiEntry[];
}

const SECTION = /^\/\/ -{3,} (.+?) -{3,}$/;
const FUNCTION = /^declare function (\w+)(.*);$/;
const VALUE = /^declare (?:const|var|let) (\w+)(: .*);$/;
const TYPE = /^type (\w+)( = .*);$/;
const INTERFACE = /^interface (\w+)((?: extends [\w, ]+)?) \{$/;
const MEMBER = /^(?:readonly )?((\w+).*);$/;

/**
 * Reads the robot API's declarations into a reference: every function, reading and kind of
 * value, in the declarations' own sections and order, each with what its comment says of it.
 * The declarations are what the editor checks programs against, so a reference read from
 * them cannot fall out of step with what a program can use.
 *
 * It reads declarations as that file writes them, one to a line, and no more of TypeScript than that.
 */
export function apiReference(declarations: string): ApiSection[] {
  const sections: ApiSection[] = [];
  /** The comment waiting for the declaration it is about. */
  let doc = "";
  /** The comment being read, while it runs over several lines. */
  let comment: string[] | null = null;
  /** The kind of value whose parts are being read. */
  let open: ApiEntry | null = null;

  const add = (entry: Omit<ApiEntry, "doc" | "members">) => {
    const added = { ...entry, doc, members: [] };
    sections.at(-1)?.entries.push(added);
    doc = "";
    return added;
  };

  for (const raw of declarations.split("\n")) {
    const line = raw.trim();
    if (comment) {
      if (line.endsWith("*/")) {
        doc = comment.join(" ");
        comment = null;
      } else comment.push(line.replace(/^\* ?/, ""));
      continue;
    }
    if (line.startsWith("/**")) {
      if (line.endsWith("*/")) doc = line.slice(3, -2).trim();
      else comment = [];
      continue;
    }

    const section = SECTION.exec(line);
    if (section) {
      sections.push({ title: section[1]!, entries: [] });
      continue;
    }
    if (open) {
      const member = MEMBER.exec(line);
      if (member) {
        open.members.push({ name: member[2]!, signature: member[1]!, doc });
        doc = "";
      } else if (line === "}") open = null;
      continue;
    }

    const [, functionName, called] = FUNCTION.exec(line) ?? [];
    const [, valueName, valueKind] = VALUE.exec(line) ?? [];
    const [, typeName, alias] = TYPE.exec(line) ?? [];
    const [, interfaceName, extended] = INTERFACE.exec(line) ?? [];
    if (functionName) add({ kind: "function", name: functionName, signature: functionName + called });
    else if (valueName) add({ kind: "value", name: valueName, signature: valueName + valueKind });
    else if (typeName) add({ kind: "type", name: typeName, signature: typeName + alias });
    else if (interfaceName) open = add({ kind: "type", name: interfaceName, signature: interfaceName + extended });
  }
  return sections;
}
