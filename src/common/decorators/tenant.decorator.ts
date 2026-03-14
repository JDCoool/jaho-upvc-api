import { createParamDecorator, ExecutionContext } from "@nestjs/common";

export const Tenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const req = ctx.switchToHttp().getRequest();

    console.log("🧪 TENANT DECORATOR HIT");
    console.log("🧪 req.user =", req.user);

    if (!req.user) {
      console.error("❌ req.user is undefined");
      return undefined as any;
    }

    if (!req.user.tenantId) {
      console.error("❌ tenantId missing in req.user");
      console.log("🧪 FULL USER =", JSON.stringify(req.user, null, 2));
      return undefined as any;
    }

    return req.user.tenantId;
  }
);
