function encodeValue(value) {
  if (value === void 0) return ["undefined"];
  if (value instanceof ArrayBuffer)
    return ["bytes", "ArrayBuffer", Buffer.from(value).toString("base64")];
  if (ArrayBuffer.isView(value))
    return [
      "bytes",
      value.constructor.name,
      Buffer.from(value.buffer, value.byteOffset, value.byteLength).toString(
        "base64"
      )
    ];
  if (Array.isArray(value)) return ["array", value.map(encodeValue)];
  if (value !== null && typeof value === "object")
    return [
      "object",
      Object.entries(value).map(([key, item]) => [key, encodeValue(item)])
    ];
  return value;
}
const views = {
  Uint8Array,
  Uint8ClampedArray,
  Int8Array,
  Uint16Array,
  Int16Array,
  Uint32Array,
  Int32Array,
  Float32Array,
  Float64Array,
  DataView
};
function decodeValue(value) {
  if (!Array.isArray(value)) return value;
  switch (value[0]) {
    case "undefined":
      return void 0;
    case "array":
      return value[1].map(decodeValue);
    case "object":
      return Object.fromEntries(
        value[1].map(([key, item]) => [key, decodeValue(item)])
      );
    case "bytes": {
      const bytes = Uint8Array.from(Buffer.from(value[2], "base64")).buffer;
      if (value[1] === "ArrayBuffer") return bytes;
      if (value[1] === "Buffer") return Buffer.from(bytes);
      if (!Object.hasOwn(views, value[1]))
        throw new Error("Unsupported native browser binary view");
      const View = views[value[1]];
      return new View(bytes);
    }
  }
}
function encodeNativeBrowserMessage(value) {
  return { value: encodeValue(value) };
}
function decodeNativeBrowserMessage(message) {
  return decodeValue(message.value);
}
export {
  decodeNativeBrowserMessage as d,
  encodeNativeBrowserMessage as e
};
