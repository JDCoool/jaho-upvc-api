import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  UseGuards,
  Req,
} from "@nestjs/common";
import { QuotesService } from "./quotes.service";
import { JwtGuard } from "../auth/jwt.guard";
import { CreateQuoteDto } from "./dto/create-quote.dto";
import { UpdateQuoteDto } from "./dto/update-quote.dto";
import { Prisma } from "@prisma/client";
import { Tenant } from "../common/decorators/tenant.decorator";
@Controller("quotes")
@UseGuards(JwtGuard)
export class QuotesController {
  constructor(private readonly quotesService: QuotesService) {}

  /* =========================================================
     CREATE QUOTE
  ========================================================== */

  @Post()
  createQuote(@Req() req, @Body() dto: CreateQuoteDto) {
    return this.quotesService.createQuote(
      req.user.tenantId,
      dto
    );
  }

  /* =========================================================
     LIST QUOTES (SERVER PAGINATION + FILTER)
  ========================================================== */

  @Get()
  listQuotes(
    @Req() req,
    @Query("page") page = "1",
    @Query("limit") limit = "10",
    @Query("search") search?: string,
    @Query("status") status?: "DRAFT" | "ORDERED",
    @Query("date") date?: string
  ) {
    return this.quotesService.listQuotes(
      req.user.tenantId,
      Number(page),
      Number(limit),
      search,
      status,
      date
    );
  }

  /* =========================================================
     COPY QUOTE
  ========================================================== */

  @Post(":id/copy")
  copyQuote(@Req() req, @Param("id") id: string) {
    return this.quotesService.copyQuote(
      req.user.tenantId,
      id
    );
  }

  /* =========================================================
     UPDATE QUOTE
  ========================================================== */

@Patch(":id")
update(
  @Tenant() tenantId: string,
  @Req() req,
  @Param("id") id: string,
  @Body() body: any
) {
  return this.quotesService.updateQuote(
    tenantId,
    req.user.userId,   // 🔥 REQUIRED
    id,
    body.expectedVersion,
    body
  );
}

  /* =========================================================
     BULK DELETE
  ========================================================== */

  @Post("bulk-delete")
  bulkDelete(
    @Req() req,
    @Body() body: { ids: string[] }
  ) {
    return this.quotesService.bulkDelete(
      req.user.tenantId,
      body.ids
    );
  }

  /* =========================================================
     DELETE SINGLE QUOTE
  ========================================================== */

  @Delete(":id")
  deleteQuote(@Req() req, @Param("id") id: string) {
    return this.quotesService.deleteQuote(
      req.user.tenantId,
      id
    );
  }

  /* =========================================================
     WINDOW OPERATIONS
  ========================================================== */

  @Patch(":id/window/:index")
  updateWindow(
    @Req() req,
    @Param("id") id: string,
    @Param("index") index: string,
    @Body()
    body: {
      width?: number;
      height?: number;
      windowType?: string;
      glassType?: string;
      mesh?: boolean;
    }
  ) {
    return this.quotesService.updateWindow(
      req.user.tenantId,
      id,
      Number(index),
      body
    );
  }

  @Patch(":id/window/:index/discount")
  updateWindowDiscount(
    @Req() req,
    @Param("id") id: string,
    @Param("index") index: string,
    @Body()
    body: {
      discountType: "AMOUNT" | "PERCENT";
      discountValue: number;
    }
  ) {
    return this.quotesService.updateWindowDiscount(
      req.user.tenantId,
      id,
      Number(index),
      body
    );
  }

  /* =========================================================
     LABOUR / LINE ITEMS
  ========================================================== */

  @Patch(":id/labour/:index")
  updateLabour(
    @Req() req,
    @Param("id") id: string,
    @Param("index") index: string,
    @Body()
    body: {
      name?: string;
      qty?: number;
      unit?: "hours" | "nos";
    }
  ) {
    return this.quotesService.updateLabour(
      req.user.tenantId,
      id,
      Number(index),
      body
    );
  }

  @Delete(":id/item/:index")
  deleteLineItem(
    @Req() req,
    @Param("id") id: string,
    @Param("index") index: string
  ) {
    return this.quotesService.deleteLineItem(
      req.user.tenantId,
      id,
      Number(index)
    );
  }

  /* =========================================================
     HISTORY
  ========================================================== */

  @Get(":id/history")
  getHistory(@Req() req, @Param("id") id: string) {
    return this.quotesService.getHistory(
      req.user.tenantId,
      id
    );
  }

  @Get(":id")
getQuote(
  @Req() req,
  @Param("id") id: string
) {
  return this.quotesService.getQuoteById(
    req.user.tenantId,
    id
  );
}

  @Post(":id/lock")
lock(@Req() req, @Param("id") id: string) {
  return this.quotesService.acquireLock(
    req.user.tenantId,
    id,
    req.user.id
  );
}

@Post(":id/unlock")
unlock(@Req() req, @Param("id") id: string) {
  return this.quotesService.releaseLock(
    req.user.tenantId,
    id,
    req.user.id
  );
}

  @Get("profit-report")
  getProfitReport(
    @Tenant() tenantId: string,
    @Query("from") from?: string,
    @Query("to") to?: string
  ) {
    return this.quotesService.getProfitReport(tenantId, { from, to });
  }
}

