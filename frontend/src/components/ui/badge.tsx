import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badge = cva("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", {
  variants: {
    tone: {
      neutral: "border-line bg-raised text-muted",
      ok: "border-ok/40 bg-ok-soft text-ok",
      warn: "border-warn/40 bg-warn-soft text-warn",
      bad: "border-bad/40 bg-bad-soft text-bad",
      info: "border-info/40 bg-info-soft text-info",
      brand: "border-brand/40 bg-brand-soft text-[#ff8a8d]",
    },
  },
  defaultVariants: { tone: "neutral" },
});
export const Badge = ({ className, tone, ...p }: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge>) => (
  <span className={cn(badge({ tone }), className)} {...p} />
);
