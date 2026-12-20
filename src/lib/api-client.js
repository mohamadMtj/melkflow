export async function apiFetch(url, options = {}) {
  const { body, headers, ...rest } = options;
  const finalHeaders = {
    ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(headers || {}),
  };

  try {
    const response = await fetch(url, {
      credentials: "same-origin",
      cache: "no-store",
      ...rest,
      headers: finalHeaders,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        code: data?.error?.code || "REQUEST_FAILED",
        message: data?.error?.message || "درخواست انجام نشد. لطفاً دوباره تلاش کنید.",
        details: data?.error?.details || null,
        data,
      };
    }

    return { ok: true, status: response.status, data };
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      message: "ارتباط با سرور برقرار نشد. لطفاً اتصال اینترنت را بررسی کنید.",
      details: null,
      data: null,
    };
  }
}
