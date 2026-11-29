import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import Layout from "@/components/Layout";
import Dashboard from "@/pages/Dashboard";

const NewRun = lazy(() => import("@/pages/NewRun"));
const Audit = lazy(() => import("@/pages/Audit"));
const Runs = lazy(() => import("@/pages/Runs"));
const RunPage = lazy(() => import("@/pages/RunPage"));
const Benchmarks = lazy(() => import("@/pages/Benchmarks"));

export default function App() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted">Loading…</div>}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="new" element={<NewRun />} />
          <Route path="audit" element={<Audit />} />
          <Route path="runs" element={<Runs />} />
          <Route path="runs/:id" element={<RunPage />} />
          <Route path="benchmarks" element={<Benchmarks />} />
          <Route path="*" element={<div className="text-muted">Page not found.</div>} />
        </Route>
      </Routes>
    </Suspense>
  );
}
