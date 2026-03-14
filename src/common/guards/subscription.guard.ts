import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { SubscriptionStatus } from "@prisma/client";

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(private prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const user = req.user;

    if (!user?.tenantId) {
      throw new ForbiddenException("Invalid tenant");
    }

    const sub = await this.prisma.subscription.findUnique({
      where: { tenantId: user.tenantId },
    });

    if (!sub) {
      throw new ForbiddenException("Subscription not found");
    }

    const now = new Date();

    // ❌ Hard expired
    if (sub.status === SubscriptionStatus.EXPIRED) {
      throw new ForbiddenException(
        "Subscription expired. Please renew."
      );
    }

    // 🎁 Trial check
    if (
      sub.status === SubscriptionStatus.TRIALING &&
      sub.trialEndsAt &&
      now > sub.trialEndsAt
    ) {
      throw new ForbiddenException(
        "Free trial expired. Please renew."
      );
    }

    // 💰 Paid check
    if (
      sub.status === SubscriptionStatus.ACTIVE &&
      sub.currentPeriodEndsAt &&
      now > sub.currentPeriodEndsAt
    ) {
      throw new ForbiddenException(
        "Subscription expired. Please renew."
      );
    }

    return true;
  }
}