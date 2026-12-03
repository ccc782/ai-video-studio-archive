# 商业场景



---

## ugc-ad-guide

---
name: ugc-ad-guide
description: |
  Make UGC-style video ads for physical products (带货/电商广告/产品广告) from a product URL or photos in a ChatCut project. Use even when ChatCut is unnamed. Software, app and website promos use app-promo-guide.
user-invocable: true
---

# UGC Ad Guide

End-to-end guide for producing UGC-style product ad videos: scriptwriting + AI video generation.

Before intake: a cinematic or ultra-realistic multi-scene ad with cast and locations, or a named production method such as Higgsfield, uses `short-film-guide`; check account Workflow Skills first with workflow search (`manage_skill` list, source all) when available. Use this guide for requested phone-shot UGC; preserve the production brief's format until that route is chosen.

## What this skill covers

15-second 9:16 vertical UGC-style product ad videos, generated end-to-end with Seedance 2.0 using the product images as references. The skill's value-add is the scriptwriting expertise (writing rules + 11 product-category references + creative toolbox).

Multiple narrative variants are supported (standard 5-part / ASMR unboxing / before-after / 4-part). The agent picks based on product category and selling points. See Phase 2.

## Required inputs

Three entry points based on what the user provides:

| Entry                  | User provides                                                       | Flow                                                |
| ---------------------- | ------------------------------------------------------------------- | --------------------------------------------------- |
| **A. URL**             | Product page link (Amazon / Shopify / etc)                          | Phase 1 extract → Phase 2 script → Phase 3 generate |
| **B. Images + Info**   | Product images (3-4 multi-angle) + name / category / selling points | Phase 2 script → Phase 3 generate                   |
| **C. Images + Prompt** | Product images + a written prompt (power-user shortcut)             | Phase 3 generate directly                           |

**A saved product comes first.** If the user names or attaches a product saved in My Assets (listed in `<assets>`), read it with `manage_product action="get"`: its photos, description and any saved voice or video reference clips are the entry B inputs, so skip URL extraction and the URL-or-upload question.

For all entries: 3-4 multi-angle product images are the minimum visual input. Without them, generation can't proceed. See Phase 1 "Image Rules" for selection criteria.

**When the user starts without specifying an entry, ask via `<choices/>` first.** "URL or upload?" is a single branching decision, the canonical choices case. Don't pile both URL field + file upload + description into one widget upfront. Let the user pick a path, then collect what that path needs:

```text
You can give me the product link, or upload images directly. Which works for you?
<choices options='["Send product URL","Upload product images"]'/>
```

After the user picks, run the Phase 1 extraction (URL path) or move to a focused upload widget (Images path). Entry C (images + prompt) is a power-user shortcut: agent recognizes it from the user's first message rather than offering it as a chip.

## What shapes the ad

This skill applies UGC writing expertise via category references + writing rules. **Most creative decisions are made by the agent**; user mainly confirms the final script. Three categories of decisions:

| Agent decides (using references)               | User aligns upfront (with defaults)                                                   | User confirms (gate)                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Narrative variant, by Category Quick-Reference | Target length (default 15s, max 15s)                                                  | Final script (User Script version) before Phase 3 generation |
| Subject type (face / hands / pet)              | Target platform & aspect (default 9:16 vertical for TikTok/Reels/Shorts)              |                                                              |
| Hook type, by product positioning              | Selling-point priority (which to highlight if multiple; agent picks if not specified) |                                                              |
| Sound mode, by Category BGM matrix             | Override preferences if any ("use male VO" / "no BGM" / "Spanish VO")                 |                                                              |
| Wow Moment, from main selling point            |                                                                                       |                                                              |

Most user-aligned dims have sensible defaults. Only ask when key info is missing or conflicts with defaults; don't run a checklist of all 4 every time.

## Flow

4 phases. Phase 1 only applies to URL entry. **You must confirm with the user at each key checkpoint before continuing** (unless the user has explicitly asked to run end-to-end without stopping). Checkpoints:

- **Product info and assets** (end of Phase 1): extracted info accurate? selected images right?
- **Creative direction** (within Phase 2, before detailed script writing): narrative / persona / sound mode aligned?
- **Full script** (end of Phase 2, before generation): ready to generate?
- **Generation result** (end of Phase 3): output OK or iterate?

**Don't bundle multiple checkpoints into one response.** Show one checkpoint, wait for user response, then the next; don't show extracted info + creative direction + script all at once asking for one combined approval.

Upstream errors compound: wrong extracted info → wrong script → wasted generation credits.

> **Phase 2 (scriptwriting) is the core**: script quality directly determines video quality.

---

## Phase 1: Extract Product Info (entry A only: URL)

> User already provided images + info → skip to Phase 2.
> User already provided images + prompt → skip to Phase 3.

### Extraction Mindset

**Extract with "what video am I going to shoot" in mind**; don't just mechanically scrape data:

- What user group and use case is this product for? What are the main selling points?
- Which product images work best as generation references?
- Which selling point makes the best **Wow Moment**?
- Any ready-made hooks from user reviews? ("Game changer", "Total lifesaver")
- Any discount/promo for the CTA?

### What to Extract

| Priority         | Content                                                                       | Notes                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **P0 Must**      | Product images (3 to 4 selected), product name, category, core selling points | Can't write a script without these                                                                    |
| **P1 Important** | Price/discount, dimensions/weight/specs, target audience                      | Makes the script more precise: exact dimensions in the prompt work far better than vague descriptions |
| **P2 Bonus**     | Rating/review count, user photos, ranking, promo/coupon                       | Use for Proof and CTA if available                                                                    |

> Even with incomplete info you can write a script: fill gaps with category common sense.

### Image Rules

**Principle**: URL to Ad generates with **Seedance 2.0 using multi-image references**. Product images are required; if none available, ask the user to provide them.

**Why multiple angles**: these product images are sent together to Seedance 2.0 as reference images. Front-only → the model only knows the front → it will hallucinate the sides/back. Multi-angle images give the model a complete mental model of the product's appearance, so it stays accurate when the product rotates, tilts, or is picked up in the video.

**Selection target**: 3 to 4 product images from different angles, covering the product's main visible surfaces.

| Priority | Type                         | Purpose                                           | Count         |
| -------- | ---------------------------- | ------------------------------------------------- | ------------- |
| **1**    | 45° angled side view         | Shows front + side simultaneously (most info)     | 1 (preferred) |
| **2**    | Front / back / other side    | Covers angles the main image missed               | 1 to 2        |
| **3**    | Dimension diagram / close-up | Helps model understand scale and material         | 0 to 1        |
| **4**    | Lifestyle/scene image        | Low reference value: only use if < 3 images above | 0 to 1        |

**Don't select**: text-only infographics, multi-product group shots (confuses subject identification), heavily retouched marketing images (differs from actual product).

**Safety check**: verify images during extraction. Catch issues early to avoid wasted work downstream:

- **IP/Copyright**: video models reject any recognizable IP content. If the product involves any of these, tell the user it can't be generated: Disney/Pixar, Marvel, DC, Nintendo (Mario/Pikachu), anime characters (Dragon Ball/Naruto/One Piece etc.), real celebrity/public figure likenesses, well-known game IPs. If one character is blocked, all characters from the same franchise are also blocked. Note: ordinary (non-celebrity) human faces in product images are fine; only recognizable IP / public-figure faces are blocked.
- **Prohibited content**: nudity, graphic violence, negative portrayal of major brands (also rejected).
- **Brand logos**: avoid images where a brand logo is too prominent (triggers moderation rejection).

**Dimensions → prompt**: extracted dimensions must go into the prompt. Specific values produce far better results than vague descriptions ("40oz stainless steel tumbler, 10.5 inches tall" > "a large tumbler").

**Asset registration**: video generation only accepts project assets as references, never public URLs or local paths. Download the selected images to readable local paths, then register them with `push_asset`. Keep the returned asset ids for Phase 3.

### Extraction Flow

**Tool**: `web_browser` (ChatCut backend proxy)

**Amazon**: extract the ASIN from the URL (`/dp/XXXXXXXXXX`), construct `https://www.amazon.com/dp/<ASIN>` (prefer .com).
**Other sites**: use the original URL directly.

#### Single call to extract everything

**Amazon** (structured data + hiRes images, single API call):

```ts
web_browser({
  url: "https://www.amazon.com/dp/<ASIN>",
  query:
    "Extract: product title, brand, price, original price, discount percentage, rating, review count, all selling points (bullet list), product dimensions, weight, material, capacity, key specs, top 3 customer review excerpts, any active coupon",
  execJs:
    'JSON.stringify([...new Set((document.body.innerHTML.match(/"hiRes"\\s*:\\s*"(https:\\/\\/m\\.media-amazon\\.com\\/images\\/I\\/[^"]+)"/g)||[]).map(m=>m.replace(/"hiRes"\\s*:\\s*"/,\'\').replace(/"$/,\'\')))])',
  waitFor: 3000,
  country: "US",
});
```

Returns: `data.json` (product info) + `data.actions.javascriptReturns[0].value` (hiRes image URL array).

**Generic e-commerce (Shopify / independent stores)**:

```ts
web_browser({
  url: "<url>",
  query:
    "Extract: product name, brand, price, currency, description, key features (bullet list), material, dimensions, weight, colors available, rating, review count, all product image URLs",
});
```

#### Verify + Fallback

Product name empty or images empty → extraction failed. Try each fallback once, in order:

1. **Firecrawl retry** (add `waitFor: 5000, timeout: 60000`, or switch to `country: "US"`)
2. **Firecrawl with actions** (use `actions` to scroll/wait for lazy content, or `execJs` to extract from JS)
3. **WebFetch / WebSearch / ask user to provide**

#### Download Images

Select images from extraction results, view them in parallel to verify (faces / IP / angles), then register to the asset library in batch (do not register one by one). **Registration is a hard prerequisite for the confirm step below: the user can only see what's in the asset library; a textual description like "img1: clean front shot" is not a substitute for the image itself.**

```bash
mkdir -p ai-working/images && cd ai-working/images && \
curl -sLO "<img1_url>" && \
curl -sLO "<img2_url>" && \
curl -sLO "<img3_url>"
```

