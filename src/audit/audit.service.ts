import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class AuditService {
  constructor(private prisma: PrismaService) {}

  log(data: {
    tenantId: string;
    userId: string;
    action: string;
    entity: string;
    entityId: string;
     metadata?: any;
    oldValue?: any;
    newValue?: any;
  }) {
    return this.prisma.auditLog.create({ data });
  }
}
