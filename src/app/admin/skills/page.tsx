import { getPendingSkillReviews } from "@/lib/actions/admin";
import AdminSkillReview from "./admin-skill-review";

export default async function AdminSkillReviewPage() {
  const data = await getPendingSkillReviews();
  return <AdminSkillReview initialData={data} />;
}