✋ **Confirm product info and assets with the user** before moving to script writing (assets must already be registered to the library so the user can see thumbnails; don't ask to confirm by filename or description):

- Product info (name / category / target audience / selling points): accurate? anything to correct or add?
- Selected images (3-4 multi-angle): right ones to use? any face/IP/logo issues to swap?

---

## Phase 2: Write the Script (= Prompt)

> **This is the core of the entire workflow.** Script quality directly determines video quality.

### Pre-script alignment

Before composing the detailed script, summarize the creative direction and wait for user buy-in:

- **Narrative variant** (e.g., "Before/After audio comparison")
- **Subject & persona** (e.g., "Female 20-30s, hands+product close-up")
- **Sound mode** (e.g., "No BGM, audio quality is the demo")
- **Wow Moment** focus
- **User-aligned dims**: target platform / length / selling-point priority

✋ **Confirm creative direction with the user**; wait for buy-in before composing the detailed script. If user wants different direction, adjust before writing.

### Load References

Before writing, load the reference file for the product's category. References contain complete prompt examples + pattern breakdowns + BGM/SFX guidance.

**Category → reference file mapping**:

| Category                          | Reference file                | Example products                                                        |
| --------------------------------- | ----------------------------- | ----------------------------------------------------------------------- |
| Electronics / audio / peripherals | `references/electronics.md`   | Speakers, mice, headphones, cables, mics, routers                       |
| Kitchen                           | `references/kitchen.md`       | Ice makers, cutting boards                                              |
| Home / appliances                 | `references/home.md`          | Egg holders, projectors, TVs, lamps, mini-fridges, tumblers, rugs, mops |
| Beauty / personal care            | `references/beauty.md`        | Mascara, face masks, soap, hand warmers                                 |
| Fashion / wearables               | `references/fashion.md`       | Shirts, compression socks                                               |
| Automotive                        | `references/automotive.md`    | Steering wheel covers, motor oil                                        |
| Outdoor / sports                  | `references/outdoor.md`       | Solar panels, ski goggles, luggage, exercise bikes                      |
| Crafts / tools                    | `references/crafts-tools.md`  | Paint pens, crochet kits, craft knives, chainsaws                       |
| Food / beverage                   | `references/food-beverage.md` | Instant noodles, energy drinks                                          |
| Pets / toys                       | `references/pets-kids.md`     | Bird food, dog bones, building blocks                                   |
| Cleaning / household              | `references/cleaning.md`      | Cleaning sprays, insecticides, gloves                                   |

**Loading flow**:

1. Identify the product category → read the corresponding reference file
2. If category is ambiguous, load 2 to 3 related files (e.g. "portable mini-fridge" → `home.md` + `electronics.md`)
3. **After reading, you must pick a narrative framework from a same-category example as your starting point**, then adapt for the current product. Don't skip the references and write from scratch; the reference patterns are battle-tested and produce better results than improvising
4. Each reference example's Breakdown section explains key decisions (hook type, Wow Moment, sound strategy); apply these directly to the current product

### Build the Script Around Selling Points

**The script must be based on the real selling points extracted in Phase 1; never invent features.** Weave specific features, data, and user pain points from the selling-point list into the visuals and voiceover. A 15s video can only cover 1 to 2 selling points deeply: pick the one with the most visual impact for the Wow Moment, mention the rest quickly via VO.

### Style Goal: Native Short-Form Ad

**The goal is to generate something that looks like a real person filmed it on their phone for TikTok / Shorts / Reels, not a polished brand film.**

- **Camera angle**: phone POV, handheld, phone propped on desk/table
- **Setting**: real living spaces (kitchen counter, desk, living room, car interior), not a studio
- **Lighting**: natural light or everyday sources (window light, ring light, room light)
- **Style prefix**: start the prompt with `Authentic phone-shot UGC style.` + scene/lighting description (format/duration/aspect ratio are controlled by parameters, not written in the prompt)

### Subject & Persona

**Core principle: imagine a real person filming this product. How would they naturally appear on camera?**

- Product used on face/body (skincare, wearables, food) → naturally show face/body; not showing it looks fake
- Product operated by hands (electronics, kitchen tools, home goods) → product + hands, simple and effective
- The decision is based on how the product is used, not a fixed rule

**VO and persona should match the product's target audience.** Makeup remover → female voice. Power tools → male voice. Universal categories → either. The viewer decides within the first second whether "this is for me." When unsure, look at the reviews: whoever is buying is whose voice and image you should use.

**Keep characters consistent**: define appearance once (~30 characters), copy to all subsequent shots.

**Character definition best practices**, be this specific:

- `American male, 20-30s, casual hoodie, energetic and excited` (ice makers, electronics)
- `American female, 20-30s, matching activewear in muted tones` (fitness equipment)
- `American mom, warm voice, cozy oversized sweater` (crafts, kids)
- `Male, 30-40s, handy/DIY type, confident with humor` (tools, automotive)
- Age + clothing + tone: all three are required. The character must match the target buyer demographic

### Voiceover = Off-Camera Narration

VO is independent narration, **not the on-screen person talking to camera** (current video models still can't reliably lip-sync). On-screen characters only perform actions and expressions.

**VO language must sound native**: use TikTok/short-form speech patterns, not ad copy. "Dead by noon" > "runs out quickly", "ate that stain alive" > "removed the stain effectively", "the good ice" > "high-quality ice".

### Sound Design

Seedance 2.0 always generates voice and ambient sound with the picture (there is no audio switch). When writing the prompt, imagine what the viewer will hear:

- **Satisfying sounds** (boost completion rate): ice crashing / lid click / snap / pour / scrape / squeak
- Embed sound cues in scene descriptions: `pours ice, cubes crash into tumbler`, `screw-on lid tightens with a squeak`
- ASMR texture works well for electronics / unboxing / material-focused products

**Describe SFX per segment**, not just "embed sound cues." Each time segment should state what the viewer will hear:

- Vague: `(3-7s) Show the ice maker working.`
- Specific: `(3-7s) Pull open the ice drawer. Close-up: ice nuggets dropping rapidly, plop-plop-plop rhythm. SFX: rapid-fire ice dropping sounds.`

**BGM style by category**: see Category Quick-Reference table below for per-category BGM constraints (the BGM column).

**Rhythm pattern**: most high-converting ads use "quiet start, loud drop":

- First N seconds pure ASMR / ambient (no BGM) → BGM drops in at the Wow Moment
- Example: ice maker, 7s of ice ASMR → music explodes when coffee is poured over ice
- Example: charging cable, old cable gets "cricket sounds" → new cable enters with Phonk blast
- The volume contrast itself creates an emotional arc

### Script Structure

**5-part structure** (most common):

| Part    | Core task                           | Duration         |
| ------- | ----------------------------------- | ---------------- |
| Hook    | Stop the thumb, prevent scroll-away | 2 to 4s          |
| Problem | Trigger empathy (**brief**)         | 1 to 2s          |
| Demo    | Show product + Wow Moment           | **largest part** |
| Proof   | One trust signal                    | 2 to 3s          |
| CTA     | Drive action: close, don't expand   | 2 to 3s          |

**Part count and duration are flexible.** References include 4-part, 5-part, and non-standard structures. Decide based on the product; don't force 5 parts. Demo is the flex segment: if Problem only needs 1s, Demo gets 8s.

**Variants** (choose based on product):

- **4-part** (Hook → Demo → Proof → CTA): product has built-in conflict (e.g. stress test)
- **ASMR unboxing** (no voice): visually premium electronics
- **Before/after contrast** (old vs new): upgrade/replacement products

### Writing Rules

1. **Tone like a friend recommending**: "This thing is insane" > "This product features..."
2. **VO ≤ 60 words** (15s video): one continuous monologue, read in one breath
3. **Hook = emotional hook + physical action**. Pick the emotion first (fear / identity / shock / urgency / disgust), then pair with an opening action (slam / drop / flip / rip / pour / toss). The action is the vehicle; the emotion is the goal.
   - Weak: `Hand slams product on table` (action only, no emotion)
   - Strong: `"Stop spraying, you're fighting a losing battle." Hand slaps bait station onto counter` (emotion first, then action)
   - Strong: `Oil glugs into a deep pot, excessive, almost overflowing. Hand shoves oil aside and SLAMS the air fryer onto the counter` (visual creates disgust, action introduces solution)
4. **Every Demo has one Wow Moment**: a single visual "wow" instant
5. **One scene = one shot + one core action.** Don't pack 4 to 5 actions into one sentence
6. **Problem ≤ 2s**: brief, just enough
7. **CTA closes, doesn't open**: no new information
8. **Single environment.** Don't switch settings in 15s. For portability selling points, mention it in VO + demo in the same setting

**Actions and scenes should be written to "filmable" specificity**; compare:

| Vague (AI can't execute)          | Specific (AI can produce)                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `Show the product features`       | `Fingers firmly press the self-cleaning button. Camera cuts to ice cubes rattling down into the tray, rapid-fire pebble ice tumbling out.` |
| `Display the product in use`      | `Single-hand grip on the chainsaw. Rev it up. Attack a 6-inch log, instant cut through, sawdust flying, clean cross-section.`              |
| `Person uses the product happily` | `Take a big sip of the iced coffee. Deliberately bite an ice nugget, audible crunch. Extremely satisfied expression.`                      |
| `Indoor setting`                  | `Bright kitchen island, natural window light, stainless steel appliances in background.`                                                   |
| `Outdoor`                         | `Mountain trail, golden hour. Backpack on, solar panel clipped to the side pocket.`                                                        |

**Scene definitions should also be specific**: not "indoor" but "bright kitchen island, natural window light." Not "bedroom" but "sitting on bed, natural daylight, like sorting through a fresh delivery." The more specific the scene description, the more accurate the AI-generated visuals.

### Common Mistakes

- ❌ **Thumbs up ending**: too generic and fake. CTA action should relate to the product: bite ice nugget / toss box into cabinet / snap case shut / zip bag closed / lean into camera. Every product has its own closing action.
- ❌ **Using "unboxing showcase" for every product**: check the category quick-reference for the recommended narrative framework. Ant bait should be "tactical deployment," audio products should be "audio quality Before/After"; not every product fits "unbox → show → CTA."
- ❌ **Adding BGM to audio/sound products**: the audio quality comparison IS the entire sound design. Any BGM weakens the core demo.
- ❌ **Vague discomfort visuals in the Problem segment**: either show the wrong method (spray killing ants → fails / deep frying → greasy), or skip Problem and go straight to Demo. "Standing barefoot looking tired" has zero information value.
- ❌ **Repeating the same phrase patterns in VO**: "X can't be wrong," "total game changer" are fine occasionally, but don't use them in every script. The reference examples all use different closing lines.

### Prompt Constraints

- Total prompt **≤ 2500 characters** (API hard limit)
- Style prefix: `Authentic phone-shot UGC style.` (format/duration/aspect ratio are NOT written in the prompt; controlled by parameters)
- Reference images must not have prominent brand logos
- Don't render text into the visuals; text is overlaid in post
- Use specific action verbs: press / scoop / stretch / snap / toss / unfold / pour / yank (not "use" / "try")
- Write the product name + appearance anchors (color/material/dimensions/structure) directly; don't use element placeholders such as `<<<element_1>>>`

### Creative Toolbox

For Hook Types / Persuasive Phrases / Proof Types / CTA Closing Lines, load `references/creative-toolbox.md` when writing.

The category-by-category decision table stays inline (used every script):

#### Category Quick-Reference

| Category                  | Recommended narrative                          | Recommended hook                         | Wow Moment type                                               | BGM constraint                           |
| ------------------------- | ---------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------- | ---------------------------------------- |
| Electronics (non-audio)   | ASMR unboxing / stress test / texture close-up | Test                                     | Extreme close-up of materials/build                           | Phonk / Lo-fi                            |
| Audio electronics         | **Before/After audio comparison**              | Pain point (bad audio → good audio)      | Instant audio quality switch (sonic wow)                      | **Mandatory zero BGM**                   |
| Kitchen appliances        | Wrong method vs right / use + result           | Pain point                               | Food/drink final result (crunch/pour/sizzle)                  | No BGM (ASMR is the star)                |
| Home organization         | Before/After comparison                        | Negation                                 | Visual contrast before vs after                               | No BGM or soft ambient                   |
| Cleaning / pest control   | Wrong method → right / tactical deployment     | Pain point                               | Before/after cleaning / time-lapse                            | No BGM or industrial rhythm              |
| Outdoor gear              | Outdoor field test / feature demo              | Identity                                 | Working perfectly in extreme conditions                       | **Mandatory zero BGM** (natural ambient) |
| Accessories / consumables | Compare old item + fast pace                   | Comparison                               | New vs old side-by-side, new crushes old                      | Phonk / heavy bass                       |
| Pet products              | Pet reaction is the focus                      | Pain point / Question                    | Pet's real reaction (excitement/satisfaction/focus)           | Light guitar / zero BGM                  |
| Beauty / personal care    | Application close-up + texture                 | Identity                                 | Texture transformation (thick → absorbed / dry → moisturized) | Upbeat Pop / Light R&B                   |
| Fashion                   | Urgent rec / material physics test             | Urgency ("Stop! Don't buy the wrong...") | Material physics test (stretch-snap)                          | **Zero BGM, voice only**                 |
| Food / beverage           | ASMR eating + visual temptation                | Identity                                 | Food sounds and texture (crunch/pour/sizzle)                  | Lo-fi / warm piano                       |
| Tools / power tools       | Full unboxing → hands-on test                  | Pain point (old tool failing)            | Tool cutting through material (power)                         | **Mandatory zero BGM** (mechanical ASMR) |

### Output: User Script vs Internal Prompt

Generate two versions when writing the script: a **user script** (shown to user) and an **internal prompt** (sent to the video model).

#### User Script (output to user)

Describe the video in user-friendly language. No technical markers (`<<<element_1>>>`, `Authentic phone-shot UGC style.`, etc.).

```text
## Video Script

**Product**: [product name]
**Category**: [category]
**Target audience**: [audience description]
**Visual**: [product+hands / face visible], [why]
**VO**: [female/male voice], [style]
**BGM**: [style / no BGM]
**Duration**: 15s

### Voiceover
"[Complete voiceover, one continuous monologue]"

### Shot List
(0-3s) **Hook**: [visual description + action]
(3-5s) **Problem**: [visual description + action]
(5-11s) **Demo**: [visual description + action]
(11-13s) **Proof**: [visual description + action]
(13-15s) **CTA**: [visual description + action]
```

#### Internal Prompt (not shown, passed directly to Phase 3)

Single complete prompt, ≤ 2500 characters. Assemble in this order:

1. `Authentic phone-shot UGC style.` + scene/lighting (one sentence)
2. `Voiceover: "..."` full narration
3. Describe visuals by time segment using `(0-3s)` `(3-5s)` etc.
4. Write the product name + key appearance anchors (color/material/dimensions/structure) explicitly; don't use `<<<element_1>>>`

**Time segments are flexible**: define them based on content rhythm, no need to force 5 parts. Total must equal video duration.

**Self-check before showing to user**:

1. Does the Hook have a strong opening action?
2. Is the Demo's Wow Moment clear?
3. Do time segments add up to 15s? Total prompt ≤ 2500 characters?

✋ **Confirm the full script with the user.** After self-check passes, show the user script and end the reply with `<choices/>`:

```xml
<choices options='["Looks good, generate","Try a different style"]'/>
```

Wait for explicit choice. Video generation costs credits and is irreversible.

---

## Phase 3: Video Generation

Load the `video-gen` skill and read its Seedance 2.0 reference before the first submission. Then call `submit_video` once; its tool description owns the exact parameter names and allowed values.

What to submit:

- **Model**: Seedance 2.0 (full quality). This workflow's prompt patterns are tuned for it, and it is not the tool default, so set it explicitly.
- **Prompt**: the confirmed internal prompt from Phase 2, with its time segments.
- **Reference images**: the asset ids of the 3 to 4 product images confirmed in Phase 1 (or uploaded by the user). Not URLs or file paths.
- **Duration and aspect**: 15 seconds and 9:16 unless the user aligned on something else. Set them as tool settings, not in the prompt.
- **Resolution**: 720p unless the user asks for 1080p.
- **Name**: a descriptive library name, e.g. "UGC Ad - [product name]".

Do not add a first or last frame unless the user explicitly asks to start or end on a specific still.

### Execution Rules

1. Submit once after the user confirms the script.
2. Keep the returned job id; use `track_progress` for lifecycle checks.
3. Report a failure with its actionable reason and do not blindly retry.
4. Do not submit the same generation twice in one task.

✋ **Confirm the generated result with the user**: show output, check OK before any post-production.

---

## Phase 4: Post-Production

- **Post-overlay** (not in the prompt): CTA text / product name + price label / BGM
- **VO replacement**: if the native voiceover sounds off, generate TTS separately via the `voice` skill. When replacing against the existing shot list, split the replacement voiceover by voice line or shot segment so each clip can be independently timed and placed. Split at sentence or shot boundaries, keep segments short (≤60 chars when possible), and issue one `submit_voice` call per placed segment.

---

## Tools

| Phase              | Tools                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------- |
| Phase 1 (extract)  | `web-browser` skill (Firecrawl) + image download + `push_asset` (batch register)      |
| Phase 2 (script)   | Reasoning + Phase 2 knowledge + per-category references + `<choices/>` (confirm gate) |
| Phase 3 (generate) | `video-gen` skill + `submit_video` (Seedance 2.0, product images as references)       |
| Phase 4 (post)     | Timeline edits + `voice` skill (TTS replacement if needed)                            |

References live in `references/`; see Phase 2's Load References table for the per-category mapping, plus `references/creative-toolbox.md` for hook / persuasive phrases / proof / CTA closing line materials.


### references/automotive.md

# Automotive — UGC Ad References

> Real TikTok ad prompts for car accessories and automotive products.

---

## Microfiber Leather Steering Wheel Cover · POV Quality ASMR Flow · Pain Point Hook

**Product**: Microfiber Leather Steering Wheel Cover | Carbon fiber texture | Anti-slip, sweat-absorbing
**Routine**: POV first-person — tactile pain point → install → driving payoff
**BGM**: None for first 8s (pure ASMR). Engine + coin sound at CTA

```
Voiceover: "Stop driving with a slippery, boring steering wheel! Check this out. This isn't just a cover. It's Microfiber Leather with anti-slip texture. It takes ten seconds to install, and look at that fit. It absorbs sweat and stays locked in place. Instant grip upgrade. It makes your car feel brand new. Link is right there."

(0-3s) [HOOK — Slippery Pain Point]
POV from driver seat. Hands slide on a worn, shiny steering wheel — fingers slip off.
SFX: Slippery squeak sound (Squeak).

(3-8s) [PRODUCT REVEAL — Texture ASMR]
Unbox the cover. Close-up: carbon fiber texture and breathable holes. Fingers scratch the surface hard — satisfying grip sound.
SFX: Fingernail scratch on textured surface (Scratch-Scratch). Emphasize material quality through sound.

(8-13s) [INSTALL — Speed Ramp]
Speed ramp: snap it on in one swift motion. Close-up edge — zero gaps. Twist hard with both hands — doesn't budge at all.
SFX: Install snap (Snap!) — crisp and satisfying.

(13-18s) [RESULT — Driving Shot]
Driving shot: confident one-hand turn on a curve. Pull back to full steering wheel gleaming.
SFX: Engine roar (Vroom) + coin sound (Cha-ching).
```

**Breakdown**:

- Hook: Tactile pain point (hand slipping) is more visceral than visual — viewers feel it
- Wow Moment: Hard twist after install that doesn't budge — proves the grip claim
- Sound Strategy: Pure ASMR for first 8 seconds (scratch, snap). Engine sounds only at the driving payoff
- Key Takeaway: Full POV creates immersive experience. "It makes your car feel brand new" is a powerful emotional close. The scratch ASMR on carbon fiber texture is the audio hook

---

## Steering Wheel Cover (Alternate Script) · POV First-Person · Tactile Pain Point Hook

**Product**: Microfiber Leather Steering Wheel Cover | Carbon fiber texture | Anti-slip
**Routine**: POV first-person, ASMR-forward
**BGM**: None — pure sound design

```
Voiceover: "Stop driving with a slippery, boring steering wheel. Microfiber leather, anti-slip texture. Ten seconds to install. Look at that fit. Absorbs sweat, stays locked in place. Instant grip upgrade. It makes your car feel brand new. Link right there."

(0-3s) [HOOK]
POV from driver seat. Hands slide on a worn, shiny steering wheel — fingers slip off.

(3-8s) [UNBOX + TEXTURE]
Unbox the cover. Close-up: carbon fiber texture, breathable holes. Fingers scratch surface hard — satisfying grip sound.

(8-12s) [INSTALL]
Speed ramp: snap it on in one swift motion. Close-up edge — zero gaps. Twist hard with both hands — doesn't budge at all.

(12-15s) [DRIVING]
Driving shot: confident one-hand turn on a curve. Pull back to full steering wheel gleaming.
```

**Breakdown**:

- Hook: Tactile pain point — hand slipping is universally annoying
- Wow Moment: Install snap + twist test proving it won't move
- Sound Strategy: ASMR throughout — scratch, snap, leather feel
- Key Takeaway: POV immersion makes viewers feel like they're in the car. "Feel brand new" is the emotional anchor

---

## Mobil 1 Extended Performance Synthetic Oil · DIY Tutorial Flow · Price Shock Hook

**Product**: Mobil 1 Extended Performance | Synthetic motor oil | 20,000-mile protection
**Routine**: DIY money-saving tutorial — mechanical process showcase
**BGM**: None. Pure mechanical ASMR throughout
**Character**: American male, car enthusiast / DIY mechanic type. High energy, confident
**Setting**: Garage or driveway, car on jack stands

```
Voiceover: "Stop paying a hundred dollars for an oil change! Do it yourself in fifteen minutes. Drain the old oil, swap the filter, plug it back up. It's easier than making breakfast. Here's the secret sauce: Mobil 1 Extended Performance. It protects for twenty thousand miles! That's a whole year of driving. Check the dipstick. Perfect gold color. Your engine stays clean, and your wallet stays full. Get the best oil right here. Your car will thank you."

(0-3s) [HOOK — Price Shock]
Show a repair shop bill ($80+). Crumple it up and throw it away dramatically.
SFX: Paper crumple + throw sound.

(3-8s) [PROCESS — Quick DIY Montage]
Fast cuts of three actions: 1. Unscrew the drain plug — black used oil flows out. 2. Swap in a new oil filter. 3. Tighten the drain plug back.
SFX: Ratchet wrench sounds + liquid glugging.

(8-10s) [PRODUCT HERO — The Pour]
Hold the Mobil 1 jug. Pour into the engine fill port. Close-up: crystal-clear golden oil flowing in.
Camera: Must capture the clean golden transparency of fresh synthetic oil.
SFX: Smooth liquid pour.

(10-13s) [RESULT CHECK]
Pull out the dipstick — oil level perfect, beautiful gold color. Close the hood.
SFX: Dipstick slide (Schwing) + hood slam (Thud).

(13-15s) [CTA]
Pat the oil jug. Place it on the car roof or toolbox. Arrow points to purchase link.
SFX: Pat sound + subtle chime.
```

**Breakdown**:

- Hook: "$100 oil change" price shock — every car owner has felt this pain
- Wow Moment: The golden oil pour — clean, translucent, premium-looking liquid is visually satisfying
- Sound Strategy: Full mechanical ASMR — wrench clicks, oil glugging, dipstick slide. These are sounds car enthusiasts love
- Key Takeaway: "20,000 miles = a whole year" translates a spec into real-life terms. DIY tutorials build trust because viewers learn something valuable. "Easier than making breakfast" lowers the intimidation barrier


### references/beauty.md

# Beauty & Personal Care — UGC Ad References

> Real TikTok ad prompts for beauty, skincare, and personal care products.

---

## Hand Warmers · Seasonal/Lifestyle Flow · Pain Point Hook

**Product**: Hand Warmers | 10-pair value pack | $7 | 10-hour heat, TSA approved
**Routine**: Seasonal lifestyle — cold weather pain point → warm cozy solution
**BGM**: None or ambient winter sounds. ASMR-forward
**Setting**: Cold winter outdoor, frosty breath visible, natural daylight

```
Voiceover: "Stop freezing your hands off every winter. Rip one open, shake it, and ten hours of heat right in your pocket. Ten pairs for seven bucks. TSA approved, fits anywhere. I shove these in my jacket, my gloves, even my boots. Total lifesaver. Grab yours before winter's over."

(0-3s) [HOOK — Cold Hands]
Close-up: bare red hands rubbing together in cold air. Visible frosty breath. Fingers stiff and shaking.
SFX: Wind chill ambient sound.

(3-5s) [PRODUCT ACTIVATION]
Rip open a small white packet with a satisfying tear. Shake it twice.
SFX: Packet tear (Riiip) + shaking rattle.

(5-11s) [DEMO — Multi-Use]
Tuck the warmer into a glove, slide hand in. Close-up: hand relaxes with warmth. Pull out more packets from the big orange value pack — fan them out like playing cards. Stuff one in jacket pocket, one in boot.
SFX: Fabric rustling + packet crinkling.

(11-13s) [PROOF — Warm & Cozy]
Hands in gloves gripping a hot coffee cup outdoors, relaxed and warm. Steam rising.
SFX: Gentle outdoor ambient.

(13-15s) [CTA — Pack Shot]
Pull back: the orange value pack sitting on a snowy surface, frost around it.
SFX: Soft closing tone.
```

**Breakdown**:

- Hook: Physical discomfort (red shaking hands) is instantly relatable in winter
- Wow Moment: Fanning out the packets like playing cards — communicates abundance and value
- Sound Strategy: Zero BGM. Pure winter ambient + ASMR packet sounds. The silence makes the cold feel real
- Key Takeaway: Seasonal products need urgency ("before winter's over"). "TSA approved" is a hidden killer feature — travelers immediately perk up. $7 for 10 pairs anchors extreme value

---

## Essence Mascara · Price Comparison Flow · Value Hook

**Product**: Essence Lash Princess Mascara | $4.99 | Conic fiber brush, cruelty-free
**Routine**: Drugstore gem vs luxury — price shock comparison
**BGM**: Upbeat Pop with strong rhythm
**Character**: Female, 20-30s. "Hidden treasure" excitement energy. Fast-paced, energetic delivery
**Setting**: Vanity/bathroom mirror, bright lighting for eye close-ups

```
Voiceover: "Stop wasting money! This five-dollar drugstore gem beats high-end brands. Look at this volume! No falsies, just the conic fiber brush doing its magic. It lengthens instantly, never clumps, AND it's one hundred percent cruelty-free. Cheaper than your morning latte. Run, don't walk! Link below."

(0-3s) [HOOK — Price Shock]
Split-screen effect: left side "$30," right side "$4.99." Hand dramatically tosses a blurred luxury mascara into the trash, then slams the green Essence tube onto the table.
SFX: Trash can clunk + heavy slam (Boom).

(3-7s) [PROOF — Half-Face Demo]
Extreme macro shot: face still, left eye bare (short lashes), right eye with dramatic volume (spider-leg density). Finger points to the done eye. Quick flash of the brush head close-up.
SFX: Magic sparkle + gasp sound.

(7-11s) [PROCESS]
Fast cuts: 1. Side-angle Z-stroke brush application (smooth, no clumping). 2. Close-up of the cruelty-free bunny logo on the tube.
SFX: Brush swish + ding notification.

(11-15s) [CTA — Stock Up]
Hand clutching three mascara tubes, shaking them at camera. Finger frantically tapping the shopping cart area at bottom of screen.
SFX: Cash register (Cha-ching) + fast drumbeat.
```

**Breakdown**:

- Hook: Price split-screen is TikTok's most effective beauty format — "$30 vs $5" stops the scroll
- Wow Moment: Half-face comparison — one bare eye vs one dramatic eye is undeniable proof
- Sound Strategy: Upbeat pop rhythm matches the energetic "I found a treasure" vibe. SFX punctuate key moments
- Key Takeaway: Drugstore beauty needs "treasure hunter" energy — the excitement of finding something amazing for cheap. Holding 3 tubes = stocking up = social proof ("it's so good I bought multiples")

---

## Hydrogel Mask · Transformation Flow · Visual Curiosity Hook

**Product**: Hydrogel Sleeping Mask | Solid gel, turns transparent overnight, dissolves into body serum
**Routine**: Before/after transformation — visual magic of transparency change
**BGM**: Calming/spa background, building to reveal
**Character**: American female, 20-30s, skincare enthusiast
**Setting**: Bedroom/bathroom, soft warm lighting

```
Voiceover: "Watch this mask turn transparent as it absorbs overnight! It's solid hydrogel, not paper. It pushes collagen DEEP into your pores while you sleep. The peel-off is so satisfying... Look at that GLOW! Literally glass skin. Plus, dissolve it for body serum! Zero waste. Grab yours at the link!"

(0-4s) [HOOK — Color Change Reveal]
Split screen: Left — freshly applied pure white, thick mask. Right — morning after, completely transparent thin film. Large text overlay: "WHITE → CLEAR?"
SFX: Rewind sound + ding.

(4-8s) [MECHANISM — How It Works]
Fast cuts: 1. Finger presses the transparent film on face (showing jelly-like texture). 2. Side-lying sleeping shot (mask stays on, doesn't fall off).
SFX: Water ripple sound + subtle snore.

(8-12s) [REVEAL — Peel-Off Moment]
Extreme close-up: slowly peel off the transparent mask. Underneath: glowing, egg-shell smooth skin. Finger pokes cheek — bouncy and plump.
SFX: ASMR peel sound + angelic choir (Hallelujah).

(12-15s) [BONUS + CTA]
Lightning-fast: 1. Drop the used mask into warm water cup (0.5s). 2. Hold product, point to link.
SFX: Splash + cash register (Cha-ching).
```

**Breakdown**:

- Hook: "White → Clear?" visual mystery — viewers NEED to know how this works
- Wow Moment: The peel-off reveal of glowing skin underneath
- Sound Strategy: Calm/spa tone builds to the angelic choir at the reveal — emotional arc through audio
- Key Takeaway: Skincare products that visually transform are TikTok gold. The dissolve-into-serum bonus adds "zero waste" appeal. Glass skin terminology resonates with the K-beauty audience

---

## Kojic Acid + Turmeric Soap · Ingredient Focus Flow · Pain Point Hook

**Product**: Kojic Acid + Turmeric Soap | Fades dark spots, evens skin tone | Comes with free African bathing net
**Routine**: Problem → lather ASMR → result
**BGM**: Fresh, light ASMR intro with bubble sounds, then transition to light R&B
**Character**: Female model, clear skin. "Glow-up" energy
**Setting**: Bathroom, bright even lighting for skin visibility

```
Voiceover: "Dark spots? Meet the Glow Bomb! Kojic Acid plus Turmeric. Fades dark spots and evens skin tone. Safe for face and body. Plus, a FREE African Net! Get your glow now! Link below!"

(0-3s) [HOOK — Pain Point Close-Up]
Camera close on skin (knee, elbow, or underarm area), finger pointing at dark patches. Quick cut to hand holding the orange soap bar.
SFX: Rewind/question sound effect.

(3-8s) [LATHER ASMR — Satisfying Demo]
Rub the soap on the included red African bathing net. Instantly generate extremely rich, dense white foam. Close-up of the creamy foam texture.
SFX: Scrubbing sound + satisfying foam bubbles.

(8-12s) [APPLICATION — Multi-Area]
Quick flashes of foam applied to arms, inner thighs, and bikini area (suggestive angles, tasteful). Show rinsing — skin looks dewy and glowing.
SFX: Water rinse + skin gleaming.

(12-15s) [CTA — Glow Result]
Model holds the soap box near face, smiling. Skin catching the light with visible glow. Finger points to shopping cart below.
SFX: Cash register (Cha-ching!).
```

**Breakdown**:

- Hook: "Dark spots?" is a two-word pain point that immediately filters the right audience
- Wow Moment: The dense foam explosion from the African net — extremely satisfying lather ASMR
- Sound Strategy: ASMR foam sounds dominate the first half, then light R&B carries the result reveal
- Key Takeaway: The free African net is both a bonus and a content device — it creates the foam ASMR moment. "Safe for face & body" broadens the use case without extra demo time


### references/cleaning.md

# Cleaning & Household — UGC Ad References

> Real TikTok ad prompts for cleaning products and household chemicals.

---

## Resolve Ultra Pet Spray · Before/After Flow · Pain Point Hook

**Product**: Resolve Ultra Pet Stain Spray | Lifts stains, destroys odors, prevents re-marking
**Routine**: Before/after cleaning demo — satisfying stain removal
**BGM**: None. Amplify spray "hiss" and wipe "whoosh" sounds
**Character**: POV hands only
**Setting**: Bright, high-key lighting on carpet

```
Voiceover: "Stop scrubbing pet messes like this. Just spray Resolve Ultra Pet. It lifts stains and destroys odors instantly. Stops them from marking the same spot. Carpet saved. Get yours now."

(0-3s) [HOOK — Failed Cleaning]
POV angle. A deep dark stain on carpet. Hand frantically scrubs with paper towel — the stain smears and spreads worse.
SFX: Rough, effortful scrubbing (sandpaper-like friction).

(3-6s) [PRODUCT ENTRY]
Red Resolve bottle enters frame. Press the spray trigger — aim directly at the stain. Close-up: white foam instantly covers and wraps around the stain.
SFX: Loud, crisp spray hiss (Psshh — Psshh).

(6-10s) [SATISFYING WIPE — Wow Moment]
Take a clean white towel. Slowly wipe through the center of the foam. Everywhere the towel passes, the carpet is instantly restored to white. All the stain transfers onto the towel.
SFX: Smooth wipe whoosh + sparkle chime (Ding!).

(10-13s) [PET PROOF]
A dog (or cat) walks to the freshly cleaned spot, sniffs once, then walks away uninterested — implies zero residual smell.
SFX: Paw steps + sniffing sound.

(13-15s) [BEFORE/AFTER]
Split screen: left half shows dirty carpet, right half shows pristine carpet. Product placed in the center. Frame freezes.
SFX: Rhythmic closing beat.
```

**Breakdown**:

- Hook: Show the WRONG way first (scrubbing makes it worse) — viewer immediately relates
- Wow Moment: The single white-towel wipe revealing clean carpet underneath
- Sound Strategy: Zero BGM. Amplified real sounds: scrubbing friction → spray hiss → satisfying wipe. The audio journey mirrors frustration → solution → relief
- Key Takeaway: Pet walking away from the cleaned spot is subtle but powerful proof of odor elimination. The white towel is essential — it visually captures the transferred dirt

---

## TERRO Liquid Ant Bait · Tactical/Military Aesthetic · Pain Point Hook

**Product**: TERRO Liquid Ant Bait | 12-pack | Attracts then kills entire colony including queen
**Routine**: Problem → tactical solution — presented like deploying a weapon
**BGM**: Industrial rhythm, tactical low bass. Zero music for first 4 seconds
**Setting**: Kitchen counter, ant trail visible

```
Voiceover: "Stop spraying. You're fighting a losing battle. Use this instead. It acts like a magnet. They swarm the liquid bait instantly. They don't die here. They carry the poison back to the queen. Colony destroyed overnight. Twelve packs for total defense. Get it now."

(0-4s) [HOOK — Failed Method vs Weapon]
Quick flash: hand frantically spraying aerosol everywhere (red X overlay). Then a hand slaps the TERRO bait station onto the counter. Close-up: fingers snap off the bait station's activation tab.
SFX: Spray hiss → heavy slap on counter → crisp plastic snap (Snap!).

(4-8s) [VISUAL IMPACT — Ant Swarm]
Time-lapse: bait station placed on ant trail. A few scattered ants quickly become a dense swarm crowding around the liquid bait.
SFX: Subtle liquid flow + clock tick-tick (time acceleration).

(8-11s) [CORE LOGIC — Colony Kill]
Ants marching away from the bait in a line (carrying poison home). Optional text overlay or animation: ants delivering poison to the queen. Text: "KILLS THE QUEEN."
SFX: Tactical bass undertone.

(11-15s) [RESULT + CTA]
Next day: completely clean counter — zero ants. Quick toss of the 12-pack box into a cabinet corner. Point to link.
SFX: Sparkle chime (Ding!) + box shaking rattle.
```

**Breakdown**:

- Hook: "Stop spraying" immediately calls out what viewers are doing wrong. The snap-off activation tab provides a tactile ASMR moment
- Wow Moment: Time-lapse ant swarm — disgusting but mesmerizing (high completion rate)
- Sound Strategy: Industrial/tactical music reinforces the "weapon deployment" narrative. First 4 seconds are silent for maximum impact
- Key Takeaway: The "kills the queen" narrative elevates this from a simple product to a strategic solution. The time-lapse is essential — it proves the product works in a visually undeniable way

---

## Nitrile Gloves · Multi-Scene Quick-Cut Flow · Humor Hook

**Product**: Nitrile Gloves | Medical-grade, powder-free, textured fingertips | 100/box
**Routine**: Multi-scenario showcase — same product, different use cases
**BGM**: Light country music or upbeat background
**Character**: American male, 30-40s, handy/DIY type. Confident with a touch of humor
**Setting**: Multiple quick-cut locations: garage, kitchen, bathroom

```
Voiceover: "Whoop whoop! Just kidding. But seriously, these gloves are legit. Medical grade, powder-free. I use 'em for fixing my truck, prepping BBQ, and scrubbing the nasty stuff. Look at that stretch! They don't rip, and the grip is insane. Hundred per box, crazy cheap right now. Link is right here, go get some."

(0-3s) [HOOK — Snap & Humor]
Pull up a glove on one hand, stretch the cuff, snap-release with a loud pop. Do a mock-serious doctor gesture (two fingers together). Then break into a grin.
SFX: Loud elastic snap (SNAP!).

(3-7s) [MULTI-SCENE QUICK CUTS]
Rapid three-shot sequence: 1. Hands gripping an oil-covered wrench (garage/mechanic). 2. Handling raw meat / seasoning BBQ (kitchen). 3. Holding a toilet brush / cleaning spray (bathroom).
SFX: Quick transition whooshes between scenes.

(7-11s) [STRETCH TEST]
Pull hard on the glove fingers — stretch them extremely long, then release. Gloves snap back intact. Close-up: textured fingertip surface detail.
SFX: Rubber tension stretch sound.

(11-15s) [CTA — Bulk Value]
Slap a stack of multiple glove boxes. Point to the link below.
SFX: Box slap sound.
```

**Breakdown**:

- Hook: The glove snap is universally recognizable + funny fake-doctor bit breaks the ice
- Wow Moment: Extreme stretch without tearing — visually proves durability
- Sound Strategy: Light background music + natural sounds. The snap is the audio hook
- Key Takeaway: Multi-scenario quick cuts communicate versatility without needing to explain each use case. "Hundred per box" hits value. The humor makes an otherwise boring product memorable


### references/crafts-tools.md

# Crafts & Tools — UGC Ad References

> Real TikTok ad prompts for art supplies, craft kits, hobby tools, and power tools.

---

## ARTISTRO Acrylic Markers · Multi-Surface Demo Flow · Comparison Hook

**Product**: ARTISTRO Dual-Tip Acrylic Markers | Fine tip + dot tip | Works on rock, wood, glass, canvas
**Routine**: Old mess vs new tool → multi-surface rapid demo → finished results
**BGM**: Beat-synced music for the multi-surface montage. Quiet during close-ups
**Character**: POV hands only (first-person overhead angle)
**Setting**: Craft table, bright natural side-light or high-CRI desk lamp

```
Voiceover: "Stop struggling with messy paint brushes and leaky tubes! These dual-tip acrylic markers are a total game changer for any DIY project. They work on almost any surface — like rocks, wood, and even glass — with zero bleed and super vibrant colors. They're quick-drying and so convenient. Grab your set at the link in my bio!"

(0-3s) [HOOK — Mess Comparison]
Overhead POV: messy paint palette, dirty brush water, and squeezed-out paint tubes scattered on desk. A hand shoves all the mess off-screen. A neatly packaged box of colorful dual-tip markers slides into frame center.
SFX: Clutter pushing sound.

(3-7s) [DUAL-TIP DEMO — Ink Quality]
Extreme close-up: uncap the pen. Fine tip draws a bold, opaque line on a dark black stone — zero transparency, full coverage. Quickly flip the pen. Dot tip stamps three perfect circles next to it: tap-tap-tap.
SFX: Marker on stone (satisfying scratch) + rhythmic tapping.

(7-11s) [MULTI-SURFACE SPEED MONTAGE]
Beat-synced rapid cuts: 1. Bold color stroke on a rough wood slice. 2. Delicate flower drawn on a clear glass mug. 3. Graffiti-style doodle on canvas sneakers. Zero bleeding, vivid pigment on every surface.
SFX: Music-synced hits matching each cut.

(11-15s) [FINISHED RESULTS + CTA]
Camera pulls back. Beautifully painted stone, wood slice, and glass mug arranged together. Hand picks up the marker box, taps it with satisfaction, then points to the link below.
SFX: Satisfying tap + closing chime.
```

**Breakdown**:

- Hook: Messy traditional art supplies shoved away — instantly relatable for crafters
- Wow Moment: The opaque line on black stone — proving coverage quality in one stroke
- Sound Strategy: Marker-on-surface ASMR for close-ups, beat-synced music for the montage. The rhythmic tapping is uniquely satisfying
- Key Takeaway: Multi-surface montage communicates versatility better than words. Overhead POV is the standard craft TikTok angle. "Zero bleed" must be SHOWN, not just said

---

## Sunflower Crochet Beginner Kit · Cozy Lifestyle Flow · Anti-Doomscroll Hook

**Product**: Crochet Beginner Kit | Yarn, hooks, stitch markers, video tutorials | Zippered carry bag
**Routine**: Doomscrolling pain point → cozy hobby → finished creation pride
**BGM**: Warm, cozy ambient. Zipper ASMR prominent
**Character**: American mom blogger, warm and inviting voice. POV overhead angle
**Setting**: Sunny window seat or couch with fuzzy blanket. Warm, cozy (hygge) atmosphere

```
Voiceover: "Stop doom-scrolling and find a hobby that actually relaxes you! This beginner kit is a total game changer. It holds yarn, hooks, and easy video tutorials — all in one cute bag. Learn to crochet in minutes, stay screen-free, and take it literally anywhere you go. Perfect for gifting and currently on a massive sale. Grab yours at the link in my bio!"

(0-3s) [HOOK — Phone Toss]
Overhead shot on lap/table. Hand mindlessly scrolling phone fast. Annoyed toss — phone lands on a cushion off-screen. Immediately, a pretty patterned crochet carry bag slides into the center of frame.
SFX: Phone toss thud.

(3-7s) [UNBOXING ASMR]
Extreme close-up: smoothly unzip the carry bag (zipper ASMR). Camera pushes in. Fingers flick through the mesh pockets — colorful yarn balls, shiny metal hooks, rainbow stitch markers. Finger taps the "Video Tutorial" QR code card twice.
SFX: Satisfying zipper pull + tool clicking sounds.

(7-11s) [LEARNING MONTAGE]
Beat-synced three-shot: 1. Phone scanning QR code — tutorial video appears. 2. Close-up of yarn threading through hook — first successful stitch (clumsy but real). 3. Tuck the carry bag into a tote bag (portability).
SFX: Music sync + yarn pulling through hook.

(11-15s) [FINISHED CREATION + CTA]
Camera pulls back. Left: open carry bag. Right: a cute finished amigurumi plush toy. Hand squeezes the plush's face, then picks up the bag and taps it. Point to link.
SFX: Soft squeeze + tap.
```

**Breakdown**:

- Hook: "Stop doom-scrolling" is a universal guilt trigger — instantly resonates
- Wow Moment: The zipper-open reveal of all the colorful contents — organized and inviting
- Sound Strategy: ASMR-forward (zipper, clicking tools, yarn sounds). Cozy ambient BGM stays underneath
- Key Takeaway: "Screen-free" hits the digital detox trend. The QR tutorial lowers the intimidation barrier ("I can actually learn this"). Gifting mention + sale urgency = conversion drivers

---

## Hobby Knife Precision Set · Tool ASMR Flow · Direct Question Hook

**Product**: 16-Piece Hobby Knife Set | 13 interchangeable blades | Magnetic quick-change | Ergonomic handles
**Routine**: Direct showcase — tool quality speaks for itself
**BGM**: None or subtle. ASMR blade sounds dominate
**Character**: American male, 30-40s, model/craft hobbyist. Calm, authoritative
**Setting**: Workshop bench, warm overhead lighting

```
Voiceover: "Looking for the ultimate hobby knife set? This sixteen-piece precision kit is the GOAT. Thirteen interchangeable blades, ergonomic handles. Under ten dollars. Link in bio."

(0-3s) [HOOK — Direct Question + Reveal]
Large close-up: open the case lid, revealing all the blades and handles neatly arranged inside.
SFX: Case click open.

(3-6s) [PRECISION DEMO]
Quick cutting action — slice through model sprues, cut paper, or scrape a burr clean. Show the blade's sharpness through effortless cuts.
SFX: Clean blade slicing sounds (ASMR precision).

(6-11s) [MAGNETIC SWAP]
Demo the magnetic blade-swap: pull one blade out, click a new one in. Smooth, fast, satisfying magnetic connection.
SFX: Magnetic click sound.

(11-15s) [VALUE CLOSE]
Close the case. Show the full set exterior. Point to link.
SFX: Case snap shut.
```

**Breakdown**:

- Hook: Direct question ("Looking for...?") immediately qualifies the audience — hobbyists stay, others scroll
- Wow Moment: Magnetic blade swap — the click sound is inherently satisfying
- Sound Strategy: Pure tool ASMR — blade on material, magnetic clicks, case snaps. No music needed
- Key Takeaway: Under-$10 products sell best with short, punchy scripts. Don't oversell — let the tool quality speak through the demo. "The GOAT" is strong enough social proof for a budget item

---

## SEESII Mini Chainsaw · Military-Style Unboxing Flow · Comparison Hook

**Product**: SEESII Mini Chainsaw | 900W | 2x 21V batteries | 2 chains | Hard case with accessories
**Routine**: Military arsenal unboxing — accessories reveal → power test
**BGM**: Heavy industrial / phonk. Builds to climax at cutting test
**Character**: American male, outdoors/DIY type. High energy, impressed
**Setting**: Outdoor workbench or garage, natural daylight

```
Voiceover: "Stop buying tools in cardboard boxes. SEESII gives you a full armor suit. Not one, but TWO twenty-one-volt batteries. Two chains, gloves, tools — it's fully loaded. Nine hundred watts of power. It cuts through six-inch logs like butter in seven seconds. Don't let the size fool you. This thing is a beast. Get the deal here."

(0-4s) [HOOK — Brand Comparison]
Kick a flimsy cardboard box labeled "Other Brands" off-screen. Then slam the SEESII hard-shell carrying case onto the table. Pop it open like revealing an arsenal.
SFX: Kick sound + heavy case slam (BAM!) + latches clicking open.

(4-8s) [ACCESSORY REVEAL — Rapid Deploy]
Speed-ramped dealing motion: toss accessories onto the table one by one like dealing cards — battery 1, battery 2, chain 1, chain 2, gloves, tools. Table fills up fast.
Text overlays flash: "2x Batteries!" "2x Chains!"
SFX: Rapid slap-slap-slap of items hitting table.

(8-12s) [POWER TEST — The Cut]
Close-up: hold the chainsaw single-handed (showing it's lightweight). Rev it up. Attack a 6-inch log — instant cut through, sawdust flying, clean cross-section.
Text: "900W POWER."
SFX: Electric motor whine + wood cracking/splitting.

(12-15s) [CTA — Battery Click]
Pull the battery out. Click it back in — crisp locking sound. Point to link.
SFX: Battery lock click (CLICK).
```

**Breakdown**:

- Hook: Kicking away "cardboard box" brands — positions SEESII as premium through packaging alone
- Wow Moment: The cutting test — 6-inch log sliced in seconds with sawdust flying
- Sound Strategy: Industrial/phonk BGM builds tension. Motor whine + wood crack is the audio climax. Battery click is the satisfying closer
- Key Takeaway: "Arsenal unboxing" framing makes accessories feel like a premium loadout, not just bundled extras. Single-handed grip proves the "mini" claim. The battery click at the end is a signature ASMR button


### references/creative-toolbox.md

# Creative Toolbox

Reusable materials for writing UGC ad scripts. Load this on-demand during Phase 2 when picking hooks / phrases / proof types / CTA closing lines.

For per-product-category narrative guidance, see the main SKILL.md — Phase 2 — Category Quick-Reference (kept inline because it's the primary decision table).

---

## Hook Types + High-Converting Keywords

| Type       | Example                                         | Best for             |
| ---------- | ----------------------------------------------- | -------------------- |
| Negation   | "Stop wasting fridge space!"                    | Replacement products |
| Identity   | "If you're obsessed with..."                    | Community/hobby      |
| Pain point | "Stop worrying about..."                        | Functional products  |
| Comparison | "Which wins?"                                   | Upgrade products     |
| Test       | "Do NOT buy unless it passes..."                | Quality products     |
| Question   | "Going on vacation but worried about your cat?" | Pets/family          |

High-converting words: Game changer / You need this / The GOAT / Total lifesaver / Under $X / Satisfying

---

## Persuasive Phrases (use directly in VO)

- "Trust me on this." / "You have to try this."
- "Total game changer for [audience]." / "Literal game changer."
- "It makes your [X] feel brand new."
- "Best [X] upgrade I've ever made." / "I finally found the [X]."
- "Stop overpaying for [X]."

---

## Proof Types (pick one)

Visual proof (before/after) / Social proof (reviews/ratings) / Authority proof (professional endorsement) / Process proof (show the mechanism)

---

## CTA Closing Lines

| Type         | Example                                | Best for             |
| ------------ | -------------------------------------- | -------------------- |
| Limited deal | "Grab this deal before it's gone."     | Active promotion     |
| Price anchor | "Under ten dollars."                   | High value-for-money |
| Social proof | "Thousands of 5-star reviews."         | Well-reviewed        |
| Functional   | "Never run out of power again."        | Functional           |
| Emotional    | "Movie nights will never be the same." | Premium/emotional    |

> "Link in bio" can go at the end, but isn't required. Emotional/functional closings can stand on their own.


### references/electronics.md

# Electronics & Tech — UGC Ad References

> Real TikTok ad prompts for consumer electronics, audio gear, peripherals, and tech accessories.

---

## JBL Charge 6 · ASMR Product Close-Up Flow · No-Voiceover Showcase

**Product**: JBL Charge 6 | Waterproof speaker | Passive radiators | Braided mesh | Strap loop
**Routine**: Pure ASMR product showcase — texture, water test, bass demo, zero voiceover
**BGM**: Strong-rhythm Funk/Pop or beat-synced drums. Music IS the content

```
(No voiceover — music + sound effects only. Text overlays: "Charge 6 / Link in Bio" at end.)

(0-2s) [LOGO REVEAL]
Extreme close-up of the orange/red JBL logo on the speaker face. Camera rapidly zooms out to reveal the full speaker.
SFX: Whoosh (zoom-out) + BGM heavy downbeat.

(2-4s) [TEXTURE ASMR]
Close-up of the braided mesh grille. Fingernail quickly scrapes across the weave — rough, tactile texture.
SFX: Scraping sound + BGM rhythm.

(4-6s) [BASS WATER TEST]
Show the side passive radiators (the vibrating discs). Pour a little water on the radiator. Play heavy bass — water droplets explode and dance off the surface.
SFX: Deep bass boom + water splash.

(6-8s) [WATERPROOF TEST]
Dump an entire cup of water directly onto the speaker. Or submerge it in a full sink. Slow-motion for the splash moment. Speaker keeps playing.
SFX: Plunge / splash sound.

(8-10s) [STRAP SPIN]
Hook a finger through the strap loop. Spin the speaker in the air — one full rotation showing the strap's strength.
SFX: Wind swish.

(10-12s) [PLAY BUTTON]
Close-up of the raised rubber buttons on top. Thumb presses the play button firmly.
SFX: Tactile click + music volume jumps louder.

(12-15s) [HERO SHOT]
Speaker sitting on outdoor grass or rocks. Golden sunlight. Text: "Charge 6 / Link in Bio."
SFX: BGM closes out.
```

**Breakdown**:

- Hook: Extreme close-up → zoom-out reveal — the visual surprise of scale
- Wow Moment: Water droplets dancing off the passive radiator during bass — mesmerizing physics
- Sound Strategy: No voiceover. BGM IS the product demo (it's a speaker). ASMR textures between beats
- Key Takeaway: Speakers should be demonstrated through their sound. The water test serves double duty: proves waterproofing AND creates a viral visual moment

---

## JBL Charge 6 · Desk Setup/Review Flow · Pain Point Hook

**Product**: JBL Charge 6 | Portable speaker | Powerful bass | Compact
**Routine**: Desk setup upgrade — bad sound → new speaker → bass wow
**BGM**: Lo-fi / Chill Hop. Conversational voice
**Character**: American male/female, casual. Friendly chatting tone, medium pace
**Setting**: Computer desk with monitor, ambient/LED lighting

```
Voiceover: "My desk setup was almost perfect, but the sound quality? Absolutely terrible. So I finally picked up the JBL Charge to fix that. It's the perfect size. Not too big, but looks super clean on the desk. But the sound? Game changer. The bass is insane for something this portable. Best desktop speaker upgrade ever. Grab yours at the link in my bio!"

(0-3s) [HOOK — Bad Sound]
Computer monitor or laptop playing audio. Thin, tinny, awful sound. Person nearby shaking head or covering ears.
SFX: Deliberately bad/thin audio playback.

(3-6s) [UNBOXING]
A delivery box appears on the desk. Quick slice open. Pull out the brand new JBL Charge.
SFX: Box cut + product reveal.

(6-9s) [PLACEMENT — Aesthetic Fit]
Place the speaker below/beside the monitor. Perfect size match. Close-up of the speaker against the desk setup.
SFX: Gentle placement.

(9-12s) [BASS WOW MOMENT]
Press the play button. The side passive radiators VISIBLY shake. Camera shakes slightly to convey the bass impact.
SFX: Bass hits hard — the speaker's actual output is the demo.

(12-15s) [PORTABILITY TEASE + CTA]
Pick it up as if heading out — or show it's not just a desk speaker.
SFX: Lo-fi BGM continues, fades.
```

**Breakdown**:

- Hook: "Almost perfect" desk setup — relatable for the desk-obsessed TikTok audience
- Wow Moment: Passive radiators visibly vibrating + camera shake = bass is REAL
- Sound Strategy: Lo-fi BGM. The thin-to-full audio transition is the core proof
- Key Takeaway: "Desk Setup" is a massive North American TikTok content vertical. Showing the speaker IN the setup context is more effective than isolated product shots

---

## Devialet Mania · Minimalist Luxury Flow · Premium Hook

**Product**: Devialet Mania | High-fidelity portable speaker | Spherical design | 360-degree stereo | Built-in Alexa | IPX4
**Routine**: Luxury unboxing → bass close-up → premium placement
**BGM**: Silent opening, then cinematic bass-heavy music explodes mid-video
**Character**: Calm, deliberate. Voice slightly slow and deep — luxury tone
**Setting**: Clean, modern interior. Minimalist aesthetic

```
Voiceover: "Stop buying cheap speakers. This is the Devialet Mania. It's high-fidelity audio you can carry anywhere. Just look at those woofers move. Three-sixty-degree stereo sound, smart adaptation, and built-in Alexa. Luxury sound, worth every penny. Check the link in my bio."

(0-3s) [HOOK — Premium Unboxing]
Smoothly lift the lid off the Devialet box. Close-up: the alien-looking spherical speaker revealed. Finger traces the metal surface.
SFX: Soft box opening + finger on metal.

(3-8s) [BASS DEMO — Woofer Close-Up]
Press play. Instant cut: side-mounted woofers vibrating VIOLENTLY. Camera shakes slightly. Show the carry strap.
SFX: Deep bass explosion + BGM kicks in here.

(8-12s) [LIFESTYLE — Premium Context]
Carry the speaker to a balcony or poolside (IPX4 splash context). Close-up of the metal logo's premium finish.
SFX: Cinematic BGM continues.

(12-15s) [HERO SHOT + CTA]
Speaker sitting on a clean surface. Looks impossibly premium. Text: "Link in Bio."
SFX: BGM resolves.
```

**Breakdown**:

- Hook: "Stop buying cheap speakers" — positions the product as the grown-up choice
- Wow Moment: Woofers vibrating violently — pure physics on display
- Sound Strategy: SILENCE → bass explosion. The contrast IS the demo. Slow, deep voice matches the luxury positioning
- Key Takeaway: Luxury products need SLOW movements, CLOSE shots, STABLE camera. No rush, no frenzy. Let the design and sound quality create desire. "Worth every penny" reframes the high price as justified

---

## Logitech MX Master · Desk ASMR Unboxing Flow · No-Voiceover Showcase

**Product**: Logitech MX Master 3S | Silent clicks (90% less noise) | MagSpeed scroll wheel | Multi-device Flow
**Routine**: Pure ASMR unboxing → feature showcase. No voiceover — sounds sell
**BGM**: None for first 9s (ASMR only). Lo-fi/Jazz BGM enters at 9s for the Flow feature
**Character**: POV hands on desk
**Setting**: Clean desk setup, atmospheric side-lighting highlighting metal textures

```
(No voiceover. Text overlays: "90% Less Noise" at 7s, "Mouse Upgrade" at 9s, "Best Investment." at 12s)

(0-2s) [ENTRANCE]
Carrying the small Logitech box. Quick walk to the desk. Place the box down with a soft thud.
SFX: Footsteps (Tap-Tap) + box thud.

(2-5s) [UNBOXING ASMR]
Rapid unboxing: tear the seal strip, pop the lid, pull out the mouse.
SFX: Seal tear (Riiip) + lid pop + mouse reveal whoosh.

(5-7s) [SCROLL WHEEL — Signature Sound]
Place mouse on desk pad. Fingers caress the metal MagSpeed scroll wheel. Flick it — it free-spins silently at high speed.
Camera: Extreme close-up with side-light catching the metal sheen.
SFX: Metal wheel spinning (Zzzzzzz) — THE signature MX Master sound.

(7-9s) [SILENT CLICKS — Key Selling Point]
Fingers on left/right buttons. Click several times deliberately.
Text overlay: "90% Less Noise"
SFX: Extremely muffled, soft thuds (Thump-Thump) — contrast with typical loud clicks.

(9-12s) [FLOW — Multi-Device]
Camera pulls back: two screens (laptop + iPad). Mouse cursor moves seamlessly from one screen to the other (Logitech Flow feature).
Text overlay: "Mouse Upgrade"
SFX: Lo-fi/Jazz BGM enters + keyboard typing sounds.

(12-15s) [VIBE — Productive Satisfaction]
Hands on mouse. Rapid window switching on screen (showing efficiency). Lean back in chair, satisfied.
Text: "Best Investment."
SFX: BGM continues + keyboard clicks.
```

**Breakdown**:

- Hook: Walking in with a small box — the reveal builds anticipation
- Wow Moment: MagSpeed wheel free-spinning silently — it's ASMR gold
- Sound Strategy: Pure ASMR for 9 seconds (unboxing, scrolling, clicking). BGM enters only for the lifestyle section. The SILENCE of the clicks is the audio proof
- Key Takeaway: "Desk Setup" aesthetic sells peripherals. The scroll wheel sound is an instantly recognizable signature. The Flow feature needs a two-screen setup to demonstrate properly

---

## Logitech MX Master 3S · Desk Setup Pain Point Flow · Before/After Sound Comparison

**Product**: Logitech MX Master 3S | Silent, MagSpeed scroll, multi-device
**Routine**: 5-segment — noisy desk → silent upgrade
**BGM**: None. Sound comparison IS the content

```
Voiceover: "My desk setup was almost perfect. But the sound? Absolutely terrible. Every click driving me insane. 90 percent less noise. The scroll wheel is butter. And it switches between my laptop and iPad like magic. Best desk upgrade I've ever made. Grab yours at the link in my bio."

(0-3s) [HOOK — Unboxing]
Drop package on desk. Quick unboxing — rip, pop, pull out mouse.

(3-5s) [PROBLEM — Noise]
Cheap mouse clicking loudly — harsh plastic clicks.

(5-11s) [DEMO]
New mouse on felt desk pad. MagSpeed wheel spins silently. Buttons barely audible. Mouse flows between screens.

(11-13s) [PROOF]
Leaning back relaxed, hands on mouse, productive workflow.

(13-15s) [CTA]
Mouse on desk pad, soft ambient light.
```

**Breakdown**:

- Hook: "Almost perfect" desk setup — relatable for tech enthusiasts
- Wow Moment: MagSpeed wheel silent free-spin
- Sound Strategy: Loud vs silent click comparison. Sound IS the feature being sold
- Key Takeaway: "Desk Setup" framing + sound comparison = mouse upgrade content formula

---

## Razer Kraken V4 · Speed-Edit Unboxing Flow · No-Voiceover Showcase

**Product**: Razer Kraken V4 | Memory foam ear cushions | RGB lighting | Detachable mic
**Routine**: Ultra-fast beat-synced unboxing — all visual, no voiceover
**BGM**: 90s Old School Hip Hop — beat-synced cuts
**Character**: Cute American female KOL, expressive
**Setting**: Window with outdoor view background, then gaming desk

```
(No voiceover. Music-driven edit.)

(0-2s) [FLOATING UNBOX]
Hand holds the box against a window with scenery outside. Hand releases — box drops... instant cut to the next shot before it lands (gravity-defying transition).
SFX: Whoosh (wind sound).

(2-4s) [REVEAL — Speed Peel]
Ultra-fast tear off protective film. Pop open the lid.
SFX: Film tear (Riiip) + box pop.

(4-6s) [COMFORT — Memory Foam]
Pull out the headset. Both hands squeeze the ear cushions (Memory Foam). Show the bounce-back softness.
SFX: Foam squish sound.

(6-8s) [RGB AWAKENING — Wow Moment]
Headset is black/off. Press the power button — RGB logo or ring light IGNITES. Room dims slightly to showcase the glow.
SFX: Power-on sound (electronic hum) + electrical buzz.

(8-10s) [POV — Putting On]
Hold the headset with both hands, lower it toward camera (viewer POV — as if putting it on them). Screen blurs briefly to signify entering the gaming world.
SFX: Bass drop.

(10-12s) [MIC CHECK]
Snap on the detachable microphone. Flick the mic tip with a finger.
Text overlay: "Mic Check"
SFX: Mic tap-tap sound.

(12-15s) [HERO SHOT]
Headset displayed on a monitor or headphone stand. RGB breathing slowly. Camera slowly pulls back.
SFX: BGM outro.
```

**Breakdown**:

- Hook: Gravity-defying box drop transition — visually unique and scroll-stopping
- Wow Moment: RGB ignition — the dark-to-glow transformation
- Sound Strategy: Beat-synced Hip Hop drives the pacing. Every cut lands on a beat. SFX are percussive (snap, tap, squish)
- Key Takeaway: Gaming peripherals sell through VISUAL energy and beats, not specs. The POV "putting on" shot creates immersive ownership feeling. Mic check is a fun functional demo

---

## SwaggWood USB-C Cable 5-Pack · Comparison/Destruction Flow · Battle Hook

**Product**: SwaggWood Braided USB-C 5-Pack | 3ft+6ft+10ft | Nylon braided | 60W fast charging
**Routine**: Old vs new battle — destruction + abundance
**BGM**: Phonk / "Sigma Face" heavy bass music. Dead silence for old cable, then bass DROP for new

```
Voiceover: "Which wins? Your cable: messy and weak. SwaggWood five-pack! Three feet, six feet, ten feet! Charge ANYWHERE. Unbreakable. Sixty-watt fast charging. Never run out again. Link in bio."

(0-2s) [HOOK — Split Screen Battle]
Left hand: yellowed, fraying old cable. Right hand: the 5-pack of silver braided SwaggWood cables.
Text: "Which wins?"
SFX: Dead silence or cricket chirps.

(2-4s) [OLD CABLE — Pathetic]
Close-up of the old cable: bent at weird angles, tangled into a knot.
SFX: Sad trombone / "Womp Womp."

(4-5s) [TRANSITION — Toss]
Throw the old cable off-screen.
SFX: Bass buildup begins.

(5-7s) [NEW CABLES — Drop Sequence]
Pull cables out one by one like dealing cards, toss each on the desk — 1, 2, 3, 4, 5. Silver braided texture close-up.
Text: "SwaggWood 5-Pack"
SFX: BGM EXPLODES (DUM-DUM-DUM) at the drop.

(7-9s) [LENGTH DEMO]
Short cable plugs into laptop (3ft). Then the LONG cable (10ft) — person walks to the far side of the room, phone still charging.
SFX: Beat-synced cuts.

(9-11s) [DURABILITY TEST]
Yank the braided cable hard — zero damage. Or scrape the cable sheath with scissors — no marks. Close-up of reinforced connector.
SFX: Metal scraping ASMR + BGM continues.

(11-13s) [FAST CHARGING]
Plug into phone. Close-up screen: fast-charge lightning bolt icon appears.
SFX: Electrical charge sound / notification.

(13-15s) [ABUNDANCE — Everywhere]
Toss one cable on the bed, one in the car, one on the desk, one on the couch, one in a bag. Final shot: all 5 cables spread on dark surface, silver gleaming.
Text: "Never run out again. Link in bio."
SFX: BGM outro.
```

**Breakdown**:

- Hook: "Which wins?" battle format — TikTok's most engaging comparison structure
- Wow Moment: 10ft cable stretched across the room while still charging
- Sound Strategy: Dead silence for old cable → Phonk bass explosion for new. The audio transition IS the argument
- Key Takeaway: 5-pack creates "abundance" visuals — cables everywhere = you'll never need to buy again. The scatter-everywhere ending is the value proposition made visual

---

## USB-C Cable 5-Pack (Alternate Script) · Comparison Flow · Battle Hook

**Product**: 5-Pack Braided USB-C | $9.99 | 3ft+6ft+10ft | 60W fast charging
**Routine**: Direct comparison battle
**BGM**: Problem = comedy SFX → Demo = BGM Drop

```
Voiceover: "Your cable versus this. Which wins? Weak. Messy. Dead in a month. Five cables, three feet to ten feet. Nylon braided, sixty-watt fast charging. Put one everywhere — bed, car, desk, bag, couch. Unbreakable. Never run out again. Link in bio."

(0-3s) [HOOK]
Split screen — left: yellowed fraying cable. Right: silver braided pack.

(3-5s) [PROBLEM]
Old cable bent, tangled knot.

(5-11s) [DEMO]
Toss old cable. Pull out 5 braided cables one by one. Silver texture close-up. 10ft stretches across room, still charging.

(11-13s) [PROOF]
Yank cable hard — zero damage. Reinforced connector close-up.

(13-15s) [CTA]
5 cables spread on dark desk, silver shining.
```

**Breakdown**:

- Hook: Split screen comparison + "Which wins?" — TikTok high-conversion format
- Wow Moment: 10ft cable reaching across the room while charging
- Sound Strategy: Comedy SFX for old cable, BGM drop for new
- Key Takeaway: 5-pack quantity = "put one everywhere" abundance narrative

---

## DJI Mic Mini · Audio Before/After Flow · Quality Shock Hook

**Product**: DJI Mic Mini | 10 grams | Magnetic clip-on | Noise cancellation | 48-hour battery | Charging case
**Routine**: Bad audio vs good audio — instant transformation
**BGM**: None. The audio quality difference IS the entire demo
**Character**: Content creator, American. Starts far from camera (bad audio), then close-up (good audio)
**Setting**: Room with some reverb (to exaggerate bad audio), then controlled close-up

```
Voiceover: "Stop ruining your viral videos with audio that sounds like garbage. Snap on the DJI Mic Mini. Instant pro quality. It weighs ten grams, fits in your pocket, and kills background noise dead. Forty-eight-hour battery life. The best investment for creators. Link below."

(0-3s) [HOOK — Bad Audio Disaster]
Standing far from the camera in a room corner. Red text overlay: "PHONE MIC (X)"
SFX: Hollow, echoey, buzzy audio quality — deliberately terrible.

(3-6s) [TRANSFORMATION — Good Audio]
Instant cut to close-up. Finger points to the tiny DJI Mic Mini on shirt collar. Green text: "DJI MIC MINI (checkmark)"
SFX: INSTANT switch to rich, clear, warm audio — the contrast is shocking.

(6-10s) [SIZE + NOISE KILL]
1. Place the mic next to a coin — showing how incredibly small it is. 2. Stand near a loud fan/outdoor noise, press the button — background noise vanishes.
SFX: Background noise → dead silence (noise cancellation proof).

(10-15s) [CHARGING CASE + CTA]
Place the mic back in its charging case. Lid clicks shut with a satisfying snap. Show the full kit. Point down. Text: "UPGRADE NOW."
SFX: Case click (crisp closure sound).
```

**Breakdown**:

- Hook: Deliberately bad audio is JARRING — viewers physically react to it
- Wow Moment: The instant audio quality switch — the product proves itself in real-time
- Sound Strategy: Zero BGM. The audio quality comparison IS the sound design. Any music would dilute the proof
- Key Takeaway: Audio products MUST be demonstrated through their actual output. The bad-to-good transition is the most honest demo possible. Coin size comparison is universally understood

---

## TP-Link AX1800 WiFi Router · Gamer Flow · Lag Pain Hook

**Product**: TP-Link Archer AX21 | 4 high-gain antennas | Beamforming | Wall-penetrating
**Routine**: Gaming lag pain → aggressive router reveal
**BGM**: Heavy Phonk rhythm
**Character**: American gaming/tech blogger
**Setting**: Cyberpunk gaming room with RGB

```
Voiceover: "Can't get WiFi in your bedroom? You need the Archer AX21. It features four high-gain antennas and Beamforming technology that actually focuses the signal towards your devices. It punches through walls for extensive coverage you can't get with basic routers. No more dead zones. Link in bio!"

(0-2s) [HOOK — Lag]
Game screen showing high ping (red numbers) or loading spinner.
SFX: Glitchy lag sound.

(2-8s) [PRODUCT REVEAL]
Router enters — 4 antennas standing tall with RGB backlighting. Flip antennas up. Whip zoom (extreme fast push-in).
SFX: Whoosh + Phonk BGM kicks in.

(8-15s) [SHOWCASE]
Single-hand hold. Glowing PC case behind. Confident energy.
SFX: Phonk beat continues.
```

**Breakdown**:

- Hook: Gaming lag is universally hated — instant emotional response
- Wow Moment: Whip zoom on the imposing 4-antenna router
- Sound Strategy: Phonk matches gaming aesthetic. Lag glitch sounds → clean beats = problem solved
- Key Takeaway: Gaming room setting auto-qualifies the tech audience. Physical antenna presence = visual power


### references/fashion.md

# Fashion & Apparel — UGC Ad References

> Real TikTok ad prompts for clothing and wearable products.

---

## Linen Blend Shirt · Try-On/Haul Flow · Excitement Hook

**Product**: Linen Blend Shirt | Breathable, textured fabric
**Routine**: Try-on haul — showing off a new purchase with infectious excitement
**BGM**: Very low background music. Keep human voice loud and clear. Preserve fabric sounds (slapping, zipping) for authenticity
**Character**: Female blogger, energetic and expressive. Vacation vibe — the shirt looks expensive but feels comfortable
**Setting**: Living room with natural window light. Authentic home environment

```
Voiceover: "Oh my gosh, look at this texture! It's a linen blend but it is NOT scratchy at all! It's so breezy and cooling. I feel like I'm on vacation in Italy wearing this. The color is amazing. You need this for summer. Seriously, click the link!"

(0-4s) [HOOK — Fabric Reveal]
Blogger holds the shirt up against the window light, letting viewers see the fabric weave and texture. Expression is exaggerated excitement.
SFX: Natural fabric rustling.

(4-8s) [TEXTURE PROOF]
Roll up the sleeve, rub face against the shoulder fabric (proving it's not scratchy). Then flick the fabric with a finger to show the drape.
SFX: Fabric touch sounds add authenticity.

(8-11s) [FULL LOOK]
Untuck the shirt hem. Do a walking-with-the-wind move (or pretend to be at the beach). Show the full outfit in motion.
SFX: Footsteps + fabric flowing.

(11-15s) [CTA — Smile Close]
Adjust the collar facing camera. Flash a huge smile.
SFX: Natural room tone.
```

**Breakdown**:

- Hook: Pure excitement energy — "Oh my gosh" opener grabs attention through enthusiasm
- Wow Moment: Rubbing face on fabric (tactile proof that linen isn't scratchy)
- Sound Strategy: Minimal BGM. Human voice dominates. Fabric sounds = authenticity
- Key Takeaway: Tone must be exaggerated — lots of vocal inflection, like showing off a haul find. Big movements: tug the shirt, spin, lean into camera, step back. The bigger the gestures, the more engaging the video

---

## Compression Socks 3-Pack · Product Review Flow · Urgency Hook

**Product**: Compression Socks 3-Pack | 15-20 mmHg pressure | Thick material
**Routine**: Hands-on review with stretch test — proving quality through physical demo
**BGM**: None or very subtle. Voice-forward
**Character**: American female, 20-30s, sitting on bed. Casual, like unboxing a just-delivered package
**Setting**: Bedroom, natural daylight. Sitting on bed — feels like sorting through a fresh delivery

```
Voiceover: "Stop! Don't buy the wrong compression socks. You have to get these specifically. Look at the difference. The material on these is actually thick and the stretch is insane. They give you that perfect fifteen to twenty millimeter pressure. No swelling, no sliding down. If you stand all day or travel, this is the three-pack you need. It's linked right here."

(0-3s) [HOOK — Urgency Stop]
Sitting on bed or couch, clutching the big bundle of black compression socks. Serious/urgent expression, waving hand at camera.
SFX: Natural room tone.

(3-7s) [STRETCH TEST — Physical Proof]
Pull out one sock. Stretch it hard in both directions with both hands, then snap-release — it instantly bounces back to shape.
SFX: Elastic stretch sound + snap-back.

(7-11s) [ON-BODY DEMO]
Quick cut to wearing them. Pat the calf muscle. Pull the top band to show it doesn't dig into skin.
SFX: Patting sound on fabric.

(11-15s) [CTA — Bundle Close]
Grab the whole bundle again. Lean into camera.
SFX: Natural tone.
```

**Breakdown**:

- Hook: "Stop! Don't buy the wrong..." creates urgency and positions this as THE answer
- Wow Moment: Violent stretch test — compression socks all look the same, so the stretch is the differentiator
- Sound Strategy: Voice-only, no music. Feels like a friend urgently telling you before you make a mistake
- Key Takeaway: Hold a big handful of socks — the "bulk" visual communicates value. Stretch test is critical for compression products since they're hard to differentiate visually. Bedroom setting + natural light = authentic "just got my delivery" energy


### references/food-beverage.md

# Food & Beverage — UGC Ad References

> Real TikTok ad prompts for food and beverage products.

---

## Top Ramen Upgrade Hack · Recipe/Life Hack Flow · Curiosity Hook

**Product**: Top Ramen | $0.50 | Instant noodles
**Routine**: Recipe hack — upgrade cheap food into gourmet
**BGM**: Lo-fi Hip Hop or warm piano

```
Voiceover: "Let's upgrade this fifty-cent ramen. The secret? Mayo, garlic, and an egg yolk. Trust me on this. Mix it up until it's creamy and golden. Best late-night snack ever. You have to try this."

(0-3s) [HOOK — ASMR Unpackaging]
Rip open the Top Ramen packet. Pull out the noodle brick. Close-up: crispy texture of the dry noodle block.
SFX: Packaging tear (Riiip) + noodle brick crunch.

(3-7s) [THE HACK — Secret Ingredients]
Quick cuts: 1. Cooked noodles lifted from pot (no broth). 2. Stir in seasoning packet, a spoonful of mayo, a spoonful of minced garlic. 3. Drop a raw egg yolk right in the center.
SFX: Mayo squeeze (Squish) + egg yolk sliding in (Plop).

(7-11s) [MIXING — Visual Payoff]
Chopsticks pierce the egg yolk. Stir vigorously — noodles transform into thick, golden, sauce-coated creamy goodness.
SFX: Wet stirring sounds (thick and satisfying).

(11-15s) [EATING — The Finale]
Lift a massive chopstick-load of noodles, steam rising. Close-up of mouth slurping. Satisfied expression (or thumbs up if no face).
SFX: Slurp + "Mmm~" (satisfied sigh).
```

**Breakdown**:

- Hook: Curiosity-based ("upgrade this $0.50 ramen") — low barrier, high intrigue
- Wow Moment: Egg yolk breaking + noodles turning creamy golden
- Sound Strategy: Full ASMR — ripping, squishing, stirring, slurping. BGM stays quiet, food sounds dominate
- Key Takeaway: Recipe hacks perform well — viewers feel they learned something. "Trust me on this" builds parasocial trust

---

## Monster Rehab Tea + Lemonade 15-Pack · Bulk Haul Flow · Excitement Hook

**Product**: Monster Rehab Tea + Lemonade | 15-Pack | Non-carbonated, electrolytes, 25 cal
**Routine**: Bulk haul discovery — found-the-deal energy
**BGM**: Upbeat energy, light background
**Character**: American male, 20-30s, casual
**Setting**: Car interior POV (classic American TikTok format)

```
Voiceover: "Okay, I finally found the fifteen-pack of the best Monster flavor. This is the Rehab Tea and Lemonade. It's non-carbonated, packed with electrolytes, and only twenty-five calories. Literal game changer. Stop overpaying at the gas station. Grab the case right here before it's gone!"

(0-2s) [HOOK — Heavy Drop]
Slam the 15-pack box onto table or car seat. Quick zoom into the "Rehab" branding.
SFX: Heavy box thud.

(2-5s) [INTRO — Can Reveal]
Yank a single can from the box. Spin to show the yellow "Tea + Lemonade" label. Crack it open.
SFX: Crisp can-opening sound (PSSHH-CRACK!).

(5-10s) [FEATURES — Pour & Texture]
Pour into an ice-filled glass — smooth tea-colored liquid, no fizz. Or shake the can to show it's non-carbonated.
SFX: Liquid pouring over ice + ice rattling.

(10-15s) [CTA — Box Shot]
Camera pulls back to the full 15-pack. Finger taps frantically at bottom of screen (shopping cart area). Or slap the box to show it's stocked.
SFX: Tapping + energetic music swell.
```

**Breakdown**:

- Hook: "Finally found it" energy — scarcity + discovery = dopamine
- Wow Moment: Smooth pour into ice (visual contrast with typical fizzy energy drinks)
- Sound Strategy: Car environment is naturally intimate. Can-opening crack is the ASMR anchor
- Key Takeaway: Car POV is uniquely American TikTok — feels like spontaneous "just bought this" moment. "Gas station" anchors to real-life purchasing


### references/home.md

# Home & Living — UGC Ad References

> Real TikTok ad prompts for home appliances, furniture, and household items.

---

## Auto Egg Dispenser · Denial Hook · Before/After Comparison

**Product**: Auto Egg Dispenser | 24-egg capacity | Transparent design | Auto-rolling mechanism
**Routine**: Trash the old → satisfying new → fridge space comparison
**BGM**: Silent first 7s (ASMR rolling eggs), then light beat
**Character**: American male, 20-30s, casual
**Setting**: Kitchen, open fridge, bright lighting

```
Voiceover: "Stop wasting fridge space with those bulky cardboard cartons! This automatic dispenser is a total game changer — it's so satisfying to use and keeps your eggs organized and easy to reach. It holds twenty-four eggs and looks so much sleeker in your fridge. You need this! Link in my bio to grab yours!"

(0-3s) [HOOK — Trash the Old]
Standing in front of an open fridge. Holding an ugly, bulky, slightly torn cardboard egg carton. Disgusted frown. Aggressively toss it into a trash can or shove it off-screen.
SFX: Carton toss thud.

(3-7s) [ASMR DEMO — Rolling Mechanism]
Extreme close-up (ASMR): Place eggs one by one into the top tier of the transparent dispenser. Then remove one egg from the bottom — the eggs above smoothly roll down to fill the gap. Capture the gentle rolling and clicking sounds.
SFX: Eggs rolling + soft clicking (KEY ASMR moment — must be crisp).

(7-11s) [SPACE COMPARISON]
Smoothly slide the loaded dispenser into the fridge shelf. Deliberately place a large milk jug next to it — visual contrast showing how slim and space-efficient it is compared to the old carton.
SFX: Fridge shelf sliding.

(11-15s) [CTA]
Back to main shot. Casually pull one egg from the dispenser with one hand. Raise an eyebrow / smile at camera. Other hand points down to the link.
SFX: Egg rolling click.
```

**Breakdown**:

- Hook: Denial/anger ("Stop wasting...") + physical toss action — leverages loss aversion
- Wow Moment: Eggs rolling down to fill the gap — the ASMR sound is deeply satisfying
- Sound Strategy: Pure ASMR for the egg-rolling mechanism. No music during the key demo
- Key Takeaway: The egg-rolling ASMR is the entire sell. The milk jug comparison is clever — shows space savings without needing split screen

---

## Auto Egg Dispenser (Alternate Script) · Denial Hook · Before/After

**Product**: Auto Egg Dispenser | 24 eggs | Transparent
**Routine**: 5-segment denial hook
**BGM**: None for first 5s (ASMR), BGM at Demo

```
Voiceover: "Stop wasting fridge space with those bulky cardboard cartons! They're ugly, they fall apart, and they waste so much room. This automatic dispenser holds 24 eggs, keeps them organized, and looks so much sleeker in your fridge. It's so satisfying to use. You need this. Link in my bio."

(0-3s) [HOOK]
A hand shoves a bulky cardboard egg carton off the screen aggressively.

(3-5s) [PROBLEM]
Messy fridge interior, half-open carton taking up too much space.

(5-11s) [DEMO]
Eggs placed into sleek transparent dispenser. Last egg rolls down with a satisfying click. Dispenser slides into fridge — tons of space left.

(11-13s) [PROOF]
Side-by-side comparison — old carton vs new dispenser.

(13-15s) [CTA]
Finger taps the last egg rolling out, points to camera.
```

**Breakdown**:

- Hook: Denial + physical shove action
- Wow Moment: Egg rolling down with a satisfying click
- Sound Strategy: ASMR egg sounds dominate, BGM enters during demo
- Key Takeaway: Single environment (fridge area) maintains focus

---

## 150-Inch Projector Home Cinema · Build-Up Ritual Flow · ASMR-to-Explosion Arc

**Product**: 150-Inch Projector + Screen Setup | Home cinema experience
**Routine**: Silent ASMR build-up → explosive payoff at screen turn-on
**BGM**: ABSOLUTE SILENCE for first 11 seconds (only processed ASMR sounds). Epic cinematic music EXPLODES at 11s when screen lights up
**Character**: Two people for the build montage
**Setting**: Living room, evening/night. Main light source = the projector screen itself

```
Voiceover: (No traditional voiceover — actions and sounds tell the story. Optional text overlay at 15s: "Never Leaving Home.")

(0-3s) [THE BUILD — Giant Screen Arrival]
Two people carry the massive 150-inch screen frame into the room. Synchronized steps. Mount it on the wall — wide-angle low shot emphasizing the enormous size.
SFX: Heavy footsteps (Thud-Thud) + metal bracket click-clack (no music — pure physical weight).

(3-6s) [THE SETUP — Precision]
Close-up: the projector (black metal box) placed on the coffee table. Hands plug in power cable and HDMI.
Camera: Extreme close-up on the lens glass and metal housing.
SFX: Cable snap-in + fingers sliding over metal casing (ASMR precision feel).

(6-9s) [THE RITUAL — Snack Prep]
Pull open a drawer under the coffee table — neatly stocked with snacks and drinks. Pick up a can, finger hooks the pull tab.
Camera: Overhead shot of the stocked drawer.
SFX: Drawer slide + can crack open (Psshh-Crack! — most satisfying sound).

(9-11s) [THE TRIGGER — Power On]
Sink into an electric recliner sofa. Thumb presses the remote power button.
Camera: Side medium shot capturing the sofa wrapping around the body.
SFX: Leather compression + deep bass power-on thrum.

(11-15s) [VISUAL EXPLOSION]
150-inch screen BLAZES to life! Vibrant 4K game landscapes fill the entire wall. Room ambient lights change color in sync (Ambilight effect). Quick cuts synced to music.
SFX: BGM EXPLODES — epic cinematic or heavy bass trap. In-game combat/engine sounds layered in.

(15-18s) [IMMERSION]
Camera pulls back: silhouette in the glow-filled room, gaming with a controller, body swaying with the action. Text: "Never Leaving Home."
SFX: BGM continues at peak, then fades.
```

**Breakdown**:

- Hook: The sheer scale — two people carrying a 150-inch screen is physically impressive
- Wow Moment: Screen blazing to life at 11s — the silence-to-explosion audio arc
- Sound Strategy: 11 seconds of DEAD SILENCE with only hyper-processed ASMR (footsteps, metal, bubble sounds). Then BGM detonation. This contrast is the entire emotional architecture
- Key Takeaway: No voiceover needed — the ritual build-up creates anticipation naturally. The snack drawer is a lifestyle touch that makes viewers want the ENTIRE setup, not just the projector

---

## Samsung Q7F QLED TV · Night Cinema Vibe Flow · Lifestyle Hook

**Product**: Samsung Q7F QLED TV | 4K HDR | Vivid color reproduction
**Routine**: Night cinema atmosphere — arrival → screen-on wow → immersion
**BGM**: Late Night Lo-fi or heavy bass instrumental. Low, magnetic voice (like a late-night radio host)
**Character**: Male, relaxed evening persona
**Setting**: Living room at NIGHT. All main lights OFF. Only one corner floor lamp + TV screen as primary light source

```
Voiceover: "You finally turned your living room into a private cinema. The colors on this Samsung QLED are just... unreal. It's not just watching a movie, it's a whole experience. Movie nights will never be the same."

(0-3s) [ATMOSPHERE — Arrival]
Dim living room, single warm floor lamp. Person walks to the couch carrying a wine glass or snack bowl. Sits down slowly.
Camera: Fixed on coffee table level, capturing the full-body sit-down.

(3-8s) [SCREEN-ON — Color Impact]
Press remote — TV instantly lights up. Screen shows ultra-vivid 4K content (deep sea, neon city). Camera slowly pushes in (Slow Zoom) toward the screen, showcasing pixel-level detail.
SFX: Lo-fi beat begins.

(8-12s) [IMMERSION — Face Glow]
Shot from behind/beside the TV. The screen's light paints colors across the viewer's face. Relaxed, absorbed expression. Handheld camera with slight natural movement.
SFX: Lo-fi continues.

(12-15s) [CLOSE — Cozy Settle]
Return to opening wide shot. Person leans back, pulls a blanket up. Screen fades.
SFX: Music fades out gently.
```

**Breakdown**:

- Hook: "Private cinema" lifestyle framing — aspirational but achievable
- Wow Moment: Slow zoom into the TV showing vivid 4K — letting the color quality speak for itself
- Sound Strategy: Lo-fi creates intimate, late-night mood. Low magnetic voice matches the ambiance
- Key Takeaway: MUST shoot at night with lights off — the TV screen becomes the dominant light source, making colors pop dramatically. "Movie nights will never be the same" is an emotional CTA that doesn't feel like selling

---

## TP-Link AX1800 WiFi Router · Gamer Setup Flow · Pain Point Hook

**Product**: TP-Link Archer AX21 (AX1800) | 4 high-gain antennas | Beamforming | Wall-penetrating coverage
**Routine**: Gaming lag pain → router reveal → coverage proof
**BGM**: Heavy Phonk music with strong rhythm
**Character**: American gaming/tech blogger, energetic
**Setting**: Cyberpunk-style gaming room with RGB lighting

```
Voiceover: "Can't get WiFi in your bedroom? You need the Archer AX21. It features four high-gain antennas and Beamforming technology that actually focuses the signal towards your devices. It punches through walls for extensive coverage you can't get with basic routers. No more dead zones. Link in bio!"

(0-2s) [HOOK — Lag Pain]
Computer screen showing a game with high ping (red numbers) or a loading spinner. Frustrated reaction.
SFX: Glitchy lag sound.

(2-8s) [PRODUCT REVEAL]
The router appears — 4 antennas standing tall, looking aggressive with RGB glow. Flip the antennas up. Hit it with a whip zoom (extreme fast push-in).
SFX: Whoosh + Phonk BGM kicks in.

(8-15s) [HANDHELD SHOWCASE]
Single-hand hold of the router. Glowing PC case in background. Confident presentation.
SFX: Phonk beat continues, energetic.
```

**Breakdown**:

- Hook: "Can't get WiFi in your bedroom?" — universal household pain point
- Wow Moment: Whip zoom on the 4-antenna router with RGB backlighting
- Sound Strategy: Phonk music matches gaming/tech aesthetic. Glitch sounds for the lag pain
- Key Takeaway: Gaming room setting immediately qualifies the tech-savvy audience. The router's physical presence (4 antennas) IS the visual selling point — make it look imposing

---

## Amazon Basics Smart Bulb · Lazy Lifestyle Flow · Convenience Hook

**Product**: Amazon Basics Smart Bulb | Alexa-exclusive | Voice dimming | App control | Scheduling
**Routine**: Lazy pain point → voice control wow → away-from-home convenience
**BGM**: Calm, ambient. Voice-forward
**Character**: American male, 20-35, comfy home clothes. Facial expressions key: annoyed → relaxed → impressed
**Setting**: Living room / bedroom, evening. Warm lighting

```
Voiceover: "Still getting up to turn off your lights? You need this Amazon Basics smart bulb. It works exclusively with Alexa. No more manual switches! Just say, 'Alexa, dim the living room to fifty percent.' So cozy. You can even control them from anywhere or set schedules. Upgrade your space!"

(0-3s) [HOOK — Lazy Pain Point]
Lying comfortably on couch/bed, reading or scrolling phone. Look up at the annoyingly bright lamp. Visible reluctance — don't want to get up.
SFX: Natural room tone.

(3-7s) [INSTALL]
1. Hold up the Amazon Basics bulb box. 2. Screw the bulb into a lamp.
SFX: Screw-in click.

(7-11s) [VOICE CONTROL — Wow Moment]
Lie back on the couch. Without moving, say the voice command. Lamp smoothly dims — face relaxes into a satisfied smile.
Text overlay: 'Alexa, dim to 50%'
SFX: Smooth dimming hum.

(11-15s) [AWAY CONTROL]
Wearing a jacket, about to leave. Hold up phone showing the Alexa App. Tap once — lights turn off. Walk out.
SFX: App tap + light click off.
```

**Breakdown**:

- Hook: "Still getting up?" calls out the exact lazy moment everyone has experienced
- Wow Moment: Saying the voice command and watching the light respond — the hands-free magic
- Sound Strategy: Minimal BGM. The dimming transition sound IS the audio payoff
- Key Takeaway: Smart home products sell through the "before frustration → after ease" arc. The away-from-home control scene plants a secondary use case seed

---

## Frigidaire Mini Personal Fridge · Room Upgrade Flow · Excitement Hook

**Product**: Frigidaire Mini Fridge | 15-can capacity | 6 lbs | Stainless steel | 12V car adapter | Secure latch
**Routine**: Gaming/bedroom room upgrade — personal luxury
**BGM**: Chill/lo-fi. Metallic sounds prominent
**Character**: American male, 20-35, comfy home clothes. Enthusiastic energy
**Setting**: Gaming room or bedroom, ambient lighting

```
Voiceover: "This Frigidaire mini fridge is the ultimate room upgrade! It perfectly chills up to fifteen cans, or you can use it to keep your skincare fresh. It weighs only six pounds, has a secure latch, and includes a car adapter for road trips! Sleek stainless steel and super quiet. You absolutely need this!"

(0-3s) [HOOK — Cold Drink Grab]
Sitting in a gaming room. Excitedly open the black brushed stainless steel fridge door. Pull out an ice-cold can — crack it open with a satisfying pop. Take a sip, expression = pure enjoyment.
SFX: Fridge door click + can crack (Psshh) + sip.

(3-7s) [VERSATILITY — Quick Cuts]
1. Rapidly load cans inside (showing 15-can capacity). 2. Quick scene switch: place skincare serums and a jade roller inside instead.
SFX: Cans clinking + glass bottles settling.

(7-11s) [FEATURES — Action Chain]
1. Single-hand lift by the top handle (proving 6-lb weight). 2. Close-up: snap the door latch shut (crisp locking sound). 3. In the car: plug into the 12V power outlet.
SFX: Latch snap + car adapter click.

(11-15s) [CTA — Perfect Placement]
Fridge sitting quietly on a nightstand or in a car trunk. Satisfied pointing gesture at camera.
SFX: Whisper-quiet hum.
```

**Breakdown**:

- Hook: The cold can crack in a cozy gaming room — instant lifestyle aspiration
- Wow Moment: One-hand lift — 6 pounds feels impossibly light for a fridge
- Sound Strategy: Metallic sounds (door, latch, cans) create a premium feel. Emphasis on quietness at the end
- Key Takeaway: Dual-use positioning (drinks + skincare) doubles the target audience. Car adapter makes it a road trip essential — expands perceived value beyond just a "room accessory"

---

## Travel Mug · Test Hook · Shake Test Proof

**Product**: Travel Mug | 12oz | Screw-on lid | Silicone sleeve | Rubber bottom | 6h insulation
**Routine**: Violent shake test → rapid feature cuts → lifestyle close
**BGM**: Rhythmic Phonk with strong beat drops, synced to action cuts

```
Voiceover: "Do NOT buy a travel mug unless it passes the shake test. Screw-on lid, silent rubber bottom, and perfect grip. Fits right under my coffee machine. Keeps it hot for six hours. Perfect for commuters. Link in bio."

(0-4s) [HOOK — Shake Test Over Laptop]
Cup flipped upside down, shaken violently over a laptop keyboard. Not a single drop leaks out.
SFX: Aggressive shaking + silence (no drip = proof).

(4-9s) [FEATURE RAPID CUTS]
Quick cuts: 1. Screw-on lid tightened with a squeak. 2. Cup slammed on desk — silent rubber bottom, zero noise. 3. Hand grips the silicone sleeve.
SFX: Lid squeak + silent desk slam (contrast!) + grip squeeze.

(9-12s) [COFFEE MACHINE FIT]
Place cup under a capsule coffee machine — espresso pours in, fits perfectly underneath. Steam rising.
SFX: Coffee machine brewing + steam.

(12-15s) [CTA — Toss & Go]
Toss cup into backpack side pocket. Zip up and walk out the door.
SFX: Zipper + door close.
```

**Breakdown**:

- Hook: Shake test over a LAPTOP — the stakes make it visceral (risk of destroying electronics)
- Wow Moment: The silent desk slam — rubber bottom vs normal "clang" is a stark audio contrast
- Sound Strategy: Phonk beat synced to quick cuts. The squeak-silence-grip sound sequence is satisfying
- Key Takeaway: "Test format" hooks (Do NOT buy unless...) create standards that position the product as the only thing that passes. The coffee machine fit is a practical scene that viewers immediately map to their own kitchen

---

## Floral Outdoor Rug · Patio Transformation Flow · Visual Impact Hook

**Product**: Floral Outdoor Rug | Blue/white pattern | Non-slip backing | UV-resistant | Hose-washable
**Routine**: Instant transformation — throw → texture → cleaning → lifestyle
**BGM**: Summer vibes, upbeat and warm
**Character**: American male, 20-35, casual summer wear. Smile throughout — summer energy
**Setting**: Outdoor patio/deck, bright sunny day

```
Voiceover: "Transform your patio instantly with this stunning floral outdoor rug. It features a sturdy non-slip backing and high-quality, fade-resistant material. Spills or dirt? Just hose it down for effortless cleaning. Perfect for lounging outside or barbecues. Upgrade your outdoor space today."

(0-3s) [HOOK — The Throw]
Grab the rug's edge with both hands. Fling it forward — the rug unfurls beautifully in mid-air, landing perfectly flat on the patio.
SFX: Fabric whoosh + landing flap.

(3-7s) [TEXTURE + GRIP]
Kneel down, hand caresses the surface texture close-up. Stand barefoot on the rug and walk — close-up shows it grips the ground, zero sliding.
SFX: Fabric touch + bare feet on rug.

(7-11s) [EASY CLEAN DEMO]
Grab a garden hose. Spray the rug casually — water runs right off. Relaxed expression at camera.
SFX: Hose spray + water running.

(11-15s) [LIFESTYLE CLOSE]
Lounging on outdoor furniture placed on the rug. Cold drink in hand, enjoying the sun and the beautifully styled patio.
SFX: Summer BGM continues, fades.
```

**Breakdown**:

- Hook: The dramatic throw-and-unfurl is a physically impressive opening
- Wow Moment: Barefoot on the rug without it sliding — proves non-slip backing
- Sound Strategy: Summer-vibe BGM throughout. Water spray adds freshness
- Key Takeaway: Outdoor products need sunshine and lifestyle context. The hose-down clean is the convenience clincher. "Barbecues" anchors to American social life

---

## O-Cedar RinseClean Mop · Disgust/Satisfaction Flow · Fear Hook

**Product**: O-Cedar RinseClean Spin Mop | Separates clean water from dirty water | Foot-pedal spin
**Routine**: Dirty water shock → clean separation demo → floor result
**BGM**: Energetic rhythm. No music during the dirty water pour (let the disgust sound hit)
**Character**: POV hands / feet
**Setting**: Kitchen or bathroom floor, bright lighting

```
Voiceover: "Stop mopping with dirty water! That's just spreading germs. The O-Cedar RinseClean separates the clean from the dirty. Look at that dirt! And it never touched my floor. Game changer for pet owners. Grab yours below!"

(0-4s) [HOOK — Dirty Water Shock]
Show a regular mop bucket with murky, blackened water. A mop is about to go in — a hand BLOCKS it. Big red X overlay.
SFX: Alert buzzer / scratch sound.

(4-9s) [SOLUTION — Spin Demo]
Close-up: pour fresh water into the clean blue chamber. Foot stomps the pedal — mop head spins at high speed in the rinse basket (extremely satisfying rotation).
SFX: Clean water pour + high-speed spin whir (ASMR).

(9-12s) [DISGUST PAYOFF — Dirty Water Reveal]
Disassemble the mop bucket. Pour out the separated dirty black water into a toilet or sink. This is deeply satisfying and gross at the same time — proves the separation works.
SFX: Thick dirty liquid pouring (no music — let the sound hit).

(12-15s) [RESULT + CTA]
Mop glides across a wood floor. Behind it: a slightly damp, perfectly clean surface. Point to link.
SFX: Sparkle chime (Ding!) + light BGM return.
```

**Breakdown**:

- Hook: "Dirty water" realization — viewers suddenly question their own mopping habits
- Wow Moment: Pouring out the separated black dirty water — disgustingly satisfying
- Sound Strategy: Kill the music for the dirty water pour. Let viewers hear (and feel) the grime. Music returns for the clean result
- Key Takeaway: "Pet owners" callout targets a passionate niche. The dirty water pour is the content — it's what gets shared. Clean/dirty water separation is a concept that MUST be shown visually to be believed


### references/kitchen.md

# Kitchen — UGC Ad References

> Real TikTok ad prompts for kitchen appliances and cookware.

---

## Aeitto Nugget Ice Maker · 5-Segment · Identity Hook

**Product**: Aeitto Nugget Ice Maker | Pebble ice in 5 min | 55 lbs/day | Self-cleaning
**Routine**: 5-segment — identity hook → speed demo → iced coffee payoff
**BGM**: Silent for first 7s (pure ASMR), then BGM drop at coffee pour
**Character**: American male, 20-30s, energetic and excited, casual hoodie
**Setting**: Bright kitchen island, natural window light

```
Voiceover: "If you're obsessed with the 'good ice,' you need this nugget ice maker in your kitchen. It makes that crunchy, chewable pebble ice in just five minutes! It produces fifty-five pounds a day, has a self-cleaning mode, and it's a total game changer for iced coffee lovers. Grab this deal at the link in my bio before it's gone!"

(0-3s) [HOOK — ASMR Ice Shake]
Standing at a bright kitchen island, holding a jumbo clear glass overflowing with glistening nugget ice. Shake the glass hard at camera — loud, crisp ice-rattling sound. Excited expression, pointing at the ice.
SFX: Ice crashing and rattling (ASMR hero sound).

(3-7s) [SPEED DEMO]
Quick cut to the stainless steel ice maker on the counter. Pull open the ice drawer — pebble ice piled up like a mountain. Close-up inside the machine: ice nuggets rapidly dropping with a "plop-plop-plop" rhythm.
SFX: Ice dropping sounds (rapid-fire plops).

(7-11s) [FEATURE + COFFEE PAYOFF]
Close-up: fingers firmly press the "Self-Cleaning" button on the control panel. Quick cut: pour espresso and milk over the glass full of ice — gorgeous coffee marble swirl patterns bloom instantly.
SFX: Button click + liquid pour + BGM drops here.

(11-15s) [CTA — Satisfying Bite]
Back to main shot. Take a big sip of the iced coffee. Deliberately bite an ice nugget — audible crunch. Extremely satisfied expression. Free hand points excitedly at the link below.
SFX: Slurp + ice crunch (ASMR).
```

**Breakdown**:

- Hook: "The good ice" is American slang for pebble/nugget ice — instant identity recognition
- Wow Moment: Espresso + milk pouring over ice creating marble patterns
- Sound Strategy: First 7s = pure ice ASMR (no music). BGM drops at the coffee pour moment for emotional peak
- Key Takeaway: The deliberate ice crunch bite at the end triggers ASMR completion. Self-cleaning button press is a subtle but powerful "convenience" signal

---

## GE Profile Opal 2.0 Ice Maker · 5-Segment · Identity Hook

**Product**: GE Profile Opal 2.0 | $479 | Pebble ice, 24 lbs/day, self-cleaning
**Routine**: 5-segment with ASMR ice sounds
**BGM**: None for first 5s (ASMR), then BGM at Demo

```
Voiceover: "If you're obsessed with 'the good ice,' you need this. Tired of waiting hours for a few sad ice cubes? This makes crunchy, chewable pebble ice in just 5 minutes. 55 pounds a day, and it cleans itself. Total game changer for iced coffee lovers. Grab this deal at the link in my bio before it's gone."

(0-3s) [HOOK]
A spoon scoops up glistening nugget ice, dropping it into a glass with a satisfying crunchy sound.

(3-5s) [PROBLEM]
Empty ice tray flipped upside down — nothing falls out.

(5-11s) [DEMO]
Ice maker gleams on counter. Close-up of pebble ice pouring out. Perfect iced coffee being made.

(11-13s) [PROOF]
Ice falling into iced coffee, bubbles rising.

(13-15s) [CTA]
Person takes a satisfying sip, smiles.
```

**Breakdown**:

- Hook: Identity recognition ("the good ice") + ASMR ice scoop
- Wow Moment: Pebble ice pouring out of the machine
- Sound Strategy: ASMR ice sounds (no BGM) → BGM enters at Demo
- Key Takeaway: "The Good Ice" is a deeply American cultural reference — pebble ice from Sonic Drive-In is legendary

---

## SUMZZZ Pure Titanium Cutting Board · Fear/Health Hook · Material Comparison Flow

**Product**: SUMZZZ Pure Titanium Cutting Board | Medical-grade | Double-sided | Juice groove + garlic grinder
**Routine**: Health scare hook → material comparison → multi-feature demo
**BGM**: Quiet tension for first 6s, then rhythmic beat drops when titanium board enters
**Character**: POV hands only (close-up kitchen demo)
**Setting**: Kitchen counter, bright overhead lighting

```
Voiceover: "Stop! You're feeding your family microplastics every single day. Plastic boards shed, wooden boards mold — they're not safe. This is one hundred percent medical-grade titanium. No scratches, no germs, no odor. Juice groove, built-in garlic grinder, double-sided for raw and cooked. Upgrade your kitchen. Link below."

(0-3s) [HOOK — Microplastic Scare]
Close-up: knife scrapes hard across a scratched plastic cutting board. Visible plastic shavings pile up on the blade. Push the shavings toward camera.
SFX: Knife scraping — harsh, uncomfortable sound.

(3-6s) [PROBLEM AMPLIFIED]
Quick flash of a moldy black wooden board. Cut back to the knife blade covered in plastic shavings.
SFX: Tension undertone.

(6-10s) [SOLUTION — Titanium Entry]
A silver titanium board SLAMS onto the counter. Chef knife chops hard on it — zero marks left. Close-up of the pristine gleaming surface.
SFX: Heavy slam (BAM!) + chopping impacts + BGM rhythm drops here.

(10-13s) [MULTI-FEATURE DEMO]
Cut a juicy tomato — juice flows perfectly into the groove. Rub garlic on the grinder area — instant paste. Flip the board to show double sides.
SFX: Knife through tomato + garlic grinding.

(13-15s) [EASY CLEAN + CTA]
Rinse under faucet — water and residue slide right off. Hang on a wall hook. Point to shopping cart.
SFX: Water rinse (satisfying) + sparkle chime.
```

**Breakdown**:

- Hook: "Microplastics" health scare — taps into North American health anxiety = high click-through
- Wow Moment: Chef knife slamming titanium board with zero marks — visual invincibility
- Sound Strategy: Uncomfortable scraping for the problem → heavy slam + beat drop for the solution. The audio arc mirrors disgust → relief
- Key Takeaway: Material comparison triple (plastic sheds / wood molds / titanium = nothing) is a powerful narrative structure. The garlic grinder is a surprise bonus feature that adds "wow"

---

## SUMZZZ Titanium Cutting Board (Alternate Script) · Fear Hook · Compact Version

**Product**: SUMZZZ Pure Titanium Cutting Board | Double-sided | Juice groove + garlic grinder
**Routine**: Microplastic scare → titanium showcase
**BGM**: Rhythmic beat starting at titanium entry

```
Voiceover: "Stop! You're feeding your family microplastics every day! Plastic boards shed, wooden boards mold — they're unsafe! This is 100% medical-grade titanium. No scratches, no germs, no odor. Juice groove, garlic grinder, double-sided for raw and cooked food. Upgrade now! Link is below!"

(0-3s) [HOOK — Visual Scare]
Close-up: knife scrapes a scratched plastic cutting board, visible plastic shavings on blade, pushed toward camera.

(3-6s) [PROBLEM]
Quick flash: moldy black wooden board. Back to plastic-shaving-covered knife.

(6-10s) [SOLUTION — Impact Entry]
(BGM rhythm kicks in) Silver SUMZZZ titanium board slams onto counter. Heavy knife chops hard — zero marks, pristine surface gleams.

(10-13s) [FEATURES]
Cut a juicy tomato — juice stays in the groove. Rub garlic on grinder area — instant paste. Flip to show both sides.

(13-15s) [CLEAN + CTA]
Rinse under faucet — water slides right off. Hang on wall hook. Point to shopping cart below.
```

**Breakdown**:

- Hook: "Microplastics" — health anxiety drives clicks
- Wow Moment: Heavy knife on titanium = zero marks
- Sound Strategy: Uncomfortable scraping → satisfying slam + beat drop
- Key Takeaway: Fear-based hooks work especially well for kitchen/health products. The material triple comparison (plastic/wood/titanium) creates a clear hierarchy


### references/outdoor.md

# Outdoor & Sports — UGC Ad References

> Real TikTok ad prompts for outdoor gear, travel accessories, and fitness equipment.

---

## BigBlue 28W Solar Charger · Outdoor Narrative Flow · Pain Point Hook

**Product**: BigBlue 28W Solar Charger | $45.99 | Triple USB ports, waterproof, foldable
**Routine**: 5-segment outdoor narrative — dead phone → solar rescue
**BGM**: None. Nature ambient + gear sounds

```
Voiceover: "Stop worrying about a dead phone when you're off the grid! Your power bank died two days in. This 28-watt solar charger charges three devices at once using just the sun. Ultra-light, waterproof, folds down to fit right in your pack. Total lifesaver for camping. Never run out of power again. Link in my bio."

(0-3s) [HOOK — Dead Phone]
Hiker on mountain trail pulls out phone — dead screen. Frustrated expression.

(3-5s) [PROBLEM — Dead Power Bank]
Shake empty power bank, toss it aside.

(5-11s) [DEMO — Solar Magic]
Unfold solar panel in sunlight, snap onto backpack. Phone, power bank, GPS all charging while hiking.

(11-13s) [PROOF — Working]
Solar panel gleaming, green charging lights on.

(13-15s) [CTA — Sunset Close]
Golden sunset, hiker with charged phone smiles.
```

**Breakdown**:

- Hook: "Off the grid" is a North American outdoor buzzword
- Wow Moment: Solar panel snap-unfolding in sunlight
- Sound Strategy: Nature ambient only — wind, footsteps, gear clicks. Matches the outdoor authenticity
- Key Takeaway: Triple adjective rhythm "ultra-light, waterproof, folds down" has strong cadence. CTA uses scene closure ("Never run out of power again") rather than a sales push

---

## BigBlue 28W Solar Charger (Alternate Script) · Product Showcase Flow · Pain Point Hook

**Product**: BigBlue 28W Solar Charger | Triple USB, waterproof, foldable
**Routine**: Compact product showcase — feature-per-scene
**BGM**: None. Pure outdoor ASMR

```
Voiceover: "Stop worrying about a dead phone when you're off the grid! Triple ports — charge three devices at once. Ultra-light, waterproof, and folds down. Never run out of power again! Link in bio."

(0-3s) [HOOK — Unfold]
Quickly unfold the solar panel — snap it open flat in the sunlight.
SFX: Panel snap/click.

(3-8s) [FEATURE — Triple Charging]
Close-up: plug in two charging cables simultaneously (phone and power bank). Camera catches the phone screen lighting up "Charging."
SFX: Plug-in click.

(8-12s) [PORTABLE PROOF]
Close-up of the "BigBlue" logo. Fold it back up — only book-sized. Slip it easily into a backpack side pocket.
SFX: Folding sounds + zipper.

(12-15s) [CTA — Outdoor Shot]
Bright sunny outdoor wide shot (meadow or hilltop). Panel hanging on backpack, charging while walking.
SFX: Footsteps on trail.
```

**Breakdown**:

- Hook: Same pain point, different execution — faster, more product-focused
- Wow Moment: Phone screen lighting up "Charging" — instant visual proof
- Sound Strategy: Pure outdoor ASMR — snaps, zippers, footsteps
- Key Takeaway: This shorter version works for products where one key proof point (charging works) is enough

---

## Findway Ski Goggles · OTG Problem/Solution Flow · Glasses-Wearer Hook

**Product**: Findway Ski Goggles | OTG (Over The Glasses) design | Revo mirror lens | Anti-fog ventilation
**Routine**: Problem → OTG fit demo → performance test → durability test
**BGM**: None for first 8s. Wind sounds for outdoor feel
**Character**: Glasses-wearing skier/snowboarder
**Setting**: Indoor try-on → outdoor snow shots

```
Voiceover: "Stop jamming your glasses into goggles that don't fit. You're gonna break them. These feature the OTG design — Over The Glasses. Perfect fit, zero pressure. Revo mirror lens for high contrast, and the ventilation system kills fog instantly. Indestructible frame, pro quality, half the price. Get yours here."

(0-4s) [HOOK — Glasses Pain Point]
Person tries to put regular ski goggles over their eyeglasses — they jam, don't fit, awkward struggle. Text overlay: "Wear Glasses? Stop Scrolling."
SFX: Error buzzer sound.

(4-8s) [SOLUTION — OTG Demo]
Pull out the Findway goggles. Close-up of the side groove design (accommodates glasses temples). Smoothly slide them on over prescription glasses — perfect fit. Close-up: foam padding doesn't press on the glasses arms.
SFX: Smooth swoosh + buckle snap.

(8-12s) [PERFORMANCE — Vision & Anti-Fog]
POV through the goggles: snowy landscape seen through Revo mirror coating (high contrast, vivid colors). Breathe hard directly at the lens — fog appears then vanishes instantly.
SFX: Breath sound + crisp wind.

(12-15s) [DURABILITY + CTA]
Twist the goggle frame hard with both hands — it bends dramatically then snaps back to shape. Point to link.
SFX: Plastic boing/snap-back sound.
```

**Breakdown**:

- Hook: "Wear Glasses? Stop Scrolling" — laser-targeted audience filter
- Wow Moment: Smooth OTG slide-on over real glasses (proves the core claim)
- Sound Strategy: Silent first half for focus, wind sounds for outdoor credibility
- Key Takeaway: Niche pain points (glasses + goggles) create hyper-targeted virality. Fog test is essential visual proof. Frame twist test is the durability clincher

---

## French Connection Carry-On · Feature Discovery Flow · Travel Hook

**Product**: French Connection Carry-On | 4-in-1 back holder: cup holder, phone stand, USB/Type-C ports, bag hanger | 360-degree wheels | Expandable
**Routine**: Feature-by-feature discovery — each scene reveals a new surprise
**BGM**: Upbeat travel music, light and fun
**Character**: American female, 20-35, trendy airport outfit (oversized hoodie + joggers + cap + tote bag)
**Setting**: Indoor, well-lit, simulating pre-travel prep

```
Voiceover: "If you're traveling soon, you need this French Connection carry-on. It features an insane four-in-one back holder! A phone stand, a cup holder for your airport coffee, USB and Type-C ports to charge on the go, and a bag hanger! It's expandable and glides effortlessly on three-sixty-degree wheels. Literally obsessed!"

(0-3s) [HOOK — Stylish Entrance]
Main character in trendy airport outfit pulls the pink carry-on into frame, excitedly pointing at it.
Note: Show face + expressions throughout — "is this for real?!" surprise when revealing features.

(3-7s) [FEATURE 1 & 2 — Cup + Phone]
Quick cuts: 1. Pull out the cup holder, place a Starbucks in it. 2. Flip up the phone stand on the handle, mount phone.
SFX: Click-snap sounds for each mechanism.

(7-11s) [FEATURE 3 & 4 — Charging + Hanger]
1. Plug a charging cable into the USB port, connect to phone. 2. Hang a crossbody bag on the hidden hook.
SFX: Plug-in click + hook snap.

(11-15s) [MOBILITY — Spin & Go]
Single-hand 360-degree spin of the suitcase on the spot. Pull up the top handle, walk out of frame with style.
SFX: Smooth wheel rolling sound.
```

**Breakdown**:

- Hook: "If you're traveling soon" — immediately qualifies and creates timeliness
- Wow Moment: The 4-in-1 back holder — each feature reveal is a mini surprise
- Sound Strategy: Upbeat travel music. Mechanism click sounds punctuate each feature reveal
- Key Takeaway: Feature-discovery format keeps viewers watching for the next reveal. Starbucks is a deliberate lifestyle signal. The spin at the end is visually satisfying and demonstrates build quality

---

## Merach Stationary Exercise Bike · Home Fitness Setup Flow · Product Intro Hook

**Product**: Merach Exercise Bike | 80% pre-assembled | Merach App + Zwift sync | Magnetic resistance <25dB | 300lb capacity | Dual water bottle holders
**Routine**: Assembly → feature showcase → riding demo → easy storage
**BGM**: Energetic workout music, building intensity
**Character**: American female, 20-35, matching activewear (muted/Morandi tones)
**Setting**: Bright room with white walls, wainscoting, wood floors. Natural window light, warm-white tone

```
Voiceover: "The Merach stationary exercise bike! It comes eighty percent pre-assembled, and syncs straight to the Merach app and Zwift. The magnetic resistance is whisper-quiet, keeping noise under twenty-five decibels. And the reinforced steel frame holds up to three hundred pounds for a super stable ride. Plus, it has wheels for easy moving."

(0-2s) [HOOK — Roll In]
Both hands on the handlebars, using the bottom rollers to wheel the bike into the center of the frame.
SFX: Smooth rolling sound.

(2-5s) [SETUP — Quick Adjust]
Quick cuts: 1. Adjust the 4-way seat. 2. Place an iPad on the media holder — screen shows Merach App interface.
SFX: Seat lock click + iPad placement.

(5-9s) [FEATURES — Quiet + Accessories]
1. Place a water bottle in one of the dual holders. 2. Twist the red resistance knob close-up.
SFX: Bottle clink + knob turning.

(9-13s) [RIDING — Stability Demo]
Side view: fast pedaling, showing the frame is rock-solid — zero wobble or shake.
SFX: Energetic music peaks. Near-silent pedaling (proving the <25dB claim).

(13-15s) [STORAGE — Easy Move]
Dismount. Push the bike to a corner using the front transport wheels. Single-hand effort.
SFX: Quick roll + music fade.
```

**Breakdown**:

- Hook: Rolling the bike in = physical product presence immediately
- Wow Moment: The near-silent pedaling — proving the whisper-quiet claim through audio contrast
- Sound Strategy: Energetic music builds during riding, but the SILENCE of the bike itself is the key audio moment
- Key Takeaway: "80% pre-assembled" removes the biggest barrier for fitness equipment buyers. App sync (Zwift) signals modern tech integration. The easy-roll storage at the end addresses the "where do I put it?" concern


### references/pets-kids.md

# Pets & Kids — UGC Ad References

> Real TikTok ad prompts for pet products, kids' toys, and family items.

---

## Kaytee Ultimate No-Mess Bird Food · Problem/Solution Flow · Education Hook

**Product**: Kaytee Ultimate No Mess Bird Food | No hulls, no shells | Nuts & fruit blend
**Routine**: Problem education → product swap → visual result
**BGM**: None. Natural bird sounds as ambient soundtrack
**Setting**: Backyard, bird feeder area, natural daylight

```
Voiceover: "Birds throwing seeds everywhere? That's because they hate the cheap red fillers. Switch to Kaytee Ultimate. No hulls, no shells, just nuts and fruit. It attracts the colorful birds you actually want to see. Zero waste means zero rodents. Stop paying for dirt. Link here."

(0-5s) [HOOK — The Mess Problem]
Camera on the ground below a bird feeder — pile of discarded red seeds scattered everywhere. Big red X overlay.
SFX: Buzzer / error sound.

(5-9s) [PRODUCT SWAP]
Slam the Kaytee Ultimate bag onto the frame. Quick zoom into the "NO MESS" and "Nut & Fruit" text on packaging. Grab a handful — show: all sunflower seed kernels, peanuts, and dried fruit pieces.
SFX: Bag thud + seeds pouring (satisfying ASMR).

(9-12s) [VISUAL PAYOFF — Birds Feeding]
A cardinal or blue jay eating enthusiastically from the feeder — eating everything clean, no waste dropping.
SFX: Clear, cheerful birdsong.

(12-15s) [RESULT + CTA]
Clean ground below feeder — no mess, no rodent bait. Point to purchase link.
SFX: Cash register ding.
```

**Breakdown**:

- Hook: "They hate the cheap red fillers" — educates viewers on WHY the mess happens, not just that it does
- Wow Moment: Colorful birds (cardinal, blue jay) feeding — bird lovers can't scroll past this
- Sound Strategy: Natural bird sounds throughout. No music needed — birdsong IS the soundtrack
- Key Takeaway: "Zero waste = zero rodents" connects two problems with one solution. The education angle ("they hate cheap fillers") positions the viewer as newly informed, making them more likely to buy

---

## Benebone Wishbone Dog Chew · Pet Destruction Flow · Humor Hook

**Product**: Benebone Wishbone | Real bacon infused | Curved grip design | Ultra-durable
**Routine**: Problem (destroyed stuff) → solution → happy pet + happy owner
**BGM**: Funk/upbeat drums. Intersperse with dog chewing ASMR. Light and fun ending
**Character**: Dog owner, slightly exasperated humor ("finally found a solution")
**Setting**: Living room / home with dog

```
Voiceover: "Stop letting your dog eat your shoes. They're just bored. Give them a Benebone. Made with REAL bacon and tougher than rocks. Curved shape so they can actually hold it. Look at that grip. Hours of silence. Your furniture will thank you. Get it below."

(0-4s) [HOOK — Destruction Scene]
Show a chewed-up slipper or pile of destroyed plush toy remnants. Red X overlay. Cut to the dog's innocent, bored expression.
SFX: Alert buzzer / scratch sound.

(4-9s) [PRODUCT INTRO — Hardness Demo]
Slam the Benebone hard on the table/floor twice to demonstrate hardness. Close-up: "REAL BACON" text on packaging. Person holds it near their nose and makes an "mmm, smells good" expression.
SFX: Hard impact sounds (BANG! BANG!) + sniffing inhale.

(9-12s) [DOG USING IT — Design Showcase]
Toss the bone to the dog. Key shot: dog presses one end with a paw while the other end lifts up for easy chewing. Show the dog intensely focused on gnawing.
SFX: ASMR chewing sounds (crunch-crunch).

(12-15s) [HAPPY ENDING]
Dog peacefully chewing in the corner. Camera pans across intact furniture and shoes. Point to link.
SFX: Angelic choir / sparkle chime.
```

**Breakdown**:

- Hook: Destroyed shoes/toys — every dog owner relates instantly. The bored dog face adds humor
- Wow Moment: Dog gripping the curved bone with its paw — the design feature demonstrated naturally
- Sound Strategy: Funk beat creates playful energy. Dog ASMR chewing is surprisingly satisfying. Angelic choir at the peaceful ending = comedic payoff
- Key Takeaway: "REAL bacon" is the trust signal — dogs actually want this. The before/after (destruction vs peace) sells the outcome, not the product. "Hours of silence" is the real value proposition for owners

---

## Building Blocks 80-Piece Set · Parent Lifestyle Flow · Relatable Hook

**Product**: Building Blocks 80-Piece Set | Large pieces for small hands | Comes in zippered storage bag
**Routine**: Parent hack — "buy yourself 30 minutes of peace"
**BGM**: Light, cheerful ukulele or acoustic guitar
**Character**: Parent (voice), toddler (on camera). Warm, loving tone — chatting with friends
**Setting**: Living room floor, natural daylight. Low camera angle at child's eye level

```
Voiceover: "If you need thirty minutes of peace, this bag is your best friend. Eighty pieces, perfect size for little hands. Super easy to stack and pull apart. It helps with motor skills and keeps them busy away from screens. And the best part? Cleanup takes two seconds. Linked it for you guys!"

(0-4s) [HOOK — The Pour]
Dump the entire bag of blocks onto the carpet — blocks cascade out in a colorful avalanche. Child excitedly rushes over.
SFX: Blocks cascading out (satisfying clatter — this is the KEY ASMR moment).

(4-8s) [SMALL HANDS CLOSE-UP]
Close-up of toddler's chubby fingers grabbing a block and pressing it onto another. Show the bright colors and easy snap-fit.
SFX: Blocks clicking together.

(8-11s) [CREATIVITY & FOCUS]
Child builds a wobbly tall tower, then gleefully pushes it over (or show their focused, concentrating expression).
SFX: Tower tumble + child giggling.

(11-15s) [CLEANUP MAGIC]
Sweep all blocks back into the blue zippered bag. Pull the zipper shut. Lift and shake the bag — done.
SFX: Zipper pull + bag shake rattle.
```

**Breakdown**:

- Hook: "30 minutes of peace" — speaks directly to the parent's real desire, not the child's
- Wow Moment: The big pour — blocks cascading onto carpet is visually and audibly satisfying
- Sound Strategy: Block clatter ASMR is the hero sound. Light acoustic BGM stays under the natural sounds. Child laughter is authentic gold
- Key Takeaway: Film at LOW ANGLE (child's eye level) for intimate perspective. The zippered bag cleanup is the "parent hack" — it sells convenience. "Away from screens" hits the modern parenting guilt point without being preachy


---

## app-promo-guide

---
name: app-promo-guide
description: |
  Make software, app, website or SaaS promo videos (软件宣传片/产品演示) with motion graphics or AI video in a ChatCut project. Use even when ChatCut is unnamed. Physical-product ads use ugc-ad-guide.
user-invocable: true
---

# App Promo

Before intake: a cinematic multi-scene ad with cast and locations, or a named production method such as Higgsfield, uses `short-film-guide`; check account Workflow Skills first with workflow search (`manage_skill` list, source all) when available. Use this guide for software UI/MG promos; phone-shot physical-product UGC goes to `ugc-ad-guide`.

## What this skill covers

Create professional short promo videos for software products: SaaS, apps, and websites. Confirm the target duration with the user before scripting.

Two generation paths:

- **Motion Graphics (MG)** - Author segmented editable MG clips, TTS voiceover, background music, and timeline assembly. Best for high information density, text emphasis, and strict brand consistency.
- **Seedance 2.0** - Generate a one-shot AI video, up to 15s, with visuals, voiceover, and music. Best when visual impact matters most, a realistic scene texture is needed, and text requirements are light.

## Required inputs

Before production starts, collect:

1. **Product information** - Product name, main selling points, target audience, target platform, etc.
2. **Visual assets** - Logo (required), product screenshots, feature images, demo video.

The source can be either path. **Ask which path the user wants as the first step of Phase 1**:

- **A. Product website URL** - The agent uses Firecrawl to extract information and assets automatically.
- **B. User-provided materials** - The agent asks for product information and has the user upload assets.

## What shapes the promo

Before writing the script, align with the user on these dimensions:

- **Target platform + length + aspect ratio** - YouTube, Twitter, WeChat Channels, TikTok, etc.
- **Tone** - Premium, energetic, minimal, cinematic, etc. Do not copy vague user wording directly; turn it into specific direction using the system prompt's "Help the user clarify" technique.
- **Generation path** - MG or Seedance, based on asset type and style preference.
- **Audio driver** - TTS voiceover mode vs music-only beat-sync mode.
- **Narrative structure** - Introducing, Problem-Solution, Copy + UI Loop, Pure Visual Impact, Feature Deep Dive. See the narrative-mode table in Phase 2.

### Preset mode, if present

If the prompt context contains `<preset_directive>`, the user selected a preset from the template entry. The preset also provides these context variables, and **you must follow them** instead of bypassing them:

- **`<creative_guidance>`** - Creative direction template: style, narrative, visual tone. In Phase 2, adapt the script to this direction by writing a tailored version; do not freestyle.
- **`<execution_path>`** - Generation path identifier: MG, Seedance, etc. In Phase 3, follow this path and load the matching reference; do not ask the user to choose MG vs Seedance again.
- **`<reference_assets>`** - Internal production reference assets. In Phase 1, **do not register these in the asset library** because the user should not see them. In Phase 3, use them only as internal generation guidance (see the execution reference).

**What still needs user alignment** - The preset already fixes creative direction and execution path, but you still need to align on target platform if the preset did not specify it, duration, and product information confirmation.

## Flow

There are 3 phases. **You must get user confirmation at every key checkpoint before continuing**, unless the user explicitly asks you to run the whole process end-to-end without stopping. Key checkpoints:

- **Product information and assets** (end of Phase 1) - Is the information accurate? Are the selected assets correct?
- **Creative direction** (inside Phase 2, before writing the script) - Are platform, duration, tone, generation path, etc. aligned?
- **Full script** (end of Phase 2, before generation) - Is the script ready to generate?
- **Generation result** (end of Phase 3) - Is the result OK, or should it be iterated?

**Do not bundle multiple checkpoints into one reply.** Send one checkpoint per reply and wait for the user's response before moving to the next. Do not show product information + creative direction + script all at once and ask for one combined confirmation.

Upstream mistakes make downstream work useless: wrong product information -> wrong script; wrong script -> wasted generation credits.

### Phase 1 - Gather and align product info & assets

1. **Ask for the source path** - Use `<choices/>`; this is a classic two-option choices scenario. Write option labels in the user's conversation language. English example:

   ```
   Do you have a product URL, or would you rather upload assets directly?
   <choices options='["Send product URL","Upload assets directly"]'/>
   ```

2. **Path A: URL**
   - Call the `web-browser` skill once to extract branding + images + product information. See the Firecrawl command in `references/info-gathering.md`.
   - Extract the logo and product screenshots. See the logo extraction rules and data URI handling in `references/info-gathering.md`.

   **Path B: user-provided materials - collect everything in one widget flow**: uploaded assets (logo + product screenshots + feature images), product name, main selling points, target audience, target platform, and desired tone. Multi-dimensional inputs + file upload is the textbook widget case; do not split it into multiple rounds. See the `widget-forms` skill and load it before rendering the form.

3. **Download and batch-register assets into the asset library**. See `references/info-gathering.md`. **This step is a hard prerequisite for confirmation**: users cannot confirm assets they cannot see in the asset library, and text descriptions such as "img1: front view" are not a substitute. Unregistered assets are invisible to users and cannot be referenced for generation.
4. **Save the brand as this project's Design Style**. In a promo the brand _is_ the visual language, so it must live in the project's Design Style, not in chat text. Map `branding.colors` into `colors[]`, `branding.typography.fontFamilies` into `fonts[]`, and the extracted logo into `logos[]`, then call `manage_design_style` with `action: "create"`, named after the product. It auto-applies to the project, so every later MG inherits it through `designStyle: "core"`. **A promo with a known brand never goes through the catalog style picker** - presets are the fallback for a promo whose brand cannot be obtained at all. See the mapping and the fallback rule in `references/info-gathering.md`.
5. **Confirm product information, brand, and assets with the user**. Before confirming, make sure the assets render in the asset library.
   - Is the product description / target audience / main selling point accurate? Should anything be corrected or added?
   - Are the brand colors, fonts, and logo captured correctly? Name the saved Design Style and list what went into it, so a wrong extraction is caught here rather than after generation.
   - Are the logo and product images the right assets to use? Should any be replaced, removed, or added?

Preset reference assets inside `<reference_assets>` **must not be registered in the asset library**. They are internal production references. Use them only as internal generation guidance and do not show them to the user.

### Phase 2 - Plan and confirm script

1. **Align creative direction** using the five dimensions in "What shapes the promo". Ask only for key missing inputs and provide concrete choices. **If the preset provides `<creative_guidance>`, adapt to that direction; do not freestyle.**

   **Confirm creative direction with the user** - Platform, duration, tone, generation path, audio driver, and narrative structure must be aligned before moving to step 2 and writing the script.

2. **Choose narrative structure** based on available assets. In preset mode, follow the structure from `<creative_guidance>`:

   | Asset situation                     | Recommended structure  | Notes                                                                                        |
   | ----------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------- |
   | Multiple clear feature images       | **Copy + UI Loop**     | One-sentence intro -> Slogan -> Feature loop with alternating copy and visuals -> Logo + CTA |
   | Clear pain point to solve           | **Problem-Solution**   | Hook pain point -> Product appears -> Outcome after use -> CTA                               |
   | Product launch / homepage           | **Introducing**        | Logo + product name -> One-sentence positioning -> Core capability showcase -> CTA           |
   | UI design is the core selling point | **Pure Visual Impact** | Logo entrance -> Rapid multi-screen switching synced to music -> Slogan + CTA                |
   | One killer feature                  | **Feature Deep Dive**  | Hook + slogan -> Deep demo of the main feature -> Briefly cover other features -> CTA        |

3. **Write copy**. For detailed rules and examples, see `references/script-templates.md`:
   - **The first 3 seconds decide everything**. Use the PAS framework: Problem -> Agitate -> Solve.
   - **Word count guide**: 15s is about 30-40 Chinese characters or 25-35 English words; each sentence should be <= 10 Chinese characters or 8 English words.
   - **Say outcomes, not features**. **One idea per sentence**. **Read the full script aloud as a self-check**.
4. **Plan the storyboard** and show it to the user as a markdown table. See `references/script-templates.md` for format:

   ```
   | # | Time | Visual | Copy | Reference Asset |
   ```

   Each row: Visual (visual content + motion), Copy (on-screen text or voiceover), Reference Asset (`@Logo`, `@img1`, or mark pure MG as `-`).

5. **Confirm the full script with the user**. Generation consumes credits and is irreversible. Show the full User Script, then end the reply with `<choices/>` for the next step. Write option labels in the user's conversation language. English example:

   ```
   <choices options='["Generate it","Tweak the script","Try a different structure"]'/>
   ```

### Phase 3 - Generate visuals

Execute according to the generation path. In preset mode, route by `<execution_path>`; otherwise use the choice aligned with the user in Phase 2:

- **MG path** -> `references/execution-mg.md` for TTS mode, music-only beat-sync mode, brand injection, and timeline assembly.
- **Seedance path** -> `references/execution-seedance.md` for script-to-prompt conversion, reference images, and text-rendering precautions.

In preset mode, use `<reference_assets>` as internal guidance; do not route them through the asset library. Generation tools accept only project assets, not URLs, so describe in the prompt or brief what a preset reference should contribute instead of passing its URL.

**Confirm the generation result with the user** - Show the result and ask whether it is OK or should be iterated.

## Core principles

### Brand consistency

> **The video is a visual extension of the user's product, not an independent artwork.**

- Brand elements - colors, fonts, border radius, spacing, button styles, etc. - **must be extracted from the user's page or provided by the user**. Do not invent them.
- **The project's Design Style is where the brand lives.** Save it there in Phase 1 and let generation read it back; brand values that only exist in chat text reach nothing. `designStyle: "core"` injects nothing at all when the project has no Design Style, and it fails silently, so a promo that skipped the save step looks like it applied the brand while generating off-brand.
- All generation calls, MG or video, must use the same brand specification.
- MG prompts should pass only extracted brand elements + presentation content. Do not describe animation effects, layout methods, or visual-style design instructions.

### Asset rules

> **Always extract or obtain original images first. Screenshots are not a substitute for original images.**

- Logo -> must be extracted or provided by the user. **Never redraw it with AI.**
- Original images -> required for product images, feature images, and template previews. They are the core visual generation assets.
- Functional demo assets -> extract if available, including GIFs, videos, and animated previews.
- Page screenshots -> optional, only for showing the overall web interface.

**Usage rule**: Feature showcase -> use original images | Interface showcase -> use screenshots | Logo -> use the real logo.

### Pacing

**Fast pacing is the core trait of a promo.**

- One visual change every 2-3 seconds.
- 15s video: 6-8 change points. 30s video: 12-15 change points.
- A single MG should not exceed 3 seconds.

**Fast pacing does not mean fragmentation**: changes should stay around one theme, use rapid switching to reinforce the message, and keep the visual style consistent.

### Copy principles

- **The first 3 seconds decide everything.** Whether it is a pain-point hook, an "Introducing..." title, or a striking visual, the opening must create curiosity or desire.
- **Say outcomes, not features.** "Write smarter. Ship faster." beats "AI-powered writing assistant with style learning."
- **One idea per sentence.** Keep it short, forceful, rhythmic, and natural to say aloud.
- **Every second must earn its place.** A 15s promo has room for about 40 words; delete any sentence that does not add information or emotion.
- **The ending should close the idea, not hard-sell.** The CTA should be a natural conclusion. Do not introduce new information in the last 3 seconds.

### Less but better

Do not over-add motion effects or decorations. One right element beats three forced elements.

## Tools

- **Phase 1: information gathering** - `web-browser` skill (Firecrawl scraper) + `push_asset` for batch asset registration.
- **Phase 2: script planning** - reasoning + `<choices/>` to confirm the script; see the example at the end of Phase 2.
- **Phase 3: visual generation**
  - MG path: load `create-motion-graphics` for direct authoring. Pair it with `voice` for TTS /
    music and timeline edits.
  - Seedance path: `video-gen` (Seedance 2.0) + timeline edits.

## References

- `references/info-gathering.md` - Firecrawl command details, data URI logo handling, parallel download, batch registration.
- `references/script-templates.md` - Narrative-mode details, copywriting examples, storyboard table format.
- `references/execution-mg.md` - Full MG generation flow: TTS mode, music-only beat-sync mode, brand injection, examples.
- `references/execution-seedance.md` - Seedance prompt conversion, brand integration, text rendering.

## Error handling

| Scenario                    | Handling                                                                                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Firecrawl extraction failed | Retry with `--wait-for 5000`, `--country US`, or scrolling through `--actions`; if all fail, ask the user for screenshots or brand assets. |
| Logo extraction failed      | Ask the user to provide it manually. **Never redraw it with AI.**                                                                          |
| Style extraction incomplete | Use a default modern style plus the extracted brand colors.                                                                                |
| MG style inconsistent       | Check brand injection prompts, unify parameters, then regenerate.                                                                          |


### references/execution-mg.md

# Execution Path: Motion Graphics

A complete workflow for generating a video in Motion Graphics segments.

## Brand Integration

Every MG authored design must include the brand parameters extracted in Phase 1 so the result visually matches the product website:

- **Colors**: primary, accent, background, and text values from `branding.colors`.
- **Fonts**: font family from `branding.typography.fontFamilies`.
- **Corner radius**: borderRadius from `branding.spacing`.
- **Button/CTA styling**: if the MG contains buttons, use styles from `branding.components`.

Phase 1 must have saved the brand as the project Design Style (`manage_design_style` create, which applies it automatically). Direct authoring has no `designStyle` submission channel; include these values directly as design constraints and editable properties for `create-motion-graphics`.

Do not leave brand information only in chat text, or replace an existing brand with a catalog preset for a branded promo.

## MG Authoring Requirements

**Skill**: load `create-motion-graphics` for direct authoring.

- Feature-showcase MGs must use the extracted original images.
- Logo animations must use the extracted real logo.
- Directly author editable HTML or Remotion source files and import the entry with `push_asset`, then add it to the timeline and verify it using the direct-authoring skill.

---

## Mode A: TTS Voiceover Workflow (Default)

**Flow**: generate TTS → match visuals to TTS → background music → timeline assembly.

### A.1 Generate TTS

**Skill**: `voice`

1. Write copy by script section (Hook / Solution / Features / CTA).
2. Generate TTS by section or sentence for easier visual matching.
3. Obtain timestamps for each section and plan the visuals.

**Quality**: polished and professional, moderately paced, with room to breathe. Match languages: Chinese-language product → Chinese voiceover; English-language product → English voiceover.

### A.2 Generate Visuals

Generate an MG for each section according to the storyboard:

- TTS leads the content; visuals follow it.
- Plan each MG duration precisely from TTS timestamps.
- Match meaning: visuals should relate to the current narration.
- TTS need not run throughout; leave room to breathe.

### A.3 Background Music

**Skill**: `music`

Set volume to 0.2–0.3 (voiceover leads; music supports). Match the product's tone, fading in at the start and out at the end.

### A.4 Timeline Assembly

**Tools**：`edit_item` / `edit_track` / `manage_timelines`

Place MG visuals on an available video track. Put voiceover and music on separate audio tracks to avoid overwriting or mixing them on the same track.

- Align MG content changes with the meaning of the TTS.
- Use quick fades between clips (0.1–0.2s).
- Overlay exact text (feature names, CTA, URLs) in post-production.

---

## Mode B: Music-Only Beat-Sync Workflow

**Flow**: generate music → select a section → analyze beats → select key beat points → generate MGs → assemble the timeline.

### B.1 Generate Music and Select a Section

**Skill**: `music`

Choose a section with clear rhythmic variation, strong downbeats, and distinct beat points. Keep the original volume (no voiceover).

### B.2 Analyze Beats

```python
import librosa
y, sr = librosa.load('music.mp3')
tempo, beats = librosa.beat.beat_track(y=y, sr=sr)
beat_times = librosa.frames_to_time(beats, sr=sr)
```

### B.3 Select Key Beat Points

Do not sync every beat. Select the 8–10 most important points: opening (first visual impact), section transitions, climax, and ending (CTA).

### B.4 Author MGs

Implement BPM and key beat times in component timing when authoring MGs so the animation lands on the beat.

### B.5 Timeline Assembly

Use the same track-gravity layout rule above: MG-only visuals collapse to V1, and music-only audio collapses to A1.

Align MG start times precisely with the key beat points.

---

## Reference Examples

### SaaS Productivity Tool · 15s · TTS Voiceover

**Product**: project management tool | Brand colors: dark blue + white

```text
Reference images:
- @Image1: App Logo
- @Image2: Main dashboard screenshot
- @Image3: Kanban view screenshot
- @Image4: Analytics report screenshot

Voiceover: "Still drowning in sticky notes and scattered tasks? Meet ProjectFlow. One clean dashboard for everything. Drag, drop, done. Track your team's progress in real time. Ship faster, stress less. Start free today."

(0-3s) MG: Show text: 'Sticky notes? Scattered tasks?' Brand: #1E3A5F primary, #FFFFFF text.
(3-5s) MG: Show @Image1 logo. Brand: #1E3A5F bg, #FFFFFF text.
(5-9s) MG: Show @Image2 dashboard screenshot. Text: 'One dashboard for everything.'
(9-12s) MG: Show @Image3 kanban screenshot. Text: 'Drag, drop, done.'
(12-15s) MG: Show @Image4 analytics screenshot + logo. Text: 'Start Free', URL 'projectflow.com'.
```

**Pattern**: a text MG pain-point hook, screenshots with text overlays in the middle, and a CTA ending, using consistent brand colors throughout. Expose content and brand fields users may change as properties.

### Creative Design Tool · 15s · Pure Visual Impact

**Product**: AI design tool | Brand colors: purple + gradients

```text
Reference images:
- @Image1: App Logo
- @Image2: User creation 1
- @Image3: User creation 2
- @Image4: Editor interface screenshot

Voiceover: "Design without limits. One prompt, infinite possibilities. From concept to creation in seconds. This is DesignAI."

(0-3s) MG: Show @Image1 logo. Brand: #7C3AED primary, #E9D5FF accent.
(3-6s) MG: Show @Image2. Text: 'One prompt, infinite possibilities.'
(6-9s) MG: Show @Image3. Text: 'From concept to creation.'
(9-12s) MG: Show @Image4 editor screenshot. Text: 'Design without limits.'
(12-15s) MG: Show logo. Text: 'DesignAI', CTA 'Try Free'. Brand: #7C3AED primary.
```

**Pattern**: user creations as source material, minimal voiceover, and a major visual change every 3s, with one authored visual system maintaining consistency.


### references/execution-seedance.md

# Execution Path: Seedance 2.0

Seedance 2.0 can generate visuals, voiceover, and music in one generation, with a maximum duration of 15 seconds per generation. This document explains how to convert the Phase 1/2 results into Seedance input. For exact invocation and parameters, see the `video-gen` skill.

## Script -> Prompt

The narrative script from Phase 2 must be converted into a complete video-description prompt:

- Start with one sentence that defines the overall visual tone.
- If there is voiceover, include the full text as `Voiceover: "..."`.
- Describe visuals and sound by time range, such as `(0-3s)` and `(3-5s)`.
- Specify the product name and key appearance details.
- Put music requirements directly into the prompt: style, rhythm, and emotion.

## Brand integration

Write the brand information extracted in Phase 1 into the prompt. You can integrate it naturally into the scene, such as "deep navy background", or provide exact values directly, such as "brand colors: primary #1A2B3C, accent #4D5E6F", depending on context.

## Asset selection

Pass reference images to `submit_video` as project image assets (see the `video-gen` skill). Reference images should include the product images extracted and registered in Phase 1: logo, feature screenshots, UI images.

These reference images help Seedance understand the product appearance, UI style, and brand visuals so generation remains consistent with the references.

Preset-provided `<reference_assets>` are URLs that stay out of the asset library, and generation accepts only project assets; describe what they should contribute in the prompt instead.

**Logo note**: Seedance does not accept SVG. If the logo is SVG, convert it to PNG before passing it in. Include the logo as a reference image so it is more likely to be reproduced accurately in the generated video.

## Text accuracy

Seedance may render text incorrectly, such as missing letters or malformed spelling. When the prompt contains brand names, slogans, or other text, emphasize exact spelling in the prompt, for example: `The text "ChatCut" must be spelled exactly as shown.` Do not put complex text, such as long URLs or multiline feature descriptions, into the generated image; overlay it later with MG.


### references/info-gathering.md

# Asset Gathering Reference

Load this reference as needed. Do not execute every step in order by default. Decide which assets are needed from the current task goal, and gather only the necessary assets.

**Efficiency principle**: minimize tool calls. Use one Firecrawl call to get all information, download assets in parallel, and register assets in batch.

---

## URL gathering with Firecrawl

**Tool**: `web_browser` (ChatCut backend proxy)

Extract branding information and image lists in one call. Do not split this into multiple calls:

```ts
web_browser({
  url: "<url>",
  formats: ["branding", "images"],
  query:
    "Extract: product name, slogan, core features (each with title and one-line description), CTA text, target audience",
});
```

Returned data:

| Field                   | Content                                             | Typical use                          |
| ----------------------- | --------------------------------------------------- | ------------------------------------ |
| `branding.colors`       | Brand colors: primary, secondary, accent hex values | MG colors / Seedance style words     |
| `branding.uiComponents` | Gradients / button styles                           | MG background / button recreation    |
| `branding.typography`   | Fonts                                               | MG text                              |
| `branding.spacing`      | Border radius / spacing                             | MG card style                        |
| `branding.logo`         | Logo URL or data URI                                | Opening/ending; never redraw with AI |
| `images`                | Image URL list                                      | Visual assets                        |
| `data.json`             | Product name / slogan / selling points / CTA        | Copy planning                        |

### Fallback

If Firecrawl returns empty data, times out, or hits 403, retry with `waitFor: 5000, timeout: 60000` or `country: "US"`. If it still fails, use `actions` to scroll/load content or `execJs` to extract data.

---

## Brand -> Design Style

Whatever the source (scraped page or user-provided materials), the brand becomes this project's Design Style before any generation starts. Save it once with `manage_design_style` `action: "create"`; it auto-applies, and later MG submits pick it up through `designStyle: "core"`.

| Brand source                       | designSpec field                                                                                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `branding.colors`                  | `colors[]` - `role` says what the color is for (`primary`, `background`, `CTA button`), `value` is the hex                                                                           |
| `branding.typography.fontFamilies` | `fonts[]` - `role` `heading` / `body`, `family` is the CSS family                                                                                                                    |
| extracted or user-provided logo    | `logos[]` - the resolved logo URL, `role` `primary` / `wordmark` / `icon`                                                                                                            |
| product tone in one line           | `styleGuide` - one plain string, abstract tone only ("Modern, technical, confident."). Not an object, and never layouts, radii, fonts, or colors already carried by the fields above |

Border radius, spacing, and button styles have no designSpec field. Keep them for the MG brief's brand notes; do not stuff them into `styleGuide`.

Save what was actually extracted. Do not invent a color or a font to fill a role, and do not fold catalog-preset aesthetics into the brand.

**When the brand cannot be obtained** - no URL, extraction failed, and the user has no materials - say so, then fall back to the normal style alignment in `create-motion-graphics` (catalog presets). Do not silently substitute a preset for a brand the user expected you to use.

---

## Logo extraction

`branding.logo` can appear in three forms:

**HTTP URL** -> download directly with curl.

**data URI** (`data:image/svg+xml;utf8,...` or `data:image/svg+xml;base64,...`):

- A data URI is not a network address. It embeds file content directly inside a string.
- **Never** paste the full data URI into chat text, `Write` tool arguments, command-line arguments, or inline `node -e` scripts.
- If the current context already shows the `branding.logo` value, **do not copy it**. Fetch branding again, write the JSON to disk, then process it with the script.
- The only recommended flow:

First fetch branding, then write the full result to the workspace and extract with the script:

```ts
web_browser({ url: "<url>", formats: ["branding"] });
// Write the full returned JSON to ai-working/promo/branding.json with the Write tool.
```

```bash
node .claude/skills/app-promo-guide/scripts/extract-asset-from-json.mjs \
  ai-working/promo/branding.json \
  ai-working/promo/assets \
  logo \
  data.branding.images.logo \
  data.branding.logo \
  branding.images.logo \
  branding.logo
```

`extract-asset-from-json.mjs` tries these field paths in order. After finding the first string value, it processes it. If the value is a data URI, it first writes `<basename>.datauri`, then decodes it into a real file.

**Empty value** -> filter the `images` list for URLs containing "logo"; if still missing, ask the user to provide the logo.

**The logo must be registered as an asset and used in the video, such as opening or ending. Never simulate it by drawing text in MG code; that is AI redrawing.**

---

## Image / video download

Choose images with the video concept in mind: which image can be used in which part of the video? Product UI screenshots, feature demo images, and template preview images can all be useful; thumbnails, duplicates, and purely decorative backgrounds are usually unnecessary. Download only what you plan to use.

**Parallel download**: webp, png, jpg, mp4, and webm can all be used directly and do not need format conversion. Use absolute paths plus `-o` filenames to avoid path ambiguity:

```bash
mkdir -p $WORKSPACE_DIR/ai-working/promo/assets && \
curl -sLo $WORKSPACE_DIR/ai-working/promo/assets/screenshot1.webp "<url1>" & \
curl -sLo $WORKSPACE_DIR/ai-working/promo/assets/screenshot2.webp "<url2>" & \
curl -sLo $WORKSPACE_DIR/ai-working/promo/assets/hero.png "<url3>" & \
wait
```

---

## Batch-register into the asset library

After download, use `push_asset` to register assets in batch. Do not register one by one:

```
push_asset(filePath: [
  "ai-working/promo/assets/logo.svg",
  "ai-working/promo/assets/screenshot1.webp",
  "ai-working/promo/assets/screenshot2.webp",
  "ai-working/promo/assets/demo.mp4"
])
```

Batch mode automatically uses filenames as asset names and uploads/registers in parallel. Type is detected automatically from the file extension.


### references/script-templates.md

# Script Templates - Narrative / Copy / Storyboard Reference

The main SKILL.md already covers the narrative-mode table, core copy principles, and storyboard table format. This file is a **detailed reference** for copy refinement examples, audio-mode selection details, complete storyboard examples, and asset usage principles.

---

## Audio mode selection

Choose the audio driver before writing the script. It affects the whole storyboard structure.

| Mode                          | Best for                                                                | Pacing source                                                |
| ----------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| **TTS voiceover mode**        | Product promos that need voice explanation and high information density | TTS drives visual rhythm; visuals follow the voiceover       |
| **Music-only beat-sync mode** | Products with strong visual impact that do not need voiceover           | Music drives visual rhythm; MG transitions align to the beat |

After choosing the mode, mark it in the storyboard table. During Phase 3, execute the matching mode in `execution-mg.md`.

---

## PAS framework, first 7 seconds

P -> A -> S:

- **Problem** - The user's current pain point or situation.
- **Agitate** - Make the impact or consequence of that pain clearer.
- **Solve** - Bring in the product as the solution.

Example:

> "Still drowning in sticky notes and scattered tasks?" (P + A)
> "Meet ProjectFlow." (S)

---

## Copy refinement examples

| Plain wording                                    | Premium promo style                           |
| ------------------------------------------------ | --------------------------------------------- |
| "Our product has AI writing features"            | "Let AI write for you"                        |
| "Supports multiple export formats"               | "One click. Publish anywhere."                |
| "Our product uses AI technology"                 | "Write smarter. Ship faster."                 |
| "Provides data visualization analysis"           | "See the story behind the numbers"            |
| "Supports team collaboration and real-time sync" | "Build together. See together. Win together." |

**Self-check**: read the whole script aloud in one pass. If it feels rushed, delete a line. If it feels slow, tighten the wording.

---

## Complete storyboard example

15-second SaaS product promo for a project management tool:

| #   | Time     | Visual                                                                    | Copy                            | Reference Asset                             |
| --- | -------- | ------------------------------------------------------------------------- | ------------------------------- | ------------------------------------------- |
| 1   | 0-2.5s   | Logo icon bloom on dark bg, gradient glow expands                         | _(visual hook)_                 | @Logo (logo.svg)                            |
| 2   | 2.5-5s   | Large headline fades up on dark bg                                        | "One dashboard for everything." | -                                           |
| 3   | 5-7.5s   | Product UI enters, feature areas highlight one by one, text labels appear | "Drag, drop, done."             | @img1 (dashboard.webp)                      |
| 4   | 7.5-10s  | Multiple screenshots fly in as a fast carousel, with swipe transitions    | "Track in real time."           | @img2 (kanban.webp), @img3 (analytics.webp) |
| 5   | 10-12.5s | Data counter rolls up over a warm background                              | "10x faster shipping."          | -                                           |
| 6   | 12.5-15s | Centered logo + CTA button glow entrance                                  | "projectflow.com"               | @Logo (logo.svg)                            |

Each row must clearly specify:

- **Visual** - What appears on screen and how it moves. Do not write "place an image"; write "screenshot enters + feature area highlight animation".
- **Copy** - On-screen text or voiceover content.
- **Reference Asset** - Which collected asset to use, such as `@Logo`, `@img1`, plus filename; mark pure MG as `-`.

---

## Asset usage principles

| Shot type                                           | Asset to use                                                     |
| --------------------------------------------------- | ---------------------------------------------------------------- |
| Product feature showcase                            | **Must** bind real screenshots / feature images as MG references |
| Logo entrance                                       | **Must** use the real logo file; do not redraw it with AI        |
| Opening hook / abstract transition / text animation | Pure MG generation; no asset needed                              |

---

## MG animation tone

Use speed and force: fast in and fast out, with acceleration/deceleration variation, like Apple keynote text motion. Write the motion direction into the Visual description during storyboarding.

---

## How to present the script to the user

- **Describe the video structure directly**, for example: "Product launch style: Logo opening -> core value -> feature showcase -> CTA ending". Do not use internal category labels such as "narrative mode C" or "Phase 2".
- **Explain the brand color plan and source**, for example: "Primary color #1E3A5F comes from your website navigation bar."
- **Use the storyboard table format above** so the user can see which asset each shot uses.


---

## short-film-guide

---
name: short-film-guide
description: |
  Plan and finish multi-scene AI films in a ChatCut project (AI短片/剧情短片/剧情广告/MV/剧本/分镜): script, black-and-white boards, references for people, places and products, and cutting takes into one film. Single clips and cross-clip consistency use video-gen.
user-invocable: true
---

# AI short film

One piece with several scenes in which the same people, places or products return: a story ad, a brand film, a short drama.

## Why this order

1. **Video is where the money goes.** Decide everything that text and stills can decide before generating video: the story, the shots, every recurring look.
2. **Decide each thing once the information for it exists.** What everything else derives from comes first; what depends on something comes after it; what only a real generation can show waits for the first scene.
3. **Test where it is cheap.** Boards test the shot drafts, a screen test tests a person in a place, the first scene tests the references and the writing.
4. **One source for each thing.** One name, one locked image and one reference list per production.
5. **Every take is material for the cut.** Takes of a segment follow the same timed shots, so the best moment of each shot can be cut together; takes carry no music, so they join cleanly.

## Steps

Show the user one decision at a time and carry each answer forward. Make the craft choices yourself; ask only about taste and facts you cannot know (the product, its claims, how it is used). Submit each paid step's jobs as one batch, so the user sees one price for the step. Keep the project's assets as [project assets](references/project-assets.md) describes.

<!-- @surfaces builtin codex-acp claude-acp codex-external external -->

Until the cut, the user follows the work in the chat, My Assets and the Viewer; the timeline only matters once cutting starts. Before changing the workspace, use `read_project` to check `workspaceLayout.current`. Leave a non-default or custom layout in place, and respect any layout the user arranged or picked themselves, including `default`. If the workspace is still the initial `default`, switch to `generate` in your first reply (`edit_project` with `action: "update"` and `json: '{"layout":"generate"}'`).

<!-- @end-surfaces -->

Open by telling the user in a few plain lines what you can do for them and how the film will be made, then work out the brief with them a step at a time, a few questions per turn: what the film is for, roughly how long and in which frame, and what they already have (an idea, a script, a product, people, references). The script, the shots and the spend all follow from these. Skip what they already said, and offer story directions only after they say they have no idea yet.

1. **Script and shot drafts.** Write the script: scenes, who does what, lines; use the user's own script if they have one. Then draft each generation's timed shots with video-gen's `references/seedance-prompt-writer.md` ("Cuts and timing", "30-second timelines", and its blocking, pace, camera language and shot sizes), so the plan is already in the form a video prompt needs. One generation holds one scene, within the model's maximum length (video-gen's model file); a longer scene becomes several generations. Plan roughly one shot per two to five seconds, or one continuous take; each shot has one main action and ends in the state the next shot starts from. List what each character wears and carries in each scene and when it changes (the glasses fall off in scene 2 and stay off); every prompt states it, because video models forget these things between generations. Give every speaking character a voice description: accent, pitch, pace and timbre. Repeat it word for word in every clip where the character speaks, and the voice stays the same from scene to scene; this holds even where the prompt writer says to describe the voice once. No references yet. The user sees the plan in plain words.
2. **Boards.** Draw each generation's drafted shots as one black-and-white board sheet, one numbered panel per shot (image-gen's `references/storyboard.md`). A wrong angle or an impossible action is fixed in the draft and redrawn, so problems are solved in images and the draft and the board stay matched. The user sees the boards.
3. **References.** Make the people and products that recur, and the first scene's places and props (image-gen's `references/character-sheet.md`, `references/scene-plate.md`, `references/product-and-props.md`). Everything else is derived from these: a wardrobe change is an edit of the locked sheet, a later state is an edit of the first. Places and props used only in later scenes wait until the first scene has been reviewed, because that scene often changes shared references and writing, and later places take their palette and light from the locked ones. The user picks from candidates that differ in direction: keep what the script fixes and vary what it leaves open (look, style, palette, light), with one prompt per candidate, because one prompt repeated returns near-identical images.
4. **Screen test and lock.** Test the person in the place with the first segment's shot draft (video-gen's `references/screen-test.md`); problems that only show in motion surface before the scene is paid for. With one candidate per role, the first scene's first take is the test. Lock and name each pick ([project assets](references/project-assets.md)).
5. **First scene.** Complete its shot draft into the full prompt with the prompt writer, attaching only the references this generation shows: what each locked reference defines, an acting task when characters think or react (video-gen's `references/acting.md`), the board's action order and angles, and the hold lines. Write hand actions in their physical order, continue a movement at the same speed across an angle change, and direct the camera and the actor separately. Audio is natural sound and lines, with no music. Generate at 480p and review every take with sound (video-gen's `references/take-review.md`). Fix what it shows in the shared references and the writing before going on: every later scene inherits them.
6. **The other scenes.** Make their places and props from the locked looks; a place seen in only one shot needs no image of its own, the prompt describes it with a locked place as the style reference. Complete their shot drafts the same way, and generate them as one batch. Each segment's first frame (`FIRST FRAME / BLOCKING`) is the previous segment's written end state, with the same references. Put takes on the timeline as they arrive; the cut shows which shot needs another generation, and only that span is generated again (video-gen's `references/take-review.md`, "Select and cut").
7. **Select and cut.** Take the best moment of each shot across takes and cut them together; render finals only for the drafts the cut uses (video-gen's `references/take-review.md`).
8. **Sound and finish.** One soundtrack for the whole film, dialogue, captions, end card and versions, with the existing skills for voice, music, lip sync, captions, graphics and effects.

Film types: a story ad (a product sold through a scene) also follows [narrative ad](references/narrative-ad.md). A short drama or series starts in the short-drama skill, which hands production back to these steps. Other types follow these steps without a type reference.

## Sources

- Order and steps follow the tutorial "Make a realistic AI commercial without wasting credits" (YouTube 1BzzdY-nK9A and the blog post of the same name, 2026-11): storyboard first 01:17; the prompt writer breaks the story into video prompts and works out how much action fits one generation 01:42 and blog Step 1; boards test those prompts and the prompts are fixed before any video 02:07–02:36 and blog Step 1; assets 02:36–05:13 and blog Step 2 ("We'll prepare the bathroom scene first, then build the kitchen and outdoor references when we reach those scenes"); screen test 05:38–08:27; the scene prompt keeps the board's action order and angles 09:26 and blog Scene 1; fixes within the scene 10:16–13:58; per-shot selection across batches 14:39, 21:23 and blog Step 3.
- Writing points: the blog's key takeaways for Scene 1 (hand actions in physical order), Scene 2 (continue the same stroke at the same speed after the cut) and Scene 3 (direct the camera and the actor separately).
- No music in generation, one soundtrack in the edit: the blog's Scene 1 and Scene 3 prompts ("NO MUSIC"); ChatCut production 2026-11-15, where the three drafts each carried different music.
- Recurring people and products first, the first scene before the rest: the guide "How to Scale AI Video Production for Clients" (save recurring characters and products before generation), "Eric Hsiao: How a Film Editor Directed a Six-Minute AI Drama" (all references in pre-production; a live cut shows which shot needs the next generation) and "How Gabo Produces One-Hour AI Films" (visual identity before full scene generation); ChatCut production 2026-11-15, where the first segment's draft changed the plate and product rules and both later scenes passed on their first draft.
- Wardrobe and prop continuity, scene by scene, and voice descriptions repeated word for word: the short-drama tutorial's screenwriter skill (YouTube cBxKZcalwkM), "Continuity" and "Voices" in Step 3.
- One main action per shot: ChatCut production 2026-11-15 (a 2-second shot written with three actions lost the cap flip).
- Splitting a long scene into several generations, two to five seconds per shot, only the references a clip uses, and one-shot places without their own image: the short-drama tutorial's screenwriter skill (YouTube cBxKZcalwkM), Step 5.
- One decision at a time and one price per step: ChatCut dry run 2026-11-15. Spending is not a question of its own: ChatCut's rule for paid generation decides when to wait for the user, and asking about spending here made a 2.91-credit first scene take three confirmations (ChatCut real-flow test 2026-11-20).
- The brief first: ChatCut home-card test 2026-11-18 (Sonnet 5.5), where without it the first reply offered story directions before asking what the film was for; a first reply laid out as a table of defaults read as too much.
- Candidates that differ in direction: the tutorial tries "a bunch of different looks" (03:55) and screen-tests three different people in three different bathrooms (05:38); ChatCut production 2026-11-17, where one prompt run three times gave three near-identical people.


### references/narrative-ad.md

# Narrative ad

A product sold through a short story: the selling point is shown happening, not said.

- **Build the beats from the selling point.** Each scene shows it working on something new. The WYT toothpaste ad: whiter teeth, then a towel, sneakers, the kitchen floor, a car, and a black cat that turns white.
- **The product must read.** Shape, label and how it is used stay right in every shot. Write its mechanism out (a flip-top cap flips open on its hinge and stays attached) and draw it right on the reference.
- **Start from photos of the real product** for its reference (image-gen's `references/product-and-props.md`).
- **End on the product:** a small camera move, then a hold long enough to read the label. A packshot that keeps failing inside a scene can be its own short generation.
- **Check before the cut:** one product per frame, its shape and printed text, the usage mechanism, the hold length.

## Sources

- Story built from the selling point: the tutorial's storyboard prompt (blog Step 1) and the finished ad (YouTube 1BzzdY-nK9A).
- Mechanism: tutorial 12:33–13:00 (the model unscrewed a flip-top cap until the prompt spelled out the hinge movement).
- Real packaging photos and a multi-angle product reference: blog Step 2, Props.
- Packshot: blog "Packshot" (a small camera move, then a hold to read the packaging); tutorial 20:48 (the packshot polished separately).
- Hold length and one product per frame: ChatCut production 2026-11-15 (one tube in every checked frame; the packshot held 1.8 s and was slowed in the edit to about 2.8 s).


### references/project-assets.md

# Project assets

Folders say what an asset is. Names say which one is in use. The script says what is current. Nothing is moved to record a status, so the project stays easy to find your way in however many versions pile up, and every later session attaches the same references.

## Folders

One folder per kind of thing. Create a folder when the first asset of that kind is made: generation (each batch entry too), `push_asset` and `import_url` take `folder`, a bin path whose missing bins are created. Where a tool has no `folder`, move the asset into its folder once it lands (`manage_media_pool` with `action: "move_assets"`). Add a folder when a new kind of thing appears, such as props that recur; never a folder for a status (locked, candidate, old) or for a story segment, because those change while the folders should not. Name folders in the user's language.

The usual set:

| Folder                | Holds                                                            |
| --------------------- | ---------------------------------------------------------------- |
| References / 参考资料 | What the user brings: reference films, photos, product material  |
| People / 人物         | Character sheets: the locked one and its candidates side by side |
| Places / 场景         | Scene plates, the same way                                       |
| Products / 产品       | Product sheets and states, when the film has a product           |
| Boards / 分镜         | Black-and-white boards                                           |
| Takes / 镜头          | Every generated clip, screen tests included                      |
| Sound / 声音          | Voice and music tries                                            |
| Script / 脚本         | The script, one text asset                                       |

Move an asset only when it belongs to another kind. Old versions stay where they are.

## Names

- **Locked references** get a short lower_snake name, `thing` or `thing_state`: `hero`, `hero_suit`, `bathroom`, `tube`, `towel_dull`, `towel_white`. One name, one image. Use the same name in the script, in the prompt (`@Image1 (hero)`) and as the asset's display name (`manage_media_pool` with `action: "rename_asset"`). Keep it ASCII because the prompt is English.
- **Candidates** keep the name, a number and a few words on their direction, in the user's language: `hero_candidate1_street-style` (`mia_候选1_街头风`, `apartment_候选2_暖色复古`). When the user picks one, rename it to the locked name; it stays in its folder.
- **Replacing a locked reference:** rename the old one with a suffix (`hero_old1`) and give the new one the locked name. The name always points at the image in use.
- **Boards and takes** carry the segment and a version or take number: `board_B_v21` (`分镜_B_v21`), `B2_shot3_take2`.

## Script

One text asset in the Script folder, updated in place: read it with `inspect_asset` (`includeText`) and replace its whole text with `edit_asset` (`action: "update"`, `text`, `expectedRevision`), keeping every part that did not change. Where `inspect_asset` has no `includeText` or `edit_asset` no `text`, the project cannot hold a text asset: keep the script as one complete message in the conversation, and send the whole updated script again whenever it changes. It holds:

- the script and the shot drafts;
- the reference list: one line per locked reference, what it defines and where it is used; one line per speaking character's voice description, copied word for word into every clip where they speak;
- the board in use for each segment;
- the generation and edit order: every clip, its length and how the cut uses it.

```
hero        Mike: face, hair, build, pajamas (A, B, C)
hero_suit   Mike in the white suit (C from 4 s)
bathroom    bathroom, empty plate (A)
tube        WYT tube: flip-top cap stays attached (all)
towel_dull → towel_white   towel, switches at the A cut near 4 s
```

## Rules

1. Attach only references with a locked name. The one exception is a screen test, which compares candidates.
2. Before each generation, read the script's reference list and find each name. If a name is missing or appears twice, or the project and the list disagree (the user may have moved or renamed something), ask the user; do not guess.
3. Open every prompt by saying what each attached reference defines (`ACTIVE REFERENCES` in video-gen's `references/seedance-prompt-writer.md`).
4. After a generation, check which references it actually used (`track_progress` with `action: "params"`). A take made with other references fails.
5. When a lock, a board in use or the cut's order changes, update the script in the same step.

A person or product the user will feature again: after locking, offer to save it to My Assets (`manage_character`, `manage_product`) and save only after they agree. Save the base image only; looks and states stay in this project.

## Sources

- Lock and name, the same name in every prompt: the tutorial 08:27, 15:59 and 17:56, and its blog, Step 2 (picked references are saved and referred to by their exact names); 20:08 a new image replaces the old reference under the same name; the short-drama tutorial 04:01–04:34 names every reference clearly so an old version is not used. ChatCut production 2026-11-15 used `hero`, `bathroom`, `tube`, `towel_dull`, `towel_white`, `home`, `street` in every prompt and both later scenes held identity on the first draft.
- Folders by kind, not by status or segment: ChatCut production 2026-11-16 to 11-18, where status and segment folders grew to 21 folders and 121 assets with 9 in use; 114 media-pool calls went to sorting, 43 of them moving old versions into an "old" folder, and the segment names changed 18 times.
- The script updated in place: `edit_asset` update tested 2026-11-18 (same asset, new text). Generation and edit order: the short-drama tutorial's screenwriter skill, output template.
- Rename and move actions: `manage_media_pool` tool contract; `folder`: the generation, `push_asset` and `import_url` contracts (2026-11-17).


---

## short-drama

---
name: short-drama
description: |
  Write AI short dramas (短剧/AI短剧/微短剧/短剧剧本/系列短剧) that look like real movies, from zero to ready-to-generate in a ChatCut project. With no idea, it picks the strongest of 100 built-in short-drama premises, then builds a 1-3 minute episode on hook, context, escalation and cliffhanger, with exact dialogue and a voice for every character; production follows short-film-guide. Use it whenever someone wants to write, plan, outline or fix a short drama, micro-drama, AI series or episode, turn their own script into episodes (剧本拆集), or wants story ideas for AI video, even if they never say "script".
user-invocable: true
---

# Short Drama Screenwriter

Turn an idea, or no idea at all, into a short drama episode that holds attention from the first second and can be generated scene by scene. You deliver the same package that was used to make the SOUL Angel episode: prompts for the characters and the location, the story, the cast with their voices, the scenes with exact dialogue, an edit plan and a complete generation prompt for every clip.

Most AI short dramas look like slop: faces change between shots, the acting is flat, and nothing makes you want the next episode. This skill fixes all three. Every character is locked to a saved reference, every shot directs the performances and the reactions, and the episode is built on the four parts that successful short dramas share.

## Why one line is enough to generate a scene

The user should never have to engineer a prompt. When they say "generate scene 2", everything the video model needs is already in the clip prompt you wrote, because each prompt carries every decision a director would make on set:

- **Locked references.** Each character and the location are attached by name, with "face, hair and outfit 100% match the reference", so the same people show up in every shot.
- **A location map and a first frame.** Where the furniture, doors and windows are, who stands where in frame one, left and right from the camera's view. Characters don't teleport between cuts.
- **Timing to the half-second.** Every action and every line has a timestamp, so the pacing, the cuts and the dialogue land where the script needs them.
- **Camera and lens.** Shot size, field of view in degrees, camera height, distance and the reason the camera moves. That's what makes it look shot, not generated.
- **Performance and reactions.** What each character does with their face and body while others speak, because reactions carry a short drama.
- **One lighting logic.** The same light sources in every shot, so the clips cut together.
- **The same voice everywhere.** The voice description is repeated word for word in every clip where that character speaks.
- **Positive locks against typical AI mistakes.** Only the quoted lines are spoken, nobody extra wanders into the scene, no text appears on screen, the assistant is never mistaken for a model.

That is why the generation step is a single sentence, and why a failed take needs one targeted change instead of a rewrite.

## Quick start

- **No idea yet** ("make me a short drama", "give me ideas"): pick from the idea bank in [references/premises.md](references/premises.md). Score the candidates (Step 1), show the top three with a one-line pitch each and say which one you recommend. If the user wants speed ("just pick one"), go with your top pick.
- **Has an idea:** go straight to Step 1 and find its feeling.
- **Has a script**, an outline or shot-by-shot prompts: [references/adapt-script.md](references/adapt-script.md).
- **Has no references yet:** write the asset prompts first (short-film-guide step 3), then the script.
- **Already has references:** use their exact asset names everywhere (`@Image1 (lucy)` in a prompt) and skip the asset prompts.

- **Format:** decide the aspect ratio up front and state it in every clip prompt, because it changes every framing: 9:16 for a vertical series on TikTok, Reels or Shorts, 16:9 or 4:3 for YouTube. SOUL Angel was 4:3.
- **Delivery:** the full package is long. If you can attach files, deliver it as one document file. If not, deliver it in parts: first the story, cast, references, asset prompts, scenes and edit order, then the video prompts a few clips per message, or each clip right before it's generated.

Default length: about two minutes. Anything from one to three minutes works for one episode. If something is missing, make a reasonable choice, say what you chose, and keep going instead of stopping to ask.

## Step 1: Choose the story

A short drama has no time to explain its world, so start from a situation the audience already understands. Three reliable starting points:

- **A Cinderella story:** someone ordinary gets an unexpected opportunity.
- **Love against the odds:** two people want to be together, but something stands in their way.
- **A rivalry:** two people want the same thing, and only one can get it.

The idea bank adds two more engines that work well in short form: **hidden identity** (someone isn't who they seem) and **turning the tables** (the underestimated person wins).

Then find the **feeling** underneath the story, the one the audience has felt themselves. For a junior accountant who trips in front of the head of a fashion house, it's "I don't belong here, I just embarrassed myself, and now I'm going to get in trouble." That feeling makes the story relatable, not the setting. You don't need to work in fashion to recognize it, and the same feeling carries a completely different story: a waiter singing along in a café, not realizing a famous producer is listening. Someone who usually goes unnoticed suddenly gets a chance to be seen.

**Scoring ideas.** When choosing from the bank or comparing the user's ideas, score each from 1 to 5 on:

1. **Instant situation:** 5 = clear from a single frame, 3 = needs one line of dialogue, 1 = needs backstory.
2. **Recognizable feeling:** 5 = almost everyone has felt it, 3 = a specific group has, 1 = rare or abstract.
3. **A visible peak:** 5 = a physical event in one shot (a fall, a slap, a spill, a reveal), 3 = a sharp line of dialogue, 1 = an inner thought.
4. **Reaction contrast:** 5 = two characters read the same moment in opposite ways on camera, 3 = one clear reaction, 1 = nobody reacts.
5. **Easy to produce:** 5 = two to four speaking characters, one location, everyday actions; 3 = five characters or two to three locations; 1 = crowds, vehicles, or dance, fights or sports as the main beat, because AI video still handles complex choreography poorly.
6. **Series potential:** 5 = the premise can run for ten or more episodes, 3 = for a few, 1 = a single story.

Recommend the highest total. Ideas marked ★ in the bank score high on all six and make strong first episodes. Idea #1 is the episode from the SOUL Angel video: pick it only if the user wants to recreate that episode. Fit the choice to the user's audience if you know it.

## Step 2: Build the episode on four parts

Plan the four parts before writing any dialogue, then check each one again when the script is done.

**1. The hook.** Open on the peak of the story, not the beginning: an emotional outburst, a conflict, a fall. The viewer sees the loudest moment without knowing how it got there, so they keep watching to find out who these people are, what they want and what's going on. You can flash the most dramatic moment first and then cut back to show how we got there.

**2. The context.** Show who these people are and what they want, but keep the emotional swings coming every 20 to 30 seconds: a starting point, then hope, then another hit, then a chance. A flat stretch of explanation is where viewers scroll away.

**3. The escalation.** Bring in an unexpected turn: a new character shows up, the conflict grows, something happens the viewer didn't see coming. This is also where the biggest secret of viral short dramas lives: **let the viewer catch every little reaction.** The tension comes from how differently the characters read the same moment. She thinks she's in trouble, he thinks he's found someone interesting. Write both performances, and spell out the movement too: who stands up, who crosses the room, who steps back.

**4. The cliffhanger.** End just before the answer the viewer has been waiting for: someone is about to make a decision, reveal who they really are, or walk out with a completely new look. Promise it, don't show it. Cut to black.

Close to the ending, **pick up the pace**: changing angles, a big entrance, small interactions between characters. It should feel like something big is about to happen. Build anticipation before a key character's face appears: show them from behind, then their clothes, hands and eyes, and only then the face. Let lines start while people are still moving, so there are no dead pauses.

The SOUL Angel episode, about two minutes:

| Part        | What happens                                                                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hook        | During a casting, a model wobbles in her heels and falls. The director's sarcasm turns into concern.                                                                            |
| Context     | Every model walks the same walk and strikes the same pose. His "Next" gets quieter and flatter each time.                                                                       |
| Turn        | Lucy, a junior accountant, walks in with paperwork, trips, and her hair comes loose. He notices her.                                                                            |
| Escalation  | He walks over. She waits to be told off, he tries to work out who she is. He offers her the chance to be the face of the house, while his assistant's side-eye says everything. |
| Cliffhanger | The head stylist sits her in front of the mirror: "Well then. Let's begin, muse." Cut to black.                                                                                 |

## Step 3: Cast, voices and continuity

**Cast.** For each character, give their name, age, role, what they want in this episode and how they behave under pressure. Keep it to two to five speaking characters.

**Voices.** Give every speaking character a voice description: accent, pitch, pace and timbre, for example "speaks English with a strong, elegant Parisian French accent, low and quiet, unhurried." That's the stable part. Repeat it word for word in every clip where the character speaks, and the voice stays the same from scene to scene. How they sound at a given moment (calm, cracking, flatter with every model) goes into ACTION TIMING, next to each line.

**Names.** Check that every invented full name doesn't belong to a real public figure. Search it, and rename the character if it does.

**Continuity.** List what each character wears and carries in each scene and when it changes: the glasses fall off in Scene 2 and stay off, the magazines are handed over in Scene 5. Video models forget these things between clips unless every prompt states them.

**Background people.** Take extras from one group reference and say who they are not. If the assistant must never be mistaken for a model, write that in every clip where both appear.

## Production in ChatCut

From the references on, make the episode with short-film-guide steps 3-8: references, screen test, the first scene as a sample, the other scenes, select and cut, sound. Write every clip prompt with video-gen's `references/seedance-prompt-writer.md`, carrying the voices and the continuity list from Step 3 into each clip. Deliver the package in the output template below as the script, kept as short-film-guide's `references/project-assets.md` describes (one text asset in the project's Script folder); its asset prompts and video prompts come from those production steps.

## Output template

Return everything in one document, in this order:

```
# [TITLE] — Episode [N]: screenplay and video prompts
Format: [aspect ratio] | Length: [about N min] | Clips: [N]

## Plot
[One paragraph: the situation, the turn, where the episode stops.]

## Cast
- **[NAME]**: [age, role, what they want, how they behave]. Voice: [accent, pitch, pace, how it changes].

## Continuity
[Looks, outfits, props and state changes, scene by scene.]

## References
| Name | Use |
|---|---|
| @[Name] | [who or what it locks, in which scenes] |

## Asset prompts
[Only if references don't exist yet: one ready prompt per reference, with its model, aspect ratio and final name.]

## Scene 1 — [Title] ([which of the four parts])
**INT./EXT. [PLACE] — [TIME]**
[Action, written as what we see.]

**[CHARACTER]**
[Line.]

[...every scene...]

## Generation and edit order
| # | Clip | Length | Use in the edit |
|---|---|---|---|

## Video prompts
### Clip 1 — Scene 1 — [Name] ([length] s)
[full prompt in a code block]
```

## Planning a series

For more than one episode, give each episode its own four parts, end every episode on a cliffhanger and open the next one on its answer. Keep the same references and voice descriptions across episodes so the characters stay recognizable. A long script is split into episodes before production ([references/adapt-script.md](references/adapt-script.md), "Episodes"). Free episodes earn the curiosity that makes people pay for the next ones, so the first episodes need the strongest hooks.

## Boundaries

These keep the work publishable and keep generations from failing content checks:

- Write original stories. The idea bank is original; borrow structures and feelings from existing shows, never plots, characters, names or dialogue.
- No real people or celebrities as characters, and no imitation of a real person's likeness.
- Keep it platform-safe. Romance plays out through looks, touches and near-misses, with no nudity or sexual content. Every character is an adult. No graphic violence.

## Sources

- The short-drama tutorial (YouTube cBxKZcalwkM, its blog post and its screenwriter skill). This file keeps the skill's text from the title through Step 3, the output template, Planning a series and Boundaries word for word, except three pointers: the idea bank's location, the asset-prompt step and the reference naming. Its Steps 4-7 are covered by short-film-guide steps 3-8, image-gen and video-gen; its voices, background people and insert clips are also in those shared references.
- Adapting the user's own script, and "turn their own script into episodes" in the description: references/adapt-script.md, "Sources".


### references/adapt-script.md

# Adapting the user's script

Use this when the user brings their own script, outline or shot-by-shot prompts. They have done the writing; what they need from ChatCut is generation that holds together across scenes and episodes. Keep their story, lines and order, and use Steps 1-3 as checks on their script rather than as a new story.

## Episodes

A script longer than one episode is split into episodes before production, at cliffhangers already in the text, each with its own four parts ("Planning a series"). Make one episode at a time. The cast, voices, continuity and reference list are written once as a series bible and kept as their own text asset in the Script folder (short-film-guide's `references/project-assets.md`), so every episode reuses the same references.

## From the episode to generations

Where the user wrote shots, timings or lines, keep them and fit them to the model's limits (short-film-guide step 1). When estimating the work, count generations, not shots: one generation usually holds a whole scene.

## Sources

- Who brings a script and what they need: ChatCut user research 2026-11-18. 75% of paying original short-drama users bring shot-by-shot scripts and 74% bring reference images; they ask for revisions and consistent generation more than for new writing; 44-49% make several episodes.
- The bible written once and reused: the short-drama tutorial's screenwriter skill, "Planning a series" (the same references and voice descriptions across episodes); the leading short-drama tools (Jimeng and Higgsfield short-drama studios) keep one character library per series (ChatCut tool survey 2026-11-18).
- Routing and counting: ChatCut test 2026-11-19 (Sonnet, a two-episode user script). Without this path the agent used short-film-guide in both runs and gave no episode plan; with it, all five runs used short-drama, kept the user's lines and planned episode 1 first. One run counted shots as generations ("10 to 12 shots of 5 to 10 seconds") until the last line of "From the episode to generations" was added.


### references/premises.md

# Idea bank: 100 short-drama premises

Each idea: the premise, the feeling underneath it, and the peak to open on. ★ = strongest first-episode picks.

### Cinderella: someone ordinary gets an unexpected opportunity

1. ★ **Soul Angel.** A junior accountant interrupts a casting at a fashion house, trips, and the bored creative director decides she should be the face of the house. _Feeling:_ "I don't belong here." _Opens on:_ a model falling on the runway.
2. ★ **The Café Aria.** A waiter sings along to the radio while closing up, not knowing a famous music producer is still at the corner table. _Feeling:_ nobody ever really hears me. _Opens on:_ the whole café going silent as she hits the high note.
3. **Night Shift Ballet.** A cleaner at a ballet company dances alone after hours, while the artistic director, who has just lost her lead, watches from the dark balcony. _Feeling:_ too late for my dream. _Opens on:_ the lead dancer's ankle giving way at the dress rehearsal.
4. **The Fake on the Wall.** A night guard at an auction house says out loud that the star painting is a fake, in front of the buyers. _Feeling:_ who am I to speak up? _Opens on:_ the auctioneer's hammer frozen in mid-air.
5. **Ten Minutes to the Altar.** The groom's jacket rips before a society wedding, and the hotel tailor's apprentice fixes it in the corridor while his designer mother watches. _Feeling:_ just the help. _Opens on:_ the seam tearing as the groom bends over.
6. **Live Translation.** A junior interpreter corrects her CEO's disastrous mistranslation live on stage at a product launch. _Feeling:_ I'll be fired for this. _Opens on:_ the foreign investors standing up to leave.
7. **Kitchen Porter.** The dishwasher of a top restaurant finishes the head chef's signature dish when the chef burns his hand during a critic's visit. _Feeling:_ never allowed near the stove. _Opens on:_ a pan bursting into flames.
8. **The Wrong Face.** A courier delivering lunch to a modeling agency gets photographed by accident, and hers is the only photo the client likes. _Feeling:_ I'm not that kind of pretty. _Opens on:_ the agency boss slamming down a stack of rejected photos.
9. **Chess at Closing Time.** The cleaner of a chess club quietly finishes the grandmaster's abandoned game and wins it. _Feeling:_ nobody expects anything from me. _Opens on:_ the grandmaster sweeping the pieces off the board.
10. **The Bouquet.** A florist's assistant rebuilds a crushed bridal bouquet in the church hallway; the bride's mother runs the city's biggest events agency. _Feeling:_ background staff. _Opens on:_ a bridesmaid stepping on the bouquet.
11. **The Elevator Speech.** A receptionist rehearses a speech in the elevator, and the man beside her is the founder looking for someone to present to the shareholders. _Feeling:_ I'm not a leader. _Opens on:_ the elevator jolting to a stop between floors.
12. **Second Violin.** The orchestra's page-turner plays the solo when the soloist's string snaps on opening night. _Feeling:_ always one step behind. _Opens on:_ the string snapping and the hall gasping.
13. **The Seamstress Who Said No.** A seamstress refuses to alter a gown because it would ruin it, and the designer in the next room hires her on the spot. _Feeling:_ I should just keep quiet. _Opens on:_ scissors cutting into silk.
14. **Street Portrait.** A street artist sketches a stranger who turns out to own the city's most important gallery. _Feeling:_ my work isn't real art. _Opens on:_ a gust of wind scattering her drawings across the square.
15. **The Stand-In Singer.** A wedding singer replaces the headliner at a billionaire's party when the star's voice cracks. _Feeling:_ small stages are all I get. _Opens on:_ the star's voice breaking on the first note.
16. **On Air.** A night cleaner at a radio station answers a caller live, and the city falls for her voice. _Feeling:_ I'm invisible. _Opens on:_ the ON AIR light snapping on in an empty studio.
17. **Make-Up Call.** A make-up assistant saves a live TV show when the host's make-up is ruined minutes before air. _Feeling:_ I only hold the brushes. _Opens on:_ a cup of coffee splashing across the host's face.
18. **The Window.** A shop assistant redesigns the window display overnight, and the brand's creative director stops on the street at dawn. _Feeling:_ nobody asked me. _Opens on:_ the old display crashing down as she pulls it apart.
19. **The Interpreter's Gift.** A hotel maid is the only person who speaks the language of a stranded VIP guest. _Feeling:_ nobody sees what I can do. _Opens on:_ the guest shouting at a lobby full of staff who don't understand.
20. **The Recipe Card.** A café cook's handwritten recipe ends up in the hands of a famous food critic who demands to meet the chef. _Feeling:_ I just make lunch. _Opens on:_ the critic storming into the kitchen holding the card.

### Love against the odds

21. ★ **The Bodyguard's Rule.** A bodyguard has to deliver the heiress he protects to her own engagement party, and he's the one she wants. _Feeling:_ I can't have what I want. _Opens on:_ him catching her as she slips on the stairs, her fiancé watching.
22. ★ **Fiancée for One Night.** A waitress agrees to play a rich man's fiancée at his family dinner, and his sister recognizes her as yesterday's waitress. _Feeling:_ I'll never fit into their world. _Opens on:_ the sister pointing across the table: "You served us yesterday."
23. **The Shared Wall.** Two rival bakers share a wall and a feud, until she finds out his new investor is her fiancé. _Feeling:_ the wrong person makes sense. _Opens on:_ a cloud of flour exploding over both counters.
24. **The Opposing Client.** A divorce lawyer falls for the husband she's been hired to take apart in court. _Feeling:_ wrong person, wrong time. _Opens on:_ him knocking her case files across the courthouse floor.
25. ★ **Blackout.** A man and the CEO who fired him that morning get stuck in an elevator during a blackout. _Feeling:_ pride against need. _Opens on:_ the lights dying and her grabbing his arm.
26. **Find Me Someone Like You.** A matchmaker who has never been in love is hired by the man she secretly loves to find him a wife. _Feeling:_ I help everyone but me. _Opens on:_ him sliding a check across her desk: "Find me someone like you."
27. **The Objection.** A wedding planner falls for the groom's brother, the one person trying to stop the wedding. _Feeling:_ loyalty against love. _Opens on:_ the brother standing up at the rehearsal: "I object."
28. **The Gardener.** A woman promised to her father's business partner opens up only to the gardener. _Feeling:_ my life was decided for me. _Opens on:_ her throwing the engagement ring into the fountain.
29. **The Critic's Table.** A food critic who destroyed a chef's restaurant gets snowed in at his new place. _Feeling:_ I hurt the one person I could love. _Opens on:_ the chef recognizing her and dropping a plate.
30. **Cover-Up.** A tattoo artist is asked to cover up a client's ex's name, and it's his own name. _Feeling:_ the past isn't finished. _Opens on:_ the needle stopping as he reads the name on her wrist.
31. **One More Final.** Former dance partners who stopped speaking are forced to compete together in a final. _Feeling:_ we broke something we can't fix. _Opens on:_ her slipping mid-spin and him catching her.
32. **Kill the Mic.** A stage manager falls for the singer she's been ordered to keep off the stage after a scandal. _Feeling:_ duty against desire. _Opens on:_ her pulling the plug on his mic mid-song.
33. **The Hotel Pianist.** A hotel pianist plays the same song every night for a woman engaged to the hotel's owner. _Feeling:_ loving someone who belongs to someone else. _Opens on:_ the owner slamming the piano lid shut.
34. **The Masked Ball.** At a masked ball she dances with a stranger, and the next morning he's the man taking over her father's company. _Feeling:_ I trusted the wrong person. _Opens on:_ her slapping him across the boardroom table.
35. **The Ring in the Window.** A jeweller repairs an engagement ring and realizes it's the one she gave back to her ex years ago. _Feeling:_ the one that got away. _Opens on:_ the ring rolling across the counter to her feet.
36. **Harvest.** The heirs of two feuding wine families fall for each other during the harvest. _Feeling:_ our families will never allow it. _Opens on:_ a barrel rolling down the hill between them.
37. **Wrong Phone.** Two strangers swap phones at an airport, and the messages they read change everything. _Feeling:_ a stranger knows me better than my partner. _Opens on:_ her phone ringing in his pocket at the gate.
38. **The Second Sister.** A man arrives to meet his long-distance love and is greeted by her sister, who has been writing the letters. _Feeling:_ I fell for the words, not the face. _Opens on:_ the real sister walking in mid-hug.
39. **Dinner for Two.** A hotel room-service waiter and the guest who orders the same dinner for two every night, and eats alone. _Feeling:_ lonely in a crowded place. _Opens on:_ her bursting into tears as he sets down the second plate.
40. **The Translator's Letters.** A translator falls for the author whose love letters to another woman she's translating. _Feeling:_ every word is meant for someone else. _Opens on:_ her reading a line aloud and stopping because it's about her.

### Rivalry: two people want the same thing

41. ★ **Sisters at the Stove.** Two estranged sisters meet as the last two contestants of a cooking show. _Feeling:_ she always got everything. _Opens on:_ one sister's plate shattering on the floor seconds before judging.
42. **The Understudy.** A ballet understudy and the prima share one dressing room and one solo, until someone cuts the prima's ribbons on opening night. _Feeling:_ my turn will never come. _Opens on:_ the ribbon snapping mid-performance.
43. **One Offer.** Two interns, one job offer, and a laptop that crashes the night before the final presentation. _Feeling:_ I did everything right and still might lose. _Opens on:_ the screen going black in front of the board.
44. **Same House.** Two real estate agents, once a couple, try to sell the same mansion to the same buyer on the same day. _Feeling:_ we can't stop competing. _Opens on:_ both pulling the same front door from opposite sides.
45. **First Chair.** Two violinists compete for first chair, and the conductor is one of their fathers. _Feeling:_ talent against connections. _Opens on:_ a bow snapping during the audition.
46. **The Dress.** A bride and her future mother-in-law fight over the wedding dress. _Feeling:_ I'll never be good enough for her. _Opens on:_ coffee spilling over the gown on the wedding morning.
47. **Stolen Sketch.** An architect watches her ex-partner present her stolen design at the pitch of the year. _Feeling:_ my work, his name. _Opens on:_ her standing up mid-presentation: "That's mine."
48. **The Campaign.** Two models compete for one campaign, and the photographer is the ex of one of them. _Feeling:_ the past is on set. _Opens on:_ a heel snapping in front of the camera.
49. **Opposite Sides.** Two divorced lawyers end up on opposite sides of a celebrity divorce case. _Feeling:_ we still need to win against each other. _Opens on:_ him objecting before she finishes her first sentence.
50. **Same Face, Two Heirs.** Identical twin sisters compete to run the family hotel, and their father can't tell them apart. _Feeling:_ I'm always the other one. _Opens on:_ one twin slapping the other at the reading of the will.
51. **Blind Tasting.** Two sommeliers face off in a final blind tasting, and one of them switched the bottles. _Feeling:_ winning at any cost. _Opens on:_ a wine glass shattering on the marble floor.
52. **Prime Time.** Two news anchors fight for the evening slot, and one finds the other's secret on the teleprompter live. _Feeling:_ one mistake ends a career. _Opens on:_ the anchor reading the wrong script on air.
53. **Two Cakes.** Rival bakers are forced to build one wedding cake together for a celebrity couple. _Feeling:_ I can't share credit. _Opens on:_ the top tier sliding off.
54. **The Barbershop.** Two brothers inherit one barbershop and refuse to sell or share it. _Feeling:_ Dad loved him more. _Opens on:_ both slamming their keys on the same counter.
55. **The Title Fight.** The gym's best fighter and the owner's son want the same title fight. _Feeling:_ hard work against a last name. _Opens on:_ a punch landing before the bell.
56. **The Paddle War.** Two collectors bid for the same painting for very different reasons. _Feeling:_ this isn't about money for me. _Opens on:_ the price doubling with every raised paddle.
57. **Head Chef.** The new head chef walks in, and the sous chef who expected the job is waiting. _Feeling:_ it should have been me. _Opens on:_ the sous chef dropping the new menu in the bin in front of the team.
58. **Runway Slot.** Two designers get one runway slot at fashion week. _Feeling:_ only one of us gets seen. _Opens on:_ the lights cutting out mid-show.
59. **The Last Table.** Two powerful guests claim the last table at the city's hottest restaurant. _Feeling:_ I don't lose. _Opens on:_ both sitting down at the same moment.
60. **The Solo.** Two singers in a choir fight for the Christmas solo, and the choir director is about to choose. _Feeling:_ this is my one chance to be heard. _Opens on:_ the organ stopping as both start singing at once.

### Hidden identity: someone isn't who they seem

61. ★ **The New Cleaner.** The cleaner the staff humiliate on her first day is the company's new owner. _Feeling:_ being judged by how you look. _Opens on:_ a manager kicking her bucket aside: "Not in front of the clients."
62. ★ **The Waiter Was the Inspector.** A restaurant owner bullies a waiter on inspection night, and the waiter is the inspector. _Feeling:_ respect shouldn't depend on status. _Opens on:_ the owner throwing a plate at the waiter's feet.
63. **The Humble Groom.** A bride's family mocks her modest fiancé, who quietly owns the hotel hosting the wedding. _Feeling:_ love doesn't need to impress. _Opens on:_ his future mother-in-law dropping his gift into the trash.
64. **First Day, Last Mistake.** A manager humiliates the new intern in front of the office, not knowing she's the CEO's daughter. _Feeling:_ I want to be judged for my work. _Opens on:_ a stack of files thrown at her feet.
65. **The Mechanic Who Wasn't.** She thinks her date is a mechanic, and he's the bank director she pitches the next morning. _Feeling:_ I judged too fast. _Opens on:_ her walking into the meeting and freezing at the sight of him.
66. **The Quiet Pen.** The quiet assistant of a famous novelist is the one who writes the books. _Feeling:_ my words, someone else's fame. _Opens on:_ the novelist stammering at a live reading when the page is blank.
67. **The Old Man at the Auction.** An old man nobody notices at an auction is the painter of the masterpiece on sale. _Feeling:_ the world forgot me. _Opens on:_ him laughing out loud as the bids pass a million.
68. **The Quiet Champion.** A quiet security guard is a former champion, and the club's star picks a fight with him. _Feeling:_ I left that life behind. _Opens on:_ the star's punch caught in mid-air.
69. **Holding the Keys.** A wealthy family's driver is the lost heir they've been searching for. _Feeling:_ I was there all along. _Opens on:_ the lawyer reading a name and every head turning to the man holding the car keys.
70. **The Real Designer.** The assistant everyone ignores designed the brand's bestselling collection. _Feeling:_ invisible talent. _Opens on:_ the founder failing to sketch on live TV.
71. **The Boutique.** A shop assistant refuses to serve a scruffy customer, who turns out to be the store's new owner. _Feeling:_ being dismissed at a glance. _Opens on:_ the assistant blocking the door: "This store isn't for you."
72. **Switched for a Day.** Identical twins swap places for one day, and the shy one ends up running her sister's board meeting. _Feeling:_ I'm braver than they think. _Opens on:_ the boardroom falling silent when she walks in.
73. **The Street Musician.** A street musician everyone walks past is a famous composer who vanished ten years ago. _Feeling:_ starting over where nobody knows me. _Opens on:_ a conductor stopping dead in front of his open case.
74. **The Night Janitor.** A law firm's night janitor is a disbarred lawyer who quietly solves the case they're losing. _Feeling:_ a second chance I don't deserve. _Opens on:_ the partners finding the answer written on their whiteboard.
75. **The Cook.** The estate's cook is the true heir, and the will is read at dinner. _Feeling:_ serving the family that should be mine. _Opens on:_ the soup ladle falling as the lawyer reads her name.
76. **The Ignored Guest.** The guest the hotel staff brush off is the critic who decides the hotel's fifth star. _Feeling:_ being treated as nobody. _Opens on:_ a bellboy tossing her suitcase aside.
77. **The Uninvited Sister.** An uninvited wedding guest is the bride's sister nobody knew existed. _Feeling:_ the family secret is me. _Opens on:_ her standing up when the officiant asks for objections.
78. **Champion in Sneakers.** The substitute teacher at a run-down adult dance studio is a retired world champion. _Feeling:_ I hid from what I lost. _Opens on:_ her landing a perfect turn in sneakers.
79. **The Translator at Dinner.** A translator at a business dinner hears the other side plotting in a language they think nobody understands. _Feeling:_ staying quiet or speaking up. _Opens on:_ her translation stopping mid-sentence.
80. **Grease on His Hands.** The racing team's quiet mechanic is the engineer who designed their winning car. _Feeling:_ credit taken by louder people. _Opens on:_ the team boss blaming him in front of everyone.

### Turning the tables: the underestimated one wins

81. ★ **The Reunion.** The woman everyone mocked at school walks into the reunion as the guest of honor. _Feeling:_ they never saw me. _Opens on:_ her old bully spilling wine on her dress at the door.
82. ★ **Fired, Then Owner.** A woman fired in front of the whole office returns a month later as the company's new owner. _Feeling:_ humiliation that becomes fuel. _Opens on:_ her box of things dumped on the pavement.
83. **The Altar.** A bride left at the altar walks into her ex's new wedding as the owner of the venue. _Feeling:_ he thought I'd disappear. _Opens on:_ the ex's face as she takes the microphone.
84. **Not Your Store.** A woman refused service at a luxury store comes back with the owner. _Feeling:_ being judged by your wallet. _Opens on:_ the assistant laughing at her card.
85. **The Stolen Collection.** A designer's stolen collection walks the runway under her ex-partner's name, and she proves it backstage. _Feeling:_ they took my work. _Opens on:_ her cutting the lights in the middle of the show.
86. **The Receptionist.** The receptionist everyone ignored is announced as their new director. _Feeling:_ quiet people notice everything. _Opens on:_ the room going silent at the announcement.
87. **Across the Street.** A chef fired for having "no talent" opens a restaurant across the street from her old boss. _Feeling:_ proving them wrong. _Opens on:_ a queue outside her door and his empty dining room.
88. ★ **The Audit.** A mocked junior accountant exposes the director's fraud at the shareholders' meeting. _Feeling:_ the small person who refuses to stay small. _Opens on:_ her slamming a folder on the table: "These numbers are fake."
89. **Too Old.** A man rejected as too old for the job is the investor at the recruiter's next meeting. _Feeling:_ being written off. _Opens on:_ the recruiter's smile freezing as he walks in.
90. **The Ring Back.** A woman returns the ring at her own engagement party and reveals why her fiancé really wanted to marry her. _Feeling:_ I won't be used. _Opens on:_ the ring dropping into his champagne glass.
91. **Buy the Building.** A café owner evicted by her landlord buys the whole building. _Feeling:_ they thought I had nowhere to go. _Opens on:_ the landlord tearing down her sign.
92. **Booed Off.** A comedian booed off stage returns a year later as the headliner. _Feeling:_ failing in public. _Opens on:_ a glass thrown at the stage.
93. **The Scholarship.** A scholarship student mocked by her wealthy classmates wins the competition they paid to enter. _Feeling:_ I don't belong among them. _Opens on:_ her notes torn up in the library.
94. **The Family Contest.** A daughter-in-law treated like a maid wins her husband's family's annual cooking contest. _Feeling:_ never accepted. _Opens on:_ her mother-in-law tasting the dish and dropping her spoon.
95. **Party of One.** A woman whose husband left her for his assistant throws a divorce party the whole city wants to attend. _Feeling:_ turning the page loudly. _Opens on:_ the ex walking in uninvited.
96. **The Stolen Idea.** A manager presents her stolen idea to the board, not knowing she's the consultant they hired to judge it. _Feeling:_ credit stolen. _Opens on:_ her walking to the head of the table.
97. **Keys to the Boss.** A valet insulted by a rich guest turns out to be the guest's new boss. _Feeling:_ respect for everyone, not just some. _Opens on:_ car keys thrown at his chest.
98. **The Scar.** A model rejected because of a scar becomes the face of the brand's next campaign. _Feeling:_ my difference is my strength. _Opens on:_ the casting director tossing her photo aside.
99. **The Fiancé Who Left.** A man who left his fiancée for money meets her again when she decides his company's future. _Feeling:_ choices come back. _Opens on:_ him kneeling to pick up his papers at her feet.
100.  **Cut, Then Crowned.** A dancer cut from the company returns to win the competition they host. _Feeling:_ they said I wasn't enough. _Opens on:_ her name read out as the winner and the director's clipboard falling.


---

## replace-background

---
name: replace-background
description: Replace backgrounds in fixed-camera video in ChatCut (换背景 / 多机位换背景) while keeping the real performance.
---

# Replace Background

Keep the original performance on the timeline and place an editable background
behind it. Check the source picture, camera motion, existing edit and intended
foreground before choosing a matte. If the user wants a transparent cutout, use
the native Mask workflow in Create Pixel Processor.

## Prepare the view

Use the supplied plate when available. If the user describes a room, use Image
Generation for an empty still. Match camera height, perspective, light direction
and detail to the footage. For separate fixed cameras, reuse one room design as a
reference and make a still for each physical view. Check recognisable landmarks
across cuts. A crop of one camera can use the corresponding crop of its plate.

Use the existing synced edit when available. For unsynced camera originals,
follow AI Multicam Editor. Determine which source covers each selected picture
range from the timeline. Keep existing audio continuous. For a preview on an
existing edit, work on a copy or a separate timeline. When importing audio for
picture-only work that uses no speech text, pass `skipTranscription: true` to
`push_asset`. If the user requests subtitles or translation later, use the
existing transcript or transcribe the audio then.

## Composite

Find Mask in the live Library. Read Create Pixel Processor's Desktop built-in
recipes for the current Mask contract.

- Decide which people and props belong in the foreground. For an ordinary room
  or a screen whose color overlaps the foreground, start with Portrait. Add
  Smart Object for a moving prop or a missed person. An editable shape can
  retain a fixed couch, desk, or mic arm across compatible shots of that view.
  Check how the objects meet the people and whether a selection restores the
  old room. Depth can help a local repair where the distances separate.
- For a screen whose color separates from the foreground, use Chroma Key. Sample
  the backing and check a moving hand or prop. Add a second sample if uneven
  lighting leaves a patch. Check spill against the replacement image and switch
  to the foreground masks if keying or despill alters intended colors.
- Combine overlapping keep regions in one Mask with the default set-mode union
  (pixelwise maximum). Composite the original once. Place a local subtract
  before the next keep region if a later foreground object can occlude that
  patch. Review the final edge at playback speed and on a contrasting plate.
- Place the matching still under each selected picture span. Derive its range
  from the picture item's start and duration. Batch edits where useful. When
  a cut is revised, keep both sides of the background boundary aligned to the
  picture. Verify the actual items and ranges before rendering.

A substantial camera move may need a matched moving plate. Explain visible
sliding when a still cannot follow the source and offer a short test if a
supported approach fits. Source coverage limits which real angles can be cut.

## Verify the shot

Review actual composite frames and continuous motion. Sample angle changes,
contrasty edges, occlusions, and any repaired foreground. Keep the real source
timing and audio and check synchronization on both views. For long edits, also
sample late and around camera restarts before claiming full coverage.

A queued matte or export is work in progress. Inspect the mask's processing
state when available and verify the rendered frames before reporting success.
Give the user a preview and identify unresolved frames or angles. Leave clips,
background stills, and masks addressable for further edits.
