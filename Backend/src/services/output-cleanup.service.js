const fs = require("node:fs/promises");
const path = require("node:path");

const OUTPUT_DIR = path.join(__dirname, "../../uploads/outputs");
const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000;
const RETENTION_MS = 7 * SWEEP_INTERVAL_MS;

async function removeExpiredOutputs(outputDir = OUTPUT_DIR, now = Date.now()) {
  const cutoff = now - RETENTION_MS;
  const entries = await fs.readdir(outputDir, { withFileTypes: true });
  let removed = 0;

  for (const entry of entries) {
    if (!entry.isFile() || !/\.(docx|pdf)$/i.test(entry.name)) continue;

    const filePath = path.join(outputDir, entry.name);
    try {
      const stats = await fs.lstat(filePath);
      if (stats.isFile() && stats.mtimeMs <= cutoff) {
        await fs.unlink(filePath);
        removed++;
      }
    } catch (error) {
      if (error.code !== "ENOENT") {
        console.warn("Could not clean up an expired report file:", error.code || error.message);
      }
    }
  }

  return removed;
}

function startOutputCleanup() {
  async function sweep() {
    try {
      const removed = await removeExpiredOutputs();
      if (removed > 0) console.log(`Removed ${removed} expired report file(s).`);
    } catch (error) {
      console.error("Could not scan generated reports for cleanup:", error.code || error.message);
    } finally {
      setTimeout(sweep, SWEEP_INTERVAL_MS).unref();
    }
  }

  void sweep();
}

module.exports = { removeExpiredOutputs, startOutputCleanup };
