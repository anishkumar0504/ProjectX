const crypto = require("crypto");
const razorpay = require("../config/razorpay");
const prisma = require("../config/prisma");

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

// GET /plans — frontend replaces its hardcoded SUBSCRIPTION_CONFIG with this
async function listActivePlans() {
  const plans = await prisma.plan.findMany({
    where: { isActive: true },
    orderBy: { price: "asc" },
  });
  return plans;
}

// POST /create-order
async function createOrderForUser(userId, planId) {
  const plan = await prisma.plan.findUnique({ where: { id: planId } });
  if (!plan || !plan.isActive) {
    throw new HttpError(404, "Plan not found");
  }

  const amountInPaise = plan.price * 100;

  const razorpayOrder = await razorpay.orders.create({
    amount: amountInPaise,
    currency: "INR",
    receipt: `rcpt_${userId}_${Date.now()}`,
    notes: { userId, planId: plan.id },
  });

  const order = await prisma.order.create({
    data: {
      userId,
      planId: plan.id,
      razorpayOrderId: razorpayOrder.id,
      amount: amountInPaise,
      currency: "INR",
      credits: plan.credits,
      status: "CREATED",
    },
  });

  return {
    orderId: order.id,
    razorpayOrderId: razorpayOrder.id,
    amount: amountInPaise,
    currency: "INR",
    keyId: process.env.RAZORPAY_KEY_ID,
    plan: { id: plan.id, name: plan.name, credits: plan.credits },
  };
}

function matchesSignature(payload, signature, secret) {
  if (
    !secret ||
    typeof signature !== "string" ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }

  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  return crypto.timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

async function fulfillCapturedPayment(order, payment, signature) {
  if (
    payment?.status !== "captured" ||
    !payment.id ||
    payment.order_id !== order.razorpayOrderId ||
    payment.amount !== order.amount ||
    payment.currency !== order.currency
  ) {
    throw new HttpError(400, "Captured payment does not match the order");
  }

  return prisma.$transaction(async (tx) => {
    const claimed = await tx.order.updateMany({
      where: { id: order.id, status: { not: "PAID" } },
      data: {
        status: "PAID",
        razorpayPaymentId: payment.id,
        razorpaySignature: signature,
      },
    });
    if (claimed.count === 0) return { success: true, alreadyProcessed: true };

    await tx.user.update({
      where: { id: order.userId },
      data: { credits: { increment: order.credits } },
    });
    return { success: true, creditsAdded: order.credits };
  });
}

// Checkout and webhooks converge on the same conditional transition.
async function verifyAndCapturePayment(
  userId,
  {
    razorpay_order_id: orderId,
    razorpay_payment_id: paymentId,
    razorpay_signature: signature,
  },
) {
  if (
    typeof orderId !== "string" ||
    !orderId ||
    typeof paymentId !== "string" ||
    !paymentId ||
    !signature
  ) {
    throw new HttpError(400, "Missing payment verification fields");
  }

  const order = await prisma.order.findUnique({
    where: { razorpayOrderId: orderId },
  });
  if (!order) throw new HttpError(404, "Order not found");
  if (order.userId !== userId)
    throw new HttpError(403, "Order does not belong to this user");

  if (
    !matchesSignature(
      `${order.razorpayOrderId}|${paymentId}`,
      signature,
      process.env.RAZORPAY_KEY_SECRET,
    )
  ) {
    throw new HttpError(400, "Invalid payment signature");
  }
  if (order.status === "PAID") return { success: true, alreadyProcessed: true };

  const payment = await razorpay.payments.fetch(paymentId);
  if (
    payment.id !== paymentId ||
    payment.order_id !== order.razorpayOrderId ||
    payment.amount !== order.amount ||
    payment.currency !== order.currency
  ) {
    throw new HttpError(400, "Payment does not match the order");
  }
  if (payment.status === "authorized") return { pending: true };

  return fulfillCapturedPayment(order, payment, signature);
}

function isWebhookSignatureValid(rawBody, signature) {
  return (
    Buffer.isBuffer(rawBody) &&
    matchesSignature(rawBody, signature, process.env.RAZORPAY_WEBHOOK_SECRET)
  );
}

async function handleWebhookEvent(event) {
  const payment = event?.payload?.payment?.entity;
  if (!payment?.order_id || !payment.id) return;

  const order = await prisma.order.findUnique({
    where: { razorpayOrderId: payment.order_id },
  });
  if (!order || order.status === "PAID") return;

  if (event.event === "payment.captured") {
    return fulfillCapturedPayment(order, payment);
  }

  if (event.event === "payment.failed") {
    await prisma.order.updateMany({
      where: { id: order.id, status: "CREATED" },
      data: { status: "FAILED", razorpayPaymentId: payment.id },
    });
  }
}

module.exports = {
  HttpError,
  listActivePlans,
  createOrderForUser,
  verifyAndCapturePayment,
  isWebhookSignatureValid,
  handleWebhookEvent,
};
