// Keep the most recently successful model first for this run.
export function createGenerator(getClient, models, options = {}) {
  let preferred;
  return (request) => generateWithRecovery(getClient(), request,
    preferred ? [preferred, ...models] : models, {
      ...options,
      onSuccess: (model) => { preferred = model; },
    });
}

// Retry transient failures, then try the configured fallback model.
export async function generateWithRecovery(client, request, models, {
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  warn = console.warn,
  onSuccess = () => {},
} = {}) {
  const choices = [...new Set(models.filter(Boolean))];
  let lastError;
  for (let index = 0; index < choices.length; index++) {
    const model = choices[index];
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await client.models.generateContent({ ...request, model });
        onSuccess(model);
        return response;
      } catch (error) {
        lastError = error;
        let details;
        try { details = JSON.parse(error.message)?.error; } catch {}
        const status = Number(error.status || details?.code || error.code);
        const transient = [429, 500, 502, 503, 504].includes(status)
          || error.message === "fetch failed" || ["TimeoutError", "AbortError"].includes(error.name);
        // Authentication and invalid requests require a configuration fix.
        if (!transient && status !== 404) throw error;
        if (!transient || attempt === 2) break;
        const delay = 2000 * 2 ** attempt + Math.floor(Math.random() * 1000);
        warn(`Gemini ${model} temporarily unavailable; retry ${attempt + 1}/2 in ${Math.ceil(delay / 1000)}s.`);
        await sleep(delay);
      }
    }
    if (index + 1 < choices.length) warn(`Trying fallback model ${choices[index + 1]}.`);
  }
  throw lastError || new Error("No Gemini models configured.");
}
