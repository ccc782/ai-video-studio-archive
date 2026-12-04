import { clearPresentedFrame, dispatchFramePresented, } from "./presentation.js";
const owners = new WeakMap();
export function createPlayerSurface(client, target) {
    let release;
    function bindSurface(element, observe, onDisconnect) {
        release?.();
        if (!element)
            return;
        owners.get(element)?.();
        const cleared = () => {
            if (target)
                clearPresentedFrame(target);
            observe?.(null);
        };
        const disconnect = () => {
            if (release !== disconnect)
                return;
            release = undefined;
            owners.delete(element);
            element.removeEventListener("emptied", cleared);
            client.connectElement(null, () => { });
            onDisconnect?.();
            cleared();
        };
        client.connectElement(element, (metadata) => {
            if (release !== disconnect)
                return;
            const frame = { ...metadata, target };
            observe?.(frame);
            if (target)
                dispatchFramePresented(frame);
        });
        release = disconnect;
        owners.set(element, disconnect);
        element.addEventListener("emptied", cleared);
        return disconnect;
    }
    return bindSurface;
}
