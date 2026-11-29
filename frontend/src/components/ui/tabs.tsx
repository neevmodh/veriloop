import * as T from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

export const Tabs = T.Root;
export const TabsList = ({ className, ...p }: T.TabsListProps) => (
  <T.List className={cn("flex gap-1 overflow-x-auto border-b border-line", className)} {...p} />
);
export const TabsTrigger = ({ className, ...p }: T.TabsTriggerProps) => (
  <T.Trigger
    className={cn(
      "relative -mb-px cursor-pointer border-b-2 border-transparent px-3.5 py-2.5 text-sm font-medium text-muted transition-colors hover:text-fg",
      "data-[state=active]:border-brand data-[state=active]:text-fg focus-visible:outline-2 focus-visible:outline-brand",
      className,
    )}
    {...p}
  />
);
export const TabsContent = ({ className, ...p }: T.TabsContentProps) => <T.Content className={cn("pt-5 focus:outline-none", className)} {...p} />;
