import { cn } from "@/lib/utils";

export const Card = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("rounded-2xl border border-line bg-surface", className)} {...p} />
);
export const CardHeader = ({ title, hint, right, className }: { title: React.ReactNode; hint?: React.ReactNode; right?: React.ReactNode; className?: string }) => (
  <div className={cn("flex items-start justify-between gap-4 px-5 pt-4 pb-3", className)}>
    <div>
      <h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
    {right}
  </div>
);
export const CardBody = ({ className, ...p }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn("px-5 pb-5", className)} {...p} />;
