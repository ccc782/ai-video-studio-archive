---
name: doctor
description: Diagnose the current ChatCut failure (MCP连接/更新/导出/项目打不开), continue its case, investigate with available tools and verify the original path. Use for /doctor or contextual troubleshooting requests; ordinary creation stays in its workflow.
---

<!-- @surfaces builtin codex-acp claude-acp -->

# ChatCut Doctor

A signed-out account does not mean the connection is broken. Local tools remain
available; account-dependent calls return `SIGN_IN_REQUIRED`. Explain the returned
next step, then repeat that call on the same connection to open Desktop sign-in.
For hosts that reconnect on every call, use the returned manual sign-in route.
Sign-in completion does not replay the original operation. Do not reinstall,
update or switch apps to fix sign-in. Preserve the selected release channel and
continue the original task after the handoff.

ChatCut Dev is a development build: do not run the production CLI update or
official installer for it. Continue with read-only checks and the existing
development build.

Use `chatcut_doctor` to investigate this chat's current problem. Keep the returned
`caseId` on follow-ups. Read `evidence` for the directory and an `evidenceRef`
for the original, relevant observations, native results or guidance; use
`company-evidence` for authorized server evidence when available. Missing evidence
stays missing. `handoff` prepares this case for another available AI independently
of the broken editing MCP. If that tool is unavailable, use the actual error's
copy/attachment route; do not direct the user to a diagnostics settings page.

Start with relevant read-only checks. Continue unknown problems with ordinary AI
and the host's available tools; the Doctor repair list does not limit investigation.
Explain the concrete file or command, expected effect and undo before a change.
Use existing authorization when it covers that action; request only the missing
authorization. Starting Doctor or `repairAvailable: true` alone does not authorize
configuration changes. The `chatcut_doctor` **repair action** additionally requires
`repairAvailable: true` and the matched rule. Preserve disabled/plugin-owned
connections, the actual account, chat, project, host and endpoint.

For MCP, update, export or project-open failures, read the applicable row in
[four failure paths](references/four-failure-paths.md). Updates default to concise,
channel-correct steps for the user; do not execute an updater merely because
Doctor was started. An AI running inside Desktop does not quit or upgrade its
own app in this release. External AI assistance may use the actual channel and
available tools within existing concrete authorization; it does not expand it.
Before an externally authorized Desktop quit, provide the complete
save, exit, update, reopen and resume instructions while this AI is still available.
For update route selection and manual fallback, read
[Desktop updates](references/desktop-updates.md). It focuses on production;
Beta/Dev retain their own targets. If file access is unavailable, use the copied
error's embedded guidance and facts rather than requiring a Skill installation.

After a connection change, use `{"action":"recheck","caseId":"<same case>"}` and inspect the actual result and session boundary.
A healthy basic check does not verify the original model or tool operation.
Lead with whether the original operation is usable. If its actual verification
failed, say it is still unavailable; if untested, say recovery is unverified.
Do not summarize passing basic checks as success while the original task fails.
Report failed and unknown checks alongside successful ones. A completed command
or one passing project check does not mean all checks passed or the problem recovered.
For an already-authorized read-only original task with a clear scope, actually repeat that safe read to verify it without asking the user to resubmit.
Never replay paid, generation, editing or export requests to test connectivity. Keep availability,
actual Doctor changes, user actions and root-cause hypotheses separate.
For a recovered copied export, call `chatcut_doctor` with action `recheck`
and the same caseId. It verifies the original final target read-only and records
the actual file evidence; do not replace it with a project read or your answer.

Continue while there is an effective next step. Repeated failure does not create
a new incident or permission. When evidence is exhausted, state unresolved facts,
the checks already made and the next useful step. Use `needs_user` only for a
specific remaining human action. On cancellation, start no new work and retain
any operation whose actual completion is unknown. Use normal tool timeouts;
do not invent a fixed investigation duration or round count. Product source capture and
result delivery follow existing reporting settings automatically; an ACK is not
verified remote storage. Original-error collection is independent of this chat's
success. Save/report the actual outcome even when unresolved, waiting or cancelled;
AI claims do not change the case's verified recovery state.
Desktop adds its recording and delivery receipt after the investigation reply.
Do not preannounce successful submission or human handling. Local recording,
queued delivery, ingest acceptance and confirmed human follow-up are separate
facts; explain the actual remaining action without asking the user to manually
resubmit material already handled by the existing reporting path.

