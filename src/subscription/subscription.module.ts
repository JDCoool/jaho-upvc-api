import { Module } from "@nestjs/common";
import { SubscriptionService } from "./subscription.service";
import { SubscriptionController } from "./subscription.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { RazorpayService } from "./razorpay.service";

@Module({
  imports: [PrismaModule],
  controllers: [SubscriptionController],
  providers: [SubscriptionService,RazorpayService],
})
export class SubscriptionModule {}