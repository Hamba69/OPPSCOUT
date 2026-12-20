import { describe, expect, it, vi } from "vitest";
import { readLimitedText } from "@/lib/http-body";

function streamed(chunks: Uint8Array[], headers?: HeadersInit) {
  let index = 0;
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    pull(controller) { if (index < chunks.length) controller.enqueue(chunks[index++]!); else controller.close(); }, cancel,
  }, { highWaterMark: 0 });
  return { response: new Response(body, { headers }), cancel };
}
describe("bounded HTTP body reader", () => {
  it("counts streamed bytes and cancels on the first oversized chunk", async () => {
    const { response, cancel } = streamed([new Uint8Array(8), new Uint8Array(8), new Uint8Array(8)]);
    await expect(readLimitedText(response, 10)).rejects.toMatchObject({ status: 413 });
    expect(cancel).toHaveBeenCalledOnce();
  });
  it("does not trust an understated Content-Length", async () => {
    const { response } = streamed([new Uint8Array(12)], { "content-length": "1" });
    await expect(readLimitedText(response, 10)).rejects.toMatchObject({ status: 413 });
  });
  it("rejects declared oversized bodies without consuming them", async () => {
    const { response, cancel } = streamed([new Uint8Array(4)], { "content-length": "20" });
    await expect(readLimitedText(response, 10)).rejects.toMatchObject({ status: 413 });
    expect(cancel).toHaveBeenCalledOnce();
  });
  it("decodes split UTF-8 characters and accepts an exact byte limit", async () => {
    const bytes = new TextEncoder().encode("Uganda 🌍");
    const { response } = streamed([bytes.slice(0, 9), bytes.slice(9)]);
    expect(await readLimitedText(response, bytes.length)).toBe("Uganda 🌍");
    await expect(readLimitedText(new Response("🌍"), 3)).rejects.toMatchObject({ status: 413 });
  });
});
