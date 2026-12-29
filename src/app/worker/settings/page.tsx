import { io } from "next/cache";
import { getWorkerSettingsData } from "./data";
import WorkerSettings from "./worker-settings";

export default async function WorkerSettingsPage() {
  await io();
  const data = await getWorkerSettingsData();
  return <WorkerSettings data={data} />;
}
