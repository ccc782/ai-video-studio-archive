/** One command projection shared by V8 and React Native transports. */
export function bindProcessingServices(execute) {
    const call = (command, event = () => { }) => execute(command, event);
    return {
        createOwner: () => call({ command: "create" }),
        run: (input, event) => call({ ...input, command: "run" }, event),
        prepare: (input, event) => call({ ...input, command: "prepare-once" }, event),
        syncModel: (input, event) => call({ ...input, command: "sync-model" }, event),
        acquireResult: (input, event) => call({ ...input, command: "acquire-result" }, event),
        cancelOperation: (id) => call({ command: "cancel", id }),
        closeOwner: (owner) => call({ command: "close", owner }),
        completeModels: (input) => call({ ...input, command: "complete-models" }),
        clearProject: (owner) => call({ command: "clear-project", owner }),
        cancelConsumer: (input) => call({ ...input, command: "cancel-consumer" }),
        retryConsumer: (input) => call({ ...input, command: "retry-consumer" }),
        readAppearance: (input) => call({ ...input, command: "read-appearance" }),
        resolveConfiguration: (input) => call({ command: "resolve-configuration", input }),
        resolveProcessingRequirements: (model, consumption) => call({ command: "resolve-requirements", model, consumption }),
        retainResult: (query) => call({ command: "retain-result", query }),
        discardResult: (query) => call({ command: "discard-result", query }),
        readResult: async (query) => {
            const result = await call({
                command: "read-result",
                query,
            });
            return result === null
                ? { status: "missing", ranges: [] }
                : { status: "ready", result };
        },
    };
}
