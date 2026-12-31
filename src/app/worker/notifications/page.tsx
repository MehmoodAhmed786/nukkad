import { Suspense } from "react";
import WorkerNotifications from "./WorkerNotifications";
import WorkerNotificationsLoading from "./loading";

export default function WorkerNotificationsPage() {
  return (
    <Suspense fallback={<WorkerNotificationsLoading />}>
      <WorkerNotifications />
    </Suspense>
  );
}