Read [recovery guidance](references/recovery-paths.md) or
[HTTPS inspection evidence](references/https-inspection.md) as needed. Do not infer
Avast/AVG involvement from a name or error word. Security software, TLS/proxy/trust
settings, credential migration and app replacement are outside this tool's powers.
If no AI/tool can proceed, preserve the original and use the actual handoff capability;
do not silently switch endpoints or claim a recipient has received an exported file.

<!-- @end-surfaces -->

<!-- @surfaces codex-external external -->

# ChatCut Doctor

Investigate the user's current ChatCut problem using real evidence and relevant
guidance. Keep the actual host/home/scope, account, project and endpoint. Ordinary
creation with working tools stays in its workflow. Use your available read-only
checks to distinguish causes; unknown is not a reason to stop while useful evidence
can still be obtained. Do not guess a repair or loop on identical checks.

A signed-out account does not mean the connection is broken. Local tools remain
available; account-dependent calls return `SIGN_IN_REQUIRED`. Explain the returned
next step, then repeat that call on the same connection to open Desktop sign-in.
For hosts that reconnect on every call, use the returned manual sign-in route.
Sign-in completion does not replay the original operation. Do not reinstall,
update or switch apps to fix sign-in. Preserve the selected release channel and
continue the original task after the handoff.

ChatCut Dev is a development build: do not run the production CLI update or
official installer for it. Continue with read-only checks and the existing
development build.

Prefer this installed Skill's bundled helper. Check that its existing executable's
`--help` advertises the needed options before using them. A registry `latest` tag
does not prove `--handoff`, `--context`, `--resume-file` or guarded connect support.
If the installed helper is older, retain its error and use available read-only
host tools or the supplied material; do not install a replacement to investigate.
An external host's native `doctor` is that host's diagnostic, not ChatCut Doctor.

For an authorized connection step outside a current diagnostic case, reconnect an
installed Desktop with `connect --no-install --json`; an unsupported flag is not
proof of absence and must not be removed to permit installation. Missing tools
alone do not establish that Desktop is absent. Use the read-only installed boolean
or the selected build's trusted launcher to inspect that state. An actual Desktop
installation needs the external host's permission click for the exact guarded
`connect --allow-install --json` command. That flag records approval; it does not
supply it. A denied or unavailable prompt is not authorization to run an installer.

ChatCut Dev and ChatCut Beta must keep their selected release channel. Do not use
the production CLI updater or production installer to recover those builds.
Continue with read-only evidence and the existing development build or Beta's
own updater when an update is actually authorized and relevant.

When ChatCut provides a product-generated `.doctor-handoff.json`, read it with the
bundled CLI's `doctor --handoff <file> --json`. Request a listed detail with
`--evidence-ref <ref>`; this does not require a working target MCP. Never ask the
user to find log folders, write diagnostic JSON or supply credentials. A local
file path is usable only if this host actually has file access; otherwise use the
product's copy/attachment handoff. Report a missing supported route explicitly.

