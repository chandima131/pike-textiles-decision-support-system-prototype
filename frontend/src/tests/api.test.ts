import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../services/api";

afterEach(() => vi.unstubAllGlobals());

describe("API responses", () => {
  it.each([
    [500, "Internal Server Error"],
    [502, ""],
    [503, "<html>Service unavailable</html>"],
  ])("reports HTTP %i without exposing JSON parsing errors", async (status, body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status })));

    await expect(api("materials")).rejects.toThrow(
      `The server could not complete the request (HTTP ${status}). Please try again.`,
    );
  });

  it("preserves API validation details", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(
      { detail: ["Select a material", "Enter a valid width"] },
      { status: 422 },
    )));

    await expect(api("validate", {})).rejects.toThrow(
      "Select a material Enter a valid width",
    );
  });

  it("returns successful JSON data", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([{ id: "MAT-001" }])));

    await expect(api("materials")).resolves.toEqual([{ id: "MAT-001" }]);
  });

  it("reports an unreadable successful response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>Not the API</html>")));

    await expect(api("materials")).rejects.toThrow("The server returned an unreadable response.");
  });

  it("preserves cancellation while reading a response", async () => {
    const cancelled = new DOMException("Cancelled", "AbortError");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: vi.fn().mockRejectedValue(cancelled),
    }));

    await expect(api("validate", {})).rejects.toBe(cancelled);
  });
});
