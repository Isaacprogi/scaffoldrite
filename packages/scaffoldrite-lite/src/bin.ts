#!/usr/bin/env node
import { generate } from "./generate";

const dryRun = process.argv.includes("--dry-run");

try {
  const { initialized, created, existing, ignored, conflicts } = generate({ dryRun });
  const verb = dryRun ? "Would create" : "Created";

  for (const p of initialized) console.log(`  * ${p} (${dryRun ? "would be " : ""}created on first run)`);

  for (const p of created) console.log(`  + ${p}`);
  for (const p of conflicts) console.warn(`  ! ${p} (exists with the wrong type, left alone)`);

  console.log(
    `${verb} ${created.length}, already there ${existing.length}` +
      (ignored.length ? `, ignored ${ignored.length}` : "") +
      (conflicts.length ? `, conflicts ${conflicts.length}` : ""),
  );

  if (conflicts.length) process.exitCode = 1;
} catch (err) {
  console.error(`scaffoldrite-lite: ${(err as Error).message}`);
  process.exitCode = 1;
}
