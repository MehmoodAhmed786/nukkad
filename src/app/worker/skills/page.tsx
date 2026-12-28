import { getWorkerSkillPageData } from "@/lib/actions/skills";
import WorkerSkills from "./worker-skills";

export default async function WorkerSkillsPage() {
  const data = await getWorkerSkillPageData();
  return <WorkerSkills initialData={data} />;
}
