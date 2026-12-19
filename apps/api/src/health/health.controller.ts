import { Controller, Get, HttpCode, Inject, ServiceUnavailableException } from '@nestjs/common';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { type Health, type Readiness, ReadinessSchema } from '@equeue/contracts';
import { HealthService } from './health.service.js';

/** Probes for the platform. Public, and to be excluded from throttling and auth when those arrive (F1). */
@ApiTags('health')
@Controller()
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  @Get('health')
  @HttpCode(200)
  @ApiOkResponse({ description: 'The process is up. Does not check Postgres or Redis.' })
  liveness(): Health {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOkResponse({ description: 'Postgres and Redis both answer: { status: "ok", postgres: "up", redis: "up" }' })
  @ApiServiceUnavailableResponse({ description: 'A dependency is down: { status: "degraded", … }' })
  async readiness(): Promise<Readiness> {
    const readiness = ReadinessSchema.parse(await this.health.readiness());
    // Same body either way, so whoever reads the 503 sees which dependency is down.
    if (readiness.status !== 'ok') throw new ServiceUnavailableException(readiness);
    return readiness;
  }
}
