import { Suspense } from "react";
import RolePlaceholder from "@/app/role-placeholder";

export default function ExpertPlaceholderPage() {
  return <Suspense fallback={<main className="destination-page"><p>Loading your Expert space…</p></main>}><RolePlaceholder role="expert" /></Suspense>;
}
