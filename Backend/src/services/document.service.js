const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const path = require("path");
const fs = require("fs");
const templateService = require("./template.service");
const geminiService = require("./gemini.service");
const docBuilderService = require("./docBuilder.service");
const { ApiError } = require("../utils/apiError");

// ✅ Matches the "10 credits = 1 file" rule from your pricing page
const CREDIT_COST_PER_DOCUMENT = 10;
const RESERVATION_MAX_AGE_MS = 60 * 60 * 1000;
const RECOVERY_INTERVAL_MS = 5 * 60 * 1000;

async function refundReservation(doc, message) {
  await prisma.$transaction(async (tx) => {
    const released = await tx.document.updateMany({
      where: { id: doc.id, status: "GENERATING", reservedCredits: doc.reservedCredits },
      data: { status: "FAILED", reservedCredits: 0, error: message },
    });
    if (released.count === 1) {
      await tx.user.update({
        where: { id: doc.userId },
        data: { credits: { increment: doc.reservedCredits } },
      });
    }
  });
}

exports.recoverExpiredReservations = async (now = new Date()) => {
  const expired = await prisma.document.findMany({
    where: {
      status: "GENERATING",
      reservedCredits: { gt: 0 },
      createdAt: { lte: new Date(now.getTime() - RESERVATION_MAX_AGE_MS) },
    },
    select: { id: true, userId: true, reservedCredits: true },
    orderBy: { createdAt: "asc" },
    take: 100,
  });
  for (const doc of expired) {
    await refundReservation(doc, "Generation timed out. Credits were returned.");
  }
};

exports.startReservationRecovery = () => {
  async function sweep() {
    try {
      await exports.recoverExpiredReservations();
    } catch (err) {
      console.error("Could not recover expired document reservations:", err.message);
    } finally {
      setTimeout(sweep, RECOVERY_INTERVAL_MS).unref();
    }
  }

  void sweep();
};

exports.getOrCreateTestUser = async () => {
  let user = await prisma.user.findUnique({ where: { email: "test@local.dev" } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        email: "test@local.dev",
        password: "testpassword123",
        role: "USER",
        credits: 9999,
      },
    });
  }
  return user;
};

