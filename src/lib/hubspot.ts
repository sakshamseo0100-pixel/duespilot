// HubSpot CRM sync for inbound leads (demo requests / contact form).
//
// Opt-in via HUBSPOT_ACCESS_TOKEN (a HubSpot private-app token with
// crm.objects.contacts write scope). Without it this is a no-op, so the
// public form keeps working exactly as before. Best-effort: a HubSpot
// failure is logged and never surfaces to the person submitting the form —
// the lead is already saved in our own demo_requests table either way.

export function hubspotConfigured(): boolean {
  return Boolean(process.env.HUBSPOT_ACCESS_TOKEN);
}

export type LeadForHubspot = {
  fullName: string;
  businessName: string;
  businessEmail: string;
  phone: string;
  industry: string;
  city: string;
  message?: string | null;
};

export async function upsertHubspotContact(lead: LeadForHubspot): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.HUBSPOT_ACCESS_TOKEN;
  if (!token) return { ok: false, error: "HUBSPOT_ACCESS_TOKEN is not set." };

  const [firstname, ...rest] = lead.fullName.trim().split(/\s+/);
  const properties: Record<string, string> = {
    email: lead.businessEmail.trim().toLowerCase(),
    firstname: firstname ?? lead.fullName,
    lastname: rest.join(" "),
    phone: lead.phone,
    company: lead.businessName,
    city: lead.city,
    industry: lead.industry,
    lifecyclestage: "lead",
    hs_lead_status: "NEW",
  };
  if (lead.message) properties.message = lead.message.slice(0, 1000);

  try {
    // Upsert by email: HubSpot's batch upsert endpoint keyed on idProperty.
    const res = await fetch("https://api.hubapi.com/crm/v3/objects/contacts/batch/upsert", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ inputs: [{ idProperty: "email", id: properties.email, properties }] }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { ok: false, error: `HubSpot ${res.status}: ${text.slice(0, 300)}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "HubSpot request failed." };
  }
}
