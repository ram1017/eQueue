import { Agent, get } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Controller, Get, Res } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Test } from '@nestjs/testing';
import type { Response } from 'express';
import { APP_OPTIONS } from '../src/app-options.js';
import { AppModule } from '../src/app.module.js';

// An old API process must exit on shutdown even while a response is still open. It happened in dev: a live stream that
// failed after shutdown had begun was never ended, the web proxy kept that connection, and the old process kept
// running (and answering with old code) for hours. APP_OPTIONS.forceCloseConnections closes such connections.

/** A response that never ends, like a stream nobody finishes. */
@Public()
@Controller('test-hang')
class HangingController {
  @Get()
  hang(@Res() res: Response): void {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(': open\n\n');
  }
}

describe('shutdown (e2e)', () => {
  it('closes even while a response is still open', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule], controllers: [HangingController] }).compile();
    const app = moduleRef.createNestApplication(APP_OPTIONS);
    await app.listen(0, '127.0.0.1');
    const { port } = app.getHttpServer().address() as AddressInfo;

    const agent = new Agent({ keepAlive: true });
    const ended = new Promise<void>((resolve) => {
      const req = get({ host: '127.0.0.1', port, path: '/test-hang', agent }, (res) => {
        res.on('close', () => resolve());
        res.resume();
      });
      req.on('error', () => resolve());
    });
    await new Promise((resolve) => setTimeout(resolve, 100));

    const outcome = await Promise.race([
      app.close().then(() => 'closed'),
      new Promise((resolve) => setTimeout(() => resolve('still waiting'), 3_000)),
    ]);
    agent.destroy();
    await ended;
    expect(outcome).toBe('closed');
  });
});
