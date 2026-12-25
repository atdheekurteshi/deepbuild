// Runs every test:* script that needs neither the Firebase emulators nor this file.
// They share .test-build, so they run one after another.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { scripts } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const skipped = ["test:node", "test:e2e"];
const names = Object.keys(scripts).filter(name => name.startsWith("test:") && !skipped.includes(name));
const failed = names.filter(name => {
  const { status, stdout, stderr } = spawnSync("npm", ["run", "--silent", name], { encoding: "utf8" });
  console.log(`${status === 0 ? "ok  " : "FAIL"} ${name}`);
  if (status !== 0) console.log(stdout, stderr);
  return status !== 0;
});
console.log(`${names.length - failed.length} of ${names.length} test scripts passed`);
process.exit(failed.length ? 1 : 0);
