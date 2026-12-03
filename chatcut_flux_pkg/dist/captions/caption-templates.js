export function mapCaptionTemplates(item, transform) {
    const style = (value) => value.template ? { ...value, template: transform(value.template) } : value;
    return {
        ...style(item),
        ...(item.captionModel && {
            captionModel: {
                ...item.captionModel,
                tracks: item.captionModel.tracks.map((track) => ({
                    ...track,
                    ...(track.style && { style: style(track.style) }),
                    cards: track.cards.map((card) => ({
                        ...card,
                        ...(card.style && { style: style(card.style) }),
                    })),
                })),
            },
        }),
    };
}
export function hasCaptionTemplate(item) {
    return Boolean(item.template ||
        item.captionModel?.tracks.some((track) => track.style?.template ||
            track.cards.some((card) => card.style?.template)));
}
/** Only effective, visible template consumption changes require preparation. */
export function captionProcessingSignature(item) {
    return JSON.stringify(item?.captionModel?.tracks.flatMap((track) => {
        if (track.visible === false)
            return [];
        const inherited = track.style?.template === undefined
            ? item.template
            : track.style.template;
        return track.cards.flatMap((card) => {
            if (card.hidden)
                return [];
            const template = card.style?.template === undefined ? inherited : card.style.template;
            const capabilities = template?.capabilities?.filter((entry) => entry.enabled !== false);
            return capabilities?.length
                ? [[track.id, card.id, card.start, card.end, capabilities]]
                : [];
        });
    }) ?? []);
}
