import { type NetworkInterfaceInfo, networkInterfaces } from 'node:os';
import type { Env } from './env.js';

/**
 * Origins whose pages may sign in and send writes with the session cookie. In development this also trusts this
 * computer's own LAN addresses on the same ports as the localhost origins, so a phone on the Wi-Fi
 * (http://192.168.1.12:3000) can sign in without editing WEB_ORIGINS each time the address changes.
 * Production and tests use WEB_ORIGINS exactly.
 */
export function trustedWebOrigins(
  webOrigins: string[],
  nodeEnv: Env['NODE_ENV'],
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]> = networkInterfaces(),
): string[] {
  if (nodeEnv !== 'development') return webOrigins;
  const localPorts = webOrigins
    .map((origin) => new URL(origin))
    .filter((url) => url.hostname === 'localhost' || url.hostname === '127.0.0.1')
    .map((url) => url.port);
  const lanAddresses = Object.values(interfaces)
    .flat()
    .filter((nic): nic is NetworkInterfaceInfo => !!nic && nic.family === 'IPv4' && !nic.internal)
    .map((nic) => nic.address);
  const lanOrigins = localPorts.flatMap((port) => lanAddresses.map((address) => `http://${address}${port ? `:${port}` : ''}`));
  return [...new Set([...webOrigins, ...lanOrigins])];
}
