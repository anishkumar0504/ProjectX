-- Bring migration history up to the existing Prisma schema, including
-- installations that previously synchronized these fields with db push.
BEGIN;

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "name" TEXT,
  ADD COLUMN IF NOT EXISTS "provider" TEXT NOT NULL DEFAULT 'LOCAL',
  ADD COLUMN IF NOT EXISTS "providerId" TEXT,
  ALTER COLUMN "password" DROP NOT NULL;

ALTER TABLE "Template"
  ADD COLUMN IF NOT EXISTS "previewImageUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "screenshots" TEXT;

ALTER TABLE "Document"
  ADD COLUMN IF NOT EXISTS "sectionOrder" TEXT,
  ADD COLUMN IF NOT EXISTS "reservedCredits" INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  CREATE TYPE "OrderStatus" AS ENUM ('CREATED', 'PAID', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Plan" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "originalPrice" INTEGER NOT NULL,
  "price" INTEGER NOT NULL,
  "credits" INTEGER NOT NULL,
  "features" TEXT[],
  "popular" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Order" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "planId" TEXT NOT NULL,
  "razorpayOrderId" TEXT NOT NULL,
  "razorpayPaymentId" TEXT,
  "razorpaySignature" TEXT,
  "amount" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "credits" INTEGER NOT NULL,
  "status" "OrderStatus" NOT NULL DEFAULT 'CREATED',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Order_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "Order_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "Order_razorpayOrderId_key" ON "Order"("razorpayOrderId");

-- The initial migration used RESTRICT; the current Prisma relation uses CASCADE.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = '"Document"'::regclass
      AND conname = 'Document_templateId_fkey'
      AND confdeltype <> 'c'
  ) THEN
    ALTER TABLE "Document" DROP CONSTRAINT "Document_templateId_fkey";
    ALTER TABLE "Document" ADD CONSTRAINT "Document_templateId_fkey"
      FOREIGN KEY ("templateId") REFERENCES "Template"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

COMMIT;
