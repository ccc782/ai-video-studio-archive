export function bindAudioServices(execute) {
    return {
        cancelAudio: (id) => execute({ command: "cancel", id }),
        decodeAudio: (sourcePath, options) => execute({
            command: "decode",
            id: options.taskId,
            sourcePath,
            options,
        }),
        transcodeAudio: (sourcePath, options) => execute({
            command: "transcode",
            id: options.taskId,
            sourcePath,
            options,
        }),
    };
}
