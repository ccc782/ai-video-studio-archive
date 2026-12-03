import type { ComponentProps, ReactNode } from "react";
/** Render-prop supplies the accessible control identity instead of guessing children. */
export declare function WorkspaceField({ children, description, label, }: {
    children: (control: {
        "aria-describedby"?: string;
        id: string;
    }) => ReactNode;
    description?: ReactNode;
    label: ReactNode;
}): import("react/jsx-runtime").JSX.Element;
export declare function WorkspaceList({ className, ...props }: ComponentProps<"ul">): import("react/jsx-runtime").JSX.Element;
export declare function WorkspaceMessage({ className, tone, ...props }: ComponentProps<"p"> & {
    tone?: "error" | "neutral" | "success";
}): import("react/jsx-runtime").JSX.Element;
/** Shared page structure for docked tools. The host supplies height and theme. */
export declare function WorkspacePage({ actions, children, className, description, footer, title, ...props }: Omit<ComponentProps<"section">, "title"> & {
    actions?: ReactNode;
    description?: ReactNode;
    footer?: ReactNode;
    title: ReactNode;
}): import("react/jsx-runtime").JSX.Element;
export declare function WorkspaceRow({ actions, children, className, description, leading, title, ...props }: Omit<ComponentProps<"li">, "title"> & {
    actions?: ReactNode;
    description?: ReactNode;
    leading?: ReactNode;
    title: ReactNode;
}): import("react/jsx-runtime").JSX.Element;
export declare function WorkspaceSection({ actions, children, className, description, title, ...props }: Omit<ComponentProps<"section">, "title"> & {
    actions?: ReactNode;
    description?: ReactNode;
    title: ReactNode;
}): import("react/jsx-runtime").JSX.Element;
