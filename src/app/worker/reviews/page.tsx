import { io } from "next/cache";
import { getWorkerReviewsData } from "./data";
import WorkerReviews from "./worker-reviews";

export default async function WorkerReviewsPage() {
  await io();
  const data = await getWorkerReviewsData();
  return <WorkerReviews data={data} />;
}
