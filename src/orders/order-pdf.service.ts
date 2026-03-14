import { Injectable } from "@nestjs/common";
import PDFDocument from "pdfkit";
import { OrdersService } from "./orders.service";

@Injectable()
export class OrderPdfService {
  constructor(private ordersService: OrdersService) {}

  async generateOrderPdf(tenantId: string, orderId: string): Promise<Buffer> {
    const order = await this.ordersService.getOrder(tenantId, orderId);
    const items: any = order.items;

    const formatINR = (v: number) =>
      v.toLocaleString("en-IN", { minimumFractionDigits: 2 });

    return new Promise((resolve) => {
      const doc = new PDFDocument({ size: "A4", margin: 40 });
      const buffers: Buffer[] = [];

      doc.on("data", (b) => buffers.push(b));
      doc.on("end", () => resolve(Buffer.concat(buffers)));

      doc.fontSize(18).text(order.tenant.name);
      doc.moveDown();

      doc.text(`Order No: ${order.id.slice(-6).toUpperCase()}`);
      doc.text(`Customer: ${order.customerName}`);
      doc.text(`Date: ${order.createdAt.toDateString()}`);
      doc.moveDown();

      items.windows.forEach((w, i) => {
        doc.text(`Window ${i + 1}`);
        doc.text(`Type: ${w.input.windowType}`);
        doc.text(`Size: ${w.input.width} × ${w.input.height} ft`);
        doc.text(`Total: ₹ ${formatINR(w.breakdown.total)}`);
        doc.moveDown();
      });

      doc.moveDown();
      doc.fontSize(14).text(`Grand Total: ₹ ${formatINR(order.total)}`);

      doc.end();
    });
  }
}
