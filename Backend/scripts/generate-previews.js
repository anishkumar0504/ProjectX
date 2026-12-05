const fs = require("fs");
const path = require("path");
const { PrismaClient } = require("@prisma/client");
const { buildPracticalDocx } = require("../Docbuilder");

const prisma = new PrismaClient();

async function generatePreviews() {
  const templates = await prisma.template.findMany();

  // Create previews directory
  const previewsDir = path.join(__dirname, "../public/previews");
  if (!fs.existsSync(previewsDir)) {
    fs.mkdirSync(previewsDir, { recursive: true });
  }

  for (const template of templates) {
    try {
      const content = JSON.parse(template.defaultContent);
      const meta = JSON.parse(template.defaultMeta);

      // Generate a minimal preview document (first page only)
      const buf = await buildPracticalDocx({
        meta: {
          studentName: "Sample Student",
          prn: "20240000000",
          facultyName: meta.facultyName || "Faculty Name",
          title: template.name,
          subject: template.subject,
          program: meta.program || "B.Tech",
          school: meta.school || "DYPIU",
          logoPath: path.join(__dirname, "../dypiu.png"),
        },
        content: {
          aim: content.aim || "Sample aim text for preview purposes",
          objectives: (content.objectives || []).slice(0, 3),
          services: [],
          prerequisites: [],
          architecture: content.architecture || {
            description: "Architecture diagram",
            caption: "Architecture",
          },
          steps: (content.steps || []).slice(0, 2), // First 2 steps
          verification: [],
          expectedOutput: "",
          conclusion: "",
        },
        screenshots: {},
        options: {
          placeholders: "blank",
          screenshotNote: false,
        },
      });

      // Save as DOCX
      const docxPath = path.join(previewsDir, `${template.slug}.docx`);
      fs.writeFileSync(docxPath, buf);

      // Update database with preview path
      await prisma.template.update({
        where: { id: template.id },
        data: { previewImageUrl: `/previews/${template.slug}.docx` },
      });
    } catch {
      process.exitCode = 1;
    }
  }
}

generatePreviews()
  .catch(() => {
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
