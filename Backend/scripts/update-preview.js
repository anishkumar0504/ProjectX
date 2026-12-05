const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function update() {
  try {
    await prisma.template.update({
      where: { slug: "vpc-endpoint-s3" },
      data: { previewImageUrl: "/previews/vpc-endpoint-s3.png" },
    });
  } catch {
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

update();
