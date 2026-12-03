# Seedream 5.5

Use public alias `seedream-5.5`; the server pins `doubao-seedream-5-5-261028` on China Ark. Keep the default model unchanged unless the user selects Seedream or its capabilities are needed. Quote and obtain approval before submitting.

- Ordinary generation/editing: required prompt, zero to ten references. `imageSize`: `1K` (ChatCut default), `1.5K`, `2K`; no 4K. `seedreamSize` optionally overrides the tier with exact `WIDTHxHEIGHT`, 921600–4624220 pixels and aspect ratio 1:16–16:1.
- `outputFormat`: `png` (default) or `jpeg`. `background`: `auto`, `opaque`, `transparent`; transparent requires PNG.
- Visible watermarks are always disabled. The legacy `watermark` field is ignored; do not offer it as a setting. `optimizePromptMode`: only `standard`. `responseFormat`: `url` (default) or `b64_json`; both become durable project assets.
- References: JPEG, PNG, WebP, BMP, TIFF, GIF, HEIC/HEIF; at most 30 MB each, sides >14 px, area 196–36000000 pixels, aspect 1:16–16:1. Reference URL loaders may have stricter transport limits; follow their returned errors rather than bypassing them.
- Layer mode: `layerDecomposition:true`, exactly one PNG/JPEG reference. Prompt can be empty. `imageSize`: `auto` (default), `1K`, `1.5K`, `2K`. Do not send background or custom dimensions. `layerMaxImages`: integer 2–100, default 30, including the base; `layerTextRecognition`: boolean, default false, returns OCR on regular text layers. Input area must be at least 262144 pixels. Base uses the requested PNG/JPEG format; other layers are transparent PNG. Every returned layer is an output and affects cost. A layer failure fails the request.
- No quality, complexity, seed, negative prompt, mask, streaming, sequential or web-search options. `count` starts separate jobs, not native sequential generation. Safety identifiers are server-owned; do not supply them.

Honor user-approved dimensions and output count. Do not repeat an interrupted generation automatically: the provider may still complete and charge it. Inspect returned assets and metadata before claiming alpha, OCR accuracy or layer quality.
