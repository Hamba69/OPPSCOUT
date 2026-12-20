import "server-only";

import { lookup } from "node:dns";
import { Agent } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import ipaddr from "ipaddr.js";

/** Push services issue named HTTPS endpoints; IP literals bypass socket DNS checks. */
export function isPushEndpoint(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash &&
      !isIP(host) && host.includes(".") && !host.endsWith(".") && !host.endsWith(".localhost") && !host.endsWith(".local");
  } catch { return false; }
}

export function isPublicPushAddress(value: string): boolean {
  if (!isIP(value)) return false;
  const address = ipaddr.parse(value);
  if (address.range() !== "unicast") return false;
  if (address.kind() === "ipv6") {
    // Only globally allocated unicast space; exclude the newer documentation range too.
    return address.match(ipaddr.parse("2000::"), 3) && !address.match(ipaddr.parse("3fff::"), 20);
  }
  return true;
}

/** Validate the very addresses returned to the socket, avoiding a second DNS lookup. */
export const publicPushLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { all: true, verbatim: true }, (error, addresses) => {
    if (error) { callback(error, "", 4); return; }
    if (!addresses.length || addresses.some(({ address }) => !isPublicPushAddress(address))) {
      callback(new Error("Push endpoint must resolve only to public addresses."), "", 4);
      return;
    }
    const family = options.family === "IPv4" ? 4 : options.family === "IPv6" ? 6 : options.family;
    const matches = family ? addresses.filter((item) => item.family === family) : addresses;
    if (!matches.length) { callback(new Error("Push endpoint has no address for the requested family."), "", 4); return; }
    if (options.all) callback(null, matches);
    else callback(null, matches[0]!.address, matches[0]!.family);
  });
};

export const pushAgent = new Agent({ lookup: publicPushLookup, maxSockets: 8, maxTotalSockets: 16 });
