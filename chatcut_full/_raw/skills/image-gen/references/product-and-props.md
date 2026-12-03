# Products and props

- **Products:** start from photos of the real product (a saved product via `manage_product`, or the user's photos). Make a multi-view sheet (front, three-quarter, side or back, detail) on a neutral background.
- **A multi-view sheet is one object.** In the video prompt, its reference line says so: one tube shown from four angles, exactly one tube in the film.
- **One reference per state the action needs:** cap closed and open, towel dull and white, car dirty and clean. Make the second state as an edit of the first that changes only that state, so shape, texture and scale stay identical.
- **Draw the mechanism right on the reference:** a flip-top cap on its hinge, the steering wheel on the correct side. A detail on the reference wins over the prompt.
- **A mechanism the action shows** (a cap flipping open) happens on screen from one reference plus the written movement. Separate state references (a dull and a white towel) switch across a cut.
- **Model:** the ChatCut production made the tube sheet with GPT Image 2.6 Sunburst.
- **A story prop that must look identical in every clip** (a ring, a folder, a mop bucket) gets its own reference. Other objects stay in the video prompt's words, described the same way in every clip; make a reference once one drifts.
- **Check** printed text at full size.

## Example: a prop and its second state (from the tutorial's blog)

State 1, text-to-image:

```
Product prop photograph, text-to-image, no reference input: a single cotton FACE TOWEL, folded in half, hanging flat against a soft seamless off-white studio wall — the folded edge at the top, the hemmed ends at the bottom, the towel hanging at a very slight natural angle with a soft relaxed drape and a few gentle crease lines across the pile. The folded towel fills most of the frame, front view, centered, photographed straight on. Soft diffuse studio light from the upper left, gentle soft shadow falling to the right of and below the towel, no hard shadows, no hotspots.

Fabric and design: soft plush cotton TERRY — a dense fluffy looped pile like a classic bath towel, reading thick and soft; a smooth flat woven band (dobby border) running across the full width of the towel near the bottom hem, with fine subtle texture inside the band; softly hemmed edges. NOT a waffle weave. No embroidery, no logos, no stripes, no printed tags, no monograms, no hanging hardware visible — just the cloth against the wall.

COLOR — the key feature of this prop: the towel is WHITE GONE DULL — a very light grey, like a once-white towel washed many times: evenly faded across the whole cloth, slightly greyish, matte, with no brightness left in it. It stays clean — no stains, no yellowing, no dirt, no grime — just a tired, very pale grey-white, roughly one step down from white. Next to a true bright white this towel would clearly read grey. The background wall stays LIGHTER than the towel — a clean soft off-white — so the dull cloth reads clearly against it.

A real photograph, product-grade realism, matte fabric, fine grain. No pure bright white cloth, no blue or cream tint, no stains or dirt, no added objects, no hands, no on-image text or labels.
```

State 2, an edit of state 1:

```
Restyle the attached product photo of a towel: change ONLY the color tone of the towel. Everything else is an exact copy of the original — the same towel, the same design, the same frame.

LOCKED — copied exactly from the original, highest priority: the FRAMING ONE-TO-ONE with the input — the same aspect, the same composition, the same size and position of the towel in the frame, no zoom, no shift, no reframe; the same fold of the towel, hanging exactly as in the photo with the same drape and the same crease lines; the same fabric design — plush cotton terry with its dense fluffy looped pile, the smooth flat woven dobby band running across the width near the hem, the same hemmed edges; the same background, the same soft diffuse lighting and the same gentle shadows. Do not redesign the towel, do not add or remove any element.

THE ONLY CHANGE — COLOR TONE: the towel is no longer dull or greyish. It is now PERFECT BRIGHT WHITE — a freshly laundered, pristine pure white at full brightness: even across the whole cloth, clean and crisp, with no grey left in it anywhere, no cream or ivory warmth, no blue tint. The towel now reads as the BRIGHTEST element in the frame — clearly whiter than the background. The white stays MATTE and photographic: the terry pile, its loops, folds and shadows remain fully readable — no blown-out highlights, no clipping, no glow, no bloom; perfect white in tone, not in exposure.

A real photograph, product-grade realism, matte fabric, fine grain, the same photographic grade as the original. No grey or dingy cloth, no cream or blue tint, no stains or dirt, no added objects, no hands, no reframe, zoom or crop change, no glow or blown highlights, no on-image text or labels.
```

## Sources

- Tutorial (YouTube 1BzzdY-nK9A): 11:47 every reference uploaded (the character before and after, the towel before and after, the toothpaste); 12:33–13:00 the flip-top cap was unscrewed until the prop sheet was checked and the movement spelled out; 18:25 car references before and after cleaning; 19:41–20:08 the steering wheel on the wrong side of the reference broke the door action and was fixed on the reference.
- Blog Step 2, "Props": prepare every state the action needs, keep shape, texture and proportions consistent, give the product a clear multi-angle reference, and for a real brand start with photos of the actual packaging. Blog Scene 2: "The sneakers and brushes are described in the video prompt." Towel prompts verbatim.
- Mechanism on screen versus state references across a cut: tutorial 13:00 (the cap flips open on its hinge in the shot) and the Seedance prompt writer ("Two states of one object ... always across a cut").
- Story props and same words in every clip: the short-drama tutorial's screenwriter skill (YouTube cBxKZcalwkM), Step 4, story props.
- One object across views: ChatCut production 2026-11-15; a four-view tube sheet gave the first draft a second tube, and the later scenes kept one tube after every reference line said "one tube, shown from four angles".
