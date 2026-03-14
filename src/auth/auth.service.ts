import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import * as bcrypt from "bcrypt";
import * as jwt from "jsonwebtoken";
import { Role, SubscriptionStatus, TenantPlan } from "@prisma/client";
import { UAParser } from "ua-parser-js";
import { Permission } from "../auth/permissions.enum";
import { addYears, isAfter } from "date-fns";
import { MailService } from "./mail.service";
import { randomBytes } from "crypto";
import { Request, Response } from "express";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  ADMIN: Object.values(Permission),
  STAFF: [
    Permission.MATERIAL_READ,
    Permission.AUDIT_READ,
  ],
};

@Injectable()
export class AuthService {
   constructor(
    private prisma: PrismaService,
    private mailService: MailService
  ) {}
  private generateToken() {
  return randomBytes(32).toString("hex");
}

private generateOtp() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

private async validateUser(
  email: string,
  password: string
) {
  const normalizedEmail = email
    .toLowerCase()
    .trim();

  const user = await this.prisma.user.findFirst({
    where: { email: normalizedEmail },
    include: {
      tenant: {
        include: {
          subscription: true,
        },
      },
    },
  });

  if (!user) {
    throw new UnauthorizedException(
      "Invalid credentials"
    );
  }

  const passwordOk = await bcrypt.compare(
    password,
    user.passwordHash
  );

  if (!passwordOk) {
    throw new UnauthorizedException(
      "Invalid credentials"
    );
  }

  if (!user.emailVerified) {
    throw new ForbiddenException(
      "Verify your email first"
    );
  }

  // 🔒 Subscription enforcement
  const sub = user.tenant.subscription;
  const now = new Date();

  if (!sub) {
    throw new ForbiddenException(
      "Subscription not found"
    );
  }

  if (sub.status === SubscriptionStatus.EXPIRED) {
    throw new ForbiddenException(
      "Subscription expired"
    );
  }

  if (
    sub.status === SubscriptionStatus.TRIALING &&
    sub.trialEndsAt &&
    now > sub.trialEndsAt
  ) {
    throw new ForbiddenException(
      "Free trial expired"
    );
  }

  if (
    sub.status === SubscriptionStatus.ACTIVE &&
    sub.currentPeriodEndsAt &&
    now > sub.currentPeriodEndsAt
  ) {
    throw new ForbiddenException(
      "Subscription expired"
    );
  }

  return user;
}
 

  // ---------------------------------------------------
  // 🏢 REGISTER TENANT + ADMIN (1 YEAR FREE TRIAL)
  // ---------------------------------------------------
async registerTenant(data: {
  companyName: string;
  email: string;
  password: string;
}) {
  const existingUser = await this.prisma.user.findFirst({
    where: { email: data.email },
  });

  if (existingUser) {
    throw new BadRequestException(
      "Email already registered"
    );
  }

  const passwordHash = await bcrypt.hash(data.password, 10);

  return this.prisma.$transaction(async (tx) => {
    const tenant = await tx.tenant.create({
      data: {
        name: data.companyName,
        ownerEmail: data.email,
      },
    });

    const trialEndsAt = addYears(new Date(), 1);

    await tx.subscription.create({
      data: {
        tenantId: tenant.id,
        plan: TenantPlan.FREE,
        status: SubscriptionStatus.TRIALING,
        trialEndsAt,
      },
    });

    const admin = await tx.user.create({
      data: {
        tenantId: tenant.id,
        email: data.email,
        passwordHash,
        role: Role.ADMIN,
        permissions: ROLE_PERMISSIONS.ADMIN,
      },
    });

    await tx.pricingConfig.create({
      data: {
        tenantId: tenant.id,
        slidingRate: 0,
        casementRate: 0,
        fixedRate: 0,
        doorRate: 0,
        glassSingle: 0,
        glassDouble: 0,
        glassToughened: 0,
        meshRate: 0,
        hardwareSliding: 0,
        hardwareCasement: 0,
        hardwareDoor: 0,
        taxPercent: 18,
      },
    });

    const token = this.signToken(admin);

    return {
      token,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        plan: TenantPlan.FREE,
        trialEndsAt,
      },
    };
  });
}


  // ===================================================
  // 🔐 LOGIN
  // ===================================================

 async loginByEmail(
  email: string,
  password: string,
  req: Request,
  res: Response
) {
  const user = await this.validateUser(email, password);

  const accessToken = this.signAccessToken(user);
  const refreshToken = this.signRefreshToken(user);
  const tokenHash = await bcrypt.hash(refreshToken, 10);

  const parser = new UAParser(req.headers["user-agent"]);
  const deviceInfo = parser.getResult();

  const device = `${deviceInfo.browser.name ?? "Unknown"} on ${
    deviceInfo.os.name ?? "Unknown OS"
  }`;

  await this.prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      ipAddress: req.ip ?? "Unknown",
      userAgent: req.headers["user-agent"],
      device,
    },
  });

  this.setAuthCookies(res, accessToken, refreshToken);

  return {
    message: "Login successful",
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    },
  };
}


