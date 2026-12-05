const { execFileSync } = require("node:child_process");
const path = require("node:path");
const url = require("./database-url");

module.exports = async () => {
  execFileSync(process.execPath, [path.resolve(__dirname, "../node_modules/prisma/build/index.js"), "migrate", "deploy"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  });
};
