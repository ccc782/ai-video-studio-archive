import { app } from "electron";
import path__default from "node:path";
import { s as sanitizeTelemetryFields, k as createTelemetryFileSink } from "./telemetry-sink-CDZW6C-f.js";
let sink;
function getSink() {
  if (!sink) {
    sink = createTelemetryFileSink(
      path__default.join(app.getPath("userData"), "logs", "main.log")
    );
  }
  return sink;
}
function logMainTelemetry(entry) {
  try {
    const fields = entry.fields ? sanitizeTelemetryFields(entry.eventName, entry.fields) : void 0;
    getSink().write({
      eventName: entry.eventName,
      ...fields && Object.keys(fields).length > 0 ? { fields } : {},
      level: entry.level
    });
  } catch {
  }
}
function describeUrlForLog(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return `${url.protocol}//${url.host}${url.pathname}`;
  } catch {
    return "<unparseable-url>";
  }
}
export {
  describeUrlForLog as d,
  logMainTelemetry as l
};
