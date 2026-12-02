"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { readRows, writeRow } from "@/lib/n8n";
import {
  resourceByKey,
  resources,
  type FieldDefinition,
  type ResourceKey,
  type Row,
} from "@/lib/resources";

type DataByResource = Record<ResourceKey, Row[]>;
type LoadingByResource = Record<ResourceKey, boolean>;
type ErrorByResource = Partial<Record<ResourceKey, string>>;
type Notice = { kind: "success" | "error"; message: string } | null;

const emptyData = (): DataByResource => ({
  patients: [],
  providers: [],
  services: [],
  appointments: [],
});

const emptyLoading = (): LoadingByResource => ({
  patients: true,
  providers: true,
  services: true,
  appointments: true,
});

function displayValue(value: unknown, field: FieldDefinition, data: DataByResource) {
  if (value === null || value === undefined || value === "") return "—";

  if (field.relation) {
    const related = data[field.relation].find((row) => row.id === String(value));
    const name = related?.[field.displayField ?? "id"];
    return name === undefined ? String(value) : String(name);
  }

  if (field.type === "datetime-local" || field.type === "date") {
    const date = new Date(
      field.type === "date" ? `${String(value)}T00:00:00` : String(value),
    );
    return Number.isNaN(date.getTime())
      ? String(value)
      : new Intl.DateTimeFormat("en", {
          dateStyle: field.type === "date" ? "medium" : "medium",
          ...(field.type === "datetime-local" ? { timeStyle: "short" as const } : {}),
        }).format(date);
  }

  if (field.key === "price") return `$${Number(value).toFixed(2)}`;
  if (field.key === "status") return String(value).replaceAll("_", " ");
  return String(value);
}

function initialFormValues(resource: ResourceKey, row?: Row): Record<string, string> {
  return Object.fromEntries(
    resourceByKey[resource].fields.map((field) => {
      const value = row?.[field.key];
      if (value === null || value === undefined) return [field.key, ""];

      if (field.type === "datetime-local") {
        const date = new Date(String(value));
        if (!Number.isNaN(date.getTime())) {
          const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
          return [field.key, local.toISOString().slice(0, 16)];
        }
      }

      return [field.key, String(value)];
    }),
  );
}

function toWebhookData(resource: ResourceKey, values: Record<string, string>) {
  return Object.fromEntries(
    resourceByKey[resource].fields.map((field) => {
      const value = values[field.key]?.trim() ?? "";
      if (!value) return [field.key, null];
      if (field.type === "number") return [field.key, Number(value)];
      if (field.type === "datetime-local") return [field.key, new Date(value).toISOString()];
      return [field.key, value];
    }),
  );
}

