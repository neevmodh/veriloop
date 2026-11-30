import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/StatusBadge";
import { ago } from "@/lib/utils";

export function RunsTable({ limit }: { limit?: number }) {
  const { data = [], isLoading } = useQuery({ queryKey: ["runs"], queryFn: api.runs, refetchInterval: 5000 });
  const rows = limit ? data.slice(0, limit) : data;
  if (isLoading) return <div className="space-y-3 py-2" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-9 w-full" />)}</div>;
  if (!rows.length) return <p className="py-6 text-center text-sm text-muted">No runs yet. Generate or audit a testbench to get started.</p>;
  return (
    <div className="divide-y divide-line">
      {rows.map((r) => (
        <Link key={r.id} to={`/runs/${r.id}`} className="flex flex-wrap items-center gap-3 py-3 transition-colors hover:bg-raised/40 sm:px-2">
          <span className="min-w-40 flex-1 font-medium">{r.title}</span>
          <Badge tone={r.kind === "audit" ? "info" : "brand"}>{r.kind === "audit" ? "Audit" : "Generate"}</Badge>
          <StatusBadge status={r.status} kind={r.kind} />
          <span className="w-36 text-right text-xs text-muted">{r.mode === "agnes" ? r.model : r.mode === "deterministic" ? "no AI" : "offline"} · {ago(r.created)}</span>
        </Link>
      ))}
    </div>
  );
}

export default function Runs() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold tracking-tight">Runs</h1>
      <Card><CardBody className="pt-3"><RunsTable /></CardBody></Card>
    </div>
  );
}
