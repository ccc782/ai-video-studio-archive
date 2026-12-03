# Character sheet

One wide sheet per person: a close-up of the face plus front and back full-body views, on a neutral grey background in soft, even light. Only the close-up shows the face; the front body view covers the head with a grey circle. Otherwise the video model may take the face from the close-up in one shot and from the full-body view in another, and the character starts to look like a different person. If the model still draws a face, erase it with an edit.

- **Describe the person:** approximate age, look, outfit and the expression the role needs. A comedy lead is caught smiling; the sheet's expression carries into the acting.
- **Grey and soft light** avoid glare and overexposure. Check every candidate at full size: a blown-out highlight on skin turns plastic in close-ups, and thin stripes or fine checks shimmer in motion.
- **Worn items that come off during the story** (gloves, glasses, a jacket) belong on the sheet when the character starts with them. Jewellery or accessories that must be exact get their own close-up, attached when the sheet is made.
- **Background people:** take extras from one group reference, the whole group in one image with different faces and poses in a shared style, and say who they are not.
- **Wardrobe, hair or condition change:** edit the locked sheet and change only that, then compare the face and proportions with the original before spending video credits.
- **Model:** GPT Image 2.6 Sunburst or Seedream 5.5.
- **In the video prompt,** the sheet's reference line says the covered heads in the body views are a mask and that the grey background and studio light are not carried over.
- Make a few candidates in different directions, one prompt each, and let the user pick; lock and name the pick (short-film-guide's `references/project-assets.md`).

## Example: wardrobe edit (from the tutorial's blog)

```
Edit the attached character sheet. Keep the same man and the same three-panel layout. Preserve his facial identity, curly brown hair, blue eyes, expression, skin texture, body proportions, poses and bare feet. Keep the close-up portrait on the left, front body view in the center and back body view on the right. Preserve the gray circle covering the head in the center view, the gray background, framing and soft lighting.

Change only the pajamas to a plain pale-blue matte-cotton set with no stripes: a relaxed long-sleeved button-front shirt with a notched collar, white buttons, left chest pocket and thin ivory piping, plus matching loose full-length trousers with piped hems. Apply the same outfit to every visible view, including the collar in the portrait.

Preserve the natural white tooth shade visible in the reference, with individual teeth and realistic shading. No glow, halos, bloom, clipped highlights or artificial bleaching. Do not retouch the skin, change the smile, redesign his face or add any text or logos.
```

## Sources

- Tutorial (YouTube 1BzzdY-nK9A): 03:30 age, look, outfit and a playful expression for a comedy; 03:55 a grey background gives no glare or overexposure, and one sheet holds three views (face close-up, front and back body); 07:34 a blown-out forehead turned the skin plastic in close-ups; 08:27 the sheet's smile carried into the acting; 11:47 thin stripes caused slop and the pajamas were changed by an edit; 17:28–17:56 wardrobe and hair updated while keeping the face.
- Blog Step 2, "Character sheet": neutral gray background, soft even light, close-up plus front and back body views; for a wardrobe change, edit the existing sheet and compare face and body proportions. The grey circle over the head in the front view is in the example prompt.
- Model: ChatCut comparison 2026-11-15, one prompt each for GPT Image 2.6 Sunburst, Seedream 5.5, Nano Banana 2.1 and Nano Banana Pro; Sunburst and Seedream 5.5 gave the most prompt-faithful photoreal sheets.
- Why only the close-up shows the face, and erasing a face the model still draws: the short-drama tutorial's screenwriter skill (YouTube cBxKZcalwkM), Step 4, character sheet.
- Worn items that come off, exact accessories and background people: the short-drama tutorial's screenwriter skill (YouTube cBxKZcalwkM), Step 3 "Background people" and Step 4 outfit, small details and background group.
- Reference line for the mask and the studio light: ChatCut production 2026-11-15; both later scenes kept the face and outfit on the first draft.
