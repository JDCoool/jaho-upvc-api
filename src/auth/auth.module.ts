import { Module } from "@nestjs/common";
import { AuthService } from "./auth.service";
import { PassportModule } from "@nestjs/passport";
import { AuthController } from "./auth.controller";
import { PrismaModule } from "../prisma/prisma.module";
import { MailModule } from "./mail.module";
import { JwtStrategy } from "./jwt.strategy";
@Module({
   imports: [
    PrismaModule,
    MailModule, // 👈 REQUIRED
    PassportModule.register({ defaultStrategy: "jwt" }),
  ],
   providers: [
    AuthService,
    JwtStrategy,   // 👈 VERY IMPORTANT
  ],
  controllers: [AuthController],
})
export class AuthModule {}