async getSessions(userId: string) {
  return this.prisma.refreshToken.findMany({
    where: {
      userId,
      revoked: false,
      expiresAt: { gt: new Date() },
    },
    select: {
      id: true,
      device: true,
      ipAddress: true,
      createdAt: true,
    },
  });
}

async revokeSession(userId: string, id: string) {
  await this.prisma.refreshToken.updateMany({
    where: {
      id,
      userId,
    },
    data: { revoked: true },
  });

  return { message: "Session revoked" };
}

  // ---------------------------------------------------
  // 🧑‍💼 REGISTER USER INSIDE TENANT (ADMIN)
  // ---------------------------------------------------
  async registerUser(data: {
    tenantId: string;
    name?: string;
    email: string;
    password: string;
    role: "ADMIN" | "STAFF";
    permissions: Permission[];
  }) {
    const role: Role = data.role === "ADMIN" ? Role.ADMIN : Role.STAFF;

    return this.prisma.user.create({
      data: {
        tenantId: data.tenantId,
        name: data.name,
        email: data.email,
        role,
        permissions:
          role === Role.ADMIN
            ? ROLE_PERMISSIONS.ADMIN
            : data.permissions,
        passwordHash: await bcrypt.hash(data.password, 10),
      },
    });
  }

  // ---------------------------------------------------
  // 🔐 UPDATE USER PERMISSIONS
  // ---------------------------------------------------
  async updatePermissions(
    userId: string,
    permissions: Permission[]
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    console.log("DB result:", user);

    if (!user) {
      throw new NotFoundException("User not found");
    }

    return this.prisma.user.update({
      where: { id: userId },
      data: { permissions },
    });
  }

  // ---------------------------------------------------
  // 🔑 JWT HELPER
  // ---------------------------------------------------
  private signToken(user: any) {
    return jwt.sign(
      {
        sub: user.id,
        tenantId: user.tenantId,
        role: user.role,
        permissions: user.permissions,
      },
      process.env.JWT_SECRET!,
      { expiresIn: "7d" }
    );
  }

  async verifyEmail(token: string) {
  const user = await this.prisma.user.findFirst({
    where: {
      emailVerifyToken: token,
      emailVerifyExpiry: { gt: new Date() },
    },
  });

  if (!user) {
    throw new BadRequestException("Invalid or expired token");
  }

  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerified: true,
      emailVerifyToken: null,
      emailVerifyExpiry: null,
    },
  });

  return { message: "Email verified successfully" };
}

async forgotPassword(email: string) {
  const user = await this.prisma.user.findFirst({
    where: { email },
  });

  if (!user) {
    return { message: "If email exists, reset link sent" };
  }

  const token = this.generateToken();

  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      resetPasswordToken: token,
      resetPasswordExpiry: new Date(
        Date.now() + 15 * 60 * 1000
      ),
    },
  });

  await this.mailService.sendResetPasswordEmail(
    user.email,
    token
  );

  return { message: "Reset link sent" };
}

async resetPassword(data: {
  token: string;
  newPassword: string;
  confirmPassword: string;
}) {
  if (data.newPassword !== data.confirmPassword) {
    throw new BadRequestException("Passwords do not match");
  }

  const user = await this.prisma.user.findFirst({
    where: {
      resetPasswordToken: data.token,
      resetPasswordExpiry: { gt: new Date() },
    },
  });

  if (!user) {
    throw new BadRequestException("Invalid or expired token");
  }

  const passwordHash = await bcrypt.hash(
    data.newPassword,
    10
  );

  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      resetPasswordToken: null,
      resetPasswordExpiry: null,
    },
  });

  return { message: "Password updated successfully" };
}

async resendVerificationEmail(email: string) {
  const user = await this.prisma.user.findFirst({
    where: { email },
  });

  // 🚫 Do not reveal existence
  if (!user) {
    return { message: "If email exists, verification sent" };
  }

  // ✅ Already verified
  if (user.emailVerified) {
    return { message: "Email already verified" };
  }

  const token = this.generateToken();

  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerifyToken: token,
      emailVerifyExpiry: new Date(
        Date.now() + 24 * 60 * 60 * 1000 // 24h
      ),
    },
  });

  await this.mailService.sendVerifyEmail(
    user.email,
    token
  );

  return { message: "Verification email sent" };
}
async requestLoginOtp(email: string) {
  const user = await this.prisma.user.findFirst({
    where: { email },
  });

  // Do not reveal existence
  if (!user) {
    return { message: "If email exists, OTP sent" };
  }

  if (!user.emailVerified) {
    throw new ForbiddenException(
      "Verify your email first"
    );
  }

  const otp = this.generateOtp();

  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      otpCode: otp,
      otpExpiry: new Date(Date.now() + 5 * 60 * 1000), // 5 min
    },
  });

  await this.mailService.sendOtpEmail(
    user.email,
    otp
  );

  return { message: "OTP sent to email" };
}