exports.generate = async ({ userId, body, files }) => {
  let validUserId = userId;
  if (!validUserId || validUserId === "test-user-id") {
    const testUser = await exports.getOrCreateTestUser();
    validUserId = testUser.id;
  }

  // 1. Destructure body (useGemini removed as it's no longer needed/used)
  const { templateSlug, meta, sections, imageLayout, referenceText,powerMode } = body;
  console.log("powerMode received:", JSON.stringify(powerMode)); // <-- here, inside the function
  // 2. Parse meta (Declared ONLY ONCE to prevent SyntaxError)
  let parsedMeta = meta;
  if (typeof meta === "string") { 
    try { parsedMeta = JSON.parse(meta); } catch {} 
  }

  // 3. Validate required fields
  const SAMPLES = ["name of your faculty", "name of faculty", "enter the name of faculty"];
  for (const k of ["studentName", "prn", "facultyName", "title"]) {
    const v = String(parsedMeta?.[k] || "").trim();
    if (!v || SAMPLES.includes(v.toLowerCase())) {
      throw new ApiError(400, `Please provide a valid ${k}`);
    }
  }

  const template = await templateService.getBySlug(templateSlug);

  // 5. Build finalMeta (Validation above guarantees these are safe to trim)
  const finalMeta = {
    studentName: parsedMeta.studentName.trim(),
    prn: parsedMeta.prn.trim(),
    facultyName: parsedMeta.facultyName.trim(),
    title: parsedMeta.title.trim(),
    subject: parsedMeta.subject?.trim() || template.subject || "Cloud Architecture and Services",
    program: parsedMeta?.program || template.defaultMeta?.program || "B.Tech TY (CCSA)",
    school: template.defaultMeta?.school || "School of Computer Science, Engineering and Applications(SCSEA)",
    namePrefix: parsedMeta?.namePrefix || parsedMeta?.prn || "Lab",
    logoPath: path.join(__dirname, "../../dypiu.png"),
  };

  // 6. Process Files
  const filesArray = Array.isArray(files) ? files : files ? Object.values(files).flat() : [];
  const refFile = filesArray.find((f) => f.fieldname === "reference");
  const shotFiles = filesArray.filter((f) => f.fieldname === "shots" || f.fieldname === "screenshot");

  // 7. Parse Sections
  let parsedSections = sections;
  if (typeof sections === "string") {
    try { parsedSections = JSON.parse(sections); } catch {}
  }
  if (!parsedSections) parsedSections = template.defaultSections;

  let doc;
  try {
    doc = await prisma.$transaction(async (tx) => {
      const reservation = await tx.user.updateMany({
        where: { id: validUserId, credits: { gte: CREDIT_COST_PER_DOCUMENT } },
        data: { credits: { decrement: CREDIT_COST_PER_DOCUMENT } },
      });
      if (reservation.count === 0) {
        throw new ApiError(402, `Insufficient credits. This action requires ${CREDIT_COST_PER_DOCUMENT} credits.`);
      }

      return tx.document.create({
        data: {
          userId: validUserId,
          templateId: template.id,
          meta: JSON.stringify(finalMeta),
          sections: JSON.stringify(parsedSections),
          imageLayout: imageLayout || "perStep",
          status: "GENERATING",
          reservedCredits: CREDIT_COST_PER_DOCUMENT,
        },
      });
    });

    // 9. Prepare Gemini Payload
    let enabledKeys = [];
    let customSectionsForGemini = [];
    
    if (Array.isArray(parsedSections)) {
      enabledKeys = parsedSections.filter(s => s.enabled !== false).map(s => s.type);
      customSectionsForGemini = parsedSections
        .filter(s => s.type === "custom" && s.enabled !== false)
        .map(s => ({ id: s.id, title: s.title, prompt: s.prompt || "" }));
    } else {
      enabledKeys = Object.entries(parsedSections || {}).filter(([_, e]) => e).map(([k]) => k);
    }

    // 10. Call Gemini (No more broken "useGemini" ReferenceError)
    const content = await geminiService.generatePracticalContent({
      title: finalMeta.title,
      subject: finalMeta.subject,
      namePrefix: finalMeta.namePrefix,
      referenceDocx: refFile ? refFile.path : undefined,
      referenceText: referenceText || undefined,
      images: shotFiles.map((f) => ({ path: f.path, name: f.originalname })),
      enabledSections: enabledKeys,
      customSections: customSectionsForGemini,
        powerMode: powerMode === 'true' || powerMode === true, // ✅ ADD THIS

    });

    // 11. Build and Save DOCX
    const outputFilename = `${doc.id}.docx`;
    const outputPath = path.join(__dirname, "../../uploads/outputs", outputFilename);

    const buf = await docBuilderService.buildPracticalDocx({
      meta: finalMeta,
      content: content,
      screenshots: { all: shotFiles.map((f) => f.path) },
      options: {
        sections: parsedSections,
        imageLayout: imageLayout || "perStep",
        placeholders: "box",
            hideEmptyPlaceholders: powerMode === 'true' || powerMode === true, // ✅ ADD THIS

        appendUnassigned: true,
        screenshotNote: false,
      },
    });

    fs.writeFileSync(outputPath, buf);
    console.log(`✅ Final document saved to disk: ${outputFilename}`);
 try {
      const libre = require("libreoffice-convert");
      const util = require("util");
      const convertAsync = util.promisify(libre.convert);
      
      const pdfFilename = `${doc.id}.pdf`;
      const pdfPath = path.join(__dirname, "../../uploads/outputs", pdfFilename);
      
      // Convert the DOCX buffer to PDF
      const pdfBuf = await convertAsync(buf, ".pdf", undefined);
      fs.writeFileSync(pdfPath, pdfBuf);
      console.log(`✅ Final PDF saved to disk: ${pdfFilename}`);
    } catch (pdfErr) {
      // Non-fatal: If PDF fails, DOCX is still saved and usable
      console.warn("⚠️ PDF generation failed, but DOCX is ready:", pdfErr.message);
    }
    const completed = await prisma.document.updateMany({
      where: { id: doc.id, status: "GENERATING", reservedCredits: doc.reservedCredits },
      data: {
        status: "READY",
        reservedCredits: 0,
        content: JSON.stringify(content),
        screenshots: JSON.stringify(shotFiles.map((f, i) => ({ index: i, name: f.originalname }))),
        outputPath,
      },
    });
    if (completed.count === 0) {
      throw new ApiError(409, "Document generation is no longer active");
    }

    const updated = await prisma.document.findUniqueOrThrow({ where: { id: doc.id } });
    return { document: exports.serialize(updated) };
  } catch (err) {
    if (doc) {
      await refundReservation(doc, err.message).catch((refundErr) => {
        console.error("Could not refund document reservation:", refundErr.message);
      });
    }
    throw err;
  } finally {
    for (const file of filesArray) {
      try {
        await fs.promises.unlink(file.path);
      } catch (err) {
        if (err.code !== "ENOENT") {
          console.warn("Could not clean up a temporary document upload:", err.code);
        }
      }
    }
  }
};

