# Scene plate

One empty plate per place: no people, and none of the objects that have their own reference.

- **Three-quarter angle,** not straight on, so the model sees the depth it must keep when the camera moves.
- **Write the layout and the light:** what is left, right and behind, where the action happens, and the light's source, direction and time of day. The light sets the color and mood of everything placed in the room. Write the plate from the board, so the layout holds the planned shots, and leave room for the action.
- **Leave out objects that have their own reference:** an object already on the plate competes with that object's reference.
- **When the action changes the place itself** (a floor scrubbed clean), show both states in the one plate, so the change has a target.
- **A second place in the same film:** generate it with the first plate as a reference for palette, materials and light only.
- **A one-shot new location** doesn't need its own image. Use the main location as a style reference and describe the new space in the prompt.
- **Check at full size:** a mirror or glass can show a camera or crew; unwanted text turns to gibberish.
- **Model:** GPT Image 2.6 Sunburst.

## Example: bathroom plate (from the tutorial's blog)

ChatCut difference: this plate hangs a towel on the wall. In ChatCut's 2026-11-15 draft that towel replaced the towel reference, so leave such objects out.

```
LOCATION REFERENCE PLATE — one 16:9 photorealistic empty interior plate, no people, shot like a production location still for a commercial.

SPACE

A spacious European apartment bathroom, noticeably WIDE and airy — generous open floor in the middle, walls far apart, nothing cramped or corridor-like. Lived-in and believable. Camera stands in the front-left area of the room at chest height, shooting at a three-quarter angle toward the sink wall and the washing machine, so the back wall and part of the right side read with natural depth; moderate wide lens with no distortion.

ART DIRECTION

Soft cottage-modern palette: sage-green square ceramic tile wainscot up to mid-wall height, warm cream painted walls above, brushed brass fixtures everywhere — faucet, handles, hooks, sconces. Sage-green painted wood vanity cabinetry with brass knobs under a cream stone countertop. Warm cozy domestic feel, plants and framed art, like a lovingly renovated old-town flat.

GEOGRAPHY (locked for the whole film)

On the back wall: a wide rectangular mirror with soft rounded corners in a thin brushed-brass frame, flanked by two brass globe sconces with warm bulbs, over a ceramic sink set into the long cream stone countertop of the sage-green vanity, positioned center-left of frame. Built in UNDER the same countertop run, to the RIGHT of the sink: a front-loading washing machine with a round glass door, a pull-out detergent drawer at its top left corner and a small control panel with a clearly visible START button, integrated into the green cabinetry. An off-white terry towel hangs on a simple brass ring on the wall between the sink and the washing machine. On the left wall, a frosted window lets in soft morning daylight, catching the left edge of frame, its light raking across the countertop. Along the right wall, further from camera: a glass-panel walk-in shower lined with the same sage-green tile, just entering the right edge of frame, adding depth and scale.

DRESSING

Everyday lived-in details: a glass holding two toothbrushes on the countertop, a bar of soap on a ceramic dish, one or two plain amber-glass unbranded bottles, a trailing potted plant on a small wooden shelf and another plant on the counter, two framed abstract botanical art prints on the walls with NO readable text, a folded sage-green towel on a brass hook far right, warm cream ceramic floor with a sage-green bath mat, clean but not sterile, nothing staged. No visible brand names anywhere.

MIRROR

Seen at the three-quarter angle, the brass-framed mirror reflects the opposite side of the room — cream wall, sage tile line and the frosted window glow — with no camera, no tripod and no person visible in the reflection.

LIGHTING

Soft diffused morning daylight from the frosted window on the left mixed with the warm brass globe sconces by the mirror; gentle natural shadows, realistic exposure, neutral color — no stylized grade baked in.

STYLE

Photorealistic, understated documentary realism, like a real rented apartment prepared for a shoot: natural materials, believable wear, quiet domestic atmosphere.

NEGATIVE

no people, no camera or crew reflections, no text, no logos, no brand labels, no watermarks, no fisheye distortion, no cartoon or CGI look
```

## Sources

- One-shot locations: the short-drama tutorial's screenwriter skill (YouTube cBxKZcalwkM), Step 5.
- Tutorial (YouTube 1BzzdY-nK9A): 03:03 the character has to fit the location, and fake light carries into the video; 04:22–04:48 describe the lighting, it sets the mood and the overall color; 05:13 a three-quarter angle, because a straight-on shot makes the model guess the room when the angle changes; 15:32 and 17:56 later places made to belong to the first.
- Blog Step 2, "Location: Bathroom": "Write a prompt for the bathroom from our storyboard"; an empty reference, lighting described as carefully as the furniture, a three-quarter view, space for the action; prompt verbatim. Blog "Scene 2: Kitchen" and "Location: Office street": later plates match the first plate's lighting, colors and design; the kitchen plate shows the floor half bright and half dull, the change the scene then scrubs.
- ChatCut production 2026-11-15: the plate's towel replaced the towel reference; the `home` and `street` plates were generated bare with `bathroom` as the palette and light reference, and nothing leaked.
- Model: ChatCut comparison 2026-11-15, one prompt each for four models; Sunburst followed a written room layout most exactly.
- Plates for a vertical film are untested; the tutorial's plates are 16:9 for a 16:9 film.
