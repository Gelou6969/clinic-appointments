import type { ResourceKey, Row } from "@/lib/resources";

type Action = "read" | "create" | "update" | "delete";

type WebhookRequest = {
  table: ResourceKey;
  action: Action;
  id?: string;
  data?: Record<string, string | number | null>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function webhookUrl() {
  const url = process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL?.trim();
  if (!url) {
    throw new Error("Set NEXT_PUBLIC_N8N_WEBHOOK_URL to your active n8n webhook URL.");
  }
  return url;
}

function responseError(result: unknown, status: number): string {
  if (isRecord(result)) {
    for (const key of ["message", "error", "description"]) {
      const value = result[key];
      if (typeof value === "string" && value.trim()) return value;
      if (isRecord(value) && "message" in value) {
        const message = value.message;
        if (typeof message === "string" && message.trim()) return message;
      }
    }
  }

  return `n8n request failed (${status}).`;
}

async function callWebhook(request: WebhookRequest): Promise<unknown> {
  const url = webhookUrl();
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
  } catch {
    throw new Error(
      "The browser could not read the n8n response. Verify the webhook is active and allows this app origin via CORS (POST and Content-Type).",
    );
  }

  const body = await response.text();
  let result: unknown;

  try {
    result = body ? JSON.parse(body) : null;
  } catch {
    throw new Error("n8n returned an invalid response. Configure the workflow to respond with JSON.");
  }

  if (!response.ok) {
    throw new Error(responseError(result, response.status));
  }

  return result;
}

function unwrapData(result: unknown): unknown {
  if (typeof result === "object" && result !== null && "data" in result) {
    return result.data;
  }
  return result;
}

export async function readRows(table: ResourceKey): Promise<Row[]> {
  const result = unwrapData(await callWebhook({ table, action: "read" }));
  if (!Array.isArray(result)) {
    throw new Error(`n8n returned an unexpected response for ${table}. Expected an array of rows.`);
  }

  return result.map((row, index) => {
    if (
      typeof row !== "object" ||
      row === null ||
      !("id" in row) ||
      (typeof row.id !== "string" && typeof row.id !== "number")
    ) {
      throw new Error(`n8n returned an invalid ${table} row at position ${index + 1}: each row needs an id.`);
    }

    return { ...row, id: String(row.id) };
  });
}

export function writeRow(
  table: ResourceKey,
  action: Exclude<Action, "read">,
  options: { id?: string; data?: Record<string, string | number | null> } = {},
) {
  return callWebhook({ table, action, ...options });
}
