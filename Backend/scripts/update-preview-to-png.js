const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function update() {
  await prisma.template.update({
    where: { slug: "vpc-endpoint-s3" },
    data: { previewImageUrl: "/previews/vpc-endpoint-s3.png" },
  });
  await prisma.$disconnect();
}

update().catch(() => {
  process.exitCode = 1;
});
