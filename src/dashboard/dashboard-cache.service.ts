import { Injectable, Inject } from "@nestjs/common";
import { CACHE_MANAGER } from "@nestjs/cache-manager";
import type { Cache } from "cache-manager";

@Injectable()
export class DashboardCacheService {
  constructor(
    @Inject(CACHE_MANAGER)
    private readonly cache: Cache
  ) {}

  async invalidateTenant(tenantId: string) {
    const patterns = [
      `dashboard:overview:${tenantId}:*`,
      `dashboard:trend:${tenantId}:*`,
      `dashboard:recent:${tenantId}:*`,
    ];

    // If using redis store, we must access underlying client
    const store: any = (this.cache as any).store;

    if (store?.getClient) {
      const client = store.getClient();

      for (const pattern of patterns) {
        const keys = await client.keys(pattern);
        if (keys.length) {
          await client.del(keys);
        }
      }
    }
  }
}