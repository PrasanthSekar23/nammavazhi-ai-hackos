import { expect, test, type Page } from "@playwright/test";

/** Blocks, and records, any browser request that would leave the local app. */
async function blockExternalRequests(page: Page, appOrigin: string): Promise<string[]> {
  const blocked: string[] = [];
  await page.route("**/*", async (route) => {
    const origin = new URL(route.request().url()).origin;
    if (origin === appOrigin || route.request().url().startsWith("data:")) {
      await route.continue();
      return;
    }
    blocked.push(origin);
    await route.abort();
  });
  return blocked;
}

// Phase 1a smoke tests, updated in Round 2: the home page is now the Tamil-first journey.
test.describe("smoke: demo mode, no credentials", () => {
  test("home page renders the journey in demo mode", async ({ page, baseURL }, testInfo) => {
    const blocked = await blockExternalRequests(page, new URL(baseURL ?? "").origin);
    const browserErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") browserErrors.push(message.text());
    });
    page.on("pageerror", (error) => browserErrors.push(error.message));

    await page.goto("/");

    await expect(page).toHaveTitle("NammaVazhi AI");
    await expect(page.locator("html")).toHaveAttribute("lang", "ta");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("புரிந்துகொள்ளுங்கள்");
    await expect(page.getByTestId("provider-mode")).toHaveAttribute("data-mode", "mock");
    // Tamil and Hindi render (UTF-8 end to end).
    await expect(page.getByText("தமிழ்").first()).toBeVisible();
    await expect(page.getByText("हिन्दी").first()).toBeVisible();

    await testInfo.attach("home-page", { body: await page.screenshot({ fullPage: true }), contentType: "image/png" });
    expect(browserErrors, "browser console errors").toEqual([]);
    expect(blocked, "requests to external origins").toEqual([]);
  });

  test("health endpoint reports mock providers and no credential data", async ({ request }) => {
    const response = await request.get("/api/health");

    expect(response.status()).toBe(200);
    const headers = response.headers();
    expect(headers["cache-control"]).toContain("no-store");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["permissions-policy"]).toContain("microphone=(self)");
    expect(headers["x-powered-by"]).toBeUndefined();

    const body: unknown = await response.json();
    expect(body).toEqual({
      status: "ok",
      phase: "round-2",
      mode: "mock",
      providers: {
        speechToText: { source: "mock", providerId: "mock-stt" },
        textToSpeech: { source: "mock", providerId: "mock-tts" },
        reasoning: { source: "mock", providerId: "mock-reasoning" },
      },
    });
    expect(JSON.stringify(body)).not.toMatch(/key|secret|token|credential/i);
  });
});
