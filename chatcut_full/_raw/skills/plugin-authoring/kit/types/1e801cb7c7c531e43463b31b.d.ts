export type LutInfo = {
    id: string;
    name: string;
    path: string;
};
export type SystemFontFace = {
    family: string;
    postscriptName: string;
    slant: "upright" | "italic" | "oblique";
    weight: number;
    width: number;
};
export type SystemFontFile = {
    available: boolean;
    faces: SystemFontFace[];
    families: string[];
    path: string;
};
export type FontFileError = {
    code: string;
    message: string;
    path: string;
};
export type SystemFontList = {
    directory: string;
    errors: FontFileError[];
    families: string[];
    files: SystemFontFile[];
};
export type FontRefreshResult = {
    directory: string;
    errors: FontFileError[];
};
export type AddedSystemFont = {
    alreadyInstalled: boolean;
    errors: FontFileError[];
    families: string[];
    filePaths: string[];
};
export type LutFileError = {
    code: string;
    line: number;
    message: string;
    path: string;
};
export type LutList = {
    directory: string;
    errors: LutFileError[];
    files: LutInfo[];
};
export type AddedLut = LutInfo & {
    alreadyInstalled: boolean;
    errors: LutFileError[];
};
export type LutRefreshResult = {
    directory: string;
    errors: LutFileError[];
};
