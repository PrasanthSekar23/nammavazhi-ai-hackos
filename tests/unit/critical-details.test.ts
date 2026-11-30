import { describe, expect, it } from "vitest";
import { criticalDetailsKey, findCriticalDetails, normaliseDigits } from "@/core/voice/critical-details";
import { MOCK_TRANSCRIPTS_BY_PURPOSE } from "@/providers/mock/fixtures";

const summary = (text: string) => findCriticalDetails(text).map((detail) => `${detail.kind}:${detail.text}`);

describe("critical details in transcripts", () => {
  it("finds amounts in Indian digit grouping, with ₹, Rs or a unit word", () => {
    expect(summary("Our income is about ₹2,40,000. Can I apply?")).toEqual(["amount:₹2,40,000"]);
    expect(summary("I pay Rs. 1500 a month")).toEqual(["amount:Rs. 1500"]);
    expect(summary("around 3 lakh per year")).toEqual(["amount:3 lakh"]);
    expect(summary("வருஷ income 2 லட்சம்")).toEqual(["amount:2 லட்சம்"]);
    expect(summary("आय 50000 रुपये है")).toEqual(["amount:50000 रुपये"]);
  });

  it("finds dates, phone numbers and other numbers, most specific kind first", () => {
    expect(summary("I finished on 15/06/2026")).toEqual(["date:15/06/2026"]);
    expect(summary("call me on 98765 43210")).toEqual(["phone:98765 43210"]);
    expect(summary("+91 9876543210 is my number")).toEqual(["phone:+91 9876543210"]);
    expect(summary("I passed class 12 in 2025")).toEqual(["number:12", "number:2025"]);
  });

  it("reads Tamil and Devanagari digits", () => {
    expect(normaliseDigits("௨௦௨௫ / २०२५")).toBe("2025 / 2025");
    expect(summary("வகுப்பு ௧௨")).toEqual(["number:௧௨"]);
    expect(summary("कक्षा १२ पास")).toEqual(["number:१२"]);
  });

  it("stays fast on very long digit runs typed into the field (no quadratic backtracking)", () => {
    for (const text of ["9".repeat(2_500), "1,".repeat(1_250), `₹${"5".repeat(2_400)} rupees`]) {
      const start = performance.now();
      findCriticalDetails(text);
      expect(performance.now() - start, text.slice(0, 12)).toBeLessThan(100);
    }
  });

  it("returns nothing when there are no numbers", () => {
    expect(findCriticalDetails("Tell me about the scheme")).toEqual([]);
  });

  it("changes its key when a detail changes, so a ticked confirmation is reset", () => {
    const before = criticalDetailsKey(findCriticalDetails("₹2,40,000"));
    expect(criticalDetailsKey(findCriticalDetails("₹2,40,000 a year"))).toBe(before);
    expect(criticalDetailsKey(findCriticalDetails("₹2,50,000"))).not.toBe(before);
  });

  it("every simulated question transcript contains a detail to check (exercises the confirmation)", () => {
    for (const text of Object.values(MOCK_TRANSCRIPTS_BY_PURPOSE.question)) {
      expect(findCriticalDetails(text).map((detail) => detail.kind)).toContain("amount");
    }
  });
});
