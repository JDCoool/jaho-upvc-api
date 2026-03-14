import "dotenv/config";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { ValidationPipe, BadRequestException } from "@nestjs/common";
import cookieParser from "cookie-parser";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  console.log("🔥 BACKEND BOOTED");

  // 🔐 Required for cookie-based auth
  app.use(cookieParser());

  // 🌍 CORS for frontend
  app.enableCors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  });

  // 🧪 Optional debug logger
  app.use((req, _res, next) => {
    console.log("➡️ REQUEST:", req.method, req.url);
    next();
  });

  // ✅ Global validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: (errors) => {
        console.error("❌ Validation failed:", errors);
        return new BadRequestException("Invalid request payload");
      },
    }),
  );

  await app.listen(4000);
}
bootstrap();