#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const ROOT = process.cwd();

const CORE_PRODUCT_DOCS = [
  "README.md",
  "archive/docs/README.md",
  "archive/docs/product/PRODUCT_SCREEN_ATLAS.md",
  "archive/docs/engineering/ARCHITECTURE.md",
  "archive/docs/engineering/CODEBASE_MAP.md",
  "archive/docs/database/DATABASE_STRUCTURE.md",
  "archive/docs/marketing/STRYT_PITCH_DECK_MASTER_PLAYBOOK.md",
];

const LINK_CHECKED_DOCS = [
  ...CORE_PRODUCT_DOCS,
  "AGENTS.md",
  "archive/README.md",
  "archive/docs/plans/PRE_RELEASE_2_REMEDIATION_PLAN.md",
  "archive/docs/launch/PLAY_CLOSED_TEST_TODAY.md",
];

const ALLOWED_ROOT_MARKDOWN = new Set([
  "README.md",
  "AGENTS.md",
  "GEMINI.md",
  "CLAUDE.md",
]);

const BANNED_DOC_PATTERNS = [
  {
    name: "legacy-store-tsx",
    regex: /src\/store\.tsx/g,
    message: "References removed src/store.tsx (use src/store.ts / domain services).",
  },
  {
    name: "retired-escrow-wording",
    regex: /\bescrow\b/gi,
    message: "Uses retired 'escrow' wording (STRYT uses direct UPI/cash verification and milestone agreements).",
  },
  {
    name: "stale-94-tables",
    regex: /\b94\s+(?:database\s+|PostGIS\s+)?tables\b/gi,
    message: "Uses stale '94 tables' count (live public schema has 103 tables & 3 views).",
  },
  {
    name: "workstation-file-uri",
    regex: /file:\/\/\//gi,
    message: "Contains machine-specific file:/// URI instead of a workspace-relative link.",
  },
];

const errors = [];

function toPosix(relPath) {
  return relPath.split(path.sep).join("/");
}

function addError(file, rule, detail) {
  errors.push(`${toPosix(file)} [${rule}]: ${detail}`);
}

function stripFencedCodeBlocks(content) {
  const lines = content.split(/\r?\n/);
  const kept = [];
  let inFence = false;
  let fenceMarker = "";

  for (const line of lines) {
    const trimmed = line.trimStart();
    const match = trimmed.match(/^(`{3,}|~{3,})/);
    if (match) {
      const marker = match[1];
      if (!inFence) {
        inFence = true;
        fenceMarker = marker[0];
      } else if (marker[0] === fenceMarker) {
        inFence = false;
        fenceMarker = "";
      }
      kept.push("");
      continue;
    }
    kept.push(inFence ? "" : line);
  }

  return kept.join("\n");
}

function checkRequiredFiles() {
  const required = [...new Set([...CORE_PRODUCT_DOCS, "AGENTS.md", "archive/README.md"])];
  for (const relPath of required) {
    const fullPath = path.join(ROOT, relPath);
    if (!fs.existsSync(fullPath)) {
      addError(relPath, "missing-core-doc", "Required living documentation file is missing.");
    }
  }
}

function checkRootCleanliness() {
  const entries = fs.readdirSync(ROOT, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (ext === ".md" && !ALLOWED_ROOT_MARKDOWN.has(entry.name)) {
      addError(
        entry.name,
        "root-cleanliness",
        "Unauthorized root Markdown file. Move project docs into archive/docs/ and index in archive/docs/README.md.",
      );
    } else if ([".pdf", ".docx", ".xlsx"].includes(ext)) {
      addError(
        entry.name,
        "root-cleanliness",
        "Loose document/report binary at repository root. Place under archive/docs/ or archive/output/.",
      );
    }
  }
}

function checkMarkdownLinks(relPath) {
  const fullPath = path.join(ROOT, relPath);
  if (!fs.existsSync(fullPath)) return;

  const raw = fs.readFileSync(fullPath, "utf8");
  const clean = stripFencedCodeBlocks(raw);
  const lines = clean.split(/\r?\n/);

  // Matches standard markdown links [text](target), skipping image syntax is optional — validate image paths too!
  const linkRegex = /\[[^\]]*\]\(([^)]+)\)/g;

  lines.forEach((line, idx) => {
    let match;
    while ((match = linkRegex.exec(line)) !== null) {
      let target = match[1].trim();
      // Ignore optional markdown title: (path "title")
      const titleSplit = target.match(/^(\S+)\s+["'][^"']*["']$/);
      if (titleSplit) {
        target = titleSplit[1];
      }
      if (target.startsWith("<") && target.endsWith(">")) {
        target = target.slice(1, -1).trim();
      }
      if (!target) continue;

      if (/^file:\/\//i.test(target)) {
        addError(relPath, "file-uri-link", `Line ${idx + 1}: machine-specific file:// URI is disallowed (${target}).`);
        continue;
      }

      if (/^(https?:|mailto:|tel:|data:|#)/i.test(target)) {
        continue;
      }

      const [withoutHash] = target.split("#");
      const [withoutQuery] = withoutHash.split("?");
      if (!withoutQuery) continue;

      let decoded = withoutQuery;
      try {
        decoded = decodeURIComponent(withoutQuery);
      } catch {
        // Keep raw path if percent-encoding is malformed; existsSync below will validate it.
      }

      const resolved = decoded.startsWith("/")
        ? path.join(ROOT, decoded.slice(1))
        : path.resolve(path.dirname(fullPath), decoded);

      if (!fs.existsSync(resolved)) {
        addError(relPath, "broken-link", `Line ${idx + 1}: target does not exist (${target}).`);
      }
    }
  });
}

