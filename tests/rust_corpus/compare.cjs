// Compares the Rust-subset interpreter with the real rustc on every program in ok/, ok2/ (output + exit code) and bad/ (error code).
// Run: node tests/rust_corpus/compare.cjs   (needs rustc on PATH; skips with a note if it is missing)
const path = require("path"), fs = require("fs"), cp = require("child_process"), os = require("os");
global.AK = {};
require(path.join(__dirname, "..", "..", "src", "rusteval.js")); require(path.join(__dirname, "..", "..", "src", "rusteval2.js"));
if (cp.spawnSync("rustc", ["--version"]).status !== 0) { console.log("rustc not found: corpus comparison skipped"); process.exit(0); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "akrs-")); let pass = 0, fail = 0;
for (const dir of ["ok", "ok2"]) for (const f of fs.readdirSync(path.join(__dirname, dir))) {
  const file = path.join(__dirname, dir, f), exe = path.join(tmp, dir + f.replace(".rs", ""));
  const c = cp.spawnSync("rustc", ["--edition", "2021", "-A", "warnings", "-o", exe, file]); if (c.status !== 0) { console.log("rustc rejects", f); fail++; continue; }
  const r = cp.spawnSync(exe), got = AK.rustRun(fs.readFileSync(file, "utf8"));
  if (got.out === r.stdout.toString() && got.code === r.status) pass++; else { fail++; console.log("DIFF", dir + "/" + f, JSON.stringify(r.stdout.toString()), JSON.stringify(got.out), got.err.split("\n")[0]); }
}
for (const f of fs.readdirSync(path.join(__dirname, "bad"))) {
  const file = path.join(__dirname, "bad", f), c = cp.spawnSync("rustc", ["--edition", "2021", "-A", "warnings", "-o", path.join(tmp, "x"), file]);
  const want = (/error\[(E\d+)\]/.exec(c.stderr.toString()) || [])[1], got = (/error\[(E\d+)\]/.exec(AK.rustRun(fs.readFileSync(file, "utf8")).err) || [])[1];
  if (want && want === got) pass++; else { fail++; console.log("ERRDIFF", f, want, got); }
}
console.log("rust corpus: " + pass + " match rustc, " + fail + " differ"); process.exit(fail ? 1 : 0);
