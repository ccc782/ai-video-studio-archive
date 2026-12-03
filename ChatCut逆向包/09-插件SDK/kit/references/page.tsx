import type { ComponentProps, ReactNode } from "react";

import { cn } from "@chatcut/ui";
import { useId } from "react";

/** Render-prop supplies the accessible control identity instead of guessing children. */
export function WorkspaceField({
  children,
  description,
  label,
}: {
  children: (control: { "aria-describedby"?: string; id: string }) => ReactNode;
  description?: ReactNode;
  label: ReactNode;
}) {
  const id = useId();
  const hint = `${id}-hint`;
  return (
    <div className="min-w-0 space-y-1.5" data-slot="workspace-field">
      <label
        className="text-ui-label text-text-secondary block font-medium"
        htmlFor={id}
      >
        {label}
      </label>
      {children({ "aria-describedby": description ? hint : undefined, id })}
      {description && (
        <p
          className="text-ui-label text-text-secondary leading-relaxed"
          id={hint}
        >
          {description}
        </p>
      )}
    </div>
  );
}

export function WorkspaceList({ className, ...props }: ComponentProps<"ul">) {
  return (
    <ul
      className={cn(
        "divide-divider border-divider min-w-0 divide-y border-y",
        className,
      )}
      data-slot="workspace-list"
      {...props}
    />
  );
}

export function WorkspaceMessage({
  className,
  tone = "neutral",
  ...props
}: ComponentProps<"p"> & { tone?: "error" | "neutral" | "success" }) {
  return (
    <p
      className={cn(
        "text-ui-body leading-relaxed break-words whitespace-pre-wrap",
        tone === "error"
          ? "text-destructive"
          : tone === "success"
            ? "text-success"
            : "text-text-secondary",
        className,
      )}
      data-slot="workspace-message"
      role={tone === "error" ? "alert" : "status"}
      {...props}
    />
  );
}

/** Shared page structure for docked tools. The host supplies height and theme. */
export function WorkspacePage({
  actions,
  children,
  className,
  description,
  footer,
  title,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  actions?: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  title: ReactNode;
}) {
  const heading = useId();
  return (
    <section
      aria-labelledby={heading}
      className={cn(
        "bg-background text-foreground flex h-full min-h-0 min-w-0 flex-col text-ui-body",
        className,
      )}
      data-slot="workspace-page"
      {...props}
    >
      <header className="border-divider flex shrink-0 flex-wrap items-start justify-between gap-3 border-b p-4">
        <div className="min-w-0 flex-1 basis-48 space-y-1">
          <h2 className="text-ui-title font-medium break-words" id={heading}>
            {title}
          </h2>
          {description && (
            <p className="text-text-secondary max-w-prose leading-relaxed break-words">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </header>
      <div
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-auto p-4"
        data-slot="workspace-content"
      >
        {children}
      </div>
      {footer && (
        <footer
          className="border-divider flex shrink-0 flex-wrap items-center justify-end gap-2 border-t p-4"
          data-slot="workspace-actions"
        >
          {footer}
        </footer>
      )}
    </section>
  );
}

export function WorkspaceRow({
  actions,
  children,
  className,
  description,
  leading,
  title,
  ...props
}: Omit<ComponentProps<"li">, "title"> & {
  actions?: ReactNode;
  description?: ReactNode;
  leading?: ReactNode;
  title: ReactNode;
}) {
  return (
    <li
      className={cn("flex min-w-0 flex-wrap items-start gap-3 py-3", className)}
      data-slot="workspace-row"
      {...props}
    >
      {leading && <div className="shrink-0">{leading}</div>}
      <div className="min-w-0 flex-1 basis-48 space-y-1">
        <h3 className="text-ui-body font-medium break-words">{title}</h3>
        {description && (
          <p className="text-ui-label text-text-secondary leading-relaxed break-words">
            {description}
          </p>
        )}
        {children}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </li>
  );
}

export function WorkspaceSection({
  actions,
  children,
  className,
  description,
  title,
  ...props
}: Omit<ComponentProps<"section">, "title"> & {
  actions?: ReactNode;
  description?: ReactNode;
  title: ReactNode;
}) {
  const heading = useId();
  return (
    <section
      aria-labelledby={heading}
      className={cn("min-w-0 space-y-3", className)}
      data-slot="workspace-section"
      {...props}
    >
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-48 space-y-1">
          <h3 className="text-ui-body font-medium break-words" id={heading}>
            {title}
          </h3>
          {description && (
            <p className="text-text-secondary text-ui-label leading-relaxed break-words">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </header>
      {children}
    </section>
  );
}
