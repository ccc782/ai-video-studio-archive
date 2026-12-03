# Desktop update recovery

Use the observed failure, installed app and actual release channel. This guide
primarily covers production Desktop. Beta and Dev need only the target guards
below. An update is a separate action, not a prerequisite for every Doctor run.
Use concrete authorization already given for the step and ask only for what is
missing. Desktop's own AI does not quit or upgrade itself.

## Start from the available material

The copied error is usable without an installed Doctor Skill/helper. It must not
send the user through Skill installation before investigating. A local path is
only a locator, not evidence that this AI can read it. Use copied facts and
available authorized read tools; if a needed read is denied, use the host's normal
permission flow when it exists and can help. Honor refusal and do not repeat
identical denied reads. With no working access route, explain which evidence is
missing and give one concrete user action. Do not ask users to find log folders,
write diagnostic JSON or copy credentials. An absent recording helper leaves
the case/receipt unavailable; say so rather than claiming a case was saved.

Establish the OS/architecture, running version, channel, installation location and
Windows installation scope when needed. Retain the original error, failing
stage and completed actions. If these facts are missing, obtain only what changes
the next step. Do not infer OS/architecture solely from the browser user-agent.
Never use a higher version number or missing tools alone to justify switching
the channel or reinstalling.

## Production routes

| Current situation                                                  | Applicable route                                                                                                                                           | If this cannot proceed                                                                             |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| App and in-app updater work                                        | Let the updater download. Use explicit Restart and update, or a later normal app exit when installation is ready.                                          | Retain the actual failure and choose the applicable official installer route.                      |
| macOS automatic updater is broken or the old version cannot update | Use the [official installation guide](https://chatcut.io/desktop). With existing concrete authorization, an external AI may use the official script below. | Give the matching full DMG or official installer and manual installation steps.                    |
| Windows current-user installation                                  | Preserve its existing location. An authorized external AI can use the official script below or a supported existing CLI.                                   | Give the matching official EXE and interactive install steps.                                      |
| Windows all-users installation, or multiple installations          | Use the updater in the actual target app or the official interactive EXE.                                                                                  | Explain the exact remaining installer/OS action; do not create a second current-user installation. |
| Installed files are incomplete or damaged                          | Use the app's supported installation repair, if available; otherwise the matching signed full installer.                                                   | State that same-version repair and version upgrade are different outcomes.                         |

Official production scripts, given as steps unless execution is authorized:

- macOS 13+, Apple Silicon/Intel: `curl -fsSL https://chatcut.io/install.sh | sh`
- Windows 10+, x64 PowerShell: `irm https://chatcut.io/install.ps1 | iex`

These scripts use native system tools and do not require Node/npm. The CLI is an
alternative only when actually available and suitable; inspect its installed
help before advertising options. A local checkout's features do not establish
what npm `latest` supports. Installation and connection setup are different
results; successful installation does not prove this chat has loaded its tools.

For a manual guide, use `https://app.chatcut.io/desktop-update` with the actual
`channel=production`, `platform=darwin|win32`, `arch=arm64|x64` and
`package=dmg|exe`. Do not send the production download-CDN guide, which is not
the current working guide route. Official matching download endpoints are:
`https://api.chatcut.io/desktop/download/macos` (arm64), `/macos-x64` (Intel),
and `/windows` (Windows x64).

A small online installer still needs to download the app. If its download is
blocked and a signed full package is available, that package is a useful
alternative; do not keep retrying a known ineffective route. On Mac, preserve
the existing app until replacement can complete. Finish the installer, or copy
the app from the full DMG into Applications and confirm replacement, then open
the installed app. Opening the mounted DMG is not installation. On Windows,
preserve the folder and current-user/all-users scope when running the EXE.
Never bypass a signature/trust failure, force quit, downgrade or delete user data
to obtain a successful check.

## Beta and Dev guards

Beta uses its own updater and matching Beta installer. Its download endpoints
use `https://api.chatcut.dev/desktop/download/` with the same platform suffixes;
its public guide is `https://d2s20733ohe7p8.cloudfront.net/desktop-update` with
`channel=beta` and the actual platform/architecture/package. Do not use the
production scripts or production CLI update for Beta. Preserve a selected
canary/custom feed; it is not permission to switch channels.

Dev/local is a development build, not a release-update target. Keep its existing
checkout/build and follow that development workflow, or hand the concrete failure
to its developer. Do not run a production/Beta installer or CLI update. Unknown
or custom targets need their actual channel/route established before a download
can be selected; lack of that information is not a reason to choose production.

## Exit, fallback and confirmation

Before an authorized external update, give the complete continuation while this
AI can still answer: save work, wait for active work to finish, quit normally,
install through the applicable route, reopen, and resume the same project/chat
and Doctor case. Do not promise the current AI chat survives Desktop exiting.

If useful automatic routes or required permissions are exhausted, state the
observed reason or uncertainty, what was tried, the actual remaining user action
and the matching link. Give the steps in the user's language. For example:
"The download failed with [actual error]. The update has not completed. Save and
quit ChatCut, use [matching official installer], complete [OS-specific install
steps], then reopen the original project. Continue this case with the running
version and whether the project opens." Replace placeholders with observed facts;
do not invent a cause. If the app cannot reach its source, do not infer that no
newer version exists or that installation succeeded.

Record discovery, download, installation, the actual running version after
reopening, and reopening the original project/chat as separate results. A
successful metadata check, installer exit, offered link or same-version repair
does not prove the updated app is running or the original task recovered.
Keep failures, verification gaps, result and actual receipt in the same writable
case; use `finish` when available even if unresolved or waiting for the user.
