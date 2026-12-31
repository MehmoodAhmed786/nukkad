import { getCurrentUser } from "@/lib/actions/auth";
import { getMyProfile } from "@/lib/actions/profiles";
import { getMyRoles } from "@/lib/actions/roles";
import type { WorkerProfileRecord } from "../profile/profile-types";

export type WorkerSettingsData =
  | { state: "signed-out" }
  | { state: "unavailable"; message: string }
  | { state: "forbidden" }
  | { state: "error"; message: string }
  | {
      state: "loaded";
      account: {
        email: string | null;
        roles: string[];
        accountTypeLabel: string;
        profileName: string;
      };
      profile: WorkerProfileRecord;
    };

function accountTypeLabel(roles: string[]) {
  const isCustomer = roles.includes("hirer") || roles.includes("both");
  const isWorker = roles.includes("worker") || roles.includes("both");

  if (isCustomer && isWorker) return "Customer & Worker";
  if (isWorker) return "Worker";
  if (isCustomer) return "Customer";
  return "Account";
}

export async function getWorkerSettingsData(): Promise<WorkerSettingsData> {
  try {
    const user = await getCurrentUser();
    if (!user) return { state: "signed-out" };

    const [rolesResult, profileResult] = await Promise.all([
      getMyRoles(),
      getMyProfile(),
    ]);

    if (!rolesResult.success) {
      return {
        state: "unavailable",
        message: "Your Worker account could not be verified right now.",
      };
    }

    if (!rolesResult.roles.some((role) => role === "worker" || role === "both")) {
      return { state: "forbidden" };
    }

    if (!profileResult.success || !profileResult.profile) {
      return {
        state: "error",
        message: "Your profile details could not be loaded right now.",
      };
    }

    const profile = profileResult.profile as WorkerProfileRecord;
    const profileName = profile.full_name?.trim() || "Worker account";

    return {
      state: "loaded",
      account: {
        email: user.email ?? null,
        roles: rolesResult.roles,
        accountTypeLabel: accountTypeLabel(rolesResult.roles),
        profileName,
      },
      profile,
    };
  } catch {
    return {
      state: "unavailable",
      message: "Your settings could not be loaded right now.",
    };
  }
}
