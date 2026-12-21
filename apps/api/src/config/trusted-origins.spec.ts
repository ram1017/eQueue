import type { NetworkInterfaceInfo } from 'node:os';
import { trustedWebOrigins } from './trusted-origins.js';

const nic = (address: string, family: 'IPv4' | 'IPv6' = 'IPv4', internal = false) =>
  ({ address, family, internal }) as NetworkInterfaceInfo;
const interfaces = { lo: [nic('127.0.0.1', 'IPv4', true)], wlan0: [nic('192.168.1.12'), nic('fe80::1', 'IPv6')] };

describe('trustedWebOrigins', () => {
  it("in development, also trusts this computer's LAN addresses on the local web ports, so a phone can sign in", () => {
    expect(trustedWebOrigins(['http://localhost:3000'], 'development', interfaces)).toEqual([
      'http://localhost:3000',
      'http://192.168.1.12:3000',
    ]);
  });

  it('adds nothing in production or tests', () => {
    expect(trustedWebOrigins(['https://equeue.in'], 'production', interfaces)).toEqual(['https://equeue.in']);
    expect(trustedWebOrigins(['http://localhost:3000'], 'test', interfaces)).toEqual(['http://localhost:3000']);
  });

  it('keeps an address already listed only once', () => {
    expect(trustedWebOrigins(['http://localhost:3000', 'http://192.168.1.12:3000'], 'development', interfaces)).toEqual([
      'http://localhost:3000',
      'http://192.168.1.12:3000',
    ]);
  });
});
