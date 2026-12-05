module.exports = process.env.TEST_DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5432/appdb?schema=projectx_test";
