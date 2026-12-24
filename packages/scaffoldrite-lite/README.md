# scaffoldrite-lite

Generate your project's folders and files from a single `structure.sr` file.

It does one thing: it creates whatever in the structure is missing. It never deletes anything and never overwrites a file that already exists. After you edit the structure, run it again to pick up the changes.

## First run

If `.scaffoldrite/` does not exist yet, the first run creates it:

- `.scaffoldignore`, filled with the paths projects usually ignore: `node_modules`, `.git`, build output (`dist`, `build`, `.next`, ...), caches, coverage, lock files, `.env` files (but not `.env.example`), logs, and editor/OS files.
- `structure.sr`, describing your project as it is right now, minus anything the ignore file matches. In an empty folder it starts empty.

Nothing else is created on that run. Edit `structure.sr` and run again to generate. If only one of the two files is missing, only that one is created.

## Setup

```
your-project/
└── .scaffoldrite/
    ├── structure.sr
    └── .scaffoldignore   (optional)
```

`.scaffoldrite/structure.sr`:

```
folder src {
  folder components {
    file Button.tsx
  }
  file index.ts
}
file README.md
```

`.scaffoldrite/.scaffoldignore` uses `.gitignore` syntax: comment lines start with `#`. Anything it matches is skipped:

```
node_modules
dist
.env
```

## Run it

With npx, no install needed:

```bash
npx scaffoldrite-lite
```

Or install it in the project and add a script:

```bash
npm install -D scaffoldrite-lite
```

```json
{
  "scripts": {
    "structure": "scaffoldrite-lite"
  }
}
```

```bash
npm run structure
```

Add `--dry-run` to see what would be created without writing anything.

## Use it from code

```js
const { generate } = require("scaffoldrite-lite");

const { initialized, added, created, existing, ignored, conflicts } = generate({ cwd: process.cwd(), dryRun: false });
```

## Rules

- On first run, missing `.scaffoldrite/structure.sr` and `.scaffoldignore` are created (see above).
- Folders and files in `structure.sr` that are missing on disk get created. New files are empty.
- Folders and files on disk that `structure.sr` does not list yet, and `.scaffoldignore` does not match, get added to `structure.sr`. So if you stop ignoring something, it shows up on the next run. Your comments and formatting in `structure.sr` are kept.
- Existing files and folders are left exactly as they are.
- Nothing is ever deleted, including files that are not in the structure.
- If a path exists with the wrong type (a file where the structure says folder, or the other way round), it is reported as a conflict and left alone. The command exits with code 1.
- `//` comments are allowed in `structure.sr`. A `constraints { }` block from the full scaffoldrite CLI is accepted and ignored.