// 15. Helper Functions
exports.listForUser = async (userId) => {
  let validUserId = userId;
  if (!validUserId || validUserId === "test-user-id") {
    const testUser = await exports.getOrCreateTestUser();
    validUserId = testUser.id;
  }

  const docs = await prisma.document.findMany({
    where: { userId: validUserId },
    orderBy: { createdAt: "desc" },
    include: { template: { select: { slug: true, name: true } } },
  });
  return docs.map(exports.serialize);
};

exports.getById = async (id, userId) => {
  let validUserId = userId;
  if (!validUserId || validUserId === "test-user-id") {
    const testUser = await exports.getOrCreateTestUser();
    validUserId = testUser.id;
  }

  const doc = await prisma.document.findFirst({
    where: { id, userId: validUserId },
    include: { template: true },
  });
  if (!doc) throw new ApiError(404, "Document not found");
  return exports.serialize(doc);
};

exports.serialize = (d) => {
  const meta = safeJson(d.meta, {});
  return {
    id: d.id,
    template: d.template ? { slug: d.template.slug, name: d.template.name } : null,
    meta,
    filename: exports.getDownloadFilename(meta?.title, "docx"),
    sections: safeJson(d.sections, {}),
    imageLayout: d.imageLayout,
    status: d.status,
    error: d.error,
    createdAt: d.createdAt,
    hasOutput: Boolean(d.outputPath && fs.existsSync(d.outputPath)),
    content: d.content ? safeJson(d.content, null) : null,
    outputPath: d.outputPath,
  };
};

exports.getDownloadFilename = (title, format) => {
  const safeTitle = typeof title === "string"
    ? title.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, "_").replace(/^[. ]+|[. ]+$/g, "")
    : "";
  // Leave room for the extension and stay within common filesystem byte limits.
  let stem = "";
  let bytes = 0;
  for (const character of safeTitle) {
    bytes += Buffer.byteLength(character);
    if (bytes > 240) break;
    stem += character;
  }
  const filename = stem.replace(/[. ]+$/g, "") || "Report";
  const isReserved = /^(con|prn|aux|nul|com[1-9\u00b9\u00b2\u00b3]|lpt[1-9\u00b9\u00b2\u00b3])(?:\.|$)/i.test(filename);
  return `${isReserved ? "_" : ""}${filename}.${format}`;
};

function safeJson(s, fb) {
  try { return s ? JSON.parse(s) : fb; }
  catch { return fb; }
}