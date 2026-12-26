
"use client";

import { useState } from "react";
import { createJob } from "@/lib/actions/jobs";

export default function DevTestPage() {
  const [result, setResult] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  async function testCreateJob() {
    setLoading(true);
    setResult(null);

    try {
      const response = await createJob({
        categoryId: "83c0f419-e940-4dd6-9120-16df22d8ee77",
        title: "Backend Security Test Job",
        description: "Temporary job created to test authenticated RPC.",
        type: "NO_SKILL",
        city: "Karachi",
        budgetMin: 500,
        budgetMax: 1000,
      });

      setResult(response);
    } catch (error) {
      setResult({
        error: error instanceof Error ? error.message : "Unknown error",
      });
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ padding: 30 }}>
      <h1>Nukkad Backend Test</h1>

      <button onClick={testCreateJob} disabled={loading}>
        {loading ? "Testing..." : "Test Create Job"}
      </button>

      <pre style={{ marginTop: 20, whiteSpace: "pre-wrap" }}>
        {JSON.stringify(result, null, 2)}
      </pre>
    </main>
  );
}
