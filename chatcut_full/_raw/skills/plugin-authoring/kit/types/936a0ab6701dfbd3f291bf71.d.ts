import type { VariantProps } from "class-variance-authority";
export declare const buttonVariants: (props?: ({
    size?: "default" | "compact" | "dense" | "icon" | "icon-md" | "icon-sm" | "lg" | "sm" | null | undefined;
    variant?: "default" | "link" | "destructive" | "ghost" | "outline" | "secondary" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
export declare function Button({ asChild, className, raised, size, variant, ...props }: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** The skin's raised face. Only Send and Export wear it; every other button is flat. */
    raised?: boolean;
}): import("react/jsx-runtime").JSX.Element;