async verifyLoginOtp(
  email: string,
  otp: string,
  req: Request,
  res: Response
) {
  const user = await this.prisma.user.findFirst({
    where: {
      email,
      otpCode: otp,
      otpExpiry: { gt: new Date() },
    },
  });

  if (!user) {
    throw new UnauthorizedException("Invalid OTP");
  }

  await this.prisma.user.update({
    where: { id: user.id },
    data: {
      otpCode: null,
      otpExpiry: null,
    },
  });

  // 🔐 Generate tokens
  const accessToken = this.signAccessToken(user);
  const refreshToken = this.signRefreshToken(user);

  const tokenHash = await bcrypt.hash(refreshToken, 10);

  await this.prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      ipAddress: req.ip ?? "Unknown",
      userAgent: req.headers["user-agent"],
      device: "OTP Login",
    },
  });

  // 🍪 Set cookies
  this.setAuthCookies(res, accessToken, refreshToken);
}

  // ===================================================
  // 🔐 TOKEN HELPERS
  // ===================================================

  private signAccessToken(user: any) {
    return jwt.sign(
      {
        sub: user.id,
        tenantId: user.tenantId,
        role: user.role,
        permissions: user.permissions,
      },
      process.env.JWT_SECRET!,
      { expiresIn: "15m" }
    );
  }

  private signRefreshToken(user: any) {
    return jwt.sign(
      { sub: user.id },
      process.env.JWT_REFRESH_SECRET!,
      { expiresIn: "7d" }
    );
  }

  
  private setAuthCookies(
    res: Response,
    accessToken: string,
    refreshToken: string
  ) {
    const isProd = process.env.NODE_ENV === "production";

    res.cookie("accessToken", accessToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      maxAge: 15 * 60 * 1000,
    });

    res.cookie("refreshToken", refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/auth/refresh",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  private clearAuthCookies(res: Response) {
    res.clearCookie("accessToken", { path: "/" });
    res.clearCookie("refreshToken", { path: "/auth/refresh" });
  }




  // ===================================================
  // 🔄 REFRESH (ROTATION)
  // ===================================================

  async refreshFromCookie(req: Request, res: Response) {
    const refreshToken = req.cookies?.refreshToken;
    if (!refreshToken) throw new UnauthorizedException();

    let payload: any;
    try {
      payload = jwt.verify(
        refreshToken,
        process.env.JWT_REFRESH_SECRET!
      );
    } catch {
      throw new UnauthorizedException("Session expired");
    }

    const tokens = await this.prisma.refreshToken.findMany({
      where: { userId: payload.sub, revoked: false },
    });

    let matchedToken: any = null;

    for (const t of tokens) {
      if (await bcrypt.compare(refreshToken, t.tokenHash)) {
        matchedToken = t;
        break;
      }
    }

    if (!matchedToken) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: payload.sub },
        data: { revoked: true },
      });
      throw new UnauthorizedException("Session compromised");
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user) throw new UnauthorizedException();

    const newAccessToken = this.signAccessToken(user);
    const newRefreshToken = this.signRefreshToken(user);

    await this.prisma.$transaction([
      this.prisma.refreshToken.update({
        where: { id: matchedToken.id },
        data: { revoked: true },
      }),
      this.prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: await bcrypt.hash(newRefreshToken, 10),
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      }),
    ]);

    this.setAuthCookies(res, newAccessToken, newRefreshToken);
  }



  // ===================================================
  // 🚪 LOGOUT
  // ===================================================

  async logout(req: Request, res: Response) {
    const refreshToken = req.cookies?.refreshToken;

    if (refreshToken) {
      try {
        const payload: any = jwt.verify(
          refreshToken,
          process.env.JWT_REFRESH_SECRET!
        );

        await this.prisma.refreshToken.updateMany({
          where: { userId: payload.sub },
          data: { revoked: true },
        });
      } catch {}
    }

    this.clearAuthCookies(res);
  }

  async logoutAll(userId: string, res: Response) {
    await this.prisma.refreshToken.updateMany({
      where: { userId },
      data: { revoked: true },
    });

    this.clearAuthCookies(res);
  }

  // ---------------------------------------------------
// 👥 GET ALL USERS OF TENANT
// ---------------------------------------------------
async getUsers(tenantId: string) {
  return this.prisma.user.findMany({
    where: {
      tenantId,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      permissions: true,
      emailVerified: true,
      createdAt: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}

// ---------------------------------------------------
// 🏢 GET TENANT DETAILS
// ---------------------------------------------------
async getTenantDetails(tenantId: string) {
  const tenant = await this.prisma.tenant.findUnique({
    where: { id: tenantId },
    include: {
      subscription: true,
      users: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      },
    },
  });

  if (!tenant) {
    throw new NotFoundException("Tenant not found");
  }

  return tenant;
}
}