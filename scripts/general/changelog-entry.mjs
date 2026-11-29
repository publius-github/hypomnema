#!/usr/bin/env node
// Prints the body of a version's CHANGELOG.md entry (the text under
// `## <version> - <date>`, up to the next `## ` heading) and fails when
// the entry is missing or empty. The release scripts refuse to tag a
// version without one, and release.yml uses the output as the release notes.
//
// With `--since <version>` (the last published release) it prints every
// entry newer than that one instead, each under its own `### <version> -
// <date>` heading: someone updating from that release gets all of it, not
// only the tagged version's few lines. A `--since` version the changelog
// does not have, or the tagged version itself, falls back to the one entry.
//
// Usage: node scripts/general/changelog-entry.mjs [version] [changelog] [--since <version>]
// (version defaults to the VERSION file, changelog to CHANGELOG.md)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const sinceAt = args.indexOf("--since");
const since = sinceAt >= 0 ? (args.splice(sinceAt, 2)[1] ?? "").trim().replace(/^v/, "") : "";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const version = (args[0] ?? fs.readFileSync(path.join(root, "VERSION"), "utf8")).trim();
const changelog = args[1] ?? path.join(root, "CHANGELOG.md");

const lines = fs.readFileSync(changelog, "utf8").split(/\r?\n/);
const headingOf = (v) => lines.findIndex((l) => l.startsWith(`## ${v} - `));
const nextHeading = (from) => {
  const i = lines.findIndex((l, j) => j > from && l.startsWith("## "));
  return i < 0 ? lines.length : i;
};

const start = headingOf(version);
if (start < 0) {
  console.error(`CHANGELOG.md has no "## ${version} - <date>" entry`);
  process.exit(1);
}
const body = lines.slice(start + 1, nextHeading(start)).join("\n").trim();
if (!body) {
  console.error(`CHANGELOG.md entry for ${version} is empty`);
  process.exit(1);
}

const stop = since && since !== version ? headingOf(since) : -1;
if (stop <= start) {
  console.log(body);
  process.exit(0);
}

const sections = [];
for (let at = start; at < stop; at = nextHeading(at)) {
  const text = lines.slice(at + 1, nextHeading(at)).join("\n").trim();
  if (text) sections.push(`#${lines[at]}\n\n${text}`);
}
console.log(sections.join("\n\n"));
