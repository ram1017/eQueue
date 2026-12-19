import { validateEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgres://equeue:equeue@localhost:5432/equeue',
  REDIS_URL: 'redis://localhost:6379',
};

describe('validateEnv', () => {
  it('accepts the minimum and fills defaults', () => {
    expect(validateEnv(valid)).toEqual({ ...valid, NODE_ENV: 'development', PORT: 4000 });
  });

  it('turns PORT text into a number', () => {
    expect(validateEnv({ ...valid, PORT: '4100' }).PORT).toBe(4100);
  });

  it('drops variables it does not know', () => {
    expect(validateEnv({ ...valid, SOMETHING_ELSE: 'x' })).not.toHaveProperty('SOMETHING_ELSE');
  });

  it('names every missing variable', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL[\s\S]*REDIS_URL/);
  });

  it('rejects a URL with the wrong protocol', () => {
    expect(() => validateEnv({ ...valid, DATABASE_URL: 'mysql://localhost/db' })).toThrow(/DATABASE_URL/);
  });
});
