# Production choices and spend authority

The active generation skill's Project, payment and completion contract takes precedence: require its current supported quote and explicit approval of the exact paid scope. Reuse only unchanged approval; a broader production budget does not authorize unquoted calls, changed scope/cost, or submission while pricing is unavailable. A native confirmation flow is sufficient only when no job/charge starts before its quote and confirmation.

Department handoffs apply when those specialist skills are installed. Otherwise use the current brief and available native owners directly; an absent department does not require a parallel file registry or block an ordinary tool request.

Present real candidates and meaningful tradeoffs when a user decision is needed. The user and main agent collaborate; a department name does not impose a separate approval ritual.

## Ask or decide from existing authority

Read the brief, current conversation and supplied choices. Do not ask again for an explicit decision or for a reversible craft choice the user delegated. Make useful selects and corrections within that scope, preserve reviewable results, and state the reason when it matters. Ask about consequential unresolved intent, identity, exact claims, or a change outside agreed scope/model/cost. Do not infer authority from silence.

Use the smallest coherent decision: one subject for focused comparison, an ensemble when relationships matter, a sequence or per-shot selection fields when reviewing a cut. Bundle related inputs when that reduces effort without hiding a tradeoff. Keep taste, spend and technical validation distinct even when one clear card can carry them together. When an answer is required, wait for its actual submission before the dependent action; continue independent work.

Use the active host's supported controls and the conversation language. Explain the viewer outcome and a recommendation, not how the user should write a model prompt.

If a submission fails or the user reports that Submit did not advance, visibly
report the failure or unconfirmed submission and keep the decision unresolved.
Keep an ordinary text-answer path: the user can name the displayed candidate in chat.
Resolve that answer to the same real candidate IDs and validate the pick count
before applying it; clarify only an ambiguous answer. A failed submission is
not a lock or a paid go.

## The candidates are the cards

Encode **every production choice list** as a JSON array of strings, even when
labels currently have no commas. In embedded ChatCut, `options='["A","B"]'`
is supported by `<choices/>`, `<form-single/>`, `<form-multi/>` and
`<form-select/>` (the dropdown). For single/multi/select, a string can be
`"value|Label, including commas"`; `<choices/>` uses each string literally,
without value/label splitting. For example:

```html
<form-single
  id="look"
  label="Which Look?"
  options='["cold|A. Cold daylight, neon accent (recommended)","warm|B. Neon-warm interior"]'
/>
```

`<form-visual>` has no `options` attribute: keep one nested `<visual-option>`
per candidate, with its own attributes. External adapters use their native
array/schema fields, never a comma-delimited string. Inspect the **rendered card**
before relying on its answer: intended option count, full unsplit labels,
recommendation/reason, media mapping and Other/text must all survive rendering.
If malformed, re-present the same decision correctly before locking or spending.

- Use actual generated/imported images, clips or audio previews, with real
  returned identifiers. The selectable media itself is the choice; do not
  show it in one widget and ask for the same pick as text in the next.
- Give each candidate a stable visible name mapped to its actual returned ID.
  Use that same name in the shelf, displayed card, recommendation and answer
  handling; preserve the mapping if cards reorder. Use supported value/label
  fields for text controls and the real asset ID for media controls.
- In embedded ChatCut, image/video project candidates use `asset-id` on
  `visual-option` inside `form-visual`. Enable `multiple="true"` when the
  decision needs several picks. Do not invent card IDs, URLs or unsupported
  attributes. Other media types follow this Skill's host-specific recipes.
- Make a recommendation with a **one-line visible reason** grounded in the
  actual candidates, naming the option rather than its position: “Cold daylight
  keeps both faces readable in the brighter room.” A first-position option or
  preselection is not a submitted choice.
- Keep a **free-text override** for different requirements. Use the host's
  existing Other/text route; a normal chat reply can also give the note. Do
  not add duplicate Other cards where the host already supplies one. Preserve
  specialist catalog pickers' existing More/clone actions; free-text notes
  can arrive in chat without changing those picker contracts.
- For before/after approval, show the actual pair beside one approve/change
  control in the same widget. Read-only previews alone cannot receive approval.

**Audio candidates:** `asset-id` cards support images/videos, not audio. For
voice auditions, use voice's supported audition recipe. For music or other
audio without a supported card player, let the user play the real candidates
in the library or on a scratch timeline, then ask with one text pill per track
plus Other. Keep each visible track name mapped to its actual asset ID and
give a recommendation with a reason. Do not invent audio `asset-id` cards or
purchase new previews merely to make the choice render.

External clients must use their supported form adapter, not raw embedded tags.
For private project-media decisions, open the project's Desktop window
(`target_project` with `openWindow: true`) so the director can inspect the real
candidates. If the external form cannot play private media, use a supported
Desktop decision surface rather than inaccessible URLs or fabricated previews.
Read the active tools before claiming that surface is available.

## Enforce pick counts

State the required count in the question (“Pick **two** faces to test”). Use
the live schema's selection bounds if supported. `multiple="true"` alone
does **not** enforce exactly two. Validate the returned candidate IDs and count
before renaming winners, locking, testing or spending. If the answer is short
or excessive, explain why the count matters and re-present that one choice;
never silently drop picks or add the recommendation. Do not invent `min`/`max`
attributes for a host that lacks them. If the user explicitly changes the
decision (“just test this one”), update the plan/count and quote accordingly.

