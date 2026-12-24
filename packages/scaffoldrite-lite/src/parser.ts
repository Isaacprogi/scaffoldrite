export type FileNode = { type: "file"; name: string };
export type FolderNode = {
  type: "folder";
  name: string;
  children: Node[];
  /** 0-based index of the line holding this folder's closing "}" (for the root: the line after the last statement). */
  endLine?: number;
  /** Nesting depth of this folder's children: 0 for the root. */
  depth?: number;
};
export type Node = FolderNode | FileNode;

/**
 * Parses the structure.sr format:
 *
 *   folder src {
 *     file index.ts
 *   }
 *
 * `//` comments are allowed. A `constraints { ... }` block is accepted
 * (so files written for the full scaffoldrite CLI still work) but ignored.
 */
export function parseStructure(input: string): FolderNode {
  const lines = input.split(/\r?\n/);
  const root: FolderNode = { type: "folder", name: "", children: [], depth: 0 };
  const stack: FolderNode[] = [root];

  let constraintsDepth = 0;
  let lastStatementLine = -1;

  for (let i = 0; i < lines.length; i++) {
    const lineNumber = i + 1;
    const line = lines[i].split("//")[0].trim();
    if (!line) continue;
    lastStatementLine = i;

    // Skip a constraints block entirely
    if (constraintsDepth > 0) {
      if (line.includes("{")) constraintsDepth++;
      if (line.includes("}")) constraintsDepth--;
      continue;
    }
    if (/^constraints\s*\{$/.test(line)) {
      constraintsDepth = 1;
      continue;
    }

    const parent = stack[stack.length - 1];

    const folderMatch = line.match(/^folder\s+(.+?)\s*\{$/);
    if (folderMatch) {
      const name = folderMatch[1];
      assertUnique(parent, name, lineNumber);
      const folder: FolderNode = { type: "folder", name, children: [], depth: stack.length };
      parent.children.push(folder);
      stack.push(folder);
      continue;
    }

    const fileMatch = line.match(/^file\s+(.+)$/);
    if (fileMatch) {
      const name = fileMatch[1].trim();
      assertUnique(parent, name, lineNumber);
      parent.children.push({ type: "file", name });
      continue;
    }

    if (line === "}") {
      if (stack.length === 1) {
        throw new Error(`[Line ${lineNumber}] Unexpected "}"`);
      }
      stack.pop()!.endLine = i;
      continue;
    }

    throw new Error(`[Line ${lineNumber}] Unknown statement: "${line}"`);
  }

  if (constraintsDepth > 0) throw new Error("Unclosed constraints block");
  if (stack.length !== 1) throw new Error("Unclosed folder block");

  root.endLine = lastStatementLine + 1;

  return root;
}

function assertUnique(parent: FolderNode, name: string, lineNumber: number) {
  if (name.includes("/") || name.includes("\\") || name === "." || name === "..") {
    throw new Error(`[Line ${lineNumber}] Invalid name "${name}": use nested folder blocks instead of paths`);
  }
  if (parent.children.some((c) => c.name === name)) {
    throw new Error(`[Line ${lineNumber}] Duplicate name "${name}" in the same folder`);
  }
}
