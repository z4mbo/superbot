import { expect, test } from "@playwright/test";
import { deferred } from "@rakazo/core/test-async";
import { captureScreenshot, completeOnboarding, signup } from "../helpers/helpers";

test("a failed integrations load offers Retry instead of an empty catalog", async ({
  page,
}, testInfo) => {
  await signup(page, `catalog-load-${Date.now()}@rakazo.test`, "password12", "Catalog Load");
  await completeOnboarding(page);

  // A 502 is what the proxy answers while the API restarts.
  let failCatalog = true;
  await page.route("**/rpc/connections/catalog", async (route) => {
    if (failCatalog) {
      await route.fulfill({ status: 502 });
      return;
    }
    await route.fulfill({
      json: {
        json: [
          {
            connectorId: "demo",
            slug: "slack",
            name: "Slack",
            logo: null,
            connected: false,
            noAuth: false,
          },
        ],
      },
    });
  });
  await page.getByRole("button", { name: "Store", exact: true }).click();

  const retry = page.getByRole("button", { name: "Retry", exact: true });
  await expect(retry).toBeVisible();
  await expect(page.getByText("Could not reach the server", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Configure a connection catalog on the server.", { exact: true }),
  ).toHaveCount(0);
  await captureScreenshot(page, testInfo, "integrations-load-failed");

  failCatalog = false;
  await retry.click();
  await expect(
    page.getByTestId("featured-connectors").getByRole("button", { name: "Add Slack", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Could not reach the server", { exact: true })).toHaveCount(0);
  await expect(retry).toHaveCount(0);
});

for (const result of ["empty", "plugin", "unavailable"] as const) {
  test(`Apps waits for all catalogs before showing an empty result (${result})`, async ({
    page,
  }, testInfo) => {
    await signup(
      page,
      `catalog-pending-${result}-${Date.now()}@rakazo.test`,
      "password12",
      "Catalog Load",
    );
    await completeOnboarding(page);
    await page.route("**/rpc/apps/catalog", (route) => route.fulfill({ json: { json: [] } }));
    await page.route("**/rpc/pluginRegistry/discover", (route) =>
      route.fulfill({ json: { json: { items: [], nextAfter: null } } }),
    );
    const pending = deferred<void>();
    let unavailable = result === "unavailable";
    await page.route("**/rpc/marketplace/catalog", async (route) => {
      await pending.promise;
      await route.fulfill({
        json: {
          json: {
            entries:
              result === "plugin"
                ? [
                    {
                      id: "demo",
                      name: "demo",
                      displayName: "Demo app",
                      description: "Demo integration",
                      keywords: [],
                      category: "productivity",
                      logo: null,
                      homepage: null,
                      domains: [],
                      registry: "demo",
                      source: "demo",
                      installedSource: "demo",
                      hasConnector: true,
                      skillCount: 0,
                    },
                  ]
                : [],
            unavailableRegistries: unavailable ? ["demo"] : [],
            skippedEntries: 0,
          },
        },
      });
    });
    await page.getByRole("button", { name: "Store", exact: true }).click();
    const store = page.getByRole("dialog", { name: "Store", exact: true });
    const loading = store.getByLabel("Loading apps…", { exact: true });
    const empty = store.getByText("No apps yet.", { exact: true });
    const search = store.getByRole("textbox", { name: "Search apps", exact: true });
    try {
      await store.getByRole("tab", { name: "Apps", exact: true }).click();
      await expect(loading).toBeVisible();
      await expect(empty).toHaveCount(0);
      const queried = page.waitForResponse(
        (response) =>
          response.url().endsWith("/rpc/pluginRegistry/discover") &&
          response.request().postDataJSON().json.query === "missing",
      );
      await search.fill("missing");
      await queried;
      await expect(store.getByLabel("Loading…", { exact: true })).toBeHidden();
      await expect(loading).toBeVisible();
      await expect(store.getByText("No apps match your search.", { exact: true })).toHaveCount(0);
      await search.clear();
      await expect(store.getByLabel("Loading…", { exact: true })).toBeHidden();
      await expect(loading).toBeVisible();
      if (result === "empty")
        await captureScreenshot(page, testInfo, "integrations-plugins-loading");
    } finally {
      pending.resolve();
    }
    await expect(loading).toHaveCount(0);
    if (result === "empty") {
      await expect(empty).toBeVisible();
      await captureScreenshot(page, testInfo, "integrations-catalog-empty");
    } else {
      await expect(empty).toHaveCount(0);
      if (result === "plugin") {
        await expect(store.getByText("Demo app", { exact: true })).toBeVisible();
      } else {
        const alert = store.getByRole("alert");
        await expect(alert).toContainText("Some apps could not be loaded.");
        const retry = alert.getByRole("button", { name: "Retry", exact: true });
        await expect(retry).toBeVisible();
        await captureScreenshot(page, testInfo, "apps-registry-unavailable");
        await retry.hover();
        await captureScreenshot(page, testInfo, "apps-registry-unavailable-retry-hover");
        unavailable = false;
        await retry.click();
        await expect(empty).toBeVisible();
        await expect(alert).toHaveCount(0);
      }
    }
  });
}
