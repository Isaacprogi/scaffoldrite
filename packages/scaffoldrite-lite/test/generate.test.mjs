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

test("first run creates .scaffoldrite with defaults and a snapshot of the project", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sr-lite-"));
  fs.mkdirSync(path.join(dir, "src/empty"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/app.ts"), "code");
  fs.writeFileSync(path.join(dir, "package.json"), "{}");
  fs.writeFileSync(path.join(dir, "package-lock.json"), "{}");
  fs.writeFileSync(path.join(dir, ".env"), "SECRET=1");
  fs.writeFileSync(path.join(dir, ".env.example"), "SECRET=");
  fs.mkdirSync(path.join(dir, "node_modules/x"), { recursive: true });

  const r = generate({ cwd: dir });

  assert.deepEqual(r.initialized.sort(), [".scaffoldrite/.scaffoldignore", ".scaffoldrite/structure.sr"]);
  assert.match(fs.readFileSync(path.join(dir, ".scaffoldrite/.scaffoldignore"), "utf8"), /node_modules\//);
  assert.equal(
    fs.readFileSync(path.join(dir, ".scaffoldrite/structure.sr"), "utf8"),
    "folder src {\n  folder empty {\n  }\n  file app.ts\n}\nfile .env.example\nfile package.json\n",
  );
  assert.deepEqual(r.created, []);
  assert.equal(fs.readFileSync(path.join(dir, "src/app.ts"), "utf8"), "code");

  // second run does not touch the config files
  assert.deepEqual(generate({ cwd: dir }).initialized, []);
});

test("first run on an empty folder gives an empty structure", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sr-lite-"));
  const r = generate({ cwd: dir });
  assert.equal(fs.readFileSync(path.join(dir, ".scaffoldrite/structure.sr"), "utf8"), "");
  assert.deepEqual(r.created, []);
});

test("creates a missing .scaffoldignore next to an existing structure.sr", () => {
  const dir = project("file a.txt\n");
  const r = generate({ cwd: dir });
  assert.deepEqual(r.initialized, [".scaffoldrite/.scaffoldignore"]);
  assert.deepEqual(r.created, ["a.txt"]);
});

test("dry run on first run writes nothing", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sr-lite-"));
  const r = generate({ cwd: dir, dryRun: true });
  assert.equal(r.initialized.length, 2);
  assert.ok(!fs.existsSync(path.join(dir, ".scaffoldrite")));
});

test("parser errors carry line numbers", () => {
  assert.throws(() => parseStructure("folder a {\n  oops\n}"), /\[Line 2\]/);
  assert.throws(() => parseStructure("folder a {\n"), /Unclosed folder/);
  assert.throws(() => parseStructure("file a\nfile a"), /Duplicate/);
});
