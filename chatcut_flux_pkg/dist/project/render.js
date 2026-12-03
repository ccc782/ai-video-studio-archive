import { MemoryToRenderConverter } from "../converters/memory-to-render-converter.js";
import { Project } from "./project.js";
/** Capture/export borrow the Project at submission, independently of live players. */
export function renderProject(input) {
    return input instanceof Project
        ? {
            ...new MemoryToRenderConverter().convert(input.getSnapshot()),
            revision: input.revision,
        }
        : input;
}
