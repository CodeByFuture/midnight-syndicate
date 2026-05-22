function wrapLine(text, maxLength = 90) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = "";

  words.forEach((word) => {
    if (!word) {
      return;
    }

    const candidate = current ? `${current} ${word}` : word;

    if (candidate.length <= maxLength) {
      current = candidate;
      return;
    }

    if (current) {
      lines.push(current);
    }

    current = word;
  });

  if (current) {
    lines.push(current);
  }

  return lines.length ? lines : [""];
}

function toPdfText(value) {
  return value
    .replace(/[^\x20-\x7E]/g, "?")
    .replaceAll("\\", "\\\\")
    .replaceAll("(", "\\(")
    .replaceAll(")", "\\)");
}

function buildPageContent(lines) {
  const commands = ["BT", "/F1 11 Tf", "48 752 Td"];
  let firstLine = true;

  lines.forEach((line) => {
    if (!firstLine) {
      commands.push("0 -15 Td");
    }

    commands.push(`(${toPdfText(line)}) Tj`);
    firstLine = false;
  });

  commands.push("ET");
  return commands.join("\n");
}

export function createChatPdf(session) {
  const rawLines = [session.title, "", `Exported ${new Date().toLocaleString()}`, ""];

  session.messages.forEach((message) => {
    rawLines.push(`${message.role === "assistant" ? "Assistant" : "You"}:`);
    wrapLine(message.content || "").forEach((line) => rawLines.push(line));

    if (message.imageUrl) {
      rawLines.push(`Image: ${message.imageUrl}`);
    }

    rawLines.push("");
  });

  const maxLinesPerPage = 46;
  const pageChunks = [];

  for (let index = 0; index < rawLines.length; index += maxLinesPerPage) {
    pageChunks.push(rawLines.slice(index, index + maxLinesPerPage));
  }

  const objects = [];
  const pages = [];
  const fontObjectId = 3;

  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageChunks
    .map((_, pageIndex) => `${4 + pageIndex * 2} 0 R`)
    .join(" ")}] /Count ${pageChunks.length} >>`;
  objects[fontObjectId] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";

  pageChunks.forEach((chunk, pageIndex) => {
    const pageObjectId = 4 + pageIndex * 2;
    const streamObjectId = pageObjectId + 1;
    const stream = buildPageContent(chunk);

    objects[pageObjectId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontObjectId} 0 R >> >> /Contents ${streamObjectId} 0 R >>`;
    objects[streamObjectId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    pages.push(pageObjectId);
  });

  let pdf = "%PDF-1.4\n";
  const offsets = [0];

  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = pdf.length;
    pdf += `${index} 0 obj\n${objects[index]}\nendobj\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += "0000000000 65535 f \n";

  for (let index = 1; index < objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: "application/pdf" });
}
