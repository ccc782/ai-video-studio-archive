```text
# ✅ Good — Content + Brand + Direction (unspecified execution details are Gemini's)

"Content: Title 'Smart Analytics', subtitle 'Real-time insights'.
Brand: #6C5CE7 primary, #A8E6CF accent (from website).
Direction: dashboard editorial.
Background: opaque."

# ✅ Good — adds Other context when it actually affects Gemini's design

"Content: Speaker name 'John Doe', role 'Senior Engineer'.
Direction: broadcast lower-third, restrained.
Other context: sits over a fast-paced product demo — keep the overlay simple, not competing with the footage.
Background: transparent; no generic backing card or enclosing panel."

# ✅ Good — Size & shape directs Gemini to fit a safe rectangle from talking-head analysis

"Content: Speaker name 'John Doe', role 'Senior Engineer'.
Size & shape: narrow lower-third-style name tag, fitting a safe rectangle roughly bottom-band proportions without assuming final canvas placement.
Direction: broadcast lower-third, restrained.
Other context: dark interior scene — keep the design bright/light enough to read clearly.
Background: transparent; no generic backing card or enclosing panel."

# ✅ Good — internal Timing with concrete timestamps from real speech
# submit_motion_graphic durationInSeconds: 7.5, name: "Three feature list"

"Content: Three product features: 'Stability', 'UI Redesign', 'AI Motion Graphics'.
Timing:
  - 'Stability' at 0s (speaker starts the list)
  - 'UI Redesign' at 2.3s (when speaker says it)
  - 'AI Motion Graphics' at 4.8s (when speaker says it)
  - All three remain visible together by 6.5s, hold for the last second.
Direction: Warm Creator Studio.
Background: transparent; no generic backing card or enclosing panel."

# ✅ Good — user named the style; pass verbatim, no Direction guessing

User said: "做一个 editorial 杂志风的，大字排版，强烈对比"
Prompt:
"Content: Title 'Quarterly Report'.
User's words: editorial 杂志风, 大字排版, 强烈对比.
Background: opaque."

User said: "做个 80s 复古印刷风的，颗粒质感"
Prompt:
"Content: Title 'Vol. 7'.
User's words: 80s 复古印刷, 颗粒质感.
Background: opaque."

# ❌ Bad — agent invented micro-execution

"Product launch opening title. Show 'Checkout' as main product name in large bold display type, 'New Version' as secondary line below. Dark background with subtle gradient, sharp white typography, thin horizontal accent line between the two text lines. Text animates in with precise upward reveal — product name first, then subtitle slides in 0.3s later. Direction: premium product launch."

  Why bad: layout ("below", "between two lines"), animation ("upward reveal", "0.3s later", "slides in"), specific type ("large bold display", "sharp white", "thin accent line"), specific colors ("dark with subtle gradient") — all Gemini's job unless the user, brand, inspected reference, template, or a real technical constraint supplies them. The real brief here is Content (Checkout / New Version) + Direction (premium product launch) + Background.

# ❌ Bad — generic empty filler in Direction

"Title 'Smart Analytics'. Direction: modern professional, clean minimal."

# ❌ Bad — stacked aesthetics with ×

"Quote card. Direction: editorial pull-quote × printed-ink feel × historical proclamation."

# ❌ Bad — content needs rhythm but Timing missing

"Three product features appear one by one in sync with speech:
  - 'Stability'
  - 'UI Redesign'
  - 'AI Motion Graphics'
Direction: dashboard editorial."

  Why bad: the content clearly needs internal rhythm ("one by one in sync with speech"), but the Timing field is missing per-element appearance times. Gemini knows there are 3 items but not the cadence — it'll invent an evenly-spaced rhythm that won't match real speech.

# ❌ Bad — Timing too vague to act on

"Three features fade in sequentially during the speech, evenly paced."

  Why bad: "sequentially" / "evenly paced" describe rhythm but aren't actionable. Gemini will divide the duration evenly, but real speech isn't evenly paced. Give concrete timestamps in Timing (look them up via `find_transcript`).
```
