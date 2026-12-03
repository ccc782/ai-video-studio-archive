import { d as decodeNativeBrowserMessage, e as encodeNativeBrowserMessage } from "./chunks/native-browser-message-ibtqZIWU.js";
import { app } from "electron";
import { connectHeadlessNativeRenderer } from "./chunks/headless-native-renderer-CMBOj8D7.js";
import { s as serializeRendererFluxError } from "./chunks/renderer-native-client-N3H_2Dii.js";
import "@chatcut/flux/runtime/configuration";
import "node:path";
import "./chunks/renderer-native-jbprYZoa.js";
import "@chatcut/flux/bindings/client-error";
import "@chatcut/flux/project";
import "@chatcut/flux/converters/memory-to-render-converter";
import "node:crypto";
import "@chatcut/flux";
const configuration = JSON.parse(
  process.env.CHATCUT_NATIVE_BROWSER_CONFIGURATION
);
app.commandLine.appendSwitch("headless");
app.commandLine.appendSwitch("enable-gpu");
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");
if (process.platform === "linux" && process.env.CHATCUT_HEADLESS_SOFTWARE_GPU === "1")
  app.commandLine.appendSwitch("use-angle", "swiftshader");
if (process.platform === "linux" && !process.env.DISPLAY)
  app.commandLine.appendSwitch("ozone-platform", "headless");
app.setPath("userData", configuration.profile);
if (process.platform === "darwin") app.setActivationPolicy("prohibited");
app.on("window-all-closed", () => {
});
const lifetime = new AbortController();
const send = (message, complete) => {
  if (process.connected)
    process.send(encodeNativeBrowserMessage(message), (error) => {
      if (error) console.error("Native browser reply failed", error);
      complete?.();
    });
  else complete?.();
};
const connection = connectHeadlessNativeRenderer(
  configuration,
  (value) => send({ kind: "callback", value }),
  lifetime.signal,
  (error) => send({ kind: "lost", error: serializeRendererFluxError(error) })
);
let closing;
const close = () => closing ??= (async () => {
  const deadline = setTimeout(() => app.exit(1), 2e3);
  try {
    const host = await connection;
    await host.drain();
    await host.dispose();
  } finally {
    lifetime.abort();
    clearTimeout(deadline);
  }
})();
process.on("disconnect", () => {
  void close().then(
    () => app.exit(0),
    (error) => {
      console.error("Native browser cleanup failed", error);
      app.exit(1);
    }
  );
});
process.on("message", (payload) => {
  const message = decodeNativeBrowserMessage(
    payload
  );
  if (message.kind === "close") {
    void close().then(
      () => {
        send({ kind: "closed" }, () => app.exit(0));
      },
      (error) => {
        send(
          {
            kind: "close-failed",
            error: serializeRendererFluxError(error)
          },
          () => app.exit(1)
        );
      }
    );
    return;
  }
  if (message.kind !== "request" || closing) return;
  const request = message.request;
  void connection.then((host) => host.invoke(request)).then(
    (value) => send({ kind: "response", id: request.id, ok: true, value }),
    (error) => send({
      kind: "response",
      id: request.id,
      ok: false,
      error: serializeRendererFluxError(error)
    })
  );
});
void connection.then(
  () => send({ kind: "ready" }),
  (error) => {
    send(
      { kind: "failed", error: serializeRendererFluxError(error) },
      () => app.exit(1)
    );
  }
);
