export function supportsLinuxVideoFormat(format, frameRate) {
    if (!Number.isFinite(frameRate) || frameRate <= 0)
        return false;
    switch (format) {
        case "mp4_h264":
            return frameRate >= 1 && frameRate <= 60;
        case "mov_prores_4444":
        case "mp4_rec2100_hlg":
            return true;
    }
}
