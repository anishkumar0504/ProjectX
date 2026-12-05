const express = require("express");
const router = express.Router();
const ctrl = require("../controllers/payment.controller");
const auth = require("../middleware/auth.middleware");
const { paymentLimiter } = require("../middleware/express-rate-limit");

// Public — frontend replaces hardcoded SUBSCRIPTION_CONFIG with this
router.get("/plans", ctrl.getPlans);

router.post("/create-order", auth, paymentLimiter, ctrl.createOrder);
router.post("/verify", auth, paymentLimiter, ctrl.verifyPayment);

// Signed webhooks retain the raw request body for verification.
router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  ctrl.webhook,
);

module.exports = router;
