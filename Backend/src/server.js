const app = require("./app");
const config = require("./config");
const { startOutputCleanup } = require("./services/output-cleanup.service");
const { startReservationRecovery } = require("./services/document.service");

if (config.nodeEnv !== "test") {
  app.listen(config.port, () => {
    startOutputCleanup();
    startReservationRecovery();
  });
}

module.exports = app;
