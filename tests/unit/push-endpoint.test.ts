import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LookupAddress, LookupOptions } from "node:dns";
import { isPublicPushAddress, isPushEndpoint, publicPushLookup } from "@/lib/push-endpoint";
const mocks = vi.hoisted(() => ({ lookup: vi.fn() }));
vi.mock("node:dns", () => ({ lookup: mocks.lookup }));
beforeEach(() => { mocks.lookup.mockReset(); });
function resolve(addresses: LookupAddress[], options: LookupOptions = {}) {
  mocks.lookup.mockImplementation((_host, _options, callback) => callback(null, addresses));
  return new Promise((done, reject) => publicPushLookup("push.example", options, (error, address, family) => error ? reject(error) : done({ address, family })));
}
describe("push socket address validation", () => {
  it.each(["https://fcm.googleapis.com/fcm/send/a", "https://updates.push.services.mozilla.com/wpush/v2/a", "https://web.push.apple.com/a", "https://abc.notify.windows.com/a", "https://custom.push.example/a"])("supports a public push service URL %s", (url) => expect(isPushEndpoint(url)).toBe(true));
  it.each(["http://push.example/a", "https://127.1/a", "https://2130706433/a", "https://0x7f000001/a", "https://[::ffff:127.0.0.1]/a", "https://localhost/a", "https://host.localhost/a", "https://user:pass@push.example/a", "https://push.example:8443/a"])("rejects unsafe URLs %s", (url) => expect(isPushEndpoint(url)).toBe(false));
  it.each(["127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.0.1", "169.254.169.254", "100.64.0.1", "198.18.0.1", "192.0.2.1", "224.0.0.1", "0.0.0.0", "::1", "fe80::1", "fc00::1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "2001::1", "2001:db8::1", "3fff::1", "ff02::1"])("rejects special-use addresses %s", (ip) => expect(isPublicPushAddress(ip)).toBe(false));
  it("passes the vetted address directly to the connection", async () => {
    await expect(resolve([{ address: "8.8.8.8", family: 4 }])).resolves.toEqual({ address: "8.8.8.8", family: 4 });
    expect(mocks.lookup).toHaveBeenCalledOnce();
  });
  it("supports all-address lookup and family selection", async () => {
    const answers = [{ address: "8.8.8.8", family: 4 }, { address: "2001:4860:4860::8888", family: 6 }];
    await expect(resolve(answers, { all: true })).resolves.toEqual({ address: answers, family: undefined });
    await expect(resolve(answers, { family: 6 })).resolves.toEqual({ address: answers[1]!.address, family: 6 });
  });
  it("rejects mixed public/private answers and DNS changes at delivery", async () => {
    await expect(resolve([{ address: "8.8.8.8", family: 4 }, { address: "10.0.0.1", family: 4 }])).rejects.toThrow();
    await expect(resolve([{ address: "8.8.8.8", family: 4 }])).resolves.toBeDefined();
    await expect(resolve([{ address: "169.254.169.254", family: 4 }])).rejects.toThrow();
  });
  it("fails closed on empty DNS answers or unavailable families", async () => {
    await expect(resolve([])).rejects.toThrow();
    await expect(resolve([{ address: "8.8.8.8", family: 4 }], { family: 6 })).rejects.toThrow();
  });
});
