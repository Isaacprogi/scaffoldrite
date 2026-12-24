import fs from "fs";
import path from "path";
import ignore from "ignore";
import { parseStructure, FolderNode } from "./parser";

export const CONFIG_DIR = ".scaffoldrite";
export const STRUCTURE_FILE = "structure.sr";
export const IGNORE_FILE = ".scaffoldignore";

export type GenerateOptions = {
  /** Project root. Defaults to process.cwd(). */
  cwd?: string;
  /** Report what would be created without touching the disk. */
  dryRun?: boolean;
};

export type GenerateResult = {
  /** Paths (relative, forward slashes) that were created. Folders end with "/". */
  created: string[];
  /** Paths that already existed and were left alone. */
  existing: string[];
  /** Paths skipped because .scaffoldignore matches them. */
  ignored: string[];
  /** Paths where the disk has a file but the structure wants a folder, or the other way round. */
  conflicts: string[];
};

/**
 * Reads .scaffoldrite/structure.sr and creates every folder and file in it
 * that does not exist yet. Existing files are never overwritten and nothing
 * is ever deleted, so it is safe to run again after editing the structure.
 */
export function generate(options: GenerateOptions = {}): GenerateResult {
  const root = path.resolve(options.cwd ?? process.cwd());
  const configDir = path.join(root, CONFIG_DIR);
  const structurePath = path.join(configDir, STRUCTURE_FILE);

  if (!fs.existsSync(structurePath)) {
    throw new Error(`No structure file found at ${path.join(CONFIG_DIR, STRUCTURE_FILE)}`);
  }

  const tree = parseStructure(fs.readFileSync(structurePath, "utf8"));

  const ig = ignore();
  const ignorePath = path.join(configDir, IGNORE_FILE);
  if (fs.existsSync(ignorePath)) ig.add(fs.readFileSync(ignorePath, "utf8"));

  const result: GenerateResult = { created: [], existing: [], ignored: [], conflicts: [] };

  const walk = (folder: FolderNode, relDir: string) => {
    for (const node of folder.children) {
      const rel = relDir ? `${relDir}/${node.name}` : node.name;
      const isFolder = node.type === "folder";
      const label = isFolder ? `${rel}/` : rel;

      // Never write into .scaffoldrite itself
      if (rel === CONFIG_DIR || rel.startsWith(`${CONFIG_DIR}/`)) continue;

      if (ig.ignores(label)) {
        result.ignored.push(label);
        continue;
      }

      const abs = path.join(root, rel);
      const stat = fs.statSync(abs, { throwIfNoEntry: false });

      if (stat) {
        if (stat.isDirectory() !== isFolder) {
          result.conflicts.push(label);
          continue;
        }
        result.existing.push(label);
      } else {
        if (!options.dryRun) {
          if (isFolder) fs.mkdirSync(abs, { recursive: true });
          else {
            fs.mkdirSync(path.dirname(abs), { recursive: true });
            fs.writeFileSync(abs, "", { flag: "wx" });
          }
        }
        result.created.push(label);
      }

      if (node.type === "folder") walk(node, rel);
    }
  };

  walk(tree, "");
  return result;
}
