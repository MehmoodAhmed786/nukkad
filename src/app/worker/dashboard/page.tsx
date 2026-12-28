import { Suspense } from "react";
import WorkerDashboardContent from "./dashboard-content";
import WorkerDashboardLoading from "./loading";

export default function WorkerDashboardPage() {
  return (
    <Suspense fallback={<WorkerDashboardLoading />}>
      <WorkerDashboardContent />
    </Suspense>
  );
}
