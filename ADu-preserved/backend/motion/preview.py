"""Read-only access to a sealed, locally generated browser composition."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, cast

from motion.build import file_sha256
from motion.contracts import canonical_digest

WEB_EXTENSIONS = {".html", ".js", ".css", ".json", ".png", ".jpg", ".jpeg", ".webp", ".woff", ".woff2", ".ttf", ".otf"}
SYSTEM_FONTS = {"SFNSMono.ttf", "SFNS.ttf", "PingFang.ttc"}


def preview_thumbnails(plan: dict[str, Any], result: dict[str, Any], files: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    """Expose only current group covers inside the same verified capability."""
    raw = result.get("shot_thumbnails", [])
    if not isinstance(raw, list):
        raise ValueError("分镜封面清单无效，请重新制备。")
    rows = cast(list[Any], raw)
    if len(rows) > 200:
        raise ValueError("分镜封面清单无效，请重新制备。")
    groups = {group["id"]: group for group in plan.get("groups", [])}
    seen: set[str] = set()
    width, height = result.get("width", 1920), result.get("height", 1080)
    dimensions = (480, 270) if (width, height) == (1920, 1080) else (270, 480)
    verified: list[dict[str, Any]] = []
    for value in rows:
        if not isinstance(value, dict):
            raise ValueError("分镜封面记录无效。")
        row = cast(dict[str, Any], value)
        group_id = row.get("group_instance_id")
        if not isinstance(group_id, str):
            raise ValueError("分镜封面身份无效。")
        group = groups.get(group_id)
        relative = row.get("relative_path")
        record = files.get(relative) if isinstance(relative, str) else None
        if (not group or group_id in seen or not record or not re.fullmatch(r"__shot-thumbnails/shot-\d{3}\.jpg", relative or "")
                or row.get("asset_id") != "ma_" + record["sha256"][:24]
                or (row.get("width"), row.get("height")) != dimensions
                or type(row.get("frame")) is not int
                or (row.get("start_frame"), row.get("end_frame")) != (group["start_frame"], group["end_frame"])
                or not group["start_frame"] <= row["frame"] < group["end_frame"]):
            raise ValueError("分镜封面与当前编排或封存画面不一致，请重新制备。")
        seen.add(group_id)
        verified.append(row)
    return verified


def preview_closure(attempt: Path, result: dict[str, Any]) -> dict[str, dict[str, Any]]:
    manifest = attempt / "generated-dependencies.json"
    root = attempt / "project"
    if (result.get("preview_protocol_version") != 1 or Path(result.get("project_path", "")) != root
            or root.is_symlink() or manifest.is_symlink() or not manifest.is_file()
            or not result.get("generated_manifest_sha256")
            or file_sha256(manifest) != result["generated_manifest_sha256"]):
        raise ValueError("预览需要本机制备并封存的完整工程，不能执行导入或被更改的 HTML。")
    raw = json.loads(manifest.read_text(encoding="utf-8"))
    records: list[dict[str, Any]] | None = raw.get("files")
    if not isinstance(records, list) or canonical_digest(records) != raw.get("closure_sha256"):
        raise ValueError("预览依赖清单摘要失效。")
    files = {row["path"]: row for row in records if Path(row["path"]).suffix.lower() in WEB_EXTENSIONS}
    if "index.html" not in files:
        raise ValueError("预览入口缺失。")
    return files


def preview_fonts(attempt: Path, result: dict[str, Any]) -> dict[str, dict[str, Any]]:
    """Use attested installed fonts locally without redistributing their bytes."""
    digest = result.get("external_font_manifest_sha256")
    if not digest:
        return {}
    manifest = attempt / "external-fonts.json"
    if manifest.is_symlink() or not manifest.is_file() or file_sha256(manifest) != digest:
        raise ValueError("预览字体依赖清单已改变。")
    data = json.loads(manifest.read_text())
    if canonical_digest(data.get("files")) != data.get("closure_sha256"):
        raise ValueError("预览字体摘要失效。")
    result = {}
    for record in data["files"]:
        path = Path(record["path"])
        if (path.parent != Path("/System/Library/Fonts") or path.name not in SYSTEM_FONTS
                or record.get("role") != "external-system-font" or record.get("redistributed") is not False):
            raise ValueError("预览不能暴露未声明的系统资源。")
        result["__system-fonts/" + path.name] = record
    return result


def preview_css(text: str, fonts: dict[str, dict[str, Any]]) -> str:
    def replace(match: re.Match[str]) -> str:
        path = Path(match[1])
        relative = "__system-fonts/" + path.name
        if relative not in fonts or fonts[relative]["path"] != str(path):
            raise ValueError("模板所需字体尚未封存，请重新制备预览。")
        return relative
    return re.sub(r"file://(/System/Library/Fonts/[^\s'\"()]+)", replace, text)


def verified_preview_file(root: Path, files: dict[str, dict[str, Any]], relative: str) -> Path:
    record = files.get(relative)
    path = root / relative
    if (root.is_symlink() or root.resolve() != root or not record or Path(relative).is_absolute() or any(part in (".", "..") for part in relative.split("/"))
            or path.is_symlink() or not path.resolve().is_relative_to(root.resolve()) or not path.is_file()
            or path.stat().st_size != record["bytes"] or file_sha256(path) != record["sha256"]):
        raise ValueError("预览资源缺失、越界或已改变；请重新制备。")
    return path


def preview_frame_sequences(files: dict[str, dict[str, Any]]) -> list[tuple[str, int, str, list[int]]]:
    """Only names in this sealed capability closure may be warmed ahead of time."""
    sequences: dict[tuple[str, int, str], set[int]] = {}
    for relative in files:
        if (Path(relative).is_absolute() or any(part in ("", ".", "..") for part in relative.split("/"))
                or any(character in relative for character in ("\\", ":", "?", "#", "%"))):
            continue
        match = re.fullmatch(r"(.*/(?:f_|t_))(\d{4,8})(\.(?:jpg|jpeg|png|webp))", relative)
        if match:
            key = (match[1], len(match[2]), match[3])
            sequences.setdefault(key, set()).add(int(match[2]))
    return [(prefix, digits, suffix, sorted(frames)) for (prefix, digits, suffix), frames in sorted(sequences.items())]


def preview_html(path: Path, *, build_id: str, total_frames: int,
                 files: dict[str, dict[str, Any]] | None = None) -> str:
    config = json.dumps({"build_id": build_id, "total_frames": total_frames,
                         "frame_sequences": preview_frame_sequences(files or {})}, ensure_ascii=True).replace("<", "\\u003c")
    bridge = r'''
<script>
(() => {
  const config = __CONFIG__;
  const protocol = 'adudir-motion-preview-v1';
  const send = payload => parent.postMessage({ protocol, build_id: config.build_id, ...payload }, '*');
  let pending = null, rendering = false;
  const decoded = new WeakMap();
  // Advisory resource warming only: never selects a display frame or changes time.
  const createFrameWarmer = sequences => {
    const catalogs = new Map(sequences.map(([prefix, digits, suffix, frames]) => [
      new URL(prefix, document.baseURI).href, { digits, suffix, frames: new Set(frames) }
    ]));
    const retained = new Map(), failed = new Set(), queue = [];
    const stats = { requested: 0, loaded: 0, failed: 0, evicted: 0, maxEntries: 0,
      maxBytes: 0, maxActive: 0, maxQueued: 0, bytes: 0, active: 0, queued: 0 };
    // This bounds our retained references/estimated decoded pixels, not Chromium's
    // separate HTTP/decoded-image cache. Actual dimensions can evict a hint.
    const maximumEntries = 8, maximumBytes = 64 * 1024 * 1024, maximumActive = 2, horizon = 6;
    let active = true;
    const finish = entry => {
      if (entry.slotActive) { entry.slotActive = false; stats.active--; }
      if (entry.removed && !entry.released) { stats.bytes -= entry.bytes; entry.released = true; }
    };
    const drop = key => {
      const entry = retained.get(key);
      if (!entry) return;
      retained.delete(key); entry.removed = true; stats.evicted++;
      // A cancelled Image.decode() notification can arrive late. Release our
      // own hint slot now; its eventual reply cannot release it a second time.
      finish(entry);
      // Clear completed hints too: removing the Map reference alone can keep
      // native decoded pixels alive until Chromium collects the Image object.
      if (entry.image) entry.image.src = '';
    };
    const drain = () => {
      while (active && stats.active < maximumActive && queue.length) {
        const entry = queue.shift(); stats.queued = queue.length;
        if (retained.get(entry.url) !== entry) continue;
        stats.active++; stats.maxActive = Math.max(stats.maxActive, stats.active); stats.requested++;
        const img = new Image(); entry.image = img; entry.loading = true; entry.slotActive = true; img.src = entry.url;
        // Share the exact-image native bitmap decode/release contract with the
        // visible frame. Image.decode() alone can retain cancelled notifications.
        decodeVisible(img, entry.url).then(() => {
          if (!active || retained.get(entry.url) !== entry) return;
          entry.loading = false;
          const bytes = img.naturalWidth * img.naturalHeight * 4;
          stats.bytes += bytes - entry.bytes; entry.bytes = bytes; stats.loaded++;
          while (stats.bytes > maximumBytes && retained.size) drop(retained.keys().next().value);
          stats.maxBytes = Math.max(stats.maxBytes, stats.bytes);
        }).catch(() => {
          if (active && !entry.removed) {
            if (failed.size >= 32) failed.delete(failed.values().next().value);
            failed.add(entry.url); stats.failed++; drop(entry.url);
          }
        }).finally(() => {
          entry.loading = false;
          finish(entry); drain();
        });
      }
    };
    const warm = images => {
      if (!active) return;
      const wanted = [];
      for (const img of images) {
        const match = img.src.match(/^(.*(?:f_|t_))(\d{4,8})(\.(?:jpg|jpeg|png|webp))$/);
        if (!match || !img.naturalWidth || !img.naturalHeight) continue;
        const catalog = catalogs.get(match[1]);
        if (!catalog || catalog.digits !== match[2].length || catalog.suffix !== match[3]) continue;
        const bytes = img.naturalWidth * img.naturalHeight * 4;
        for (let i = 1; i <= horizon; i++) {
          const frame = Number(match[2]) + i;
          if (!catalog.frames.has(frame)) continue;
          wanted.push({ url: match[1] + String(frame).padStart(catalog.digits, '0') + catalog.suffix, bytes, distance: i });
        }
      }
      // Interleave nearest candidates across visible sequences so a second
      // sequence does not repeatedly evict the first one's next frame.
      wanted.sort((a, b) => a.distance - b.distance);
      const unique = [...new Map(wanted.map(item => [item.url, item])).values()].slice(0, maximumEntries);
      const allowed = new Set(unique.map(item => item.url));
      for (const key of retained.keys()) if (!allowed.has(key)) drop(key);
      // Cancelled queued entries must not accumulate behind a slow decode.
      for (let i = queue.length - 1; i >= 0; i--) if (retained.get(queue[i].url) !== queue[i]) queue.splice(i, 1);
      for (const request of unique) {
        if (failed.has(request.url) || retained.has(request.url)) continue;
        if (request.bytes > maximumBytes || retained.size >= maximumEntries || stats.bytes + request.bytes > maximumBytes) continue;
        const entry = { ...request, image: null };
        retained.set(entry.url, entry); stats.bytes += entry.bytes; queue.push(entry);
        stats.maxEntries = Math.max(stats.maxEntries, retained.size); stats.maxBytes = Math.max(stats.maxBytes, stats.bytes);
      }
      stats.queued = queue.length; stats.maxQueued = Math.max(stats.maxQueued, queue.length);
      drain();
    };
    const isFrame = source => {
      const match = source.match(/^(.*(?:f_|t_))(\d{4,8})(\.(?:jpg|jpeg|png|webp))$/);
      const catalog = match && catalogs.get(match[1]);
      return !!(catalog && catalog.digits === match[2].length && catalog.suffix === match[3]
        && catalog.frames.has(Number(match[2])));
    };
    return { warm, stats, isFrame, close() {
      active = false; queue.length = 0; stats.queued = 0;
      for (const key of retained.keys()) drop(key);
    } };
  };

  const warmer = createFrameWarmer(config.frame_sequences);
  window.ADU_PREVIEW_RESOURCE_STATS = warmer.stats;
  addEventListener('pagehide', warmer.close);
  const ready = Promise.resolve(window.READY).then(async () => {
    await document.fonts.ready;
    if (typeof window.renderAt !== 'function' || document.querySelector('video,audio')) throw Error('Invalid deterministic composition');
    send({ type: 'ready', fps: 60, total_frames: config.total_frames });
  }).catch(error => { send({ type: 'error', message: String(error) }); throw error; });
  ready.catch(() => {});
  const decodeVisible = async (img, expected) => {
    // Electron can defer HTMLImageElement.decode() notifications by two RAFs
    // for each reassigned frame. Decode the same loaded, sealed image into a
    // temporary bitmap, then release it; the SDK's image, time and styles stay.
    if (typeof createImageBitmap !== 'function' || !warmer.isFrame(expected)) {
      await img.decode(); return;
    }
    if (!img.complete || !img.naturalWidth) await new Promise((resolve, reject) => {
      let timer;
      const cleanup = () => {
        img.removeEventListener('load', loaded); img.removeEventListener('error', failed); clearTimeout(timer);
      };
      const loaded = () => { cleanup(); resolve(); };
      const failed = () => { cleanup(); reject(Error('Frame image could not be loaded')); };
      img.addEventListener('load', loaded); img.addEventListener('error', failed);
      timer = setTimeout(failed, 10000);
      if (img.complete) { if (img.naturalWidth) loaded(); else failed(); }
    });
    if (img.src !== expected || !img.naturalWidth || (img.currentSrc && img.currentSrc !== expected)) {
      throw Error('Frame image changed while loading');
    }
    const bitmap = await createImageBitmap(img);
    try {
      if (img.src !== expected || (img.currentSrc && img.currentSrc !== expected)
          || bitmap.width !== img.naturalWidth || bitmap.height !== img.naturalHeight
          || !bitmap.width || !bitmap.height) throw Error('Frame image changed while decoding');
    } finally { bitmap.close(); }
  };
  const drain = async () => {
    if (rendering) return;
    rendering = true;
    try {
      await ready;
      while (pending) {
        const request = pending; pending = null;
        await window.renderAt(request.frame / 60);
        // Match the official renderer's painted-image contract. Decoding every
        // unchanged or hidden image on every frame adds avoidable work, and a
        // hidden outgoing sequence can have its decode cancelled by Chromium.
        const visible = [...document.images].filter(img => {
          if (!(img.getAttribute('src') || img.currentSrc)) return false;
          for (let el = img; el; el = el.parentElement) {
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
          }
          return true;
        });
        await Promise.all(visible.map(async img => {
          const expected = img.src;
          // Seeking back can reassign an already decoded URL after the element
          // displayed another frame. Its previous decode is no longer evidence
          // that the current resource has finished loading.
          if (decoded.get(img) !== expected || !img.complete || !img.naturalWidth) {
            try { await decodeVisible(img, expected); }
            catch (error) {
              if (error.name !== 'EncodingError' || img.src !== expected || !img.complete || !img.naturalWidth) throw error;
              await new Promise(resolve => requestAnimationFrame(resolve));
              await decodeVisible(img, expected);
            }
            if (img.src !== expected) throw Error('Image source changed while decoding');
            decoded.set(img, expected);
          }
          if (!img.naturalWidth) throw Error('Broken image resource');
        }));
        if (!pending) { warmer.warm(visible); send({ type: 'frame', seq: request.seq, frame: request.frame }); }
      }
    } catch (error) { warmer.close(); send({ type: 'error', message: String(error) }); }
    finally { rendering = false; }
  };
  addEventListener('message', event => {
    const data = event.data;
    if (event.source !== parent || data?.protocol !== protocol || data.build_id !== config.build_id || data.type !== 'frame'
        || !Number.isSafeInteger(data.seq) || data.seq < 0 || !Number.isSafeInteger(data.frame)
        || data.frame < 0 || data.frame >= config.total_frames) return;
    pending = { seq: data.seq, frame: data.frame }; void drain();
  });
})();
</script>
'''.replace("__CONFIG__", config)
    return path.read_text(encoding="utf-8").replace("</body>", bridge + "</body>")
