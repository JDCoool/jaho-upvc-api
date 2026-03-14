import {
  Body,
  Controller,
  Post,
  Req,
  UseGuards, Headers
} from "@nestjs/common";
import { SubscriptionService } from "./subscription.service";
import { JwtGuard } from "../auth/jwt.guard";

@Controller("subscription")
@UseGuards(JwtGuard)
export class SubscriptionController {
  constructor(
    private readonly subscriptionService: SubscriptionService
  ) {}

  // ---------------------------------------------------
  // 1️⃣ Create Razorpay Order (₹2000/year)
  // ---------------------------------------------------
  @Post("razorpay/order")
  createRazorpayOrder(@Req() req) {
    return this.subscriptionService.createRazorpayOrder(
      req.user.tenantId
    );
  }

  // ---------------------------------------------------
  // 2️⃣ Verify Razorpay payment & activate subscription
  // ---------------------------------------------------
  @Post("razorpay/verify")
  verifyPayment(
    @Req() req,
    @Body()
    body: {
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
    }
  ) {
    return this.subscriptionService.verifyAndActivate({
      tenantId: req.user.tenantId,
      ...body,
    });
  }

    // ---------------------------------------------------
  // 🔔 Razorpay Webhook (NO AUTH GUARDS)
  // ---------------------------------------------------
@Post("razorpay/webhook")
async razorpayWebhook(
  @Req() req: any,
  @Headers("x-razorpay-signature") signature: string
) {
  return this.subscriptionService.handleWebhook(
    req.rawBody,
    signature
  );
}
}