import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Req,
  UseGuards,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import { OrdersService } from "./orders.service";
import { JwtGuard } from "../auth/jwt.guard";
import { OrderStatus } from "@prisma/client";
import { OrderPdfService } from "./order-pdf.service";
import { PaymentMethod } from "@prisma/client";

@Controller("orders")
@UseGuards(JwtGuard)
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly orderPdfService: OrderPdfService,
  ) {}

  // ✅ LIST ORDERS
  @Get()
  list(@Req() req) {
    return this.ordersService.listOrders(req.user.tenantId);
  }

  // ✅ CONVERT QUOTE → ORDER
  @Post("from-quote/:quoteId")
  convert(
    @Req() req,
    @Param("quoteId") quoteId: string
  ) {
    return this.ordersService.convertFromQuote(
      req.user.tenantId,
      quoteId
    );
  }

  // ✅ UPDATE STATUS
  @Patch(":id/status")
  updateStatus(
    @Req() req,
    @Param("id") id: string,
    @Body("status") status: OrderStatus
  ) {
    return this.ordersService.updateStatus(
      req.user.tenantId,
      id,
      status
    );
  }

  // ✅ DOWNLOAD ORDER PDF
  @Get(":id/pdf")
  async downloadPdf(
    @Param("id") id: string,
    @Req() req,
    @Res() res: Response
  ) {
    const pdfBuffer =
      await this.orderPdfService.generateOrderPdf(
        req.user.tenantId,
        id
      );

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename=order-${id}.pdf`,
      "Content-Length": pdfBuffer.length,
    });

    res.end(pdfBuffer);
  }

@Post(":id/payments")
addPayment(
  @Req() req,
  @Param("id") orderId: string,
  @Body() body: { amount: number; method: PaymentMethod; note?: string }
) {
  return this.ordersService.addPayment(
    req.user.tenantId,
    orderId,
    body.amount,
    body.method,
    body.note
  );
}

@Get(":id/payments")
getPayments(
  @Req() req,
  @Param("id") orderId: string
) {
  return this.ordersService.getPayments(
    req.user.tenantId,
    orderId
  );
}


@Get("/by-quote/:quoteId")
getByQuote(
  @Req() req,
  @Param("quoteId") quoteId: string
) {
  return this.ordersService.findByQuote(
    req.user.tenantId,
    quoteId
  );
}






}


