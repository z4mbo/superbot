import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { configureTestFlight, deliverTestFlight } from "./testflight.mjs";

const env = {
  EXPO_OWNER: "example-team",
  EXPO_SLUG: "example-app",
  EXPO_PROJECT_ID: "00000000-0000-4000-8000-000000000001",
  EXPO_TOKEN: "example-token",
  IOS_BUNDLE_ID: "org.example.fork",
  APPLE_TEAM_ID: "EXAMPLETE1",
  EXPO_PUBLIC_API_URL: "https://api.example.org:8443",
  ASC_APP_ID: "123",
  ASC_KEY_ID: "EXAMPLEKY1",
  ASC_ISSUER_ID: "00000000-0000-4000-8000-000000000002",
  ASC_PRIVATE_KEY: "fixture for the fake uploader",
};

function checkout(t) {
  const dir = mkdtempSync(join(tmpdir(), "mobile-config-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const file of ["app.json", "eas.json"]) {
    copyFileSync(new URL(`../../apps/mobile/${file}`, import.meta.url), join(dir, file));
  }
  return dir;
}
const read = (dir, file) => JSON.parse(readFileSync(join(dir, file), "utf8"));
const build = {
  id: "00000000-0000-4000-8000-000000000003",
  platform: "IOS",
  status: "FINISHED",
  distribution: "STORE",
  buildProfile: "testflight",
  app: { id: env.EXPO_PROJECT_ID },
  appIdentifier: env.IOS_BUNDLE_ID,
};
const apple = async () => ({
  data: { id: env.ASC_APP_ID, attributes: { bundleId: env.IOS_BUNDLE_ID } },
});

test("a manual main-only workflow invokes only iOS delivery with isolated release secrets", () => {
  const workflow = readFileSync(
    new URL("../../.github/workflows/release-testflight.yml", import.meta.url),
    "utf8",
  );
  assert.match(workflow, /^on:\n {2}workflow_dispatch:\n\s*\n\S/m);
  const jobs = workflow.split(/^jobs:\s*$/m)[1];
  assert.deepEqual(
    [...jobs.matchAll(/^ {2}([\w-]+):/gm)].map((match) => match[1]),
    ["ios"],
  );
  assert.match(jobs, /^ {4}if: github.ref == 'refs\/heads\/main'$/m);
  assert.match(jobs, /^ {4}environment: testflight$/m);
  assert.deepEqual(
    [...jobs.matchAll(/^\s*(?:- )?run: (.*)$/gm)].map((match) => match[1]),
    [
      "pnpm install --frozen-lockfile",
      "pnpm --filter @rakazo/mobile check",
      "node ../../scripts/release/testflight.mjs deliver",
    ],
  );
  assert.deepEqual(
    [...jobs.matchAll(/^\s*- uses: ([^@\s]+)/gm)].map((match) => match[1]),
    ["actions/checkout", "pnpm/action-setup", "actions/setup-node"],
  );
  for (const name of Object.keys(env)) {
    const secret = name === "EXPO_PUBLIC_API_URL" ? "API_ORIGIN" : name;
    assert.ok(jobs.includes(`${name}: \${{ secrets.TESTFLIGHT_${secret} }}`));
  }
});

test("all targets, the share group and the update service follow the fork; Android stays unchanged", (t) => {
  const dir = checkout(t);
  const original = read(dir, "app.json").expo;
  configureTestFlight(dir, env);
  const { expo } = read(dir, "app.json");
  assert.equal(expo.owner, env.EXPO_OWNER);
  assert.equal(expo.slug, env.EXPO_SLUG);
  assert.equal(expo.extra.eas.projectId, env.EXPO_PROJECT_ID);
  assert.equal(expo.updates.url, `https://u.expo.dev/${env.EXPO_PROJECT_ID}`);
  assert.equal(expo.ios.bundleIdentifier, env.IOS_BUNDLE_ID);
  assert.equal(expo.ios.appleTeamId, env.APPLE_TEAM_ID);
  assert.deepEqual(expo.android, original.android);
  const targets = expo.extra.eas.build.experimental.ios.appExtensions;
  assert.deepEqual(
    Object.fromEntries(targets.map((target) => [target.targetName, target.bundleIdentifier])),
    {
      RakazoWatch: `${env.IOS_BUNDLE_ID}.watchkitapp`,
      RakazoWidgets: `${env.IOS_BUNDLE_ID}.widgets`,
      AgentNotifications: `${env.IOS_BUNDLE_ID}.notifications`,
      "expo-sharing-extension": `${env.IOS_BUNDLE_ID}.expo-sharing-extension`,
    },
  );
  const group = `group.${env.IOS_BUNDLE_ID}`;
  assert.equal(
    expo.plugins.find((plugin) => plugin[0] === "expo-sharing")[1].ios.appGroupId,
    group,
  );
  assert.deepEqual(
    targets.find((target) => target.targetName === "expo-sharing-extension").entitlements[
      "com.apple.security.application-groups"
    ],
    [group],
  );
  const profile = read(dir, "eas.json").build.testflight;
  assert.equal(profile.env.EXPO_PUBLIC_API_URL, env.EXPO_PUBLIC_API_URL);
  assert.equal(profile.channel, "testflight");
  assert.equal(profile.distribution, "store");
  assert.deepEqual(profile.ios, {
    credentialsSource: "remote",
    simulator: false,
    withoutCredentials: false,
  });
});

test("missing settings, upstream identities and non-origin API values stop before any service call", async (t) => {
  const dir = checkout(t);
  const original = read(dir, "app.json").expo;
  const unexpected = () => assert.fail("must not contact Apple or start EAS");
  for (const [key, bad] of [
    ...Object.keys(env).map((key) => [key, " "]),
    ["EXPO_PROJECT_ID", original.extra.eas.projectId],
    ["EXPO_OWNER", original.owner],
    ["IOS_BUNDLE_ID", original.ios.bundleIdentifier],
    ["IOS_BUNDLE_ID", `${original.ios.bundleIdentifier}.widgets`],
    ["EXPO_PROJECT_ID", "invalid"],
    ["IOS_BUNDLE_ID", "*"],
    ["ASC_APP_ID", "invalid"],
    ...[
      "http://api.example.org",
      "https://user:pass@api.example.org",
      "https://api.example.org/login",
      "https://api.example.org/?query",
      "https://api.example.org/#fragment",
      "https://127.0.0.1",
      "https://localhost.",
      "https://api.localhost",
    ].map((value) => ["EXPO_PUBLIC_API_URL", value]),
  ]) {
    await assert.rejects(
      deliverTestFlight(dir, { ...env, [key]: bad }, unexpected, unexpected),
      /^(Error: Set a valid |Error: Use the fork's own |Error: EXPO_PUBLIC_API_URL must be )/,
    );
    assert.deepEqual(read(dir, "app.json").expo, original);
  }
});

test("only a verified Apple record, signed iOS build and exact build ID reach the uploader", async (t) => {
  const dir = checkout(t);
  const calls = [];
  let keyPath;
  await deliverTestFlight(
    dir,
    env,
    (args) => {
      calls.push(args);
      const { submit } = read(dir, "eas.json");
      if (args[0] === "build") {
        assert.equal(submit.testflight, undefined);
        return JSON.stringify([build]);
      }
      const { ios } = submit.testflight;
      keyPath = ios.ascApiKeyPath;
      assert.equal(ios.ascAppId, env.ASC_APP_ID);
      assert.equal(ios.ascApiKeyId, env.ASC_KEY_ID);
      assert.equal(ios.ascApiKeyIssuerId, env.ASC_ISSUER_ID);
      assert.equal(readFileSync(keyPath, "utf8"), env.ASC_PRIVATE_KEY);
      assert.ok(!keyPath.startsWith(`${dir}/`));
    },
    (...args) => {
      calls.push(args);
      return apple();
    },
  );
  assert.deepEqual(
    calls.map((args) => args.join(" ")),
    [
      `GET /v1/apps/${env.ASC_APP_ID}?fields[apps]=bundleId`,
      "build --platform ios --profile testflight --non-interactive --wait --freeze-credentials --json",
      `submit --platform ios --profile testflight --non-interactive --wait --id ${build.id}`,
    ],
  );
  assert.equal(existsSync(keyPath), false);
});

test("an inaccessible or different Apple app cannot start a build", async (t) => {
  for (const request of [
    async () => {
      throw new Error("inaccessible");
    },
    async () => ({
      data: { id: env.ASC_APP_ID, attributes: { bundleId: "org.example.other" } },
    }),
  ]) {
    await assert.rejects(
      deliverTestFlight(checkout(t), env, () => assert.fail("no build"), request),
      /Could not read the app record|record does not match/,
    );
  }
});

test("missing frozen credentials or a foreign, incomplete or ambiguous build cannot upload", async (t) => {
  for (const result of [
    null,
    [],
    [build, build],
    ...[
      { app: { id: "another-project" } },
      { appIdentifier: "another.bundle" },
      { buildProfile: "production" },
      { status: "ERRORED" },
      { distribution: "SIMULATOR" },
      { platform: "ANDROID" },
      { id: null },
    ].map((override) => [{ ...build, ...override }]),
  ]) {
    const dir = checkout(t);
    await assert.rejects(
      deliverTestFlight(
        dir,
        env,
        (args) => {
          assert.equal(args[0], "build");
          if (!result) throw new Error("Missing provisioning profile");
          return JSON.stringify(result);
        },
        apple,
      ),
      /Missing provisioning profile|refusing to upload/,
    );
    assert.equal(read(dir, "eas.json").submit.testflight, undefined);
  }
});
