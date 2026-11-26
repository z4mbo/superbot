# The bot's computer

Every bot has a real computer with a browser, a terminal, files and a desktop, so it can do work
that needs more than a chat.

## Watch it work

On web and desktop, select the bot's name at the top of its chat and find **Computer** in the bot
panel. The preview shows the running screen beside the chat. Choose **Open** on the preview for a
full-window view, or **Wake** if the computer is asleep. The computer also starts when the bot needs
it and goes to sleep when idle.

On mobile, tap the bot's name at the top of its chat to open its profile, then tap **Computer**.

## Take control

Choose **Take control** to use the screen yourself, for example to sign in to a site. The header
shows **You have control** until you choose **Release control** (**Release** on mobile).

When the bot hits something only you can do, such as a CAPTCHA or a code texted to your phone, it
asks you to take over. The header shows **Needs you**. Do the step, then choose **I’m done**, or
**Skip** to let the bot carry on without it.

> [!TIP]
> Want the bot to sign in by itself next time? Ask it to save the login. See
> [Reusable credentials](./bot-secrets.md).

## Team or Private

In the bot's settings under **Advanced**, **Computer** is **Team** or **Private**.

- **Team** (the default): bots in the [space](./spaces.md) share one Team Computer, with the same
  files and installed tools. Each bot gets its own screen and browser, and sites you sign in to are
  carried over to the other bots.
- **Private**: the bot gets a computer of its own. Use it when files or sign-ins must not be shared
  with other bots.

## Files

Bots save their work on the computer and send you the results as files in the chat. Every file a bot
has sent is also under **Artifacts** in the account menu.

To have a bot react to files changing, use a [routine](./routines.md) that watches a folder.

## Background work

A bot can leave a long-running command, such as a dev server or a file watcher, running on its
computer, then check its output or stop it in a later message. It asks you before it stops one. A
process stops when its computer goes to sleep or is rebuilt, and the bot sees that it stopped.

## Page dialogs and the raw page protocol

When a page opens a JavaScript dialog, the page tools report it instead of waiting on it, and the
bot answers it with `browser_dialog`. It dismisses any dialog, and accepts an alert or "Leave
site?", by itself. Accepting a confirm or a prompt can submit what the page asks about, so the bot
asks you first and shows the dialog's message; it accepts only that same dialog, in the same tab and
on the same page, never one that replaced it. A dialog left open stays on the screen for you or the
bot's next page step.

For what the page tools cannot do, the bot can send one Chrome DevTools Protocol command to the tab
it opened with `browser_cdp`. Reading the page's structure runs at once; running script, sending
keys or clicks, and changing styles or the emulated device ask you every time. Navigation, cookies,
storage, network data, other tabs and the browser itself are always refused, and nothing runs while
the page holds a password or a login or card the bot filled in. Each command runs in a session of
its own, so nothing it turns on keeps running after it.

## Running code

A bot can run a short Python snippet on its computer and read what it printed, its exit code and
the value of its last line, as in a notebook. It runs with the same files, packages and command
variables as the bot's terminal, and asks you exactly when a terminal command would. The timeout defaults
to 30 seconds and the bot can request up to a minute. It stops the snippet's process group. Detached
child processes may keep running. The snippet cannot use the bot's other tools.

## Fix a computer

On web and desktop, open the bot's computer. If the screen cannot connect, try **Retry screen**.
If a repair is available, its button appears with the error.

On mobile, open the bot's profile and choose **Edit**, then **Advanced**. A repair action appears
when the computer is in an error state.

- **Recover computer** rebuilds the computer and restores the last saved workspace. Unsaved work may be lost.
- **Reset computer** restores the last saved workspace. Unsaved work is lost.

## Use your own computer

In the [desktop app](./desktop-app.md), bots can also run commands and use apps on the computer the
app is installed on. Turn on **Let bots use this computer** in **Settings → Computers** under
**Your devices**. This works with Rakazo Cloud, an HTTPS server you connect to, and a
loopback server.
Using apps on screen works on Mac and Windows; on a Mac, allow Rakazo under **Accessibility** and
**Screen Recording** in System Settings.

In every [approval mode](./approvals.md), a bot asks before it first uses each app in a space, and
on a connected server before its first command there too, unless a Block rule refuses it. **Allow
in this space** covers the rest of that space, in any chat. Bots use your apps only in chats you
start with your own bots, never from routines or other people's messages.

> [!WARNING]
> A bot with access to your computer can read your files and run programs as you. Only turn it on
> for a computer you would let your bots use unattended.
