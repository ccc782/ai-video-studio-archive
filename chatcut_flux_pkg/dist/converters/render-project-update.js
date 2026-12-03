import { timelineValueEquals } from "../state/timeline-model-reducer.js";
export function convertRenderProjectUpdate(previous, next) {
    if (!previous || previous.timelineId !== next.timelineId) {
        return null;
    }
    if (!timelineValueEquals(projectWithoutActiveCaptionModels(previous), projectWithoutActiveCaptionModels(next))) {
        return null;
    }
    const previousTimeline = previous.timelines.find((timeline) => timeline.id === previous.timelineId);
    const nextTimeline = next.timelines.find((timeline) => timeline.id === next.timelineId);
    if (!previousTimeline || !nextTimeline)
        return null;
    const previousItems = new Map(previousTimeline.captionsItems.map((item) => [item.id, item]));
    const operations = [];
    for (const item of nextTimeline.captionsItems) {
        const previousItem = previousItems.get(item.id);
        if (!previousItem)
            return null;
        if (timelineValueEquals(previousItem.captionModel, item.captionModel)) {
            continue;
        }
        operations.push({
            itemId: item.id,
            model: item.captionModel ?? null,
            type: "captions.model.set",
        });
    }
    return operations;
}
function projectWithoutActiveCaptionModels(model) {
    const timelines = model.timelines.map((timeline) => {
        if (timeline.id !== model.timelineId) {
            return { ...timeline, revision: 0 };
        }
        const captionsItems = timeline.captionsItems.map((item) => {
            const copy = { ...item };
            delete copy.captionModel;
            return copy;
        });
        return Object.assign({}, timeline, { captionsItems, revision: 0 });
    });
    return Object.assign({}, model, { revision: 0, timelines });
}
