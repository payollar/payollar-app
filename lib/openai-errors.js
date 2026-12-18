/**
 * OpenAI provider errors ≠ Payollar wallet credits.
 * Map raw provider messages into clear UI copy.
 */

export function mapOpenAiProviderError(error) {
  const msg = String(
    error?.message ||
      error?.data?.error?.message ||
      error?.cause?.message ||
      error?.error?.message ||
      error ||
      ""
  );
  const code = String(
    error?.code ||
      error?.data?.error?.code ||
      error?.cause?.code ||
      error?.error?.code ||
      ""
  );
  const blob = `${msg} ${code}`.toLowerCase();

  if (
    /insufficient_quota|exceeded.?your.?current.?quota|billing_not_active|payment_required|out of credits?|credit balance|you exceeded your current quota|billing hard limit|budget/.test(
      blob
    )
  ) {
    return {
      status: 402,
      error:
        "OpenAI API billing/quota is empty on this server key — not your Payollar wallet. Add credits or raise the usage limit at platform.openai.com → Settings → Billing, then retry.",
      kind: "openai_quota",
    };
  }
  if (/rate.?limit|429|too many requests/.test(blob)) {
    return {
      status: 429,
      error: "OpenAI rate limit hit. Wait a few seconds and try again.",
      kind: "openai_rate_limit",
    };
  }
  if (/invalid.?api.?key|incorrect api key|authentication|unauthorized/.test(blob)) {
    return {
      status: 401,
      error: "OpenAI API key is invalid. Update OPENAI_API_KEY in .env and restart the server.",
      kind: "openai_auth",
    };
  }
  return {
    status: 500,
    error: msg || "AI request failed",
    kind: "openai_unknown",
  };
}

/** Soften streamed / toast errors that still mention credits/quota. */
export function humanizeAiClientError(message) {
  const mapped = mapOpenAiProviderError({ message });
  if (mapped.kind === "openai_quota" || mapped.kind === "openai_rate_limit" || mapped.kind === "openai_auth") {
    return mapped.error;
  }
  return message || "Something went wrong. Please try again.";
}
