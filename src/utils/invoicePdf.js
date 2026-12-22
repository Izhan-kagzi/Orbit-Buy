const cleanText = (value) => String(value ?? "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[^\x20-\x7E]/g, "?")
  .replace(/[\r\n]+/g, " ");

const pdfString = (value) => cleanText(value)
  .replace(/\\/g, "\\\\")
  .replace(/\(/g, "\\(")
  .replace(/\)/g, "\\)");

const money = (value) => `INR ${Number(value || 0).toLocaleString("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const wrap = (value, maxLength = 52) => {
  const words = cleanText(value).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxLength && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
};

const textOp = (x, y, size, value, font = "F1") =>
  `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${pdfString(value)}) Tj ET\n`;

function buildPage(order, items, pageIndex, pageCount, finalPage) {
  let stream = "0.035 0.20 0.35 rg\n";
  stream += textOp(42, 795, 22, "ORBIT BUY", "F2");
  stream += textOp(450, 795, 21, "INVOICE", "F2");
  stream += "0.85 0.76 0.64 RG 1.2 w 42 780 m 553 780 l S\n";
  stream += textOp(42, 755, 10, `Invoice / Order: ${order.id || order._id}`);
  stream += textOp(42, 738, 10, `Date: ${new Date(order.createdAt || Date.now()).toLocaleDateString("en-IN")}`);
  stream += textOp(42, 711, 11, "BILL TO", "F2");
  const address = order.shippingAddress || {};
  const customerName = [address.firstName, address.lastName].filter(Boolean).join(" ") || "Customer";
  const addressLines = [
    customerName,
    address.email || "",
    address.phone || "",
    address.address || "",
    [address.apartment, address.city, address.state, address.pincode, address.country].filter(Boolean).join(", "),
  ].filter(Boolean).flatMap((line) => wrap(line, 70));
  addressLines.slice(0, 5).forEach((line, index) => { stream += textOp(42, 692 - index * 15, 9, line); });
  stream += textOp(335, 711, 10, `Status: ${order.status || "Confirmed"}`, "F2");
  stream += textOp(335, 694, 9, `Payment: ${String(order.paymentMethod || "").toUpperCase()}`);
  stream += textOp(335, 679, 9, `Payment status: ${order.paymentStatus || "Pending"}`);
  stream += "0.89 0.91 0.93 rg 42 610 511 24 re f\n0.035 0.20 0.35 rg\n";
  stream += textOp(48, 619, 9, "ITEM", "F2");
  stream += textOp(362, 619, 9, "QTY", "F2");
  stream += textOp(410, 619, 9, "UNIT PRICE", "F2");
  stream += textOp(500, 619, 9, "TOTAL", "F2");

  let y = 590;
  items.forEach((item) => {
    const itemName = `${item.name || "Product"}${item.size ? ` - Size ${item.size}` : ""}`;
    const lines = wrap(itemName, 48).slice(0, 2);
    stream += textOp(48, y, 9, lines[0]);
    stream += textOp(365, y, 9, String(item.quantity || 1));
    stream += textOp(410, y, 9, money(item.price));
    stream += textOp(500, y, 9, money(item.lineTotal));
    y -= 14;
    for (const extraLine of lines.slice(1)) {
      stream += textOp(48, y, 8, extraLine);
      y -= 12;
    }
    stream += "0.89 0.91 0.93 RG 0.5 w 42 " + (y - 4) + " m 553 " + (y - 4) + " l S\n";
    y -= 10;
  });

  if (finalPage) {
    y -= 4;
    const summary = [
      ["Subtotal", order.subtotal],
      ["Shipping", order.shipping],
      ...(Number(order.discount) ? [["Discount", -Math.abs(Number(order.discount))]] : []),
      ...(Number(order.tax) ? [["Tax", order.tax]] : []),
    ];
    for (const [label, amount] of summary) {
      stream += textOp(385, y, 9, label);
      stream += textOp(485, y, 9, money(amount));
      y -= 17;
    }
    stream += "0.85 0.76 0.64 RG 1 w 380 " + (y + 7) + " m 553 " + (y + 7) + " l S\n";
    stream += textOp(385, y - 10, 12, "TOTAL", "F2");
    stream += textOp(475, y - 10, 12, money(order.total), "F2");
  }
  stream += textOp(42, 45, 8, `Thank you for shopping with Orbit Buy. Page ${pageIndex + 1} of ${pageCount}.`);
  return stream;
}

function createInvoicePdf(order) {
  const orderItems = Array.isArray(order.items) ? order.items : [];
  const chunks = [];
  const chunkSize = 10;
  for (let i = 0; i < orderItems.length; i += chunkSize) chunks.push(orderItems.slice(i, i + chunkSize));
  if (!chunks.length) chunks.push([]);
  const pages = chunks.map((items, index) => buildPage(order, items, index, chunks.length, index === chunks.length - 1));

  const objects = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";
  const pageRefs = [];
  pages.forEach((content, index) => {
    const pageId = 5 + index * 2;
    const streamId = pageId + 1;
    pageRefs.push(`${pageId} 0 R`);
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamId} 0 R >>`;
    objects[streamId] = `<< /Length ${Buffer.byteLength(content, "ascii")} >>\nstream\n${content}endstream`;
  });
  objects[2] = `<< /Type /Pages /Kids [${pageRefs.join(" ")}] /Count ${pages.length} >>`;

  let pdf = "%PDF-1.4\n%OrbitBuy\n";
  const offsets = [0];
  for (let id = 1; id < objects.length; id += 1) {
    if (!objects[id]) continue;
    offsets[id] = Buffer.byteLength(pdf, "ascii");
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) {
    pdf += `${String(offsets[id] || 0).padStart(10, "0")} 00000 ${offsets[id] ? "n" : "f"} \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "ascii");
}

module.exports = { createInvoicePdf };
