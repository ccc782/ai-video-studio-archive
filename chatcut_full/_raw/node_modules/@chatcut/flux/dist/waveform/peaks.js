/** Parse native peaks and build display resolutions without changing time units. */
export function parseWaveformPeaks(bytes, maxBytes = Number.MAX_SAFE_INTEGER) {
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 256)
        throw new Error("Waveform peak budget must be at least 256 bytes");
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.byteLength < 32 ||
        view.getUint32(0, true) !== 0x4b504343 ||
        view.getUint16(4, true) !== 1)
        throw new Error("Invalid waveform resource");
    const sampleRate = view.getUint32(8, true);
    const samplesPerPeak = view.getUint32(12, true);
    const peakCount = view.getUint32(16, true);
    const totalSamples = Number(view.getBigUint64(20, true));
    if (!sampleRate ||
        !samplesPerPeak ||
        !Number.isSafeInteger(totalSamples) ||
        32 + peakCount * 4 > bytes.byteLength ||
        Math.ceil(totalSamples / samplesPerPeak) !== peakCount)
        throw new Error("Invalid waveform metadata");
    // Reserve room for the geometric series of coarser levels, including rounding.
    const maxPeaks = Math.max(1, Math.floor((maxBytes / 4 - 16) * 0.9));
    const factor = Math.max(1, Math.ceil(peakCount / maxPeaks));
    const peaks = new Float32Array(Math.ceil(peakCount / factor));
    for (let index = 0; index < peakCount; index++) {
        const value = view.getFloat32(32 + index * 4, true);
        if (!Number.isFinite(value))
            throw new Error("Invalid waveform peak");
        const destination = Math.floor(index / factor);
        peaks[destination] = Math.max(peaks[destination], Math.abs(value));
    }
    const levels = [
        { peaks, samplesPerPeak: samplesPerPeak * factor },
    ];
    while (levels.at(-1).peaks.length > 1) {
        const previous = levels.at(-1);
        const reduced = new Float32Array(Math.ceil(previous.peaks.length / 10));
        for (let index = 0; index < previous.peaks.length; index++) {
            const destination = Math.floor(index / 10);
            reduced[destination] = Math.max(reduced[destination], previous.peaks[index]);
        }
        levels.push({
            peaks: reduced,
            samplesPerPeak: previous.samplesPerPeak * 10,
        });
    }
    return { levels, sampleRate, totalSamples };
}
/** visualWidth describes the whole source at the current timeline scale. */
export function selectWaveformPeakLevel(waveform, visualWidth = Infinity) {
    let selected = waveform.levels[0];
    for (const level of waveform.levels) {
        if (level.peaks.length < visualWidth)
            break;
        selected = level;
    }
    return selected;
}
