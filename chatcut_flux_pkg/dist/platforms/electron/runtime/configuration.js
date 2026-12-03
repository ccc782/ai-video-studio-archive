export const RUNTIME_ARGUMENT = "--flux-renderer-runtime=";
/** The host launcher supplies application-owned locations; SDK loading does the initialization. */
export function fluxRuntimeArgument(configuration) {
    return RUNTIME_ARGUMENT + encodeURIComponent(JSON.stringify(configuration));
}
