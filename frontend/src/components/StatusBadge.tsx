import { Badge } from "@/components/ui/badge";
import { CheckCircle2, Loader2, XCircle, AlertTriangle } from "lucide-react";

export function StatusBadge({ status, kind }: { status: string; kind?: string }) {
  if (status === "running") return <Badge tone="warn"><Loader2 className="size-3 animate-spin" />running</Badge>;
  if (status === "ok") return kind === "audit"
    ? <Badge tone="info"><CheckCircle2 className="size-3" />audit complete</Badge>
    : <Badge tone="ok"><CheckCircle2 className="size-3" />validated</Badge>;
  if (status === "golden_failed") return <Badge tone="bad"><AlertTriangle className="size-3" />fails golden RTL</Badge>;
  return <Badge tone="bad"><XCircle className="size-3" />{status}</Badge>;
}
