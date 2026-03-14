import {
  Injectable,
  ForbiddenException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import {
  SubscriptionStatus,
  TenantPlan,
} from "@prisma/client";
import * as crypto from "crypto";
import { RazorpayService } from "./razorpay.service";

const YEARLY_AMOUNT = 2000;

@Injectable()
export class SubscriptionService {
  constructor(
    private prisma: PrismaService,
    private razorpay: RazorpayService
  ) {}

  // ---------------------------------------------------
  // 1️⃣ Create Razorpay Order (₹2000 / year)
  // ---------------------------------------------------
  async createRazorpayOrder(tenantId: string) {
    const order = await this.razorpay.createOrder(
      YEARLY_AMOUNT
    );

    return {
      key: process.env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amount: YEARLY_AMOUNT,
      currency: "INR",
    };
  }

  // ---------------------------------------------------
  // 2️⃣ Verify payment & activate subscription
  // ---------------------------------------------------
  async verifyAndActivate(data: {
    tenantId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    // 🔐 Verify Razorpay signature
    const body =
      data.razorpayOrderId +
      "|" +
      data.razorpayPaymentId;

    const expectedSignature = crypto
      .createHmac(
        "sha256",
        process.env.RAZORPAY_KEY_SECRET!
      )
      .update(body)
      .digest("hex");

    if (expectedSignature !== data.razorpaySignature) {
      throw new ForbiddenException(
        "Invalid Razorpay signature"
      );
    }

    const now = new Date();
    const nextYear = new Date();
    nextYear.setFullYear(now.getFullYear() + 1);

    // 🔁 Transaction: activate subscription + store payment
    return this.prisma.$transaction(async (tx) => {
      const subscription = await tx.subscription.update({
        where: { tenantId: data.tenantId },
        data: {
          status: SubscriptionStatus.ACTIVE,
          plan: TenantPlan.PAID,
          currentPeriodStartsAt: now,
          currentPeriodEndsAt: nextYear,
        },
      });

      await tx.subscriptionPayment.create({
        data: {
          tenantId: data.tenantId,
          subscriptionId: subscription.id,
          amount: YEARLY_AMOUNT,
          method: "RAZORPAY",
          reference: data.razorpayPaymentId,
        },
      });

      return {
        success: true,
        validTill: nextYear,
      };
    });
  }


async handleWebhook(
  rawBody: Buffer,
  signature: string
) {
  const expectedSignature = crypto
    .createHmac(
      "sha256",
      process.env.RAZORPAY_WEBHOOK_SECRET!
    )
    .update(rawBody)
    .digest("hex");

  if (expectedSignature !== signature) {
    throw new ForbiddenException(
      "Invalid webhook signature"
    );
  }

  const payload = JSON.parse(rawBody.toString());

  // We care only about successful payments
  if (payload.event !== "payment.captured") {
    return { status: "ignored" };
  }

  const payment = payload.payload.payment.entity;
  const orderId = payment.order_id;
  const paymentId = payment.id;

  // Optional: store orderId → tenantId mapping
  const tenantId = payment.notes?.tenantId;

  if (!tenantId) {
    return { status: "tenant_not_found" };
  }

  const now = new Date();
  const nextYear = new Date();
  nextYear.setFullYear(now.getFullYear() + 1);

  await this.prisma.$transaction(async (tx) => {
    const subscription = await tx.subscription.update({
      where: { tenantId },
      data: {
        status: SubscriptionStatus.ACTIVE,
        plan: TenantPlan.PAID,
        currentPeriodStartsAt: now,
        currentPeriodEndsAt: nextYear,
      },
    });

    await tx.subscriptionPayment.create({
      data: {
        tenantId,
        subscriptionId: subscription.id,
        amount: 2000,
        method: "RAZORPAY",
        reference: paymentId,
      },
    });
  });

  return { status: "processed" };
}
}