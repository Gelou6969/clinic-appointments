# Carepoint clinic management

A Next.js App Router frontend for managing patients, providers, services, and appointments. Every database read and write is sent from the browser to one n8n webhook. The app does not use a Supabase client or connect to Supabase directly.

## Run locally

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_N8N_WEBHOOK_URL` to the **active production webhook URL** from your n8n workflow. For local n8n, use its reachable `webhook-test` URL while the workflow is listening.
3. Start Next.js with `npm run dev`.

The webhook URL is used in browser requests, so it is configuration, not a secret. Do not put Supabase credentials in this app.

## Supabase schema

Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL Editor. It creates all four tables, foreign keys, checks, indexes, `updated_at` triggers, enables row-level security, and inserts repeatable demo data: 5 patients, 4 providers, 5 services, and 6 appointments. Scheduled appointment times are relative to the day the script runs, so the overview has upcoming records.

The appointment foreign keys use `on delete restrict`: delete linked appointments before deleting their patient, provider, or service. RLS is enabled without public policies. Configure an appropriately privileged Supabase credential in n8n only (the service-role/secret key for a classroom demo, or a dedicated least-privilege role with explicit grants and policies). Never put the service-role key in Next.js or expose it in webhook responses.

If n8n returns `permission denied for table patients` (or another table), its credential lacks table privileges. In n8n, open the Supabase credential used by the workflow and verify it uses this project's URL and a secret/service-role key, not the public `anon` key. Save the credential and rerun the `read` operation. Do not solve this by disabling RLS or granting unrestricted access to the public `anon` role.

## n8n webhook contract

Use one Webhook node configured for `POST`, followed by routing based on `body.table` and `body.action`. Route to the corresponding Supabase node and return the query result as JSON. Configure the Webhook node's allowed origins (CORS) for the Next.js origin, including local development such as `http://localhost:3000`.

Supported table names: `patients`, `providers`, `services`, `appointments`.

Supported actions: `read`, `create`, `update`, `delete`.

Requests:

```json
{ "table": "patients", "action": "read" }
{ "table": "patients", "action": "create", "data": { "full_name": "Avery Smith", "email": "avery@example.com" } }
{ "table": "patients", "action": "update", "id": "row-uuid", "data": { "full_name": "Avery Jones" } }
{ "table": "patients", "action": "delete", "id": "row-uuid" }
```

The same action shape applies to each of the four tables. `read` must return an array of rows (or `{ "data": [...] }`); each row needs an `id`. Mutations may return their Supabase result. Return a JSON body and a non-2xx HTTP status on errors. Since the browser sends JSON directly to n8n, ensure its webhook responds to the browser's CORS preflight as well.

## Frontend features

- Overview with live record totals and upcoming scheduled appointments.
- List, create, edit, and delete screens for all four tables.
- Appointment forms use live patient, provider, and service records for their foreign-key selections.
- Loading, retry, empty, success, and error states.

## Validation

Run `npm run lint` and `npm run build`.
