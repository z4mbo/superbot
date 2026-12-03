# Building and installing the iOS app

The mobile app is an Expo app in `apps/mobile`. The `ios/` folder is not tracked: `expo prebuild`
(run by `expo run:ios`) generates it from `app.json`, `app.config.ts` and the config plugins in
`apps/mobile/plugins`, so change those files, never the generated project.

## Identifiers

| Target                                                                 | Bundle id                                   |
| ---------------------------------------------------------------------- | ------------------------------------------- |
| App                                                                    | `com.z4mbo.superbot`                        |
| Apple Watch app                                                        | `com.z4mbo.superbot.watchkitapp`            |
| Widgets and Live Activities                                            | `com.z4mbo.superbot.widgets`                |
| Share extension (only with an app group)                               | `com.z4mbo.superbot.expo-sharing-extension` |
| Notification service extension (only with communication notifications) | `com.z4mbo.superbot.notifications`          |

The Android package is `com.z4mbo.superbot` too.

## Optional capabilities

Two capabilities need a registration in the Apple developer account first, so they are off by
default and the app signs with any team without them:

- `SUPERBOT_APP_GROUP=group.com.z4mbo.superbot` adds the share extension (Superbot in other apps'
  share sheets). Register the app group in the Apple developer portal and assign it to the app and
  share extension ids first. Without it the app is missing from share sheets.
- `SUPERBOT_COMMUNICATION_NOTIFICATIONS=1` adds the notification service extension that shows the
  bot as the sender of a notification. Enable the Communication Notifications capability for the
  app and `.notifications` ids first. Without it notifications show the usual app icon.

Set them in the shell (or the EAS build environment) before prebuilding; changing them needs a new
`expo prebuild --clean`.

## Build and install on a device

On a Mac with Xcode and the repository installed (`pnpm install`):

```sh
cd apps/mobile
export APPLE_TEAM_ID=<your 10-character team id>
# Optional, once registered: export SUPERBOT_APP_GROUP=group.com.z4mbo.superbot
# Optional, once enabled:    export SUPERBOT_COMMUNICATION_NOTIFICATIONS=1
pnpm exec expo prebuild --platform ios --clean
pnpm exec expo run:ios --device --configuration Release
```

`APPLE_TEAM_ID` sets the signing team of every target. If Xcode still asks for a team, open `ios/Superbot.xcworkspace`, select each target under
Signing & Capabilities, and pick the team `$APPLE_TEAM_ID` with automatic signing. Bundle ids under
another team's prefix (such as `com.rakazo.app`) are refused by Apple; the ids above belong to this
fork.

For the simulator, `pnpm exec expo run:ios` builds without signing.
