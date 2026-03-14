import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { MaterialsService } from "./materials.service";
import { CreateMaterialDto } from "./dto/create-material.dto";
import { UpdateMaterialDto } from "./dto/update-material.dto";
import { Tenant } from "../common/decorators/tenant.decorator";
import { JwtGuard } from "../auth/jwt.guard";
import { PermissionsGuard } from "../auth/permissions.guard";
import { Permissions } from "../auth/permissions.decorator";
import { Permission } from "../auth/permissions.enum";
import type { MaterialSortBy } from "./materials.types";
@Controller("materials")
@UseGuards(JwtGuard, PermissionsGuard)
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  // -----------------------------
  // CREATE
  // -----------------------------
  @Post()
  create(
    @Req() req,
    @Tenant() tenantId: string,
    @Body() dto: CreateMaterialDto
  ) {
    return this.materials.create(tenantId, req.user.sub, dto);
  }

  // -----------------------------
  // USER LIST
  // -----------------------------
  @Get()
  listForUsers(
    @Tenant() tenantId: string,
    @Query("search") search?: string
  ) {
    return this.materials.list(tenantId, {
      activeOnly: true,
      search,
    });
  }

  // -----------------------------
  // ADMIN LIST (PAGINATED)
  // -----------------------------


@Get("admin")
listForAdmin(
  @Tenant() tenantId: string,
  @Query("page") page = "1",
  @Query("limit") limit = "10",
  @Query("search") search?: string,
  @Query("sortBy") sortBy: MaterialSortBy = "createdAt",
  @Query("sortDir") sortDir: "asc" | "desc" = "desc"
) {
  return this.materials.listPaginated(tenantId, {
    page: +page,
    limit: +limit,
    search,
    sortBy,
    sortDir,
  });
}
  // -----------------------------
  // ✅ CSV EXPORT (STATIC ROUTE FIRST)
  // -----------------------------
  @Get("admin/export")
  @Permissions(Permission.MATERIAL_READ)
async exportCsv(
  @Tenant() tenantId: string,
  @Res() res: Response,
  @Query("search") search?: string,
  @Query("sortBy") sortBy: "name" | "rate" | "isActive" = "name",
  @Query("sortDir") sortDir: "asc" | "desc" = "asc"
) {
  const csv = await this.materials.exportCsv(
    tenantId,
    { search, sortBy, sortDir }
  );

  res.header("Content-Type", "text/csv");
  res.header("Content-Disposition", "attachment; filename=materials.csv");
  res.send(csv);
}

  // -----------------------------
  // GET ONE (LAST)
  // -----------------------------
  @Get(":id")
  getOne(
    @Tenant() tenantId: string,
    @Param("id") id: string
  ) {
    return this.materials.getOne(tenantId, id);
  }

  // -----------------------------
  // UPDATE
  // -----------------------------
  @Patch(":id")
  update(
    @Req() req,
    @Tenant() tenantId: string,
    @Param("id") id: string,
    @Body() dto: UpdateMaterialDto
  ) {
    return this.materials.update(
      tenantId,
      req.user.sub,
      id,
      dto
    );
  }

  // -----------------------------
  // DELETE
  // -----------------------------
  @Delete(":id")
  remove(
    @Req() req,
    @Tenant() tenantId: string,
    @Param("id") id: string
  ) {
    return this.materials.remove(
      tenantId,
      req.user.sub,
      id
    );
  }

  // -----------------------------
  // BULK UPLOAD
  // -----------------------------
  @Post("bulk-upload")
  @Permissions(Permission.MATERIAL_MANAGE)
  bulkUpload(
    @Req() req,
    @Tenant() tenantId: string,
    @Body() body: { items: CreateMaterialDto[] }
  ) {
    return this.materials.bulkUpload(
      tenantId,
      req.user.sub,
      body.items
    );
  }
}