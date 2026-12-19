import { Controller, Get, HttpCode, HttpStatus, Inject, Res } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { type Health, type Readiness, ReadinessSchema } from '@equeue/contracts';
import type { Response } from 'express';
import { HealthService } from './health.service.js';

/** Probes for the platform: public (no session needed). */
@Public()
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
  async readiness(@Res({ passthrough: true }) response: Response): Promise<Readiness> {
    const readiness = ReadinessSchema.parse(await this.health.readiness());
    // Same body either way, so whoever reads the 503 sees which dependency is down. Not thrown: it is an answer,
    // not an error, and the error filter would replace the body.
    if (readiness.status !== 'ok') response.status(HttpStatus.SERVICE_UNAVAILABLE);
    return readiness;
  }
}
