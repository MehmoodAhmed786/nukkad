import { io } from "next/cache";
import { getWorkerPaymentsData } from "./data";
import WorkerPayments from "./worker-payments";

export default async function WorkerPaymentsPage() {
  await io();
  const data = await getWorkerPaymentsData();
  return <WorkerPayments data={data} />;
}
