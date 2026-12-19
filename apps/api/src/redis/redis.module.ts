import { Global, Module } from '@nestjs/common';
import { RedisService } from './redis.service.js';

/** Global, like the database: every module that needs Redis injects `RedisService`. */
@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