Honor explicitly requested counts; otherwise let the task, existing evidence and remaining authority determine a sufficient batch. Do not manufacture options to fill a grid. A completed pick is not undone by a failed entry write; repair the missing step before dependent use.

## Take-review choices

Offer **per-shot selects and comparisons across takes** for harvesting, using
actual slices of the **same shot slot** from different takes, even when the whole
clips fail. Show reasons and keep each slot's source/time mapping clear. Review one slot or a coherent sequence as the task needs; delegated selects need no additional reply. Follow video-gen's
`references/take-review.md` for verdicts, excerpts and targeted fixes before
offering the choice.

## Motion-test offer card

When the motion-test choice remains with the user, offer it before spending
as one yes/skip decision. Show what it resolves,
for example: “Compare two faces in two kitchens to see which stays clear in
motion.” State the actual workflow-selected cell count and duration,
what can be judged at the proposed tier, and a reason to test or skip. Read
video-gen's `references/screen-test.md` for the offer timing and method.
When its live quote is already available, combine the offer and priced
go in one card, with Go / Skip and a free-text change route. Otherwise the
offer resolves interest only; obtain the quote before the paid go.

## Paid-batch go card

For independent department work, read-only estimates may use explicit provisional arguments. Workflows may require artifact readiness before a dependent footage quote; follow that workflow’s gate. Label assumptions, missing inputs and unrun checks. Optional lint and a saved PASS receipt do not determine readiness or spend authority. At submission, validate current parameters, bindings and actual required constraints through their owning tools.

This is the spend policy for department-based production batches. Video-gen
and image-gen own image/video quotes; use `estimate_generation` when available.
For music/voice, use their supported live quote path. The card must make the
proposed batch and its live approximate estimate reviewable:

| Include                 | Example structure (not a price quote)                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Purpose and scope       | “Kitchen opening, validated prompt”                                                                                 |
| Counts and lengths      | “4 takes total; 1 passing final-tier take exists; generate the remaining 3 × 15 seconds = 45 new generated seconds” |
| Concrete model and tier | Live model name, resolution, aspect; image dimensions/quality where relevant                                        |
| Input charges and total | Measured guide inputs, batch estimate and its units from the live quote                                             |
| Consequence             | What the batch will show and what remains unresolved                                                                |
| Decision                | Go / Not now, with a free-text change route                                                                         |

## Reuse explicit authorization within its limits

An explicit approval may cover one priced batch or a multi-call plan whose exact scope and quote were shown. Preserve its stated model/format/quality limits, review preference and budget. A broader production allowance alone is not approval for later unquoted prompts or changed cost. A budget estimate, reserve, script pick or informational announcement alone is not authority to spend.

Before each paid action, obtain a live quote for the actual arguments, including counts and input charges. Account for completed charges, pending/approved commitments and the proposed work against the remaining allowance; do not count a completed job twice or treat pending work as free. Refresh the quote when priced inputs change. Separate the live approximate next-batch estimate from optional contingency; report completed charges as actuals, not estimates. Do not multiply an explicit take count again.

If the actual action retains the exact quoted and approved scope and cost, proceed within it. Ask when the scope, material cost, selected model, deliverable or retained user choice changes beyond that grant. A host-required approval remains required. A qualifying priced host card can be the go; do not add another widget for the same decision. For a multi-call go, make the aggregate quote and scope reviewable before charging.

**Live quotes are required.** If neither preflight pricing nor a qualifying priced host card is available, leave the dependent paid work unsubmitted, explain the exact gap and continue independent authorized work. Never invent prices or submit to discover a charge. Silence never supplies a go. Model/test choices can share a priced card when explicit.

**Report spend against the cap:** live quotes cover media only. Give the media
total and say **agent usage is billed separately**; do not call media spend
the all-in total. Check Desktop's live tool list for a balance read. If present,
name and use that tool before and after paid work, then report both balances
and the account-level difference. Call it production all-in spend only if the tool
isolates this production’s charges; concurrent activity makes that attribution unavailable. Without a balance
read, say the all-in figure is unavailable; an estimate is not an actual charge.

**A Deny is an answer.** Stop that batch and ask what to change through one
decision: fewer takes, a different supported plan, or not now. Do not call it
a tool failure, immediately resubmit, or switch models to get around it.

## Before showing / notes this department takes

Check candidate media opens, labels resolve to the correct assets, pick counts
are explicit, rendered choices match the JSON array without split labels,
the recommendation has a reason, Other/text is usable, and the
quote matches the batch. “I can't tell which one,” “I picked two but it used
one,” or “I said no” are interaction failures: repair the cards/count handling
or stop the denied action before returning to the creative department.

## Evidence and adaptation

**Source facts:** headphones 3rDs6FhFoUQ
(https://www.youtube.com/watch?v=3rDs6FhFoUQ), **03:46** keeps two hero
candidates and **05:54–07:00** compares a 2×2 motion grid. These counts
belong to that test, not every production.

**Our extensions:** real media choices, before/after approval, a recommended
option/reason, free-text override, a single live-quoted go and Deny handling
adapt that selection method to ChatCut. Counts are enforced using supported
controls plus answer validation, not fictional schema. Reviewed 2026-10-27.
