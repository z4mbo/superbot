import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, it } from "vitest";
import { addNotificationExtension } from "./with-agent-notifications.js";
import { applyDevelopmentTeam } from "./with-development-team.js";

const require = createRequire(import.meta.url);
const plugins = require.resolve("expo/config-plugins");
const expoRoot = dirname(require.resolve("expo/package.json"));
const xcode = createRequire(require.resolve("@expo/config-plugins", { paths: [dirname(plugins)] }))(
  "xcode",
);

it("signs the extensions a plugin added with the app's team", () => {
  const directory = mkdtempSync(join(tmpdir(), "superbot-team-"));
  try {
    const file = join(directory, "project.pbxproj");
    writeFileSync(
      file,
      execFileSync("tar", [
        "-xOf",
        join(expoRoot, "template.tgz"),
        "package/ios/HelloWorld.xcodeproj/project.pbxproj",
      ]),
    );
    const project = xcode.project(file);
    project.parseSync();
    addNotificationExtension(project, directory, {
      name: "Example",
      ios: { bundleIdentifier: "test.example.app" },
    });
    const teams = () =>
      Object.values(project.pbxXCBuildConfigurationSection())
        .filter((entry) => entry.buildSettings?.PRODUCT_NAME)
        .map((entry) => entry.buildSettings.DEVELOPMENT_TEAM);

    expect(applyDevelopmentTeam(project, undefined)).toBe(project);
    expect(teams().every((team) => team === undefined)).toBe(true);
    applyDevelopmentTeam(project, "ABCDE12345");
    expect(teams().length).toBeGreaterThanOrEqual(4);
    expect(new Set(teams())).toEqual(new Set(["ABCDE12345"]));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
