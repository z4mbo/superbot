import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ConfigContext, ExpoConfig } from "expo/config";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import appConfig from "../../../app.config";

beforeEach(() => {
  vi.stubEnv("EAS_BUILD_PROFILE", "production");
  vi.stubEnv("EXPO_PUBLIC_API_URL", "https://app.example.com");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const config: ExpoConfig = {
  name: "Example",
  slug: "example",
  android: { package: "com.example.app", permissions: ["POST_NOTIFICATIONS"] },
  ios: { bundleIdentifier: "com.example.app" },
  extra: { example: true },
};

function context(config: ExpoConfig): ConfigContext {
  return { config, projectRoot: "/project", staticConfigPath: null, packageJsonPath: null };
}

const passkeys = {
  ios: { ...config.ios, associatedDomains: ["webcredentials:app.example.com"] },
  extra: { ...config.extra, passkeyRpIds: ["app.example.com"] },
};

describe("mobile app config", () => {
  it("loads the Firebase file path while preserving the existing config", () => {
    vi.stubEnv("GOOGLE_SERVICES_JSON", "/build/google-services.json");

    expect(appConfig(context(config))).toEqual({
      ...config,
      ...passkeys,
      android: { ...config.android, googleServicesFile: "/build/google-services.json" },
    });
    expect(config.android).not.toHaveProperty("googleServicesFile");
  });

  it("leaves the config unchanged when no variable applies", () => {
    vi.stubEnv("EAS_BUILD_PROFILE", "development");
    vi.stubEnv("EXPO_PUBLIC_API_URL", undefined);
    vi.stubEnv("GOOGLE_SERVICES_JSON", undefined);
    const existing = {
      ...config,
      android: { ...config.android, googleServicesFile: "./custom-google-services.json" },
    };

    expect(appConfig(context(existing))).toBe(existing);
    expect(appConfig(context(config))).toBe(config);
  });

  it("adds Android config when none exists", () => {
    vi.stubEnv("GOOGLE_SERVICES_JSON", "/build/google-services.json");
    const { android: _android, ...withoutAndroid } = config;

    expect(appConfig(context(withoutAndroid))).toEqual({
      ...withoutAndroid,
      ...passkeys,
      android: { googleServicesFile: "/build/google-services.json" },
    });
  });

  it("associates the default server's domain for passkeys and keeps other domains", () => {
    vi.stubEnv("EXPO_PUBLIC_API_URL", "https://App.Example.com:8443/api");
    const existing = { ...config, ios: { ...config.ios, associatedDomains: ["applinks:x.test"] } };

    expect(appConfig(context(existing))).toEqual({
      ...config,
      ios: {
        ...config.ios,
        associatedDomains: ["applinks:x.test", "webcredentials:app.example.com"],
      },
      extra: { ...config.extra, passkeyRpIds: ["app.example.com"] },
    });
  });

  it("asks a development build to fetch the association itself in developer mode", () => {
    vi.stubEnv("EAS_BUILD_PROFILE", "development");
    vi.stubEnv("RAKAZO_PASSKEY_DEVELOPER_MODE", "1");

    expect(appConfig(context(config))).toEqual({
      ...config,
      ios: { ...config.ios, associatedDomains: ["webcredentials:app.example.com?mode=developer"] },
      extra: { ...config.extra, passkeyRpIds: ["app.example.com"] },
    });
  });

  it.each([
    "http://app.example.com",
    "https://localhost:3100",
    "https://192.168.1.20",
    "https://[::1]",
    "not a url",
  ])("skips passkey domains for %s", (url) => {
    vi.stubEnv("EAS_BUILD_PROFILE", "development");
    vi.stubEnv("EXPO_PUBLIC_API_URL", url);
    vi.stubEnv("GOOGLE_SERVICES_JSON", undefined);

    expect(appConfig(context(config))).toBe(config);
  });
});

describe("Apple capabilities that need a developer account registration", () => {
  const app = (
    JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../app.json"), "utf8")) as {
      expo: ExpoConfig;
    }
  ).expo;
  const COMMUNICATION = "com.apple.developer.usernotifications.communication";

  beforeEach(() => {
    vi.stubEnv("EAS_BUILD_PROFILE", "development");
    vi.stubEnv("EXPO_PUBLIC_API_URL", undefined);
    vi.stubEnv("GOOGLE_SERVICES_JSON", undefined);
    vi.stubEnv("SUPERBOT_APP_GROUP", undefined);
    vi.stubEnv("SUPERBOT_COMMUNICATION_NOTIFICATIONS", undefined);
  });

  const extensions = (config: ExpoConfig) =>
    config.extra?.eas.build.experimental.ios.appExtensions as Array<{
      targetName: string;
      bundleIdentifier: string;
      entitlements?: Record<string, unknown>;
    }>;
  const sharing = (config: ExpoConfig) =>
    config.plugins?.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-sharing")?.[1];

  it("ships the permanent bundle ids with both capabilities off by default", () => {
    const result = appConfig(context(app));

    expect(result).toBe(app);
    expect(result.name).toBe("Superbot");
    expect(result.ios?.bundleIdentifier).toBe("com.z4mbo.superbot");
    expect(result.android?.package).toBe("com.z4mbo.superbot");
    expect(result.ios?.entitlements).not.toHaveProperty(COMMUNICATION);
    expect(sharing(result).ios.enabled).toBe(false);
    expect(JSON.stringify(result)).not.toMatch(/group\.|with-share-extension|with-agent-notif/);
    expect(extensions(result).map((entry) => entry.bundleIdentifier)).toEqual([
      "com.z4mbo.superbot.watchkitapp",
      "com.z4mbo.superbot.widgets",
    ]);
  });

  it("turns on the share extension with the configured app group", () => {
    vi.stubEnv("SUPERBOT_APP_GROUP", " group.com.z4mbo.superbot ");
    const result = appConfig(context(app));
    const plugins = result.plugins ?? [];
    const index = plugins.findIndex(
      (plugin) => Array.isArray(plugin) && plugin[0] === "expo-sharing",
    );

    expect(plugins[index - 1]).toBe("./plugins/with-share-extension");
    expect(sharing(result).ios).toMatchObject({
      enabled: true,
      appGroupId: "group.com.z4mbo.superbot",
      activationRule: sharing(app).ios.activationRule,
    });
    expect(result.extra?.appGroup).toBe("group.com.z4mbo.superbot");
    expect(extensions(result)).toContainEqual({
      targetName: "expo-sharing-extension",
      bundleIdentifier: "com.z4mbo.superbot.expo-sharing-extension",
      entitlements: { "com.apple.security.application-groups": ["group.com.z4mbo.superbot"] },
    });
    expect(result.ios?.entitlements).not.toHaveProperty(COMMUNICATION);
    expect(sharing(app).ios.enabled).toBe(false);
  });

  it("adds the communication notification extension only when asked", () => {
    vi.stubEnv("SUPERBOT_COMMUNICATION_NOTIFICATIONS", "1");
    const result = appConfig(context(app));

    expect(result.plugins).toContain("./plugins/with-agent-notifications");
    expect(result.ios?.entitlements?.[COMMUNICATION]).toBe(true);
    expect(result.ios?.entitlements?.["com.apple.developer.usernotifications.time-sensitive"]).toBe(
      true,
    );
    expect(extensions(result)).toContainEqual({
      targetName: "AgentNotifications",
      bundleIdentifier: "com.z4mbo.superbot.notifications",
      entitlements: { [COMMUNICATION]: true },
    });
    expect(result.extra).not.toHaveProperty("appGroup");
    expect(sharing(result).ios.enabled).toBe(false);
  });
});
