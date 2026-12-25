import { networkInterfaces } from "node:os";

/** This computer's address on the home network. VPN and virtual adapters are skipped. */
export function lanAddress(): string | null {
  const found: { name: string; address: string }[] = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    if (/^(utun|awdl|llw|bridge|vmnet|lo|ap)/.test(name)) continue;
    for (const a of list ?? []) {
      if (a.family === "IPv4" && !a.internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) {
        found.push({ name, address: a.address });
      }
    }
  }
  found.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return found[0]?.address ?? null;
}
