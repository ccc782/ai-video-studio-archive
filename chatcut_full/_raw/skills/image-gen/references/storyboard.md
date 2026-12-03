# Black-and-white boards

Boards test the shot drafts while changes are cheap: an angle or an action that fails on a board would fail in video.

- Draw each generation's drafted shots (short-film-guide step 1) as one sheet: one numbered panel per shot, labelled with the draft's shot number, clean pencil or ink with simple grayscale, the same person, room layout and props throughout.
- Draw every panel in the film's frame (16:9, 9:16 …) at the same size, because the board tests framing. Size the sheet to the grid (width : height = columns × frame width : rows × frame height); otherwise the image model reshapes or regroups the panels to fill the sheet.
- Draw boards with GPT Image 2.6 Sunburst (`gpt-image-2.6-sunburst`, `quality: "high"`): it gets screen direction, left and right, hands and feet correct, which is what a board checks. Its ratios are fixed, so choose a grid whose sheet is one of them; 2×2 and 3×3 keep the film's ratio.
- Write the board prompt from the drafts rather than the full video prompt: one continuity block (the person, the room's layout, the props), then one line per shot with its number, framing and angle, and the moment the panel shows. Timing, motion, sound and acting stay in the draft, because a panel shows a single moment.
- Black and white leaves color to the references.
- When a panel shows a wrong angle, an impossible action or missing coverage, fix the draft and redraw that panel, so the draft and the board stay matched.
- The board is for review and is not passed to the video generation; the full prompt later keeps its action order and angles.

## Example (from the tutorial's blog)

In ChatCut, run one `submit_image` call per sheet with `gpt-image-2.6-sunburst`.

```
Create eight separate black-and-white storyboard sheets for a funny WYT toothpaste commercial. Generate one sheet per call, in 16:9. Use clean pencil/ink drawings, simple grayscale shading, numbered panels and clear compositions. Keep the same character, room layout and props throughout.

STORY AND CONTINUITY

Mike is a young man with curly brown hair and an expressive smile. He starts barefoot in plain light-blue pajamas. His bathroom has a sink and mirror on the left and a washing machine on the right. WYT is a silver toothpaste tube with a white hinged flip-top cap; the cap stays attached, and the gel is transparent. After brushing, Mike notices his white teeth and tries the toothpaste on a towel, sneakers, the kitchen floor and his car. Later he wears a white suit and white sneakers, with platinum-blond hair. The gray and white cars are the same left-hand-drive car. A black cat becomes a white cat only in the final payoff.

SHEET 1 — MORNING ROUTINE

Shots 1–5: angled wide view of Mike at the bathroom sink; close-up of the tube in his left hand; close-up of gel going onto a toothbrush; overhead view of him brushing; low-angle view of the brushing.

SHEET 2 — THE DISCOVERY

Shots 7–9: Mike washes his face, smiles into the mirror, notices his teeth, then looks at the faded towel and compares their shades. Use the reflection for the reaction. Shot 6 is intentionally omitted; preserve these numbers.

SHEET 3 — THE EXPERIMENT

Shots 10–12: view from inside the washer drum as Mike loads the towel; close-up of gel going into the detergent drawer; close-up of his finger pressing START. He must not turn the program dial.

SHEET 4 — THE RESULT

Shots 13–14: Mike takes out the white towel without steam, compares it with his teeth in the mirror, then exits the frame. Keep Mike on the left and the washer on the right.

SHEET 5 — SHOES AND FLOOR

Shots 15–18: close-up of a toothbrush scrubbing a dirty sneaker; clean and dirty sneakers side by side; floor-level view of the brush; overhead kitchen shot showing a clear boundary between dirty and cleaned tiles.

SHEET 6 — A BIGGER IDEA

Shots 19–21: Mike leaves his house in the white suit with blond hair; overhead wide view showing the whole dull gray car; closer reaction as he rolls up his sleeves.

SHEET 7 — THE CAT

On the office street: close-up of the now-white car's wheel stopping; Mike exits the driver's door and closes it; black cat close-up; Mike's reaction as he says “No way”; locked wide shot of him chasing the cat to screen-right. Show the car transformation across a cut.

SHEET 8 — WYT AND THE PAYOFF

A clean product composition with the closed silver WYT tube and the readable lowercase slogan “make it bright”; then a frontal full-body wide shot of Mike sitting on a bench, calmly petting the white cat.

Keep every camera angle and action in this order. No color, extra characters, decorative captions or invented scenes. Return all eight sheets in sequence.
```

## Sources

- Tutorial (YouTube 1BzzdY-nK9A): 01:17 make a storyboard first; 01:42 the prompt writer breaks the story into video prompts; 02:07–02:36 those prompts are tested with boards and fixed, and prompts and boards are kept matched; 14:39 the same shots in every take let the best of each be cut together.
- Blog Step 1: the board prompt is a story-and-continuity block plus a short shot list per sheet; boards drawn from the planned shots with Seedream 5.5, one sheet per call, 16:9, numbered panels, the same character, room layout and props; "Fix those decisions while you're still working with images. Keep the video prompts aligned with the panels, too." Prompt verbatim except the model name at its start. It names no grid or panel shape.
- Panel frame and sheet size: ChatCut test 2026-11-16 (Seedream 5.5, 16:9 film). Ten panels asked as two rows of five on a 16:9 sheet came out as tall panels, or regrouped with a tall phone close-up; as five rows of two on a sheet sized to that grid, all ten came out 16:9 and in order.
