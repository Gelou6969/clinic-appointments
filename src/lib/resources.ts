export type ResourceKey = "patients" | "providers" | "services" | "appointments";

export type FieldDefinition = {
  key: string;
  label: string;
  type: "text" | "email" | "tel" | "date" | "datetime-local" | "number" | "select" | "textarea";
  required?: boolean;
  table?: boolean;
  relation?: ResourceKey;
  displayField?: string;
  options?: string[];
  min?: number;
};

export type ResourceDefinition = {
  key: ResourceKey;
  label: string;
  singular: string;
  description: string;
  displayField: string;
  fields: FieldDefinition[];
};

export type Row = Record<string, unknown> & { id: string };

export const resources: ResourceDefinition[] = [
  {
    key: "patients",
    label: "Patients",
    singular: "Patient",
    description: "Patient contact details and records.",
    displayField: "full_name",
    fields: [
      { key: "full_name", label: "Full name", type: "text", required: true, table: true },
      { key: "email", label: "Email", type: "email", table: true },
      { key: "phone", label: "Phone", type: "tel", table: true },
      { key: "date_of_birth", label: "Date of birth", type: "date", table: true },
    ],
  },
  {
    key: "providers",
    label: "Providers",
    singular: "Provider",
    description: "Manage clinicians and their specialties.",
    displayField: "full_name",
    fields: [
      { key: "full_name", label: "Full name", type: "text", required: true, table: true },
      { key: "specialty", label: "Specialty", type: "text", required: true, table: true },
      { key: "email", label: "Email", type: "email", table: true },
      { key: "phone", label: "Phone", type: "tel", table: true },
    ],
  },
  {
    key: "services",
    label: "Services",
    singular: "Service",
    description: "Configure the services offered by your clinic.",
    displayField: "name",
    fields: [
      { key: "name", label: "Service name", type: "text", required: true, table: true },
      { key: "description", label: "Description", type: "textarea", table: true },
      { key: "duration_minutes", label: "Duration (minutes)", type: "number", required: true, min: 1, table: true },
      { key: "price", label: "Price", type: "number", min: 0, table: true },
    ],
  },
  {
    key: "appointments",
    label: "Appointments",
    singular: "Appointment",
    description: "Schedule visits and keep appointment details up to date.",
    displayField: "starts_at",
    fields: [
      {
        key: "patient_id",
        label: "Patient",
        type: "select",
        required: true,
        table: true,
        relation: "patients",
        displayField: "full_name",
      },
      {
        key: "provider_id",
        label: "Provider",
        type: "select",
        required: true,
        table: true,
        relation: "providers",
        displayField: "full_name",
      },
      {
        key: "service_id",
        label: "Service",
        type: "select",
        required: true,
        table: true,
        relation: "services",
        displayField: "name",
      },
      { key: "starts_at", label: "Starts at", type: "datetime-local", required: true, table: true },
      {
        key: "status",
        label: "Status",
        type: "select",
        required: true,
        table: true,
        options: ["scheduled", "completed", "cancelled"],
      },
      { key: "notes", label: "Notes", type: "textarea" },
    ],
  },
];

export const resourceByKey = Object.fromEntries(
  resources.map((resource) => [resource.key, resource]),
) as Record<ResourceKey, ResourceDefinition>;
