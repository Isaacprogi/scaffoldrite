import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { generate, parseStructure } = require("../dist/index.js");

function project(structure, ignoreFile) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sr-lite-"));
  fs.mkdirSync(path.join(dir, ".scaffoldrite"));
  fs.writeFileSync(path.join(dir, ".scaffoldrite/structure.sr"), structure);
  if (ignoreFile !== undefined) fs.writeFileSync(path.join(dir, ".scaffoldrite/.scaffoldignore"), ignoreFile);
  return dir;
}

const STRUCTURE = `
// comment
folder src {
  folder lib {
    file util.ts
  }
  file index.ts
}
file README.md
constraints {
  maxFiles src 10
}
`;

test("creates everything on a fresh project", () => {
  const dir = project(STRUCTURE);
  const r = generate({ cwd: dir });
  assert.deepEqual(r.created.sort(), ["README.md", "src/", "src/index.ts", "src/lib/", "src/lib/util.ts"]);
  assert.ok(fs.statSync(path.join(dir, "src/lib")).isDirectory());
  assert.equal(fs.readFileSync(path.join(dir, "src/lib/util.ts"), "utf8"), "");
});

test("re-running only adds what is new, keeps content, deletes nothing", () => {
  const dir = project(STRUCTURE);
  generate({ cwd: dir });
  fs.writeFileSync(path.join(dir, "src/index.ts"), "keep me");
  fs.writeFileSync(path.join(dir, "extra.txt"), "not in structure");

  fs.writeFileSync(
    path.join(dir, ".scaffoldrite/structure.sr"),
    STRUCTURE.replace("file index.ts", "file index.ts\n  file app.ts"),
  );
  const r = generate({ cwd: dir });

  assert.deepEqual(r.created, ["src/app.ts"]);
  assert.equal(fs.readFileSync(path.join(dir, "src/index.ts"), "utf8"), "keep me");
  assert.ok(fs.existsSync(path.join(dir, "extra.txt")));
});

test("respects .scaffoldignore", () => {
  const dir = project(STRUCTURE, "# comment\nlib/\nREADME.md\n");
  const r = generate({ cwd: dir });
  assert.deepEqual(r.created.sort(), ["src/", "src/index.ts"]);
  assert.deepEqual(r.ignored.sort(), ["README.md", "src/lib/"]);
  assert.ok(!fs.existsSync(path.join(dir, "src/lib")));
});

test("dry run writes nothing", () => {
  const dir = project(STRUCTURE);
  const r = generate({ cwd: dir, dryRun: true });
  assert.equal(r.created.length, 5);
  assert.ok(!fs.existsSync(path.join(dir, "src")));
});

test("reports type conflicts without touching them", () => {
  const dir = project("file src\n");
  fs.mkdirSync(path.join(dir, "src"));
  const r = generate({ cwd: dir });
  assert.deepEqual(r.conflicts, ["src"]);
  assert.ok(fs.statSync(path.join(dir, "src")).isDirectory());
});

test("missing structure file throws", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sr-lite-"));
  assert.throws(() => generate({ cwd: dir }), /No structure file/);
});

test("parser errors carry line numbers", () => {
  assert.throws(() => parseStructure("folder a {\n  oops\n}"), /\[Line 2\]/);
  assert.throws(() => parseStructure("folder a {\n"), /Unclosed folder/);
  assert.throws(() => parseStructure("file a\nfile a"), /Duplicate/);
});
