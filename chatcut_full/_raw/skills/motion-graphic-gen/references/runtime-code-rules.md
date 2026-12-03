# Desktop MG runtime and revision rules

Preserve the inspected asset's source format, confirmed Design Style, dimensions,
property keys and unaffected behavior. Change them only when the requested edit
requires it. New generation uses `submit_motion_graphic`; this reference covers
localized revisions of existing assets.

Load `create-motion-graphics` and read `references/runtime-api.md` relative to
that Skill’s directory before selecting libraries or changing the entry interface. Desktop uses Flux's
native validation, not the Web export validator. HTML exports its lifecycle and
reads resolved `props`; Remotion supports JS/JSX, TS/TSX, imports, exports and
relative modules. Preserve a working legacy injected-globals component rather
than converting its format for an unrelated edit. Do not impose Web-only bans on
imports, `Sequence`, `AbsoluteFill`, inline expressions or root elements.

Keep animation deterministic at arbitrary frames, including seeking and export.
For Remotion, read frame from `useCurrentFrame()` and editable values from
`item.props`. Match schema keys and declared defaults, expose user-editable text
and colors, and bind media properties to current-project asset IDs. Handle empty
media selections. Use supported fonts and check longer copy and animated bounds.

When the user has provided or approved an image of a subject (character, product, logo, or photograph), use that image as an image asset in the Motion Graphic and display it with `<Img>`, cropping or masking as needed. Do not redraw it with shapes or code. If it cannot be used as is, tell the user before making a new version.

For linked multi-file assets, edit the entry and supporting modules together in
their existing source layout. `edit_asset codeFile` reads one file; a copied
entry alone does not include its siblings. Keep source files available for
playback and export.

Apply changes through [Revise an existing MG](revising-existing-mg.md), updating
code and schema together when necessary. See [Property changes](property-changes.md)
for defaults versus per-item overrides. Inspect the composed entry, settled
state and exit; a successful update or thumbnail does not prove playback.
