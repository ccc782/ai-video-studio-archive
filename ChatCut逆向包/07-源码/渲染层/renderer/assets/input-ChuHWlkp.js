import { j as jsxRuntimeExports, n as cn } from "./index-B3mT3MQl.js";
function Input({
  className,
  type,
  ...props
}) {
  return /* @__PURE__ */ jsxRuntimeExports.jsx("input", { className: cn(
    // 36px, so the control step (14/22); a caller that sets 32 or 28 also sets text-ui-body.
    "file:text-text-primary placeholder:text-text-quaternary selection:bg-primary selection:text-primary-foreground dark:bg-input/30 text-ui-control h-9 w-full min-w-0 rounded-md bg-transparent px-3 py-1 transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-ui-control file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:text-text-tertiary disabled:opacity-60",
    "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
    "aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
    className
  ), "data-slot": "input", type, ...props });
}
const Input$1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  Input
}, Symbol.toStringTag, { value: "Module" }));
export {
  Input as I,
  Input$1 as a
};
