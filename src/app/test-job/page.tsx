
import { createJob } from "@/lib/actions/jobs";

export default function TestJobPage() {
  async function testCreateJob() {
    "use server";

    const result = await createJob({
      categoryId: "540bfc30-c735-462f-b961-d3d6a3a9b10f",
      title: "Test AC and Appliance Repair",
      description: "Testing Nukkad job creation with multiple required skills.",
      type: "SKILL",
      city: "Karachi",
      area: "Gulshan-e-Iqbal",
      budgetMin: 2000,
      budgetMax: 10000,
      skillIds: [
        "cc495470-2160-4b9f-b871-1d58755fbe29",
        "696097bf-7e55-41f8-a9aa-81f3975919dc"
      ]
    });

    console.log("CREATE JOB RESULT:", result);
  }

  return (
    <main className="p-8">
      <h1>Test Nukkad Job Creation</h1>

      <form action={testCreateJob}>
        <button type="submit">
          Create Test Job
        </button>
      </form>
    </main>
  );
}
