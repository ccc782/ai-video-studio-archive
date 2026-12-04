import { freeze } from "immer";
import { produceModelState, } from "../state/model-state.js";
const projectIdentity = Symbol.for("chatcut.flux.project");
/** The shared business state; players observe changes without owning another Project. */
export class Project {
    [projectIdentity] = true;
    // Electron preload and UI may bundle the SDK separately in one context.
    static [Symbol.hasInstance](value) {
        return (typeof value === "object" &&
            value !== null &&
            Reflect.get(value, projectIdentity) === true);
    }
    #state;
    #revision = 0;
    #updating = false;
    #listeners = new Set();
    /** Takes ownership of the model as an immutable snapshot, preserving shared references. */
    constructor(model) {
        this.#state = freeze(model, true);
    }
    get revision() {
        return this.#revision;
    }
    /** Borrows an immutable snapshot. All writes go through update. */
    getSnapshot() {
        return this.#state;
    }
    subscribe(listener) {
        this.#listeners.add(listener);
        return () => {
            this.#listeners.delete(listener);
        };
    }
    /** Commits synchronously; the promise settles after subscribed consumers accept it. */
    update(recipe) {
        if (this.#updating)
            throw new Error("Project updates cannot reenter");
        this.#updating = true;
        try {
            const before = this.#state;
            const changed = produceModelState(before, recipe);
            if (changed.state.projectId !== before.projectId)
                throw new Error("Project identity cannot change during an update");
            const change = freeze({
                ...changed,
                before,
                state: changed.patches.length ? freeze(changed.state, true) : before,
                revision: changed.patches.length ? ++this.#revision : this.#revision,
            }, true);
            this.#state = change.state;
            if (!change.patches.length)
                return Promise.resolve(change);
            const pending = [...this.#listeners].map((listener) => {
                try {
                    return Promise.resolve(listener(change));
                }
                catch (error) {
                    return Promise.reject(error);
                }
            });
            return Promise.allSettled(pending).then((results) => {
                const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
                if (errors.length === 1)
                    throw errors[0];
                if (errors.length)
                    throw new AggregateError(errors, "Project consumers failed to synchronize");
                return change;
            });
        }
        finally {
            this.#updating = false;
        }
    }
}
