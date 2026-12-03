const SCREENPLAY_PRINT_FONT_DIRECTORY = "fonts/screenplay-print";
function isScreenplayPrintFontPath(pathname) {
  return pathname.startsWith(`/${SCREENPLAY_PRINT_FONT_DIRECTORY}/`);
}
const SCREENPLAY_PDF_TIMEOUT_MS = 12e4;
export {
  SCREENPLAY_PDF_TIMEOUT_MS as S,
  SCREENPLAY_PRINT_FONT_DIRECTORY as a,
  isScreenplayPrintFontPath as i
};
