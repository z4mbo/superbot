import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { appStoreClient } from "../../.github/scripts/app-store-review.mjs";
import { runPnpm } from "../pnpm.mjs";

const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const writeJson = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

function required(env, name, pattern) {
  const value = env[name]?.trim();
  if (!value || (pattern && !pattern.test(value))) {
    throw new Error(`Set a valid ${name} (see docs/mobile-release.md).`);
  }
  return value;
}

export function configureTestFlight(dir, env) {
  const appPath = join(dir, "app.json");
  const easPath = join(dir, "eas.json");
  const app = readJson(appPath);
  const eas = readJson(easPath);
  if (eas.build.testflight) throw new Error("Prepare TestFlight in a fresh, disposable checkout.");
  const expo = app.expo;
  const owner = required(env, "EXPO_OWNER");
  const slug = required(env, "EXPO_SLUG");
  const projectId = required(env, "EXPO_PROJECT_ID", uuid);
  const bundle = required(env, "IOS_BUNDLE_ID", /^[a-z\d-]+(?:\.[a-z\d-]+)+$/i);
  const team = required(env, "APPLE_TEAM_ID", /^[A-Z0-9]{10}$/);
  const originalBundle = expo.ios.bundleIdentifier;
  if (
    owner.toLowerCase() === expo.owner.toLowerCase() ||
    projectId.toLowerCase() === expo.extra.eas.projectId.toLowerCase() ||
    bundle.toLowerCase() === originalBundle.toLowerCase() ||
    bundle.toLowerCase().startsWith(`${originalBundle.toLowerCase()}.`)
  ) {
    throw new Error("Use the fork's own Expo owner, project and Apple bundle identifier.");
  }
  const origin = required(env, "EXPO_PUBLIC_API_URL");
  const url = URL.parse(origin);
  if (
    url?.protocol !== "https:" ||
    ![url.origin, `${url.origin}/`].includes(origin) ||
    !url.hostname.replace(/\.$/, "").includes(".") ||
    isIP(url.hostname) ||
    /\.localhost\.?$/i.test(url.hostname)
  ) {
    throw new Error(
      "EXPO_PUBLIC_API_URL must be an HTTPS origin with a DNS name, not a path or credentials.",
    );
  }

  expo.owner = owner;
  expo.slug = slug;
  expo.extra.eas.projectId = projectId;
  expo.updates.url = `https://u.expo.dev/${projectId}`;
  expo.ios.bundleIdentifier = bundle;
  expo.ios.appleTeamId = team;
  const sharing = expo.plugins.find(
    (plugin) => Array.isArray(plugin) && plugin[0] === "expo-sharing",
  );
  const group = `group.${bundle}`;
  sharing[1].ios.appGroupId = group;
  for (const extension of expo.extra.eas.build.experimental.ios.appExtensions) {
    if (!extension.bundleIdentifier.startsWith(`${originalBundle}.`)) {
      throw new Error("An iOS extension does not belong to the application bundle.");
    }
    extension.bundleIdentifier = bundle + extension.bundleIdentifier.slice(originalBundle.length);
    if (extension.targetName === "expo-sharing-extension") {
      extension.entitlements["com.apple.security.application-groups"] = [group];
    }
  }
  eas.build.testflight = {
    extends: "production",
    distribution: "store",
    ios: { credentialsSource: "remote", simulator: false, withoutCredentials: false },
    channel: "testflight",
    env: { EXPO_PUBLIC_API_URL: url.origin },
  };
  writeJson(appPath, app);
  writeJson(easPath, eas);
  return { projectId, bundle };
}

export async function deliverTestFlight(dir, env, runEas, request) {
  required(env, "EXPO_TOKEN");
  const appId = required(env, "ASC_APP_ID", /^[1-9]\d*$/);
  const keyId = required(env, "ASC_KEY_ID", /^[A-Z0-9]{10}$/);
  const issuerId = required(env, "ASC_ISSUER_ID", uuid);
  const privateKey = required(env, "ASC_PRIVATE_KEY");
  const { projectId, bundle } = configureTestFlight(dir, env);

  const apple = request ?? appStoreClient({ keyId, issuerId, privateKey });
  let record;
  try {
    record = await apple("GET", `/v1/apps/${appId}?fields[apps]=bundleId`);
  } catch {
    throw new Error(
      "Could not read the app record. Check the App Store Connect app ID and team key.",
    );
  }
  if (record.data?.attributes?.bundleId !== bundle || record.data.id !== appId) {
    throw new Error("The App Store Connect app record does not match the fork bundle identifier.");
  }

  const options = ["--platform", "ios", "--profile", "testflight", "--non-interactive", "--wait"];
  const output = runEas(["build", ...options, "--freeze-credentials", "--json"]);
  let builds;
  try {
    builds = JSON.parse(output);
  } catch {
    throw new Error("EAS did not return a build record; refusing to upload.");
  }
  const build = builds?.[0];
  if (
    !Array.isArray(builds) ||
    builds.length !== 1 ||
    !uuid.test(build?.id) ||
    build.status !== "FINISHED" ||
    build.platform !== "IOS" ||
    build.distribution !== "STORE" ||
    build.buildProfile !== "testflight" ||
    build.app?.id !== projectId ||
    build.appIdentifier !== bundle
  ) {
    throw new Error(
      "No finished TestFlight build for this project and bundle; refusing to upload.",
    );
  }

  const temp = mkdtempSync(join(tmpdir(), "testflight-"));
  try {
    const keyPath = join(temp, "upload.p8");
    writeFileSync(keyPath, privateKey, { mode: 0o600 });
    const path = join(dir, "eas.json");
    const eas = readJson(path);
    eas.submit.testflight = {
      ios: {
        ascAppId: appId,
        ascApiKeyPath: keyPath,
        ascApiKeyId: keyId,
        ascApiKeyIssuerId: issuerId,
      },
    };
    writeJson(path, eas);
    runEas(["submit", ...options, "--id", build.id]);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.cwd();
  const env = process.env;
  if (process.argv[2] === "configure") configureTestFlight(dir, env);
  else if (process.argv[2] === "deliver") {
    await deliverTestFlight(dir, env, (args) => {
      try {
        return runPnpm(["exec", "eas", ...args], {
          cwd: dir,
          env: {
            PATH: env.PATH,
            HOME: env.HOME,
            CI: "1",
            EXPO_TOKEN: env.EXPO_TOKEN,
            EXPO_PUBLIC_API_URL: env.EXPO_PUBLIC_API_URL,
            EXPO_NO_CAPABILITY_SYNC: "1",
          },
          encoding: "utf8",
          stdio: ["ignore", "pipe", "ignore"],
        });
      } catch {
        throw new Error(
          args[0] === "build"
            ? "EAS build failed. Check Expo project access, signing for every target, and the private build dashboard."
            : "EAS upload failed. Check the private submission dashboard and App Store Connect.",
        );
      }
    });
    console.log("Upload finished. Verify processing and tester-group availability in TestFlight.");
  } else throw new Error("Choose configure or deliver from the mobile directory.");
}
