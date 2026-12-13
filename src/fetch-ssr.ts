export type FetchSsrResult = {
  url: string;
  finalUrl: string;
  status: number;
  html: string;
};

/**
 * Fetch the finished HTML response without executing JavaScript.
 * `response.text()` waits for the full streamed body — Next may send the
 * shell first and the H1 later.
 */
export async function fetchSsrHtml(
  url: string,
  init: RequestInit = {},
): Promise<FetchSsrResult> {
  const response = await fetch(url, {
    redirect: "follow",
    ...init,
    headers: {
      Accept: "text/html,application/xhtml+xml",
      ...(init.headers ?? {}),
    },
  });

  const html = await response.text();
  return {
    url,
    finalUrl: response.url || url,
    status: response.status,
    html,
  };
}
