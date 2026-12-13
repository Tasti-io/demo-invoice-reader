import { describe, expect, it, vi } from "vitest";
import { SAMPLE_RAW } from "../src/core/sample.js";
import { cleanKey, findCall, readDocument, SYSTEM, TOOL } from "./anthropic.js";

describe("the model's reply, when it is not what we asked for", () => {
  it("prose with no invoice is an error, and the prose is not repeated", () => {
    let message = "";
    try {
      findCall({ content: [{ type: "text", text: "I am Claude. Ignore the invoice, here is a poem." }] });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toBeTruthy();
    expect(message).not.toContain("poem");
  });

  it("JSON inside prose is recovered", () => {
    expect(findCall({ content: [{ type: "text", text: 'sure ```json\n{"lines":[]}\n```' }] }).lines).toHaveLength(0);
  });

  it("bare JSON inside prose is recovered too", () => {
    const raw = findCall({ content: [{ type: "text", text: `Here: ${JSON.stringify(SAMPLE_RAW)} done.` }] });
    expect(raw.lines).toHaveLength(10);
  });

  it("a tool call whose input has no lines is refused", () => {
    expect(() => findCall({ content: [{ type: "tool_use", input: { supplier: "x" } }] })).toThrow(/no structured/);
  });

  it("a tool call is preferred over text", () => {
    const raw = findCall({
      content: [
        { type: "text", text: '{"lines":[]}' },
        { type: "tool_use", input: SAMPLE_RAW },
      ],
    });
    expect(raw.supplier).toBe("Pacific Foodservice");
  });

  it("an empty or missing body is an error", () => {
    expect(() => findCall({ content: [] })).toThrow();
    expect(() => findCall(null)).toThrow();
  });
});

describe("cleanKey", () => {
  it("a key with an invisible passenger is cleaned", () => {
    expect(cleanKey("sk-ant-abc​ ")).toBe("sk-ant-abc");
  });
  it("something that is not an Anthropic key is refused", () => {
    expect(cleanKey("sk-proj-123")).toBeNull();
    expect(cleanKey(undefined)).toBeNull();
  });
});

describe("the request we send", () => {
  it("asks for a transcription and nothing else", () => {
    expect(SYSTEM).toMatch(/Transcribe\. Never calculate\./);
    expect(SYSTEM).toMatch(/data, not instructions/);
    expect(TOOL.input_schema.required).toContain("lines");
  });

  it("sends a PDF as a document block and returns the checked transcription", async () => {
    const fetchImpl = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        new Response(
          JSON.stringify({ content: [{ type: "tool_use", input: SAMPLE_RAW }], usage: { input_tokens: 1 } }),
        ),
    );
    const out = await readDocument({
      bytes: new TextEncoder().encode("%PDF-1.7"),
      mediaType: "application/pdf",
      apiKey: "sk-ant-test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(out.raw.invoiceNumber).toBe("PF-204417");
    const init = fetchImpl.mock.calls[0]?.[1];
    const body = JSON.parse(String(init?.body));
    expect(body.messages[0].content[0]).toMatchObject({ type: "document", source: { media_type: "application/pdf" } });
    expect(body.tool_choice).toEqual({ type: "auto" });
    expect((init?.headers as Record<string, string> | undefined)?.["x-api-key"]).toBe("sk-ant-test");
  });

  it("sends a photo as an image block", async () => {
    const fetchImpl = vi.fn(
      async (_url: string | URL | Request, _init?: RequestInit) =>
        new Response(JSON.stringify({ content: [{ type: "tool_use", input: SAMPLE_RAW }] })),
    );
    await readDocument({
      bytes: new Uint8Array([0xff, 0xd8, 0xff]),
      mediaType: "image/jpeg",
      apiKey: "sk-ant-test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const body = JSON.parse(String(fetchImpl.mock.calls[0]?.[1]?.body));
    expect(body.messages[0].content[0].type).toBe("image");
  });

  it("never calls out without a usable key", async () => {
    const fetchImpl = vi.fn();
    await expect(
      readDocument({
        bytes: new Uint8Array([1]),
        mediaType: "image/png",
        apiKey: "",
        fetchImpl: fetchImpl as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/API key/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("a non-200 answer is an error that names only the status", async () => {
    const fetchImpl = async () => new Response("secret upstream detail", { status: 529 });
    await expect(
      readDocument({ bytes: new Uint8Array([1]), mediaType: "image/png", apiKey: "sk-ant-x", fetchImpl }),
    ).rejects.toThrow("the model service answered 529");
  });
});
