export function isMissingAuthSession(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "name" in error &&
      error.name === "AuthSessionMissingError",
  );
}
