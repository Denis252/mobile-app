const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type RequestOptions = Omit<RequestInit, "headers"> & {
  headers?: Record<string, string>;
};

/**
 * Shared typed HTTP client.
 * Callers pass access tokens through request headers; this module never stores them.
 */
export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error(
      "EXPO_PUBLIC_API_URL is not configured. Copy .env.example to .env and set the API URL.",
    );
  }

  let response: Response;
  try {
    response = await fetch(
      `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`,
      {
        ...options,
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          ...options.headers,
        },
      },
    );
  } catch {
    throw new Error("Не удалось связаться с сервером. Проверь интернет и доступность API.");
  }

  if (!response.ok) {
    const raw = await response.text().catch(() => "");
    let message = "";
    try {
      const parsed = JSON.parse(raw) as { message?: unknown; error?: unknown };
      if (typeof parsed.message === "string") message = parsed.message;
      else if (typeof parsed.error === "string") message = parsed.error;
    } catch {
      message = raw.trim().startsWith("<") ? "" : raw.trim();
    }
    throw new ApiError(
      message || `Сервер вернул ошибку (HTTP ${response.status}). Попробуй ещё раз.`,
      response.status,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
