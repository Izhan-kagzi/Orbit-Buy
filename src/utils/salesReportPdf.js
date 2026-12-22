const ascii = (value) => String(value ?? "")
  .normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/[^\x20-\x7E]/g, "?")
  .replace(/[\r\n]+/g, " ");

const escapePdf = (value) => ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
const money = (value) => `INR ${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const text = (x, y, size, value, font = "F1") => `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${escapePdf(value)}) Tj ET\n`;

function createSalesReportPdf(report) {
  const period = String(report.period || "weekly");
  const title = `${period.charAt(0).toUpperCase()}${period.slice(1)} Sales Statistic`;
  let stream = "0.035 0.20 0.35 rg\n";
  stream += text(42, 795, 22, "ORBIT BUY", "F2");
  stream += text(42, 760, 18, title, "F2");
  stream += text(42, 740, 9, `Generated: ${new Date().toLocaleString("en-IN")}`);
  stream += "0.85 0.76 0.64 RG 1.2 w 42 724 m 553 724 l S\n";

  stream += text(42, 695, 10, "TOTAL SALES", "F2");
  stream += text(42, 670, 22, money(report.totalSales), "F2");
  stream += text(330, 695, 10, "ORDERS", "F2");
  stream += text(330, 670, 22, String(report.totalOrders || 0), "F2");
  const change = Number(report.changePercent || 0);
  stream += text(42, 645, 9, `Change vs previous ${period.replace(/ly$/, "")} period: ${change >= 0 ? "+" : ""}${change}%`);

  stream += "0.89 0.91 0.93 rg 42 606 511 24 re f\n0.035 0.20 0.35 rg\n";
  stream += text(50, 615, 9, "PERIOD", "F2");
  stream += text(380, 615, 9, "ORDERS", "F2");
  stream += text(480, 615, 9, "SALES", "F2");

  let y = 582;
  for (const row of report.data || []) {
    stream += text(50, y, 10, row.label || "");
    stream += text(395, y, 10, String(row.orders || 0));
    stream += text(470, y, 10, money(row.sales));
    stream += "0.89 0.91 0.93 RG 0.5 w 42 " + (y - 10) + " m 553 " + (y - 10) + " l S\n";
    y -= 27;
  }

  stream += text(42, 45, 8, "Cancelled orders are excluded from sales statistics.");
  const objects = [
    null,
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [5 0 R] /Count 1 >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents 6 0 R >>",
    `<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}endstream`,
  ];
  let pdf = "%PDF-1.4\n%OrbitBuySales\n";
  const offsets = [0];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = Buffer.byteLength(pdf, "ascii");
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) pdf += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "ascii");
}

module.exports = { createSalesReportPdf };
