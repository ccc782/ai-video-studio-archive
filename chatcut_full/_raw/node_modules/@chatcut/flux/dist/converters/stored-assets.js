import { convertNumberToMicroseconds } from "../time.js";
import { toMediaInfo } from "../media/info.js";
import { BUILTIN_AUDIO_EFFECTS, BUILTIN_AUDIO_TRANSITIONS, BUILTIN_PIXEL_EFFECTS, BUILTIN_PIXEL_TRANSITIONS, } from "../builtins/index.js";
import { createBuiltinPixelEffectAsset } from "../builtins/pixel-effect-rules.js";
export function convertStoredMediaAsset(asset, projectId, mediaFileInfo) {
    if (asset.type === "motion-graphic") {
        return {
            ...(asset.analysis ? { analysis: asset.analysis } : {}),
            capabilities: asset.capabilities,
            description: asset.description,
            duration: asset.duration,
            folderId: null,
            hidden: false,
            height: asset.height,
            id: asset.id,
            name: asset.name,
            projectId,
            sortOrder: 0,
            properties: asset.properties,
            path: asset.path,
            runtime: asset.runtime,
            ...(asset.status ? { status: asset.status } : {}),
            ...(asset.error ? { error: asset.error } : {}),
            type: "motion-graphic",
            width: asset.width,
        };
    }
    if (asset.type === "captions") {
        return {
            duration: convertNumberToMicroseconds(0),
            filename: asset.fileName ?? asset.id,
            folderId: null,
            hidden: false,
            id: asset.id,
            mimeType: "captions/*",
            name: asset.id,
            path: asset.path ?? "",
            projectId,
            sizeBytes: asset.sizeBytes,
            sortOrder: 0,
            type: "captions",
        };
    }
    const base = {
        contentSha256: readStoredContentSha256(asset),
        filename: asset.fileName || asset.id,
        folderId: null,
        hidden: false,
        id: asset.id,
        mimeType: `${asset.type}/*`,
        name: asset.fileName || asset.id,
        path: asset.path,
        projectId,
        sizeBytes: asset.sizeBytes,
        sortOrder: 0,
        ...(asset.status ? { status: asset.status } : {}),
        ...(asset.error ? { error: asset.error } : {}),
    };
    const streamProbe = mediaFileInfo &&
        (mediaFileInfo.kind === "audio" || mediaFileInfo.kind === "video")
        ? toMediaInfo(mediaFileInfo)
        : undefined;
    switch (asset.type) {
        case "audio": {
            const candidate = streamProbe
                ? {
                    ...streamProbe,
                    ...(asset.mediaInfo?.timecode && !("timecode" in streamProbe)
                        ? { timecode: asset.mediaInfo.timecode }
                        : {}),
                }
                : asset.mediaInfo;
            const mediaInfo = candidate && "audioChannels" in candidate ? candidate : undefined;
            return {
                ...base,
                duration: asset.duration,
                ...(mediaInfo ? { mediaInfo } : {}),
                type: "audio",
            };
        }
        case "gif":
            return {
                ...base,
                duration: asset.duration,
                height: asset.height,
                ...(asset.mediaInfo ? { mediaInfo: asset.mediaInfo } : {}),
                type: "gif",
                width: asset.width,
            };
        case "image":
        case "svg":
            return {
                ...base,
                height: asset.height,
                ...(asset.mediaInfo ? { mediaInfo: asset.mediaInfo } : {}),
                type: asset.type,
                width: asset.width,
            };
        case "video": {
            const candidate = streamProbe
                ? {
                    ...streamProbe,
                    ...(asset.mediaInfo?.timecode && !("timecode" in streamProbe)
                        ? { timecode: asset.mediaInfo.timecode }
                        : {}),
                }
                : asset.mediaInfo;
            const mediaInfo = candidate && "audioChannels" in candidate ? candidate : undefined;
            return {
                ...base,
                duration: asset.duration,
                fps: mediaInfo ? readPositiveNumberOrNull(mediaInfo.frameRate) : null,
                hasAudio: asset.hasAudio,
                height: asset.height,
                ...(mediaInfo ? { mediaInfo } : {}),
                type: "video",
                width: asset.width,
            };
        }
    }
}
function readStoredContentSha256(asset) {
    if (!("contentSha256" in asset))
        return undefined;
    return asset.contentSha256;
}
export function convertAudioEffectAsset(asset, projectId) {
    if ("path" in asset) {
        return {
            ...asset,
            description: asset.description ?? asset.id,
            folderId: null,
            hidden: false,
            name: asset.name ?? asset.id,
            projectId,
            sortOrder: 0,
        };
    }
    const builtin = BUILTIN_AUDIO_EFFECTS.find((candidate) => candidate.id === asset.id);
    return {
        description: builtin.description,
        folderId: null,
        hidden: false,
        id: asset.id,
        name: builtin.name,
        properties: builtin.properties,
        capabilities: builtin.capabilities ? [...builtin.capabilities] : [],
        projectId,
        type: "audio-effect",
        sortOrder: 0,
    };
}
export function convertAudioTransitionAsset(asset, projectId) {
    if ("path" in asset) {
        return {
            ...asset,
            folderId: null,
            hidden: false,
            projectId,
            sortOrder: 0,
        };
    }
    const builtin = BUILTIN_AUDIO_TRANSITIONS.find((candidate) => candidate.id === asset.id);
    return {
        description: builtin.description,
        folderId: null,
        hidden: false,
        id: builtin.id,
        name: builtin.name,
        projectId,
        sortOrder: 0,
        type: "audio-transition",
    };
}
export function convertPixelEffectAsset(asset, projectId) {
    const builtin = BUILTIN_PIXEL_EFFECTS.find((candidate) => candidate.id === asset.id);
    if (builtin) {
        return createBuiltinPixelEffectAsset(builtin, projectId);
    }
    if (!("path" in asset))
        throw new Error("Invalid stored value");
    return {
        path: asset.path,
        runtime: asset.runtime,
        description: asset.description,
        folderId: null,
        hidden: false,
        id: asset.id,
        name: asset.name,
        capabilities: asset.capabilities,
        projectId,
        properties: asset.properties,
        ...(asset.status ? { status: asset.status } : {}),
        ...(asset.error ? { error: asset.error } : {}),
        type: "pixel-effect",
        sortOrder: 0,
    };
}
export function convertPixelTransitionAsset(asset, projectId) {
    const builtin = BUILTIN_PIXEL_TRANSITIONS.find((candidate) => candidate.id === asset.id);
    if (builtin) {
        return {
            description: builtin.description,
            folderId: null,
            hidden: false,
            id: builtin.id,
            name: builtin.name,
            projectId,
            properties: builtin.properties.map((property) => ({ ...property })),
            type: "pixel-transition",
            sortOrder: 0,
        };
    }
    if (!("path" in asset))
        throw new Error("Invalid stored value");
    return {
        path: asset.path,
        runtime: asset.runtime,
        description: asset.description,
        folderId: null,
        hidden: false,
        id: asset.id,
        name: asset.name,
        projectId,
        properties: asset.properties,
        ...(asset.status ? { status: asset.status } : {}),
        ...(asset.error ? { error: asset.error } : {}),
        type: "pixel-transition",
        sortOrder: 0,
    };
}
function readPositiveNumberOrNull(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0
        ? value
        : null;
}
