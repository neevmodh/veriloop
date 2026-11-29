import { AlertTriangle, BadgeCheck } from "lucide-react";
import type { Run } from "@/lib/types";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tip } from "@/components/ui/tooltip";

export function Requirements({ run }: { run: Run }) {
  const plan = run.record?.plan;
  if (!plan) return <Card><CardBody className="pt-5 text-sm text-muted">Audits have no spec, so there is no requirement matrix. Run <b>Generate</b> to get one.</CardBody></Card>;
  const dec = run.decisions;
  const unverified = plan.requirements.filter((r) => !r.quote_verified).length;
  const uncovered = plan.requirements.filter((r) => r.tests.length === 0).length;
  return (
    <Card>
      <CardHeader title="Requirements ↔ tests" hint="Every requirement is tied to an exact spec quote, and every test to a requirement"
        right={<div className="flex gap-2">{unverified > 0 && <Badge tone="warn">{unverified} unverified quote</Badge>}{uncovered > 0 && <Badge tone="bad">{uncovered} requirement without a test</Badge>}</div>} />
      <CardBody className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-xs text-muted"><th className="py-2 pr-3 font-medium">ID</th><th className="pr-3 font-medium">Requirement (Agnes)</th><th className="pr-3 font-medium">Spec quote</th><th className="font-medium">Tests</th></tr></thead>
          <tbody>
            {plan.requirements.map((q) => (
              <tr key={q.id} className="border-t border-line align-top">
                <td className="py-3 pr-3 font-semibold">{q.id}</td>
                <td className="pr-4">{q.text}</td>
                <td className="max-w-xs pr-4 text-xs text-muted">
                  {q.quote_verified
                    ? <Tip content="This quote was found verbatim in your spec."><span className="mr-1 inline-flex items-center gap-1 text-ok"><BadgeCheck className="size-3.5" />verified</span></Tip>
                    : <Tip content="Not found verbatim in the spec: Agnes may have paraphrased or invented it."><span className="mr-1 inline-flex items-center gap-1 text-warn"><AlertTriangle className="size-3.5" />unverified</span></Tip>}
                  <i>{q.source_quote}</i>
                </td>
                <td className="space-x-1 space-y-1">
                  {q.tests.length === 0 && <Badge tone="bad">no test</Badge>}
                  {q.tests.map((t) => <Badge key={t} tone={dec[t]?.decision === "reject" ? "bad" : dec[t]?.decision === "approve" ? "ok" : "neutral"}>{t.replace(/^test_/, "")}</Badge>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {plan.ambiguities.length > 0 && <p className="mt-4 text-xs text-muted"><b className="text-fg">Spec ambiguities Agnes refused to assume:</b> {plan.ambiguities.join(" · ")}</p>}
        {plan.port_warnings.map((w) => <p key={w} className="mt-2 text-xs text-bad">{w}</p>)}
      </CardBody>
    </Card>
  );
}
