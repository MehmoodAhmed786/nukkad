import { getWorkerApplicationsData } from "./data";
import WorkerApplications from "./worker-applications";

export default async function WorkerApplicationsPage() {
  const data = await getWorkerApplicationsData();
  return <WorkerApplications data={data} />;
}
