require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const routes = require("./routes");
const { errorHandler } = require("./middleware/error.middleware");

const app = express();
// Use one trusted proxy hop for client-IP rate limiting.
app.set("trust proxy", 1);
for (const d of ["uploads/temp", "uploads/outputs"]) {
  fs.mkdirSync(path.join(__dirname, "..", d), { recursive: true });
}

app.use(
  "/previews",
  express.static(path.join(__dirname, "..", "public", "previews")),
);
app.use(
  "/templates",
  express.static(path.join(__dirname, "..", "public", "templates")),
);
app.use(
  cors({
    origin: [
      "https://projectx.iamanish.in",
      "http://localhost:5173",
      "http://localhost:3000",
      "https://projectx.landing.iamanish.in",
    ],
  }),
);
// Razorpay verifies the raw request bytes before JSON parsing.
app.use("/api/payment/webhook", express.raw({ type: "application/json" }));

app.use("/code", require("./routes/code.routes"));

app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true }));
app.get("/health", (req, res) => {
  res.status(200).json({ message: "ok" });
});
const cleanupRoutes = require("./routes/cleanup.routes");
app.use("/api", cleanupRoutes);

app.use("/api", routes);

app.use(errorHandler);

module.exports = app;