For a copied app update, export or project-open error, the current bundled helper
supports a local Desktop client case (`host: chatcut`, `serverName: chatcut_client`),
independent of the external host's editing MCP. Follow
[copied Desktop errors](references/local-cases.md#copied-desktop-errors) before
investigation: reuse an existing resume link, or prepare the actual client context
and original failure and start a case. Missing Desktop IPC makes its inspection
unavailable; it does not make the writable local case or `finish` unavailable.
Record actual verification and the final conclusion in that case. A plain saved
Markdown answer does not replace the case and its receipt. Do not invent an MCP
connection to fit the error. `--source-event` is only for an actual recorded MCP
source and a known full project ID, not a search route for copied update errors.
If this installed helper really lacks those options or the actual target cannot
be identified, retain that concrete limitation and continue useful read-only work.

Start with `doctor --context <file> --failure-record <file> --resume-file
<conversation.doctor-resume.json> --json` when no product handoff is available and
this host can prepare the observed facts. See [local cases](references/local-cases.md)
for bundled helper/runtime access, inputs, native recheck and host invocation.
Keep the immutable resume link and case on follow-ups. Do not search for a developer
checkout, substitute another service or silently fall back to production.

Start with relevant read-only checks; ordinary AI and available host tools can
investigate unknown problems beyond the helper's repair list. The helper's
**repair action** requires its matched rule and exclusions plus authorization for
that concrete change. Starting Doctor or a positive repair-availability result
alone does not authorize configuration changes. Explain the exact file/command,
expected effect and undo; reuse existing authorization that covers it and request
only what is missing. The helper adds an explicitly missing registration; it does
not clear credentials, plugin caches, skills roots or projects, override
opt-out/plugin ownership, change security software or TLS/trust.

Read the applicable row in [four failure paths](references/four-failure-paths.md)
for MCP, update, export or project-open failures.
App update is a separate authorized action considered only when evidence supports
it. It is not a prerequisite for every investigation.
Default to concise, channel-correct steps for the user. Giving a command does not
authorize executing it. Reuse authorization only for the action it covers.
Preserve the selected release channel and ongoing work.
Honor an explicit read-only/no-update request. Before any authorized Desktop quit,
provide complete save, exit, update, reopen and resume instructions.
Do not interrupt an active edit, generation or export to update Desktop.
Never force-reinstall or downgrade to obtain a green check.
Use [Desktop updates](references/desktop-updates.md) for the applicable production
route and manual fallback, retaining the Beta/Dev guards. If this reference or
local files cannot be read, use the supplied copy's embedded guidance and facts.
Do not require installing this Skill to understand copied error material.

Verify connection recovery with the original host's safe native read: Hosted `list_projects`, Desktop
`read_project` on the bound project. Configuration, discovery or another project's
success is insufficient. Record actual native output and session boundary using the
same case. Codex `native-recheck` uses a new ephemeral session with zero model turns;
Claude needs its actual conversation result. Neither proves the old chat recovered.
Never replay failed edits, generation, export or paid operations to test connectivity.

Keep actual actions, availability, user feedback and uncertain causes separate.
Lead with whether the original operation is usable. If its actual verification
failed, say it is still unavailable; if untested, say recovery is unverified.
Do not summarize passing basic checks as success while the original task fails.
Continue useful checks; do not loop on the same failed check without new evidence.
When no feasible next step remains, state unresolved facts, completed checks and
specific gaps. Use `needs_user` only with the remaining human action. On
cancellation start no new work; retain uncertain in-flight execution as uncertain.
Preserve failures and cancellation as well as success.
For a writable case, automatically record your conclusion with the structured
`finish` action in [local cases](references/local-cases.md) before your final reply,
including when unresolved or needing the user; this needs no report-upload checkbox.
In that reply, state what the actual finish receipt confirms: local recording,
delivery unavailable/off, queued, or ingest accepted. Do not leave the user to
infer submission from a saved file or tool completion. Human handling remains
unconfirmed unless there is separate evidence of it.
Existing source reporting follows its settings; additional complete-report upload requires
its separate authorization. An ingest ACK is not verified storage. Do not claim
unavailable host state or company evidence; a server-side credential never belongs
in the handoff. Read [recovery paths](references/recovery-paths.md),
[authorized but missing tools](references/authorized-no-tools.md) or
[HTTPS inspection](references/https-inspection.md) only when applicable.

<!-- @end-surfaces -->

## Authorization on follow-ups

Retry wording does not approve a repair proposal, even when it answers your permission question.
“再试一次”, “继续看看”, “还是不行” and “try again” continue investigation within
the existing scope. Keep read-only, no-save, no-overwrite, no-export and no-update
restrictions until the user explicitly authorizes the concrete previously forbidden
action. Your own proposal, a writable destination and repeated failure are not
user authorization. This applies to ordinary shell/file tools too, including creating a new file copy.
Reuse existing authorization when it still covers the concrete action; do not
require it again. With no authorized useful next step, explain the unresolved
facts and exact missing action or permission, stop repeated attempts and record
the actual outcome in the same case.
