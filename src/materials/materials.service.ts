import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CreateMaterialDto } from "./dto/create-material.dto";
import { UpdateMaterialDto } from "./dto/update-material.dto";
import { AuditService } from "../audit/audit.service";
import { Parser } from "json2csv";
@Injectable()
export class MaterialsService {
 constructor(
    private prisma: PrismaService,
    private audit: AuditService
  ) {}

async create(
  tenantId: string,
  userId: string,
  dto: CreateMaterialDto
) {
  return this.prisma.material.create({
    data: {
      tenantId,
      name: dto.name,
      rate: dto.rate,
      unit: dto.unit,
      isActive: dto.isActive ?? true,

      createdBy: {
        connect: { id: userId }
      }
    }
  });
}

list(tenantId: string, opts?: { activeOnly?: boolean; search?: string }) {
  console.log("🧩 MATERIAL LIST tenantId:", tenantId);
  console.log("🧩 OPTIONS:", opts);

  return this.prisma.material.findMany({
    where: {
      tenantId,
      ...(opts?.activeOnly ? { isActive: true } : {}),
      ...(opts?.search
        ? { name: { contains: opts.search, mode: "insensitive" } }
        : {}),
    },
    orderBy: { createdAt: "desc" },
  });
}

  async getOne(tenantId: string, id: string) {
    const m = await this.prisma.material.findFirst({
      where: { id, tenantId },
    });
    if (!m) throw new NotFoundException("Material not found");
    return m;
  }

  async update(
  tenantId: string,
  userId: string, // 👈 pass from controller
  id: string,
  dto: UpdateMaterialDto
) {
  const material = await this.getOne(tenantId, id);

  const updated = await this.prisma.material.update({
    where: { id },
    data: {
      ...(dto.name !== undefined ? { name: dto.name } : {}),
      ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
      ...(dto.rate !== undefined ? { rate: dto.rate } : {}),
      ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
    },
  });

  // 🔍 AUDIT: RATE CHANGE
  if (dto.rate !== undefined && dto.rate !== material.rate) {
    await this.audit.log({
      tenantId,
      userId,
      action: "RATE_CHANGED",
      entity: "Material",
      entityId: id,
      oldValue: { rate: material.rate },
      newValue: { rate: dto.rate },
    });
  }

  // 🔍 AUDIT: ACTIVATE / DEACTIVATE
  if (
    dto.isActive !== undefined &&
    dto.isActive !== material.isActive
  ) {
    await this.audit.log({
      tenantId,
      userId,
      action: dto.isActive ? "ACTIVATED" : "DEACTIVATED",
      entity: "Material",
      entityId: id,
    });
  }

  return updated;
}


async remove(
  tenantId: string,
  userId: string,
  id: string
) {
  const material = await this.getOne(tenantId, id);

  const updated = await this.prisma.material.update({
    where: { id },
    data: { isActive: false },
  });

  await this.audit.log({
    tenantId,
    userId,
    action: "DELETED",
    entity: "Material",
    entityId: id,
    oldValue: material,
  });

  return updated;
}


async bulkSetActive(
  tenantId: string,
  userId: string,
  ids: string[],
  isActive: boolean
) {
  await this.prisma.material.updateMany({
    where: {
      tenantId,
      id: { in: ids },
    },
    data: { isActive },
  });

  await this.prisma.auditLog.create({
    data: {
      tenantId,
      userId,
      action: isActive
        ? "MATERIALS_ACTIVATED"
        : "MATERIALS_DEACTIVATED",
      entity: "MATERIAL",
      entityId: "BULK",          // ✅ REQUIRED
      metadata: { ids },         // ✅ Json
    },
  });

  return { success: true, count: ids.length };
}
async bulkDelete(
  tenantId: string,
  userId: string,
  ids: string[]
) {
  await this.prisma.material.deleteMany({
    where: {
      tenantId,
      id: { in: ids },
    },
  });

  await this.prisma.auditLog.create({
    data: {
      tenantId,
      userId,
      action: "MATERIALS_DELETED",
      entity: "MATERIAL",
      entityId: "BULK",       // ✅ REQUIRED
      metadata: { ids },      // ✅ Json
    },
  });

  return { success: true, count: ids.length };
}

async bulkUpload(
  tenantId: string,
  userId: string,
  items: CreateMaterialDto[]
) {
  if (!items.length) {
    return { success: false, count: 0 };
  }

  const created = await this.prisma.material.createMany({
    data: items.map(i => ({
      tenantId,
      name: i.name,
      rate: i.rate,
      unit: i.unit,
      isActive: i.isActive ?? true,
    })),
    skipDuplicates: true, // ✅ FIX
  });

  await this.audit.log({
    tenantId,
    userId,
    action: "MATERIALS_BULK_UPLOADED",
    entity: "Material",
    entityId: "BULK",
    metadata: {
      inserted: created.count,
      attempted: items.length,
    },
  });

  return {
    success: true,
    inserted: created.count,
    attempted: items.length,
    skipped: items.length - created.count,
  };
}

async listPaginated(
  tenantId: string,
  opts: {
    page: number;
    limit: number;
    search?: string;
    sortBy: "name" | "rate" | "isActive" | "createdAt";
    sortDir: "asc" | "desc";
  }
) {
  const skip = (opts.page - 1) * opts.limit;

  const where: Prisma.MaterialWhereInput = {
    tenantId,
    ...(opts.search
      ? {
          name: {
            contains: opts.search,
            mode: Prisma.QueryMode.insensitive,
          },
        }
      : {}),
  };

  const [items, total] = await this.prisma.$transaction([
    this.prisma.material.findMany({
      where,
      skip,
      take: opts.limit,
      orderBy: {
        [opts.sortBy]: opts.sortDir,
      },
    }),
    this.prisma.material.count({ where }),
  ]);

  return {
    items,
    page: opts.page,
    limit: opts.limit,
    total,
    totalPages: Math.ceil(total / opts.limit),
  };
}

// materials.service.ts


async exportCsv(
  tenantId: string,
  opts: {
    search?: string;
    sortBy: "name" | "rate" | "isActive";
    sortDir: "asc" | "desc";
  }
) {
  const where: Prisma.MaterialWhereInput = {
    tenantId,
    ...(opts.search
      ? {
          name: {
            contains: opts.search,
            mode: "insensitive",
          },
        }
      : {}),
  };

  const materials = await this.prisma.material.findMany({
    where,
    orderBy: {
      [opts.sortBy]: opts.sortDir,
    },
  });

  const parser = new Parser({
    fields: ["name", "rate", "unit", "isActive"],
  });

  return parser.parse(materials);
}
}
