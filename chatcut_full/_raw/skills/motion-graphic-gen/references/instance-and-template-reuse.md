# Instance and template reuse

Read this before borrowing implementation code, reusing components or planning
a batch. Instance discovery and ordinary visual-reference delivery belong to
[steps 3–5 of the main skill](../SKILL.md#3-inspect-instances).

## Code sources

- For a project MG, inspect its editable properties first. Property-only changes
  use per-item `propertyOverrides`; internal changes follow the existing-MG
  revision workflow.
- An instance's `code` part contains the reference JSX. For its saved property
  schema and default values, follow `templateInspection`, or call
  `manage_template {action: "list_assets", templateId: "<templateId>"}` and
  match `referenceAssetId` in `motionGraphicAssets`. `get` reads template
  metadata only. Do not infer defaults from the hero or from prop names in JSX.
  Design Style template refs are normal template IDs. For now, use them as
  generation references rather than applying or copying them by default.
- A code reference may come from the selected instance, a template or an
  accepted project MG. Read its code when borrowing the implementation.
- Use an accepted role anchor for the same recurring visual job. For a new role,
  use a matching template or the selected style/instance references.
- Template asset IDs are not project asset IDs. A code snapshot alone is not
  an editable project asset.

## Pass code to the maker

Keep `designStyle: "core"` and the chosen visual references. For a library
instance, add `"code"` to its `referenceExamples.parts`, alongside `hero`
(and `motion` when relevant). For project MG or template code, use
`referenceAssetIds: ["<asset-or-template-ID>:template"]` or `:style` instead.
Use at most ONE code source across both inputs; images can accompany it.

Choose the mode explicitly:

- `template`: same structure, canvas role and visual identity. Preserve layout,
  typography, colors, spacing and motion; replace old copy/data and describe
  the required changes.
- `style`: adapt the source structure or visual identity to the current content
  and fixed project Design Style. Preserve useful code without forcing the
  content/count into existing slots. A fullscreen chapter and a chapter lower
  third have different canvas roles.

For same-style instance code use `role: "style"`. A same-structure payload is:

```json
{
  "id": "mg-reference:instance:<UUID>",
  "parts": ["hero", "code"],
  "reuseMode": "template",
  "role": "style"
}
```

Use `role: "form"` only for cross-style structure; the backend forces `style`
reuse mode for that role, even if `reuseMode: "template"` was requested.

A template ID can go directly to generation; applying/copying it first is
unnecessary for code reference alone. Use `copy_assets` only when generated
output must embed/remap template media as project-local assets. Passing code
still starts generation of a new asset; it is not direct template application.

## Recurring components

Before a batch, map each MG's viewer job, content, form, target shot, speech
span, reading time and internal beats. Keep one visual language while choosing
a form for each job; a shared color or panel treatment alone is not a reuse reason.

For a new custom direction, check one composed result before extending it
across the video. Reuse an accepted asset with item properties when the viewer
job, information structure and visual form recur and its schema expresses the
differences. Otherwise use the accepted role anchor with the appropriate reuse
mode above, or choose a new instance for a different form. Verify each recurring
form in its own shot before expanding it.
