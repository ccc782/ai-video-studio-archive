/** Installs requested immutable files and acknowledges them to C++. */
export function installModelFiles(files, completeModels, event, signal, onProgress) {
    if (signal.aborted)
        return;
    void files
        .ensure(event.files, {
        signal,
        onProgress,
    })
        .then(() => (signal.aborted ? false : completeModels({ id: event.id })), (error) => signal.aborted
        ? false
        : completeModels({
            id: event.id,
            error: error instanceof Error ? error.message : String(error),
        }))
        .catch((error) => console.warn("[flux] Model installation delivery failed", error));
}
