# Kling Image 4.0

Public model: `kling-image-4` (Kling Image 4.0 on Kling's Singapore API). Facts below are from Kling's Image 4.0 API reference and pricing page, checked 2026-11-17, plus live ChatCut runs that day. Quote the exact settings and obtain approval before submitting.

## What it offers

- Single images at `2K`, `4K` or `8K`; it is the only ChatCut image model with `8K`.
- A native image set: `imageSetCount` 2–10 returns related images from one job that share subject and style. `count` on any model gives separate, independent images.
- Long page images: `longImage: "ecommerce"` builds one product detail page from 1–3 product photos; `"webpage"` designs one full website page.
- Up to 10 reference images.

It renders no transparent background, GIF or SVG, and takes no `quality`, `background` or `complexity`.

## Settings

| Job                  | `imageSize`                | `aspectRatio`                                                               | Other settings                                                                                             |
| -------------------- | -------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Single image         | `2K` (default), `4K`, `8K` | `auto` (default), `1:1`, `16:9`, `9:16`, `4:3`, `3:4`, `3:2`, `2:3`, `21:9` | —                                                                                                          |
| Image set            | same                       | same                                                                        | `imageSetCount` 2–10                                                                                       |
| E-commerce long page | `1K` (default), `2K`       | omit                                                                        | `longImageLength`: `short` ~2–5, `medium` ~6–10 (default), `long` ~11–18 sections; 1–3 references required |
| Webpage long page    | `1K` (default), `2K`       | omit                                                                        | `webpageReferenceRoles`, one role per reference                                                            |

- `auto` lets Kling pick the ratio from the references or prompt. Choose an explicit ratio when the image must fit the timeline or a requested format.
- Webpage references are optional: at most one `style` reference (its look and layout are followed) and one `subject` reference (its main subject is kept and designed around). Give `webpageReferenceRoles` in the same order as the references.
- A long page is one image. Kling does not return HTML or the page's separate pieces.
- The prompt names references by position as `@image_1`, `@image_2`… (project references first, then URL references). Naming them makes it clear which reference plays which part.
- Prompts can be long (up to 50,000 English or 21,000 other characters; long pages 166,000 / 71,000), and can describe what to avoid.

## References

PNG or JPEG, at most 30 MB, at least 300 px on each side, aspect ratio between 2:5 and 5:2. WebP and HEIC project references are converted to PNG before sending. References outside these sizes are rejected before any charge; crop or pad them first.

## Cost

Kling bills per image, plus 0.8 units per reference image ($0.003925 per unit):

| Output               | Units per image                                   |
| -------------------- | ------------------------------------------------- |
| Single or set image  | 2K 16, 4K 24, 8K 40                               |
| Webpage long page    | 1K 140, 2K 152                                    |
| E-commerce long page | short 60/72, medium 120/140, long 200/220 (1K/2K) |

A set is billed for every image Kling returns. The final charge follows Kling's own bill for the task; the quote shows the expected credits. A 2K image with one reference took about 40 seconds on 2026-11-17; sets and long pages take longer.
