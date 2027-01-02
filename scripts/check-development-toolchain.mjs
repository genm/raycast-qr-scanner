import { readFileSync } from "node:fs";

const [
  packagePath = "package.json",
  nodeVersionPath = ".node-version",
  misePath = "mise.toml",
  npmrcPath = ".npmrc",
  ciWorkflowPath = ".github/workflows/ci.yml",
] = process.argv.slice(2);
const packageJson = JSON.parse(readFileSync(packagePath, "utf8"));
const nodeVersion = readFileSync(nodeVersionPath, "utf8").trim();
const miseConfig = readFileSync(misePath, "utf8");
const npmrc = new Set(
  readFileSync(npmrcPath, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean),
);

const ciWorkflow = readFileSync(ciWorkflowPath, "utf8").split(/\r?\n/);

// True when a `run:` line of the given CI job calls the npm script.
function jobRunsScript(jobId, script) {
  const start = ciWorkflow.indexOf(`  ${jobId}:`);
  if (start === -1) return false;
  const end = ciWorkflow.findIndex((line, index) => index > start && /^ {0,2}[^ #]/.test(line));
  const call = new RegExp(`npm run ${script}(?![\\w:-])`);
  return ciWorkflow
    .slice(start, end === -1 ? undefined : end)
    .some((line) => /^\s+(?:- )?run:/.test(line) && call.test(line));
}

const declaredNpm = /^npm@(?<version>\d+\.\d+\.\d+)$/.exec(packageJson.packageManager);
const miseNpm = /^"npm:npm"\s*=\s*"(?<version>\d+\.\d+\.\d+)"$/m.exec(miseConfig);
const requiredNpmrc = ["engine-strict=true", "save-exact=true", "strict-allow-scripts=true"];
const missingNpmrc = requiredNpmrc.filter((entry) => !npmrc.has(entry));

const errors = [];
if (packageJson.engines?.node !== `^${nodeVersion}`) {
  errors.push("package.json engines.node must be a caret range matching .node-version");
}
if (!declaredNpm) {
  errors.push('packageManager must pin npm as "npm@<exact-version>"');
}
if (!miseNpm || miseNpm.groups.version !== declaredNpm?.groups.version) {
  errors.push("mise.toml must pin the npm version declared by packageManager");
}
if (missingNpmrc.length > 0) {
  errors.push(`.npmrc is missing required settings: ${missingNpmrc.join(", ")}`);
}

if (!/npm run format:check(?![\w:-])/.test(packageJson.scripts?.check ?? "")) {
  errors.push("the check script must run format:check");
}
// npm runs scripts through cmd.exe on Windows, which passes single quotes to the tool as part of the pattern.
const singleQuoted = ["format", "format:check"].filter((name) => packageJson.scripts?.[name]?.includes("'"));
if (singleQuoted.length > 0) {
  errors.push(`scripts must quote patterns with double quotes for Windows: ${singleQuoted.join(", ")}`);
}
if (!jobRunsScript("check", "check")) {
  errors.push('the macOS CI job "check" must run "npm run check"');
}
if (!jobRunsScript("windows", "format:check")) {
  errors.push('the Windows CI job "windows" must run "npm run format:check"');
}

if (errors.length > 0) {
  console.error(JSON.stringify({ error: "development-toolchain-contract-mismatch", errors }));
  process.exit(1);
}

console.log(
  JSON.stringify({
    node: nodeVersion,
    npm: declaredNpm.groups.version,
    installScripts: "strict-allowlist",
    dependencyVersions: "exact",
    contract: "matched",
  }),
);
