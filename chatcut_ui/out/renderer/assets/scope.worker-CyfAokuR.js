(function() {
  "use strict";
  function chromaOf(matrix, r, g, b) {
    const y = matrix.kr * r + (1 - matrix.kr - matrix.kb) * g + matrix.kb * b;
    return {
      cb: (b - y) / (2 * (1 - matrix.kb)),
      cr: (r - y) / (2 * (1 - matrix.kr))
    };
  }
  const BAR_RGB = {
    B: [0, 0, 1],
    C: [0, 1, 1],
    G: [0, 1, 0],
    M: [1, 0, 1],
    R: [1, 0, 0],
    Y: [1, 1, 0]
  };
  const BAR_COLORS = Object.keys(BAR_RGB);
  function barChroma(matrix, bar, level) {
    const [r, g, b] = BAR_RGB[bar];
    return chromaOf(matrix, r * level, g * level, b * level);
  }
  function chromaScale(matrix) {
    return Math.max(
      ...BAR_COLORS.map((bar) => {
        const { cb, cr } = barChroma(matrix, bar, 1);
        return Math.hypot(cb, cr);
      })
    );
  }
  const SCOPE_LEVELS = 256;
  const RED_GREEN_BLUE_OFFSETS = {
    bgra: [2, 1, 0],
    rgb: [0, 1, 2],
    rgba: [0, 1, 2]
  };
  const PIXEL_BYTES = {
    bgra: 4,
    rgb: 3,
    rgba: 4
  };
  function accumulateRgbColumns(image, requestedColumns) {
    const columns = Math.max(
      1,
      Math.min(Math.floor(requestedColumns), image.width)
    );
    const plane = columns * SCOPE_LEVELS;
    const counts = new Uint32Array(3 * plane);
    const band = new Int32Array(image.width);
    for (let x = 0; x < image.width; x++) {
      band[x] = Math.floor(x * columns / image.width) * SCOPE_LEVELS;
    }
    const [red, green, blue] = RED_GREEN_BLUE_OFFSETS[image.order];
    const step = PIXEL_BYTES[image.order];
    const { data } = image;
    for (let y = 0; y < image.height; y++) {
      let index = y * image.stride;
      for (let x = 0; x < image.width; x++, index += step) {
        const offset = band[x];
        counts[offset + data[index + red]]++;
        counts[plane + offset + data[index + green]]++;
        counts[2 * plane + offset + data[index + blue]]++;
      }
    }
    return { columns, counts };
  }
  function accumulateRgbHistogram(image) {
    const counts = new Uint32Array(3 * SCOPE_LEVELS);
    const [red, green, blue] = RED_GREEN_BLUE_OFFSETS[image.order];
    const step = PIXEL_BYTES[image.order];
    const { data } = image;
    for (let y = 0; y < image.height; y++) {
      let index = y * image.stride;
      for (let x = 0; x < image.width; x++, index += step) {
        counts[data[index + red]]++;
        counts[SCOPE_LEVELS + data[index + green]]++;
        counts[2 * SCOPE_LEVELS + data[index + blue]]++;
      }
    }
    return counts;
  }
  function channelExtents(histogram) {
    const extents = { max: [-1, -1, -1], min: [-1, -1, -1] };
    for (let channel = 0; channel < 3; channel++) {
      const base = channel * SCOPE_LEVELS;
      for (let level = 0; level < SCOPE_LEVELS; level++) {
        if (histogram[base + level] > 0) {
          extents.min[channel] = level;
          break;
        }
      }
      for (let level = SCOPE_LEVELS - 1; level >= 0; level--) {
        if (histogram[base + level] > 0) {
          extents.max[channel] = level;
          break;
        }
      }
    }
    return extents;
  }
  function accumulateVectorscope(image, matrix, geometry) {
    const counts = new Uint32Array(geometry.width * geometry.height);
    const scale = chromaScale(matrix);
    const pixels = geometry.radius * geometry.zoom / scale;
    const kg = 1 - matrix.kr - matrix.kb;
    const cbDivisor = 2 * (1 - matrix.kb);
    const crDivisor = 2 * (1 - matrix.kr);
    const xRed = new Float64Array(SCOPE_LEVELS);
    const xGreen = new Float64Array(SCOPE_LEVELS);
    const xBlue = new Float64Array(SCOPE_LEVELS);
    const yRed = new Float64Array(SCOPE_LEVELS);
    const yGreen = new Float64Array(SCOPE_LEVELS);
    const yBlue = new Float64Array(SCOPE_LEVELS);
    for (let level = 0; level < SCOPE_LEVELS; level++) {
      const value = level / 255;
      xRed[level] = -matrix.kr * value / cbDivisor * pixels;
      xGreen[level] = -kg * value / cbDivisor * pixels;
      xBlue[level] = (1 - matrix.kb) * value / cbDivisor * pixels;
      yRed[level] = -((1 - matrix.kr) * value / crDivisor) * pixels;
      yGreen[level] = -(-kg * value / crDivisor) * pixels;
      yBlue[level] = -(-matrix.kb * value / crDivisor) * pixels;
    }
    const [red, green, blue] = RED_GREEN_BLUE_OFFSETS[image.order];
    const step = PIXEL_BYTES[image.order];
    const { data } = image;
    const width = geometry.width;
    const height = geometry.height;
    for (let y = 0; y < image.height; y++) {
      let index = y * image.stride;
      for (let x = 0; x < image.width; x++, index += step) {
        const r = data[index + red];
        const g = data[index + green];
        const b = data[index + blue];
        const px = Math.round(
          geometry.centerX + xRed[r] + xGreen[g] + xBlue[b]
        );
        const py = Math.round(
          geometry.centerY + yRed[r] + yGreen[g] + yBlue[b]
        );
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        counts[py * width + px]++;
      }
    }
    return counts;
  }
  const LABEL_GUTTER = 26;
  const EDGE_PAD = 6;
  const PANEL_GAP = 4;
  function waveformRect(width, height, unit) {
    const left = Math.round(LABEL_GUTTER * unit);
    const pad = Math.round(EDGE_PAD * unit);
    return {
      height: Math.max(1, height - 2 * pad),
      left,
      top: pad,
      width: Math.max(1, width - left - Math.round(2 * unit))
    };
  }
  function paradeRects(width, height, unit) {
    const outer = waveformRect(width, height, unit);
    const gap = Math.round(PANEL_GAP * unit);
    const panel = Math.max(1, Math.floor((outer.width - 2 * gap) / 3));
    return [0, 1, 2].map((index) => ({
      ...outer,
      left: outer.left + index * (panel + gap),
      width: panel
    }));
  }
  function vectorscopeGeometry(width, height, unit, zoom) {
    const pad = Math.round(3 * unit);
    return {
      centerX: (width - 1) / 2,
      centerY: (height - 1) / 2,
      height,
      radius: Math.max(1, Math.min(width, height) / 2 - pad),
      width,
      zoom
    };
  }
  const TRACE_FLOOR = 0.2;
  const TRACE_RESPONSE = 0.375;
  function traceLevel(count, average) {
    if (count <= 0) return 0;
    const density = count / Math.max(average, Number.EPSILON);
    return TRACE_FLOOR + (1 - TRACE_FLOOR) * (1 - Math.exp(-density * TRACE_RESPONSE));
  }
  const CHANNEL_TINTS = [
    [1, 0.2, 0.2],
    [0.2, 1, 0.2],
    [0.2, 0.2, 1]
  ];
  function clearRaster(data) {
    for (let index = 0; index < data.length; index += 4) {
      data[index] = 0;
      data[index + 1] = 0;
      data[index + 2] = 0;
      data[index + 3] = 255;
    }
  }
  function rowLevelRanges(rect) {
    const ranges = new Int32Array(rect.height * 2).fill(-1);
    const span = rect.height - 1;
    if (span >= SCOPE_LEVELS - 1) {
      for (let row = 0; row < rect.height; row++) {
        const level = span === 0 ? SCOPE_LEVELS - 1 : Math.round(255 * (1 - row / span));
        ranges[row * 2] = level;
        ranges[row * 2 + 1] = level;
      }
      return ranges;
    }
    for (let level = 0; level < SCOPE_LEVELS; level++) {
      const row = Math.round((1 - level / 255) * span);
      const start = ranges[row * 2];
      ranges[row * 2] = start < 0 ? level : Math.min(start, level);
      ranges[row * 2 + 1] = Math.max(ranges[row * 2 + 1], level);
    }
    return ranges;
  }
  function rasterizeColumns({
    columns,
    counts,
    data,
    imagePixels,
    rects,
    width
  }) {
    const plane = columns * SCOPE_LEVELS;
    for (let channel = 0; channel < 3; channel++) {
      const rect = rects.length === 1 ? rects[0] : rects[channel];
      const ranges = rowLevelRanges(rect);
      const rowsPerLevel = Math.min(rect.height, SCOPE_LEVELS);
      const average = imagePixels / columns / rowsPerLevel;
      const [red, green, blue] = CHANNEL_TINTS[channel];
      for (let x = 0; x < rect.width; x++) {
        const column = Math.min(
          columns - 1,
          Math.floor(x * columns / rect.width)
        );
        const base = channel * plane + column * SCOPE_LEVELS;
        for (let row = 0; row < rect.height; row++) {
          const start = ranges[row * 2];
          if (start < 0) continue;
          const end = ranges[row * 2 + 1];
          let count = 0;
          for (let level = start; level <= end; level++) {
            count += counts[base + level];
          }
          if (count === 0) continue;
          const intensity = 255 * traceLevel(count, average);
          const index = ((rect.top + row) * width + rect.left + x) * 4;
          data[index] = data[index] + red * intensity;
          data[index + 1] = data[index + 1] + green * intensity;
          data[index + 2] = data[index + 2] + blue * intensity;
        }
      }
    }
  }
  function rasterizeVectorscope({
    counts,
    data,
    imagePixels,
    radius
  }) {
    const average = imagePixels / (Math.PI * radius * radius);
    for (let cell = 0; cell < counts.length; cell++) {
      const count = counts[cell];
      if (count === 0) continue;
      const intensity = 255 * traceLevel(count, average);
      const index = cell * 4;
      data[index] = intensity;
      data[index + 1] = intensity;
      data[index + 2] = intensity;
    }
  }
  function computeScope(image, matrix, view2, histogram = accumulateRgbHistogram(image)) {
    const imagePixels = image.width * image.height;
    const base = {
      extents: channelExtents(histogram),
      histogram,
      imageHeight: image.height,
      imageWidth: image.width
    };
    if (view2.mode === "histogram") return { ...base, raster: null };
    const raster = new Uint8ClampedArray(view2.width * view2.height * 4);
    clearRaster(raster);
    if (view2.mode === "vectorscope") {
      const geometry = vectorscopeGeometry(
        view2.width,
        view2.height,
        view2.unit,
        view2.zoom
      );
      rasterizeVectorscope({
        counts: accumulateVectorscope(image, matrix, geometry),
        data: raster,
        imagePixels,
        radius: geometry.radius * geometry.zoom
      });
      return { ...base, raster };
    }
    const rects = view2.mode === "parade" ? paradeRects(view2.width, view2.height, view2.unit) : [waveformRect(view2.width, view2.height, view2.unit)];
    const { columns, counts } = accumulateRgbColumns(image, rects[0].width);
    rasterizeColumns({
      columns,
      counts,
      data: raster,
      imagePixels,
      rects,
      width: view2.width
    });
    return { ...base, raster };
  }
  const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
  async function decodeScopePng(bytes) {
    for (let index = 0; index < SIGNATURE.length; index++) {
      if (bytes[index] !== SIGNATURE[index]) throw new Error("not a PNG file");
    }
    const view2 = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = SIGNATURE.length;
    let width = 0;
    let height = 0;
    let channels = 0;
    const data = [];
    let dataLength = 0;
    while (offset + 8 <= bytes.length) {
      const length = view2.getUint32(offset);
      const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
      const body = bytes.subarray(offset + 8, offset + 8 + length);
      if (body.length !== length) throw new Error("truncated PNG chunk");
      if (type === "IHDR") {
        width = view2.getUint32(offset + 8);
        height = view2.getUint32(offset + 12);
        const bitDepth = body[8];
        const colorType = body[9];
        const interlace = body[12];
        if (bitDepth !== 8 || interlace !== 0) {
          throw new Error(`unsupported PNG layout ${bitDepth}/${interlace}`);
        }
        if (colorType === 2) channels = 3;
        else if (colorType === 6) channels = 4;
        else throw new Error(`unsupported PNG colour type ${colorType}`);
      } else if (type === "IDAT") {
        data.push(body);
        dataLength += body.length;
      } else if (type === "IEND") {
        break;
      }
      offset += 12 + length;
    }
    if (!width || !height || !channels) throw new Error("PNG header missing");
    const compressed = new Uint8Array(dataLength);
    let position = 0;
    for (const chunk of data) {
      compressed.set(chunk, position);
      position += chunk.length;
    }
    const inflated = new Uint8Array(
      await new Response(
        new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate"))
      ).arrayBuffer()
    );
    const stride = width * channels;
    if (inflated.length < (stride + 1) * height) {
      throw new Error("PNG image data is shorter than its header");
    }
    const pixels = new Uint8Array(stride * height);
    for (let y = 0; y < height; y++) {
      const filter = inflated[y * (stride + 1)];
      const source = y * (stride + 1) + 1;
      const target = y * stride;
      const previous = target - stride;
      for (let x = 0; x < stride; x++) {
        const raw = inflated[source + x];
        const left = x >= channels ? pixels[target + x - channels] : 0;
        const up = y > 0 ? pixels[previous + x] : 0;
        const upLeft = y > 0 && x >= channels ? pixels[previous + x - channels] : 0;
        let predictor;
        switch (filter) {
          case 0:
            predictor = 0;
            break;
          case 1:
            predictor = left;
            break;
          case 2:
            predictor = up;
            break;
          case 3:
            predictor = left + up >> 1;
            break;
          case 4:
            predictor = paeth(left, up, upLeft);
            break;
          default:
            throw new Error(`unsupported PNG filter ${filter}`);
        }
        pixels[target + x] = raw + predictor & 255;
      }
    }
    return {
      data: pixels,
      height,
      order: channels === 4 ? "rgba" : "rgb",
      stride,
      width
    };
  }
  function paeth(left, up, upLeft) {
    const estimate = left + up - upLeft;
    const toLeft = Math.abs(estimate - left);
    const toUp = Math.abs(estimate - up);
    const toUpLeft = Math.abs(estimate - upLeft);
    if (toLeft <= toUp && toLeft <= toUpLeft) return left;
    return toUp <= toUpLeft ? up : upLeft;
  }
  const scope = self;
  let incoming = null;
  let current = null;
  let view = null;
  let dirty = false;
  let running = false;
  scope.onmessage = (event) => {
    const request = event.data;
    if (request.type === "clear") {
      incoming = null;
      current = null;
      return;
    }
    if (request.type === "frame") incoming = request;
    else view = request.view;
    dirty = true;
    if (!running) void drain();
  };
  async function drain() {
    running = true;
    try {
      while (dirty) {
        dirty = false;
        if (incoming) {
          const next = incoming;
          incoming = null;
          try {
            const image = await toImage(next.source);
            if (incoming) {
              dirty = true;
              continue;
            }
            current = {
              histogram: accumulateRgbHistogram(image),
              image,
              matrix: next.matrix,
              token: next.token
            };
          } catch (error) {
            current = null;
            scope.postMessage(
              {
                message: error instanceof Error ? error.message : String(error),
                token: next.token,
                type: "error"
              },
              []
            );
            continue;
          }
        }
        if (!current || !view) continue;
        const measured = view;
        try {
          const result = computeScope(
            current.image,
            current.matrix,
            measured,
            current.histogram
          );
          const raster = result.raster?.buffer ?? null;
          scope.postMessage(
            {
              extents: result.extents,
              histogram: result.histogram.slice(),
              imageHeight: result.imageHeight,
              imageWidth: result.imageWidth,
              raster,
              token: current.token,
              type: "result",
              view: measured
            },
            raster ? [raster] : []
          );
        } catch (error) {
          scope.postMessage(
            {
              message: error instanceof Error ? error.message : String(error),
              token: current.token,
              type: "error"
            },
            []
          );
        }
      }
    } finally {
      running = false;
    }
  }
  async function toImage(source) {
    if (source.kind === "png") {
      return decodeScopePng(source.bytes);
    }
    return {
      data: new Uint8Array(source.buffer),
      height: source.height,
      order: source.order,
      stride: source.stride,
      width: source.width
    };
  }
})();
