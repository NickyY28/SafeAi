import type { ComponentProps } from "react";

// Adapted from the shadcn/ui Card registry for this dashboard.
export function Card({ className = "", ...props }: ComponentProps<"section">) {
  return <section data-slot="card" className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`} {...props} />;
}

export function CardHeader({ className = "", ...props }: ComponentProps<"div">) {
  return <div data-slot="card-header" className={`px-5 pt-5 ${className}`} {...props} />;
}

export function CardContent({ className = "", ...props }: ComponentProps<"div">) {
  return <div data-slot="card-content" className={`px-5 pb-5 ${className}`} {...props} />;
}
