type ApiValidationIssue = {
  loc?: Array<string | number>;
  msg?: string;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL;

function apiErrorMessage(body: unknown): string {
  if (!body || typeof body !== "object" || !("detail" in body)) return "Request failed";
  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === "string") return detail;
  if (!Array.isArray(detail)) return "Request failed";
  const messages = detail
    .map((issue: ApiValidationIssue) => {
      if (!issue || typeof issue.msg !== "string") return null;
      const field = issue.loc?.at(-1);
      if (typeof field !== "string") return issue.msg;
      const label = field.replaceAll("_", " ");
      return `${label.charAt(0).toUpperCase()}${label.slice(1)}: ${issue.msg}`;
    })
    .filter((message): message is string => Boolean(message));
  return messages.join(". ") || "Request failed";
}

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api(path: string, init: RequestInit = {}) {
  if (!API_URL) throw new Error("NEXT_PUBLIC_API_URL is required");
  const accessToken = localStorage.getItem("access_token");
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(20000),
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...init.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiRequestError(apiErrorMessage(body), response.status);
  return body;
}
