import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import PDFDocument from "pdfkit";
import * as fs from "fs";
import * as path from "path";

@Injectable()
export class PdfService {
  constructor(private prisma: PrismaService) {}

async generateQuotePdf(quoteId: string): Promise<Buffer> {
    
  const quote = await this.prisma.quote.findUnique({
    where: { id: quoteId },
    include: { tenant: true },
  });

  if (!quote) throw new NotFoundException("Quote not found");

  const items: any = quote.items;
const formatINR = (value?: number) =>
  (value ?? 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });


  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 40 });
    const buffers: Buffer[] = [];

   const fontRegular = path.join(
  process.cwd(),
  "src/assets/fonts/NotoSans-Regular.ttf"
);
const fontBold = path.join(
  process.cwd(),
  "src/assets/fonts/NotoSans-Bold.ttf"
);

doc.registerFont("regular", fontRegular);
doc.registerFont("bold", fontBold);


    doc.on("data", (chunk) => buffers.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(buffers)));
    doc.on("error", reject);

    /* ===============================
       CONSTANTS
    =============================== */

    const colLeft = 40;
    const colRight = 400;
    const tableWidth = 515;
    const rowHeight = 18;
const amountWidth = 120;
    /* ===============================
       HEADER
    =============================== */

    const logoPath = path.join(process.cwd(), "src/assets/logo.png");
    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, 40, 30, { width: 80 });
    }

    doc
      .fontSize(18)
      .font("bold")
      .text(quote.tenant.name, 140, 40)
      .fontSize(10)
      .font("regular")
      .text("UPVC Windows & Doors", 140, 65);

    const headerBottomY = doc.y + 20;
doc.moveTo(colLeft, headerBottomY).lineTo(tableWidth, headerBottomY).stroke();
doc.moveDown(1);

    /* ===============================
       CUSTOMER INFO
    =============================== */
doc.fontSize(11);

const customerY = doc.y + 10;

doc.text(`Customer Name: ${quote.customerName}`, colLeft, customerY);
doc.text(
  `Quotation Date: ${quote.createdAt.toDateString()}`,
  colLeft,
  customerY + 16
);
doc.text(
  `Quotation No: ${quote.id.slice(-6).toUpperCase()}`,
  colLeft,
  customerY + 32
);

doc.y = customerY + 48; // move cursor safely down


    /* ===============================
       PRODUCT DETAILS (OUTSIDE TABLE)
    =============================== */

    doc.moveDown(1);
 items.windows.forEach((w, index) => {
  doc
    .font("bold")
    .text(`Window ${index + 1}`, colLeft)
    .font("regular")
    .text(`Type: ${w.input.windowType}`)
    .text(`Size: ${w.input.width} × ${w.input.height} ft`)
    .text(`Glass: ${w.input.glassType}`)
    .text(`Mesh: ${w.input.mesh ? "Yes" : "No"}`)
    .moveDown(0.5);
});


    doc.moveDown(1);

    /* ===============================
       TABLE HEADER
    =============================== */

    let tableY = doc.y;

    doc.font("bold");
    doc.text("Description", colLeft, tableY);
    doc.text("Amount (₹)", colRight, tableY, {
      align: "right",
      width: 100,
    });

    doc.font("regular");

   tableY += rowHeight;
doc.moveTo(colLeft, tableY).lineTo(tableWidth, tableY).stroke();
tableY += rowHeight;


    /* ===============================
       TABLE ROW HELPER
    =============================== */

    const addRow = (label: string, value: number) => {
      doc.text(label, colLeft, tableY);
      doc.text(`₹ ${formatINR(value)}`, colRight, tableY, {
        align: "right",
        width: amountWidth,
      });
      tableY += rowHeight;
    };

    /* ===============================
       TABLE ROWS
    =============================== */

    tableY += 4;
    doc.moveTo(colLeft, tableY).lineTo(tableWidth, tableY).stroke();
    tableY += rowHeight;

    addRow("Subtotal", items.summary.subtotal);

    const taxPercent = items.summary.taxPercent;


    addRow(`GST (${taxPercent}%)`, items.summary.tax);

    tableY += 4;
    doc.moveTo(colLeft, tableY).lineTo(tableWidth, tableY).stroke();
    tableY += rowHeight;

    /* ===============================
       TOTAL
    =============================== */
// Grey background for TOTAL row
// TOTAL ROW (highlighted)
doc
  .rect(colLeft, tableY - 4, tableWidth - colLeft, rowHeight + 8)
  .fill("#F2F2F2");

doc.fillColor("black");
doc.font("bold").fontSize(13);

doc.text("TOTAL", colLeft, tableY);
doc.text(`₹ ${formatINR(quote.total)}`, colRight, tableY, {
  align: "right",
  width: amountWidth,
});

doc.font("regular");


    /* ===============================
       TERMS
    =============================== */

   const termsY = tableY + 30;

doc.fontSize(10);
doc.text("Terms & Conditions:", colLeft, termsY, { underline: true });
doc.text("• Prices valid for 15 days", colLeft, termsY + 14);
doc.text("• Installation extra if applicable", colLeft, termsY + 28);
doc.text("• GST included as mentioned", colLeft, termsY + 42);


    /* ===============================
       FOOTER
    =============================== */

    const footerY = doc.page.height - 80;

doc.text("Authorized Signatory", colRight, footerY, {
  align: "right",
  width: amountWidth,
});

doc.text(quote.tenant.name, colRight, footerY + 14, {
  align: "right",
  width: amountWidth,
});


    doc.end();
  });
}






}
