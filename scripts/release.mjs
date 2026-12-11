// Publish a new ClipManager version.
//   npm run release -- patch "Fixed X" "Added Y"     (patch | minor | major)
// Bumps the version, commits, creates a tag whose notes become the release notes
// (shown in the app's "Update available" prompt) and pushes. GitHub Actions builds the rest.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const [kind = "patch", ...notes] = process.argv.slice(2);
if (!["patch", "minor", "major"].includes(kind)) {
  console.error('Usage: npm run release -- patch|minor|major "note" "another note"');
  process.exit(1);
}
const run = (cmd) => execSync(cmd, { stdio: "inherit" });
if (execSync("git status --porcelain").toString().trim()) {
  console.error("Commit or stash your changes first.");
  process.exit(1);
}

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const parts = pkg.version.split(".").map(Number);
if (kind === "major") parts.splice(0, 3, parts[0] + 1, 0, 0);
if (kind === "minor") parts.splice(1, 2, parts[1] + 1, 0);
if (kind === "patch") parts[2] += 1;
const version = parts.join(".");
pkg.version = version;
writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
run("npm install --package-lock-only --silent");

const body = notes.length ? notes.map((n) => `- ${n}`).join("\n") : "- Improvements and fixes";
const msgFile = join(mkdtempSync(join(tmpdir(), "clipmanager-")), "tag.txt");
writeFileSync(msgFile, `ClipManager ${version}\n\n${body}\n`);

run("git add package.json package-lock.json");
run(`git commit -m "ClipManager ${version}"`);
run(`git tag -a v${version} -F "${msgFile}"`);
run(`git push origin HEAD v${version}`);
console.log(`\nv${version} pushed. GitHub builds it in about 10 minutes:`);
console.log("https://github.com/Daniellider1999/ClipManager/actions");
