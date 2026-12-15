/** Send an API request and report errors. Use POST when a body is provided. */
export async function api<T>(
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const failure = `The server could not complete the request (HTTP ${response.status}). Please try again.`;
  const data = await response.json().catch((error: unknown) => {
    if (
      typeof error === "object" && error !== null &&
      "name" in error && error.name === "AbortError"
    ) throw error;
    throw new Error(
      response.ok
        ? "The server returned an unreadable response. Please try again."
        : failure,
    );
  });
  if (!response.ok)
    throw new Error(
      Array.isArray(data?.detail)
        ? data.detail
            .map((d: unknown) =>
              typeof d === "string" ? d : JSON.stringify(d),
            )
            .join(" ")
        : data?.detail || failure,
    );
  return data;
}
