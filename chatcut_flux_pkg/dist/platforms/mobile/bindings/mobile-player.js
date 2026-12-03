import { HostClientError } from "../../../bindings/client-error.js";
import { convertNumberToMicroseconds } from "../../../time.js";
const playerCommand = {
    play: 0,
    pause: 1,
    seek: 2,
    startScrub: 3,
    scrubTo: 4,
    stopScrub: 5,
    setRate: 6,
};
// React Native's asynchronous bridge publishes Player state into a JS cache.
// Command ordering and settlement belong to PlaybackSession.
export function bindMobilePlayer(engine, session, options) {
    let state = {
        playing: false,
        clockAdvancing: false,
        preparing: false,
        rateCommandActive: false,
        ended: false,
        commandSequence: 0,
        acceptedWatermark: 0,
        presentedWatermark: 0,
        scrubbing: false,
        position: convertNumberToMicroseconds(0),
        duration: convertNumberToMicroseconds(0),
        presentedTimestamp: null,
        playbackRate: 0,
        error: null,
        currentFrame: 0,
        frameRate: { numerator: 30, denominator: 1 },
    };
    const subscribers = new Set();
    const frameCallbacks = new Map();
    let nextCallback = 0;
    let receivedState = false;
    let closing;
    const publish = (next) => {
        state = next;
        for (const listener of subscribers)
            listener(state);
    };
    let releaseState;
    let releaseFrame;
    const ready = session.then(async (id) => {
        releaseState = options.onState(id, (next) => {
            receivedState = true;
            publish(next);
        });
        const json = await engine.state(id);
        if (!receivedState)
            publish(JSON.parse(json));
        releaseFrame = options.onFrame(id, (frame) => {
            if (!frame)
                return;
            const callbacks = [...frameCallbacks.values()];
            frameCallbacks.clear();
            for (const callback of callbacks)
                callback(performance.now(), frame);
        });
    });
    const withSession = async (call) => {
        await ready;
        if (closing)
            throw new HostClientError("host-disposed", "Playback session closed");
        return call(await session);
    };
    const execute = async (command, value = 0, hasPosition = false, wait = true) => {
        const result = JSON.parse(await withSession((id) => engine.command(id, command, value, hasPosition, wait)));
        if (result.error)
            throw Object.assign(new Error(result.error.code), result.error);
        return result.ok;
    };
    let releaseProcessing;
    const model = async (input) => JSON.parse(await withSession((id) => engine.executeModel(id, JSON.stringify(input))));
    const player = {
        ready,
        async setProcessingEventCallback(callback) {
            releaseProcessing?.();
            await withSession(async (id) => {
                releaseProcessing = callback
                    ? options.onProcessing(id, callback)
                    : undefined;
            });
            return true;
        },
        async clearModel() {
            await model({ command: "clear" });
        },
        loadProject: (value) => model({ command: "load", model: value }),
        loadAssetPlayback: (asset, options) => model({ command: "load-asset", asset, options }),
        updateProject: (request) => model({ command: "update", request }),
        getState: () => state,
        subscribe(listener) {
            subscribers.add(listener);
            listener(state);
            return () => {
                subscribers.delete(listener);
            };
        },
        play: (position) => execute(playerCommand.play, position ?? 0, position !== undefined),
        pause: () => execute(playerCommand.pause),
        seek: (position) => execute(playerCommand.seek, position, true),
        scrubTo: (position) => execute(playerCommand.scrubTo, position, true, false),
        startScrub: () => execute(playerCommand.startScrub),
        stopScrub: () => execute(playerCommand.stopScrub),
        setPlaybackRate: (rate) => execute(playerCommand.setRate, rate),
        requestFrameCallback(callback) {
            const token = ++nextCallback;
            frameCallbacks.set(token, callback);
            return token;
        },
        cancelFrameCallback(token) {
            frameCallbacks.delete(token);
        },
        dispose() {
            if (closing)
                return closing;
            closing = (async () => {
                await ready.catch(() => { });
                releaseProcessing?.();
                releaseState?.();
                releaseFrame?.();
                subscribers.clear();
                frameCallbacks.clear();
                const id = await session.catch(() => undefined);
                if (id !== undefined)
                    await engine.closeSession(id);
            })();
            return closing;
        },
    };
    sessions.set(player, session);
    return player;
}
const sessions = new WeakMap();
export function getMobileSessionId(player) {
    const session = sessions.get(player);
    if (!session)
        throw new TypeError("Player does not belong to the mobile binding");
    return session;
}
