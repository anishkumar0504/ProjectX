// Force test environment BEFORE anything else loads
process.env.NODE_ENV = "test";

process.env.DATABASE_URL = require("./database-url");
process.env.DIRECT_URL = process.env.DATABASE_URL;
process.env.RAZORPAY_KEY_ID ||= "rzp_test_projectx";
process.env.RAZORPAY_KEY_SECRET ||= "test-razorpay-key";
process.env.RAZORPAY_WEBHOOK_SECRET ||= "test-razorpay-webhook-key";

process.env.AUTH_MIDDLEWARE_ENABLED = "false";
process.env.JWT_SECRET = "test-jest-secret-key-12345";
process.env.GEMINI_API_KEY = "fake-key-for-tests";