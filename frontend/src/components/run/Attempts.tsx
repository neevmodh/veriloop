import { useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DiffView } from "@/components/CodeEditor";
import type { Run } from "@/lib/types";
import { pct } from "@/lib/utils";

const label = { initial: "Initial generation", repair_golden: "Repair: failed the correct design", strengthen: "Strengthen: missed bugs" } as const;

export function Attempts({ run }: { run: Run }) {
  const at = run.record?.attempts ?? [];
  const [open, setOpen] = useState<number | null>(at.length > 1 ? at.length - 1 : null);
  return (
    <Card>
      <CardHeader title="Attempts" hint="Every version Agnes produced, with a real side-by-side diff" />
      <CardBody>
        <ol className="space-y-3">
          {at.map((a, i) => (
            <li key={i} className="rounded-xl border border-line bg-raised/30 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="grid size-6 place-items-center rounded-full bg-raised text-xs font-semibold">{i + 1}</span>
                <b className="text-sm">{label[a.kind] ?? a.kind}</b>
                <Badge tone={a.golden_pass ? "ok" : "bad"}>{a.golden_pass ? "passes correct design" : "fails correct design"}</Badge>
                {a.train_kill_rate != null && <Badge>feedback kill rate {pct(a.train_kill_rate)}</Badge>}
                {a.lint.length > 0 && <Badge tone="warn" title={a.lint.join("\n")}>{a.lint.length} lint note</Badge>}
                {i > 0 && <Button size="sm" variant="ghost" className="ml-auto" onClick={() => setOpen(open === i ? null : i)}>{open === i ? "Hide diff" : "Show diff"}</Button>}
              </div>
              {open === i && i > 0 && <div className="mt-3"><DiffView before={at[i - 1].tb_source} after={a.tb_source} /></div>}
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}
