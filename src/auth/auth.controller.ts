import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import { AuthService } from "./auth.service";
import { Permission } from "./permissions.enum";
import { Permissions } from "./permissions.decorator";
import { RegisterTenantDto } from "./dto/register-tenant.dto";
import type { Request, Response } from "express";
import { JwtGuard } from "./jwt.guard";
import { Tenant } from "src/common/decorators/tenant.decorator";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ===================================================
  // 🏢 REGISTER TENANT + ADMIN (1 YEAR FREE TRIAL)
  // ===================================================
  @Post("register-tenant")
  async registerTenant(@Body() dto: RegisterTenantDto) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException("Passwords do not match");
    }

    await this.authService.registerTenant(dto);
    return { success: true };
  }

  // ===================================================
  // 🔐 LOGIN (Password)
  // ===================================================
@Post("login")
async login(
  @Body() body: { email: string; password: string },
  @Req() req: Request,
  @Res({ passthrough: true }) res: Response
) {
  return this.authService.loginByEmail(
    body.email,
    body.password,
    req,
    res
  );
}

  // ===================================================
  // 🔐 LOGIN WITH OTP
  // ===================================================
  @Post("login-otp/request")
  async requestOtp(@Body("email") email: string) {
    await this.authService.requestLoginOtp(email);
    return { success: true };
  }

  @Post("login-otp/verify")
  async verifyOtp(
    @Body() body: { email: string; otp: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    await this.authService.verifyLoginOtp(
      body.email,
      body.otp,
      req,
      res
    );

    return { success: true };
  }

  // ===================================================
  // 🔄 REFRESH ACCESS TOKEN (uses refreshToken cookie)
  // ===================================================
  @Post("refresh")
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    await this.authService.refreshFromCookie(req, res);
    return { success: true };
  }

  // ===================================================
  // 🚪 LOGOUT (current device)
  // ===================================================
  @Post("logout")
  @UseGuards(JwtGuard)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    await this.authService.logout(req, res);
    return { success: true };
  }

  // ===================================================
  // 🚪 LOGOUT ALL DEVICES
  // ===================================================
  @Post("logout-all")
  @UseGuards(JwtGuard)
  async logoutAll(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response
  ) {
    await this.authService.logoutAll(req.user!.userId, res);
    return { success: true };
  }

  // ===================================================
  // 👤 GET CURRENT USER
  // ===================================================
  @Get("me")
  @UseGuards(JwtGuard)
  me(@Req() req: Request) {
    return req.user;
  }

  // ===================================================
  // 🔐 SESSIONS MANAGEMENT
  // ===================================================
  @Get("sessions")
  @UseGuards(JwtGuard)
  async getSessions(@Req() req: Request) {
    return this.authService.getSessions(req.user!.userId);
  }

  @Post("sessions/:id/revoke")
  @UseGuards(JwtGuard)
  async revokeSession(
    @Param("id") id: string,
    @Req() req: Request
  ) {
    return this.authService.revokeSession(
      req.user!.userId,
      id
    );
  }

  // ===================================================
  // 👥 REGISTER USER INSIDE TENANT (ADMIN)
  // ===================================================
  @Post("register-user")
  @UseGuards(JwtGuard)
  async registerUser(
    @Body()
    body: {
      tenantId: string;
      name?: string;
      email: string;
      password: string;
      role?: "ADMIN" | "STAFF";
      permissions?: Permission[];
    }
  ) {
    await this.authService.registerUser({
      ...body,
      role: body.role ?? "STAFF",
      permissions: body.permissions ?? [],
    });

    return { success: true };
  }

  // ===================================================
  // 🔐 UPDATE USER PERMISSIONS
  // ===================================================
  @Patch(":id/permissions")
@UseGuards(JwtGuard)
@Permissions(Permission.USER_MANAGE)
async updateUserPermissions(
  @Param("id") userId: string,
  @Body() body: { permissions: Permission[] }
) {

  console.log("User ID from URL:", userId);
  console.log("Permissions from body:", body.permissions);

  await this.authService.updatePermissions(
    userId,
    body.permissions
  );

  return { success: true };
}

  // ===================================================
  // 📧 EMAIL VERIFICATION
  // ===================================================
  @Post("verify-email")
  async verifyEmail(@Body("token") token: string) {
    await this.authService.verifyEmail(token);
    return { success: true };
  }

  @Post("resend-verification")
  async resendVerification(@Body("email") email: string) {
    await this.authService.resendVerificationEmail(email);
    return { success: true };
  }

  // ===================================================
  // 🔑 PASSWORD RESET
  // ===================================================
  @Post("forgot-password")
  async forgotPassword(@Body("email") email: string) {
    await this.authService.forgotPassword(email);
    return { success: true };
  }

  @Post("reset-password")
  async resetPassword(
    @Body()
    body: {
      token: string;
      newPassword: string;
      confirmPassword: string;
    }
  ) {
    await this.authService.resetPassword(body);
    return { success: true };
  }


   @Get()
  @Permissions(Permission.AUDIT_READ)
  async getUsers(@Tenant() tenantId: string) {
    return this.authService.getUsers(tenantId);
  }

   @Get()
  async getTenant(@Tenant() tenantId: string) {
    return this.authService.getTenantDetails(tenantId);
  }

  @Get("me")
@UseGuards(JwtGuard)
getMe(@Req() req) {
  return req.user;
}
}