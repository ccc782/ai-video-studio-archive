/** App-owned writing contracts. Flux owns native media/timeline persistence. */
export * from "@chatcut/flux/contracts";
import type { MemoryProjectModel as NativeMemoryProjectModel, MemoryFolderModel, Microseconds } from "@chatcut/flux/contracts";
export type ScreenplayParagraphType = "general" | "general-centered" | "section" | "shot" | "scene-heading" | "action" | "character" | "parenthetical" | "dialogue" | "transition";
export type ScreenplayTextMarkModel = {
    from: number;
    to: number;
    type: "bold" | "italic" | "underline" | "caps";
};
export type ScreenplayRichTextMarkModel = ScreenplayTextMarkModel | {
    from: number;
    to: number;
    type: "style";
    fontFamily?: string;
    /** Font size in points. */
    fontSize?: number;
    color?: string;
    backgroundColor?: string;
};
export interface ScreenplayParagraphFormatModel {
    alignment?: "left" | "center" | "right" | "justify";
    /** Authored first-line indent in inches; may be negative. */
    firstLineIndent?: number;
    /** Left boundary from the page's left edge, in inches. */
    leftIndent?: number;
    /** Right boundary from the page's left edge, in inches; not a margin. */
    rightIndent?: number;
    /** Space before the paragraph, in points. */
    spaceBefore?: number;
    /** Line-spacing multiplier. */
    lineSpacing?: number;
    /** Literal source leading name, such as Regular or Very Tight. */
    leading?: string;
    startsNewPage?: boolean;
}
export interface ScreenplayPrintTextStyleModel {
    fontFamily?: string;
    /** Font size in points. */
    fontSize?: number;
    color?: string;
    backgroundColor?: string;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    caps?: boolean;
}
/** Authored print facts; absent fields inherit the host's frozen print defaults. */
export interface ScreenplayPrintProfileModel {
    page?: {
        /** Paper dimensions and margins in inches. */
        width?: number;
        height?: number;
        marginTop?: number;
        marginBottom?: number;
        headerMargin?: number;
        footerMargin?: number;
        leading?: string;
        breakAtSentences?: boolean;
    };
    roles?: Partial<Record<Exclude<ScreenplayParagraphType, "section">, {
        format?: ScreenplayParagraphFormatModel;
        font?: {
            fontFamily?: string;
            /** Font size in points. */
            fontSize?: number;
            color?: string;
            backgroundColor?: string;
        };
        caps?: boolean;
        bold?: boolean;
        italic?: boolean;
        underline?: boolean;
        paginateAs?: Exclude<ScreenplayParagraphType, "section">;
    }>>;
    continueds?: {
        dialogueBottom?: string;
        dialogueBottomOn?: boolean;
        dialogueTop?: string;
        dialogueTopOn?: boolean;
        characterContinueds?: boolean;
        sceneBottom?: string;
        sceneBottomOn?: boolean;
        sceneTop?: string;
        sceneTopOn?: boolean;
        sceneNumbered?: boolean;
        textStyle?: ScreenplayPrintTextStyleModel;
    };
    sceneNumbers?: {
        left?: {
            visible?: boolean;
            /** Position from the page's left edge, in inches. */
            location?: number;
        };
        right?: {
            visible?: boolean;
            /** Position from the page's left edge, in inches. */
            location?: number;
        };
        scheme?: string;
        textStyle?: ScreenplayPrintTextStyleModel;
    };
    pageNumbers?: {
        visible?: boolean;
        firstPage?: boolean;
        startingPage?: number;
        suffix?: string;
    };
}
export interface ScreenplayRichTextParagraphModel {
    /** In a title page, starts a field; following unlabelled paragraphs continue its value. */
    field?: string;
    text: string;
    marks?: ScreenplayRichTextMarkModel[];
    format?: ScreenplayParagraphFormatModel;
}
export interface ScreenplayRichTextDocumentModel {
    paragraphs: ScreenplayRichTextParagraphModel[];
}
/** A designed title lockup for page view and PDF; Word, FDX and Fountain keep the standard page. */
export type ScreenplayTitlePageStyle = "drama" | "thriller" | "romance" | "sci-fi" | "comedy";
export interface ScreenplayTitlePageModel extends ScreenplayRichTextDocumentModel {
    /** Absent is the standard Courier title page. */
    style?: ScreenplayTitlePageStyle;
}
export interface ScreenplayNoteModel {
    id: string;
    body: ScreenplayRichTextDocumentModel;
    /** Document-local scene-heading and private element or binding IDs; retained when their origins are removed. */
    production?: {
        sceneId: string;
        elementId: string;
    };
    title?: string;
    category?: string;
    color?: string;
    author?: string;
    /** Literal source date strings; no timezone or format is inferred. */
    createdAt?: string;
    modifiedAt?: string;
}
export type ScreenplayMarkModel = ScreenplayRichTextMarkModel | {
    element: string;
    from: number;
    to: number;
    type: "element";
} | {
    tag: string;
    from: number;
    to: number;
    type: "tag";
} | {
    noteId: string;
    from: number;
    to: number;
    type: "note";
} | {
    set: string;
    from: number;
    to: number;
    type: "revision";
};
export interface ScreenplayRevisionSetModel {
    id: string;
    name: string;
    mark?: string;
    color?: string;
    pageColor?: string;
    /** Literal source style; display support is separate from preservation. */
    style?: string;
    fullRevision?: boolean;
}
export interface ScreenplayRevisionsModel {
    sets: ScreenplayRevisionSetModel[];
    activeSet?: string;
    revisionMode?: boolean;
    /** Source display mode, e.g. Active, Collated, All or None. */
    revisionsShown?: string;
    showPageColor?: boolean;
    /** Revision mark location in inches. */
    location?: number;
}
export interface ScreenplayDeletionModel {
    set: string;
    paragraph: string;
    /** UTF-16 point in the current source paragraph; deleted prose is not stored. */
    offset: number;
}
export interface ScreenplaySourcePointModel {
    /** A current or retained source paragraph; null with offset zero is document end. */
    paragraph: string | null;
    /** UTF-16 boundary within the identified source paragraph. */
    offset: number;
}
/** Authored camera intent anchored to source prose, independent of captured media. */
export interface ScreenplayShotModel {
    id: string;
    from: ScreenplaySourcePointModel;
    to: ScreenplaySourcePointModel;
    description: string;
    /** Literal producer label; identity remains id. */
    number?: string;
    /** Ordered references to canonical project assets; source availability is separate. */
    referenceAssetIds?: string[];
    /** Opaque authoring-time fingerprint; the source paragraphs remain authoritative. */
    wording?: string;
}
/** An explicit source-media link, independent of production references and timeline placement. */
export interface ScreenplayFootageModel {
    id: string;
    from: ScreenplaySourcePointModel;
    to: ScreenplaySourcePointModel;
    assetId: string;
    /** Optional planned shot in the owning screenplay; several takes may share it. */
    shotId?: string;
    /** Half-open source bounds; both are absent for the whole asset. */
    sourceIn?: Microseconds;
    sourceOut?: Microseconds;
    /** Opaque link-time fingerprint; the source paragraphs remain authoritative. */
    wording?: string;
}
export interface ScreenplayPagePointModel {
    /** A current or retained source paragraph; null is the document end. */
    paragraph: string | null;
    offset: number;
    column?: "left" | "right";
}
export interface ScreenplayPageLockModel {
    id: string;
    label: string;
    level: number;
    points: ScreenplayPagePointModel[];
    /** Explicit sheet removal, distinct from deleting its text and leaving it blank. */
    deleted?: boolean;
}
export interface ScreenplayElementModel {
    id: string;
    kind: string;
    name: string;
    /** Authored intent, appearance or other free-form production description. */
    description?: string;
    /** Ordered references to canonical project assets; source availability is separate. */
    referenceAssetIds?: string[];
    /** Optional producer tag-definition number; identity remains id. */
    number?: string;
    /** Directed associations within the owning document or project catalog. */
    linkedTo?: string[];
}
/** Optional metadata for a kind; undeclared kinds remain usable by their literal name. */
export interface ScreenplayElementCategoryModel {
    id: string;
    name: string;
    number?: string;
    color?: string;
    style?: string;
}
/** The project's authored production definitions, independent of private document elements. */
export interface ProjectProductionCatalogModel {
    elements: ScreenplayElementModel[];
    elementCategories?: ScreenplayElementCategoryModel[];
}
/** A document-local identity that refers to one shared project definition. */
export interface ScreenplayElementBindingModel {
    id: string;
    catalogElementId: string;
}
/** One authored tagging occurrence, separate from its production item identities. */
export interface ScreenplayTagModel {
    id: string;
    /** Ordered source memberships; absent for an unavailable record, distinct from []. */
    elementIds?: string[];
}
export interface ScreenplayParagraphModel {
    /** Literal rich-text field label, retained independently of script roles. */
    field?: string;
    /** Opaque identity, unique within the document and distinct from sceneNumber. */
    id: string;
    /** On a Character cue, true pairs its speech with the preceding speech. */
    dualDialogue?: boolean;
    format?: ScreenplayParagraphFormatModel;
    level?: 1 | 2;
    marks?: ScreenplayMarkModel[];
    noteIds?: string[];
    /** Explicit scene requirements, independent of tagged text mentions. */
    requirements?: string[];
    /** Source retained by an omitted scene placeholder, including its original heading. */
    omitted?: ScreenplayParagraphModel[];
    /** Authored label on a Scene Heading; independent of paragraph order. */
    sceneNumber?: string;
    /** Authored scene title, separate from the heading's literal text. */
    sceneTitle?: string;
    synopsis?: string;
    text: string;
    type: ScreenplayParagraphType;
}
/** Authored completion terms, separate from terms derived from current prose. */
export interface ScreenplayVocabularyModel {
    characters?: string[];
    extensions?: string[];
    sceneIntros?: string[];
    sceneIntroSeparator?: string;
    locations?: string[];
    timesOfDay?: string[];
    timeOfDaySeparator?: string;
    transitions?: string[];
}
/** One ordered authored definition, including an intentionally empty slot. */
export interface ScreenplayMacroModel {
    name: string;
    text: string;
    /** Literal authored accelerator spelling. */
    shortcut?: string;
    /** Literal paragraph element name; null leaves the current element unchanged. */
    element?: string | null;
    /** Literal next paragraph element name; null adds no paragraph. */
    transition?: string | null;
    alias?: {
        text: string;
        activeIn?: string[];
        confirm?: boolean;
        matchCase?: boolean;
        smartReplace?: boolean;
        wordOnly?: boolean;
    };
}
export type ProjectTextWritingMode = "prose" | "script";
export type ScreenplayCanvasColor = "yellow" | "pink" | "blue" | "green" | "gray";
export type ScreenplayCanvasItemModel = (ScreenplayCanvasPlacement & {
    type: "html";
    source: string;
}) | (ScreenplayCanvasPlacement & {
    type: "asset";
    assetId: string;
}) | (ScreenplayCanvasPlacement & {
    type: "note";
    text: string;
    color?: ScreenplayCanvasColor;
}) | (ScreenplayCanvasPlacement & {
    type: "shape";
    shape: "rectangle" | "ellipse";
    label?: string;
    color?: string;
});
export type ScreenplayCanvasPlacement = {
    id: string;
    anchor: {
        paragraphId: string;
    };
    /** CSS px from the Normal view column's left edge and the paragraph's top. */
    y?: number;
    width: number;
    height: number;
} & ({
    x: number;
    side?: never;
} | {
    x?: never;
    side: "left" | "right";
});
export interface ScreenplayCanvasModel {
    /** Array order is stacking order, with the last item on top. */
    items: ScreenplayCanvasItemModel[];
}
export interface ScreenplayDocumentModel {
    /** Writing assistance only; absent on existing screenplays means script. */
    writingMode?: ProjectTextWritingMode;
    pageLocks?: ScreenplayPageLockModel[];
    deletions?: ScreenplayDeletionModel[];
    elementCategories?: ScreenplayElementCategoryModel[];
    elementBindings?: ScreenplayElementBindingModel[];
    elements?: ScreenplayElementModel[];
    footage?: ScreenplayFootageModel[];
    shots?: ScreenplayShotModel[];
    canvas?: ScreenplayCanvasModel;
    notes?: ScreenplayNoteModel[];
    paragraphs: ScreenplayParagraphModel[];
    printProfile?: ScreenplayPrintProfileModel;
    revisions?: ScreenplayRevisionsModel;
    titlePage?: ScreenplayTitlePageModel;
    tags?: ScreenplayTagModel[];
    vocabulary?: ScreenplayVocabularyModel;
    macros?: ScreenplayMacroModel[];
    /** Positive finite planned outline extent, separate from measured print pages. */
    targetPages?: number;
}
/** One authored production occurrence; several rows may reference the same source. */
export type ProjectProductionPlanRowModel = {
    id: string;
    notes?: string;
} & ({
    kind: "divider";
    name: string;
} | {
    kind: "scene";
    documentId: string;
    /** Source scene-heading identity, retained even when unavailable. */
    sceneId: string;
    plannedMinutes?: number;
} | {
    kind: "shot";
    documentId: string;
    /** Source shot identity, retained even when unavailable. */
    shotId: string;
    plannedMinutes?: number;
});
/** Authored production order, independent of source screenplay order. */
export interface ProjectProductionPlanModel {
    rows: ProjectProductionPlanRowModel[];
    description?: string;
}
/** One authored source selection, retained even when its plan or groups are unavailable. */
export interface ProjectCallSheetSourceModel {
    id: string;
    /** Production-plan document identity. */
    documentId: string;
    /** Absent selects the whole plan, [] no groups, and null its preamble. */
    dividerIds?: (string | null)[];
}
/** Day-specific instructions for a person defined in the project production catalog. */
export interface ProjectCallSheetPersonModel {
    id: string;
    catalogElementId: string;
    department?: string;
    callTime?: string;
    notes?: string;
}
/** An actual production location defined in the project production catalog. */
export interface ProjectCallSheetLocationModel {
    id: string;
    catalogElementId: string;
    notes?: string;
}
/** Authored call instructions, separate from resolved plan and catalog source facts. */
export interface ProjectCallSheetModel {
    sources: ProjectCallSheetSourceModel[];
    /** Literal authored date; no timezone or format is inferred. */
    date?: string;
    /** Literal authored time, independent of planned durations. */
    callTime?: string;
    notes?: string;
    people?: ProjectCallSheetPersonModel[];
    locations?: ProjectCallSheetLocationModel[];
}
export type ProjectDocumentModel = {
    id: string;
    name: string;
    folderId: string | null;
    sortOrder: number;
    /** Rich document Notes, separate from screenplay comments and production instructions. */
    notes?: ScreenplayRichTextDocumentModel;
} & ({
    kind: "screenplay";
    body: ScreenplayDocumentModel;
    synopsis?: string;
} | {
    kind: "production-plan";
    body: ProjectProductionPlanModel;
} | {
    kind: "call-sheet";
    body: ProjectCallSheetModel;
} | {
    kind: "note";
    body: ScreenplayDocumentModel;
    synopsis?: string;
} | {
    kind: "reference";
    uri: string;
});
/** Stable Binder backings sharing the same rich, script-capable text body. */
export type ProjectTextDocumentModel = Extract<ProjectDocumentModel, {
    kind: "screenplay" | "note";
}>;
/** Optional app companion state; never passed to the native project codec. */
export interface MemoryProjectModel extends NativeMemoryProjectModel {
    documents?: Record<string, ProjectDocumentModel>;
    writingFolders?: Record<string, MemoryFolderModel>;
    productionCatalog?: ProjectProductionCatalogModel;
}
