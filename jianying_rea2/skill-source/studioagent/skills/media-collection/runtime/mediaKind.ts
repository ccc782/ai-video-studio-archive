import { extname } from "node:path";
import type { MediaCollectionKind } from "./contracts";

export type DetectedMediaKind = MediaCollectionKind | "unknown";

export function mediaKindFromExtension(path: string): DetectedMediaKind {
  const extension = extname(path.split(/[?#]/, 1)[0] ?? "").toLowerCase();
  if ([".mp4", ".mov", ".m4v", ".webm", ".mkv"].includes(extension)) {
    return "video";
  }
  if ([".png", ".jpg", ".jpeg", ".webp", ".gif"].includes(extension)) {
    return "image";
  }
  if ([".mp3", ".wav", ".aac", ".m4a", ".flac"].includes(extension)) {
    return "audio";
  }
  return "unknown";
}

export function mediaKindFromContentType(
  contentType: string,
): DetectedMediaKind {
  if (/^video\//i.test(contentType)) {
    return "video";
  }
  if (/^image\//i.test(contentType)) {
    return "image";
  }
  if (/^audio\//i.test(contentType)) {
    return "audio";
  }
  return "unknown";
}

export function mediaExtensionFromPath(path: string): string {
  const extension = extname(path.split(/[?#]/, 1)[0] ?? "").toLowerCase();
  return mediaKindFromExtension(path) === "unknown" ? "" : extension;
}

export function mediaExtensionFromKind(kind: MediaCollectionKind): string {
  if (kind === "image") {
    return ".png";
  }
  if (kind === "audio") {
    return ".mp3";
  }
  return ".mp4";
}

export function mediaExtensionFromUrlOrKind(
  url: string,
  kind: MediaCollectionKind,
): string {
  try {
    return mediaExtensionFromPath(new URL(url).pathname)
      || mediaExtensionFromKind(kind);
  } catch {
    return mediaExtensionFromKind(kind);
  }
}
