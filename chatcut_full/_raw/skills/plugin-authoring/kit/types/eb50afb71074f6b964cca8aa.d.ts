export type MotionGraphicCamera = {
    position: {
        x: number;
        y: number;
        z: number;
    };
    target: {
        x: number;
        y: number;
        z: number;
    };
};
export type MotionGraphicSceneNode = {
    address: string;
    name: string;
    parent: string;
    selectable: boolean;
    type: string;
    visible: boolean;
};
export type MotionGraphicSceneProperties = {
    address: string;
    editable: boolean;
    nodes?: MotionGraphicSceneNode[];
} & ({
    camera?: never;
    dimension: "2d";
} | {
    camera: MotionGraphicCamera;
    dimension: "3d";
});
export type MotionGraphicObjectTransform = {
    position?: {
        x?: number;
        y?: number;
        z?: number;
    };
    rotation?: {
        x?: number;
        y?: number;
        z?: number;
    };
    scale?: {
        x?: number;
        y?: number;
        z?: number;
    };
};
type MotionGraphicObjectPropertiesBase = {
    address: string;
    editable: boolean;
    gizmo: {
        axes: {
            wRatio: number;
            x: number;
            y: number;
        }[];
        origin: {
            x: number;
            y: number;
        };
        /** Projected Euler rotation plane bases, two vectors per X/Y/Z axis. */
        rotationAxes?: {
            wRatio: number;
            x: number;
            y: number;
        }[];
    };
    name: string;
    parent?: {
        address: string;
        name: string;
    };
    /** Editor-only full-item alpha mask from presented mesh geometry. */
    selectionMask?: string;
};
export type MotionGraphicObjectProperties = MotionGraphicObjectPropertiesBase & ({
    dimension: "3d";
    position: {
        x: number;
        y: number;
        z: number;
    };
    radius: number;
    rotation: {
        x: number;
        y: number;
        z: number;
    };
    scale: {
        x: number;
        y: number;
        z: number;
    };
    worldPosition: {
        x: number;
        y: number;
        z: number;
    };
} | {
    dimension: "2d";
    position: {
        x: number;
        y: number;
    };
    rotation: {
        z: number;
    };
    scale: {
        x: number;
        y: number;
    };
});
export interface HtmlElementOverride {
    style?: {
        backgroundColor?: string;
        color?: string;
        fill?: string;
        fontFamily?: string;
        fontSize?: number | string;
        fontWeight?: number | string;
        letterSpacing?: number | string;
        lineHeight?: number | string;
        opacity?: number;
        stroke?: string;
        strokeWidth?: number | string;
        textAlign?: string;
    };
    text?: string;
    transform?: {
        rotate?: number;
        scale?: [number, number];
        translate?: [number, number];
    };
}
export interface MotionGraphicElementOverride extends HtmlElementOverride {
    camera?: MotionGraphicCamera;
    objectTransform?: MotionGraphicObjectTransform;
}
export {};
