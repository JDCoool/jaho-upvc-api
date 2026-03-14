import { Module } from "@nestjs/common";
import { QuotesController } from "./quotes.controller";
import { QuotesService } from "./quotes.service";
import { PricingModule } from "../pricing/pricing.module";
import { PricingService } from "../pricing/pricing.service";
@Module({
  imports: [PricingModule],
  controllers: [QuotesController],
    providers: [QuotesService, PricingService],
})
export class QuotesModule {}
