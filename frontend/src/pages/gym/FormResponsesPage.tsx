import { ResourcePage } from "@/components/gym/ResourcePage";
import { useAuth } from "@/contexts/AuthContext";
import { resource } from "@/services/gymApi";

const api = resource("form-responses");
const STATUSES = ["new", "contacted", "joined", "not_interested"];

export default function FormResponsesPage() {
  const { user } = useAuth();
  return (
    <ResourcePage
      title="Form Responses"
      noun="response"
      permission="FormResponses"
      api={api}
      queryKey="form-responses"
      canDelete={user?.role !== "receptionist"}
      filters={[{ key: "status", label: "Status", options: STATUSES }]}
      columns={[
        { label: "Date", render: (r: any) => new Date(r.createdAt).toLocaleDateString("en-IN") },
        { label: "Name", render: (r: any) => <b>{r.name}</b> },
        { label: "Phone", render: (r: any) => <a href={`tel:${r.phone}`}>{r.phone}</a> },
        { label: "Email", render: (r: any) => r.email || "—" },
        {
          label: "Details",
          render: (r: any) => [r.requirement, r.product, r.location, r.budget, r.company].filter(Boolean).join(" · ") || "—",
        },
        { label: "Source", render: (r: any) => r.source },
        { label: "Status", render: (r: any) => <span className="uppercase text-xs font-bold">{r.status.replace(/_/g, " ")}</span> },
      ]}
      fields={[
        { key: "name", label: "Name", required: true },
        { key: "phone", label: "Phone", type: "tel", required: true },
        { key: "email", label: "Email", type: "email" },
        { key: "status", label: "Status", type: "select", options: STATUSES, default: "new", required: true },
        { key: "location", label: "Area / City" },
        { key: "product", label: "Interested Plan" },
        { key: "requirement", label: "Requirement", type: "textarea", span: 2 },
        { key: "notes", label: "Notes", type: "textarea", span: 2 },
      ]}
    />
  );
}