function checkBannedPatterns(relPath) {
  const fullPath = path.join(ROOT, relPath);
  if (!fs.existsSync(fullPath)) return;

  const content = fs.readFileSync(fullPath, "utf8");
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    for (const rule of BANNED_DOC_PATTERNS) {
      rule.regex.lastIndex = 0;
      if (rule.regex.test(line)) {
        addError(relPath, rule.name, `Line ${idx + 1}: ${rule.message}`);
      }
    }
  });
}

function checkEdgeFunctionCoverage() {
  const functionsDir = path.join(ROOT, "supabase", "functions");
  const atlasPath = path.join(ROOT, "archive", "docs", "product", "PRODUCT_SCREEN_ATLAS.md");
  if (!fs.existsSync(functionsDir) || !fs.existsSync(atlasPath)) return;

  const atlasText = fs.readFileSync(atlasPath, "utf8");
  const dirs = fs.readdirSync(functionsDir, { withFileTypes: true }).filter((d) => d.isDirectory());

  for (const dir of dirs) {
    if (dir.name.startsWith("_")) continue;
    const entryFile = path.join(functionsDir, dir.name, "index.ts");
    if (!fs.existsSync(entryFile)) continue;

    if (!atlasText.includes(dir.name)) {
      addError(
        "archive/docs/product/PRODUCT_SCREEN_ATLAS.md",
        "undocumented-edge-function",
        `Active Supabase Edge Function '${dir.name}' is not documented in PRODUCT_SCREEN_ATLAS.md.`,
      );
    }
  }
}

function checkPackageGate() {
  const pkgPath = path.join(ROOT, "package.json");
  if (!fs.existsSync(pkgPath)) return;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  const scripts = pkg.scripts || {};
  if (!scripts["check-docs"]) {
    addError("package.json", "missing-check-docs-script", "Expected scripts['check-docs'] to exist.");
  }
  if (!scripts.lint || !String(scripts.lint).includes("check-docs")) {
    addError("package.json", "lint-missing-check-docs", "Expected scripts['lint'] to invoke 'check-docs'.");
  }
}

checkRequiredFiles();
checkRootCleanliness();
for (const docPath of LINK_CHECKED_DOCS) {
  checkMarkdownLinks(docPath);
}
for (const docPath of CORE_PRODUCT_DOCS) {
  checkBannedPatterns(docPath);
}
checkEdgeFunctionCoverage();
checkPackageGate();

if (errors.length > 0) {
  console.error(`\n[check-docs] Failed with ${errors.length} documentation sync error(s):\n`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  console.error("\nSee AGENTS.md for compulsory documentation sync rules.\n");
  process.exit(1);
}

console.log(
  `[check-docs] OK (${LINK_CHECKED_DOCS.length} docs checked, edge functions & root cleanliness verified).`,
);
