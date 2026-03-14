import {
  Controller,
  Get,
  Param,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { JwtGuard } from "../auth/jwt.guard";
import { PdfService } from "./pdf.service";

@Controller("quotes")
@UseGuards(JwtGuard)
export class PdfController {
  constructor(private pdf: PdfService) {}

  @Get(":id/pdf")
  async download(@Param("id") id: string, @Res() res: Response) {
    const buffer = await this.pdf.generateQuotePdf(id);

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="quote-${id}.pdf"`,
      "Content-Length": buffer.length,
    });

    res.end(buffer);
  }

  

}