export function ClinicApp() {
  const [activeResource, setActiveResource] = useState<ResourceKey | "overview">("overview");
  const [data, setData] = useState<DataByResource>(emptyData);
  const [loading, setLoading] = useState<LoadingByResource>(emptyLoading);
  const [errors, setErrors] = useState<ErrorByResource>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [editing, setEditing] = useState<Row | null | undefined>(undefined);
  const [saving, setSaving] = useState(false);
  const [todayLabel, setTodayLabel] = useState("");

  const loadResource = useCallback(async (resource: ResourceKey) => {
    setLoading((current) => ({ ...current, [resource]: true }));
    setErrors((current) => ({ ...current, [resource]: undefined }));
    try {
      const rows = await readRows(resource);
      setData((current) => ({ ...current, [resource]: rows }));
    } catch (error) {
      setErrors((current) => ({
        ...current,
        [resource]: error instanceof Error ? error.message : "Could not load records.",
      }));
    } finally {
      setLoading((current) => ({ ...current, [resource]: false }));
    }
  }, []);

  useEffect(() => {
    setTodayLabel(
      new Intl.DateTimeFormat("en", {
        weekday: "long",
        month: "long",
        day: "numeric",
      }).format(new Date()).toUpperCase(),
    );
    resources.forEach(({ key }) => void loadResource(key));
  }, [loadResource]);

  const webhookConfigured = Boolean(process.env.NEXT_PUBLIC_N8N_WEBHOOK_URL?.trim());
  const activeDefinition =
    activeResource === "overview" ? null : resourceByKey[activeResource];

  const appointmentCount = useMemo(
    () =>
      data.appointments.filter((row) => {
        const startsAt = new Date(String(row.starts_at)).getTime();
        return row.status === "scheduled" && startsAt >= Date.now();
      }).length,
    [data.appointments],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeDefinition || editing === undefined) return;

    const values = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<
      string,
      string
    >;
    setSaving(true);
    setNotice(null);

    try {
      const payload = toWebhookData(activeDefinition.key, values);
      if (editing) {
        await writeRow(activeDefinition.key, "update", { id: editing.id, data: payload });
      } else {
        await writeRow(activeDefinition.key, "create", { data: payload });
      }
      setEditing(undefined);
      await loadResource(activeDefinition.key);
      setNotice({
        kind: "success",
        message: `${activeDefinition.singular} ${editing ? "updated" : "created"} successfully.`,
      });
    } catch (error) {
      setNotice({
        kind: "error",
        message: error instanceof Error ? error.message : "Could not save this record.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(row: Row) {
    if (!activeDefinition) return;
    const name = String(row[activeDefinition.displayField] ?? activeDefinition.singular);
    if (!window.confirm(`Delete ${name}? This action cannot be undone.`)) return;

    setNotice(null);
    try {
      await writeRow(activeDefinition.key, "delete", { id: row.id });
      await loadResource(activeDefinition.key);
      setNotice({ kind: "success", message: `${activeDefinition.singular} deleted.` });
    } catch (error) {
      setNotice({
        kind: "error",
        message: error instanceof Error ? error.message : "Could not delete this record.",
      });
    }
  }

  function openForm(row?: Row) {
    setNotice(null);
    setEditing(row ?? null);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <button className="brand" type="button" onClick={() => {
          setActiveResource("overview");
          setNotice(null);
        }}>
          <span className="brand-mark" aria-hidden="true">+</span>
          <span>
            <strong>Carepoint</strong>
            <small>CLINIC MANAGEMENT</small>
          </span>
        </button>

        <div className="nav-section-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <button
            className={`nav-item ${activeResource === "overview" ? "active" : ""}`}
            onClick={() => {
              setActiveResource("overview");
              setNotice(null);
            }}
          >
            <span className="nav-icon">⌂</span> Overview
          </button>
          {resources.map((resource, index) => (
            <button
              className={`nav-item ${activeResource === resource.key ? "active" : ""}`}
              key={resource.key}
              onClick={() => {
                setActiveResource(resource.key);
                setNotice(null);
              }}
            >
              <span className="nav-icon">{["◉", "✚", "▤", "▣"][index]}</span>
              {resource.label}
              <span className="nav-count">{data[resource.key].length}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="connection-indicator">
            <span className={`connection-dot ${webhookConfigured ? "online" : ""}`} />
            <span>{webhookConfigured ? "Webhook URL set" : "Webhook not configured"}</span>
          </div>
          <span className="sidebar-version">WS101 · Clinic workspace</span>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span><span className="breadcrumb-divider">/</span>
            <strong>{activeDefinition?.label ?? "Overview"}</strong>
          </div>
          <div className="topbar-right">
            <span className={`status-pill ${webhookConfigured ? "status-ready" : "status-pending"}`}>
              <span className="connection-dot" />
              {webhookConfigured ? "Webhook URL set" : "Setup required"}
            </span>
            <div className="avatar" aria-label="Clinic workspace">C</div>
          </div>
        </header>

        <div className="page-content">
          {!webhookConfigured && (
            <div className="setup-banner" role="status">
              <div>
                <strong>Connect your n8n workflow</strong>
                <p>Add <code>NEXT_PUBLIC_N8N_WEBHOOK_URL</code> to <code>.env.local</code>, then restart the app.</p>
              </div>
              <span className="banner-arrow" aria-hidden="true">→</span>
            </div>
          )}

          {notice && (
            <div className={`notice notice-${notice.kind}`} role="status">
              <span>{notice.kind === "success" ? "✓" : "!"}</span>
              {notice.message}
              <button aria-label="Dismiss message" onClick={() => setNotice(null)}>×</button>
            </div>
          )}

          {activeDefinition ? (
            <section>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">CLINIC DATA</div>
                  <h1>{activeDefinition.label}</h1>
                  <p>{activeDefinition.description}</p>
                </div>
                <div className="heading-actions">
                  <button className="button button-secondary" onClick={() => void loadResource(activeDefinition.key)}>
                    <span aria-hidden="true">↻</span> Refresh
                  </button>
                  <button className="button button-primary" onClick={() => openForm()}>
                    <span aria-hidden="true">+</span> Add {activeDefinition.singular}
                  </button>
                </div>
              </div>

              <div className="list-toolbar">
                <div className="record-count">
                  <strong>{data[activeDefinition.key].length}</strong> records
                </div>
                <span className="list-caption">Changes are saved through your n8n workflow</span>
              </div>
              <ResourceTable
                resource={activeDefinition.key}
                data={data}
                rows={data[activeDefinition.key]}
                loading={loading[activeDefinition.key]}
                error={errors[activeDefinition.key]}
                onEdit={openForm}
                onDelete={(row) => void handleDelete(row)}
                onRetry={() => void loadResource(activeDefinition.key)}
              />
            </section>
          ) : (
            <section>
              <div className="welcome-heading">
                <div>
                  <div className="eyebrow">{todayLabel || "CLINIC WORKSPACE"}</div>
                  <h1>Good day, team <span aria-hidden="true">✦</span></h1>
                  <p>Here&apos;s what&apos;s happening across your clinic today.</p>
                </div>
                <button className="button button-primary" onClick={() => openFormForAppointments(setActiveResource, openForm)}>
                  <span aria-hidden="true">+</span> New appointment
                </button>
              </div>

              <div className="stats-grid">
                {resources.map((resource, index) => (
                  <button
                    className="stat-card"
                    key={resource.key}
                    onClick={() => setActiveResource(resource.key)}
                  >
                    <div className="stat-top">
                      <span className={`stat-icon stat-icon-${index}`}>{["◉", "✚", "▤", "▣"][index]}</span>
                      <span className="stat-link">↗</span>
                    </div>
                    <span className="stat-value">{loading[resource.key] ? "—" : data[resource.key].length}</span>
                    <span className="stat-label">{resource.label}</span>
                  </button>
                ))}
              </div>

              <div className="overview-grid">
                <div className="panel upcoming-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Upcoming appointments</h2>
                      <p>Your scheduled visits</p>
                    </div>
                    <button className="text-button" onClick={() => setActiveResource("appointments")}>View all <span>→</span></button>
                  </div>
                  {errors.appointments ? (
                    <InlineError message={errors.appointments} onRetry={() => void loadResource("appointments")} />
                  ) : loading.appointments ? (
                    <div className="empty-state">Loading appointments…</div>
                  ) : appointmentCount === 0 ? (
                    <div className="empty-state">
                      <span className="empty-icon">▣</span>
                      <strong>No upcoming visits</strong>
                      <p>Create an appointment to see it here.</p>
                    </div>
                  ) : (
                    <div className="appointment-list">
                      {data.appointments
                        .filter((row) => {
                          const startsAt = new Date(String(row.starts_at)).getTime();
                          return row.status === "scheduled" && startsAt >= Date.now();
                        })
                        .sort(
                          (first, second) =>
                            new Date(String(first.starts_at)).getTime() -
                            new Date(String(second.starts_at)).getTime(),
                        )
                        .slice(0, 5)
                        .map((row) => (
                          <div className="appointment-row" key={row.id}>
                            <div className="appointment-date">
                              <strong>{new Intl.DateTimeFormat("en", { day: "2-digit" }).format(new Date(String(row.starts_at)))}</strong>
                              <span>{new Intl.DateTimeFormat("en", { month: "short" }).format(new Date(String(row.starts_at)))}</span>
                            </div>
                            <div className="appointment-info">
                              <strong>{displayValue(row.patient_id, resourceByKey.appointments.fields[0], data)}</strong>
                              <span>{displayValue(row.service_id, resourceByKey.appointments.fields[2], data)}</span>
                            </div>
                            <div className="appointment-time">{displayValue(row.starts_at, resourceByKey.appointments.fields[3], data)}</div>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                <div className="panel quick-actions-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Quick actions</h2>
                      <p>Common tasks to get you started</p>
                    </div>
                  </div>
                  <div className="quick-actions">
                    {resources.map((resource) => (
                      <button
                        className="quick-action"
                        key={resource.key}
                        onClick={() => {
                          setActiveResource(resource.key);
                          setEditing(null);
                        }}
                      >
                        <span className="quick-action-icon">+</span>
                        <span><strong>Add {resource.singular.toLowerCase()}</strong><small>Manage {resource.label.toLowerCase()}</small></span>
                        <span className="quick-action-arrow">→</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          <footer className="page-footer">
            <span>Carepoint clinic management</span>
            <span>Next.js <b>→</b> n8n <b>→</b> Supabase</span>
          </footer>
        </div>
      </main>

      {editing !== undefined && activeDefinition && (
        <RecordDialog
          resource={activeDefinition.key}
          data={data}
          row={editing ?? undefined}
          saving={saving}
          errorMessage={notice?.kind === "error" ? notice.message : undefined}
          onClose={() => {
            if (!saving) setEditing(undefined);
          }}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}

function openFormForAppointments(
  setActiveResource: (resource: ResourceKey) => void,
  openForm: () => void,
) {
  setActiveResource("appointments");
  openForm();
}

function ResourceTable({
  resource,
  data,
  rows,
  loading,
  error,
  onEdit,
  onDelete,
  onRetry,
}: {
  resource: ResourceKey;
  data: DataByResource;
  rows: Row[];
  loading: boolean;
  error?: string;
  onEdit: (row: Row) => void;
  onDelete: (row: Row) => void;
  onRetry: () => void;
}) {
  const definition = resourceByKey[resource];
  const fields = definition.fields.filter((field) => field.table);

  if (error) return <InlineError message={error} onRetry={onRetry} />;
  if (loading) return <div className="table-state">Loading {definition.label.toLowerCase()}…</div>;
  if (rows.length === 0) {
    return (
      <div className="empty-state table-empty">
        <span className="empty-icon">＋</span>
        <strong>No {definition.label.toLowerCase()} yet</strong>
        <p>Add your first {definition.singular.toLowerCase()} to get started.</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {fields.map((field) => <th key={field.key}>{field.label}</th>)}
            <th className="actions-heading">ACTIONS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              {fields.map((field, index) => (
                <td key={field.key}>
                  {field.key === "status" ? (
                    <span className={`table-badge badge-${String(row[field.key] ?? "unknown")}`}>
                      <span className="badge-dot" />
                      {displayValue(row[field.key], field, data)}
                    </span>
                  ) : index === 0 ? (
                    <strong className="primary-cell">{displayValue(row[field.key], field, data)}</strong>
                  ) : (
                    displayValue(row[field.key], field, data)
                  )}
                </td>
              ))}
              <td>
                <div className="row-actions">
                  <button aria-label={`Edit ${String(row[definition.displayField] ?? definition.singular)}`} onClick={() => onEdit(row)}>Edit</button>
                  <button className="delete-action" aria-label={`Delete ${String(row[definition.displayField] ?? definition.singular)}`} onClick={() => onDelete(row)}>Delete</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="inline-error" role="alert">
      <div><strong>Couldn&apos;t load records</strong><p>{message}</p></div>
      <button className="button button-secondary" onClick={onRetry}>Try again</button>
    </div>
  );
}

function RecordDialog({
  resource,
  data,
  row,
  saving,
  errorMessage,
  onClose,
  onSubmit,
}: {
  resource: ResourceKey;
  data: DataByResource;
  row?: Row;
  saving: boolean;
  errorMessage?: string;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  const definition = resourceByKey[resource];
  const values = initialFormValues(resource, row);

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="record-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog-heading">
          <div>
            <div className="eyebrow">{row ? "EDIT RECORD" : "NEW RECORD"}</div>
            <h2 id="dialog-title">{row ? `Edit ${definition.singular}` : `Add ${definition.singular}`}</h2>
            <p>Fields marked with * are required.</p>
          </div>
          <button className="dialog-close" aria-label="Close dialog" onClick={onClose}>×</button>
        </div>
        <form onSubmit={onSubmit}>
          {errorMessage && <div className="dialog-error" role="alert">{errorMessage}</div>}
          <div className="form-grid">
            {definition.fields.map((field) => (
              <label className={`form-field ${field.type === "textarea" ? "form-field-wide" : ""}`} key={field.key}>
                <span>{field.label}{field.required && <b> *</b>}</span>
                {field.type === "textarea" ? (
                  <textarea name={field.key} defaultValue={values[field.key]} required={field.required} rows={3} />
                ) : field.type === "select" ? (
                  <select name={field.key} defaultValue={values[field.key]} required={field.required}>
                    <option value="">Select {field.label.toLowerCase()}</option>
                    {(field.options ?? data[field.relation ?? resource].map((related) => related.id)).map((option) => {
                      const related = field.relation
                        ? data[field.relation].find((item) => item.id === option)
                        : undefined;
                      const label = related
                        ? String(related[field.displayField ?? "id"] ?? option)
                        : option.replaceAll("_", " ");
                      return <option key={option} value={option}>{label}</option>;
                    })}
                  </select>
                ) : (
                  <input
                    name={field.key}
                    type={field.type}
                    defaultValue={values[field.key]}
                    required={field.required}
                    min={field.min}
                    step={field.type === "number" ? "any" : undefined}
                  />
                )}
              </label>
            ))}
          </div>
          <div className="dialog-actions">
            <button className="button button-secondary" type="button" onClick={onClose} disabled={saving}>Cancel</button>
            <button className="button button-primary" type="submit" disabled={saving}>
              {saving ? "Saving…" : row ? "Save changes" : `Create ${definition.singular.toLowerCase()}`}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
