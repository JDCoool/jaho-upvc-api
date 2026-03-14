import { PrismaClient, Role } from "@prisma/client";
import * as bcrypt from "bcrypt";

const prisma = new PrismaClient();

async function main() {
  const tenant = await prisma.tenant.create({ data: { name: "Demo UPVC Dealer" } });

  const passwordHash = await bcrypt.hash("Admin@123", 10);

  await prisma.user.create({
    data: {
      tenantId: tenant.id,
      email: "admin@demo.com",
      passwordHash,
      role: Role.ADMIN,
    },
  });

  await prisma.pricingConfig.create({
  data: {
    tenantId: tenant.id,

    slidingRate: 650,
    casementRate: 700,
    fixedRate: 500,
    doorRate: 800,

    glassSingle: 120,
    glassDouble: 220,
    glassToughened: 300,

    meshRate: 80,

    hardwareSliding: 1200,
    hardwareCasement: 1500,
    hardwareDoor: 2500,

    taxPercent: 18,
  },
});


  console.log("TenantId:", tenant.id);
  console.log("Login:", "admin@demo.com / Admin@123");
}

main().finally(() => prisma.$disconnect());
