import * as T from "@radix-ui/react-tooltip";

export const TooltipProvider = T.Provider;
export function Tip({ children, content }: { children: React.ReactNode; content: React.ReactNode }) {
  return (
    <T.Root delayDuration={150}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content sideOffset={6} className="z-50 max-w-xs rounded-lg border border-line-strong bg-raised px-3 py-2 text-xs text-fg shadow-xl">
          {content}
          <T.Arrow className="fill-line-strong" />
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
