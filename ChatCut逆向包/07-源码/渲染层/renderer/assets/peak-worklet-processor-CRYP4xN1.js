(function() {
  "use strict";
  const TARGET_PEAKS_PER_SECOND = 100;
  class PeakBuilder extends AudioWorkletProcessor {
    batchCapacityPairs = 32;
    batchPairs;
    batchPairsFilled = 0;
    currentMax = -1;
    currentMin = 1;
    samplesIntoWindow = 0;
    windowSize;
    constructor() {
      super();
      this.windowSize = Math.max(
        1,
        Math.floor(sampleRate / TARGET_PEAKS_PER_SECOND)
      );
      this.batchPairs = new Float32Array(this.batchCapacityPairs * 2);
      this.port.postMessage({
        sampleRate,
        type: "ready",
        windowSize: this.windowSize
      });
    }
    process(inputs) {
      const input = inputs[0];
      if (!input || input.length === 0) {
        this.flushBatch();
        return true;
      }
      const channels = input.length;
      const frameCount = input[0]?.length ?? 0;
      if (frameCount === 0) {
        return true;
      }
      for (let i = 0; i < frameCount; i++) {
        let sample = 0;
        for (let c = 0; c < channels; c++) {
          const channelData = input[c];
          if (channelData) sample += channelData[i] ?? 0;
        }
        if (channels > 1) sample /= channels;
        if (sample < this.currentMin) this.currentMin = sample;
        if (sample > this.currentMax) this.currentMax = sample;
        this.samplesIntoWindow++;
        if (this.samplesIntoWindow >= this.windowSize) {
          this.pushPair(this.currentMin, this.currentMax);
          this.currentMin = 1;
          this.currentMax = -1;
          this.samplesIntoWindow = 0;
        }
      }
      if (this.batchPairsFilled > 0) {
        this.flushBatch();
      }
      return true;
    }
    flushBatch() {
      if (this.batchPairsFilled === 0) return;
      const pairs = this.batchPairs.slice(0, this.batchPairsFilled * 2);
      const message = {
        appendedAt: currentTime,
        pairs,
        pairsCount: this.batchPairsFilled,
        type: "peaks"
      };
      this.port.postMessage(message, [pairs.buffer]);
      this.batchPairs = new Float32Array(this.batchCapacityPairs * 2);
      this.batchPairsFilled = 0;
    }
    pushPair(min, max) {
      const offset = this.batchPairsFilled * 2;
      this.batchPairs[offset] = min;
      this.batchPairs[offset + 1] = max;
      this.batchPairsFilled++;
      if (this.batchPairsFilled >= this.batchCapacityPairs) {
        this.flushBatch();
      }
    }
  }
  registerProcessor("chatcut-peak-builder", PeakBuilder);
})();
