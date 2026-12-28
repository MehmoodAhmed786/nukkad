import BrowseJobs from "./browse-jobs";
import { getWorkerBrowseData } from "./data";

export default async function WorkerJobsPage() {
  const data = await getWorkerBrowseData();
  return <BrowseJobs data={data} />;
}
