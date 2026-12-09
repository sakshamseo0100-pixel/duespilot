# DuesPilot — Suggested Database Schema

This is a proposed relational schema for a production backend (e.g. Supabase/PostgreSQL). It is
**not implemented** in this environment — the site currently runs entirely on in-memory mock data
on the client. Use this as the starting point when connecting a real database.

## Design principles

- Every table that holds customer data carries an `organization_id` foreign key, and Row-Level
  Security (RLS) policies should scope every query to the caller's organization.
- Money is stored as integer paise (or `numeric(14,2)` rupees — pick one convention and apply it
  everywhere) to avoid floating-point rounding issues.
- Soft-delete (`deleted_at timestamptz`) is preferred over hard deletes for invoices/payments so
  the audit log stays meaningful.

## Tables

### `organizations`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| name | text | Business name |
| gstin | text | |
| city | text | |
| default_payment_terms_days | int | |
| subscription_plan | text | starter / growth / business |
| onboarding_fee_paid | boolean | |
| created_at | timestamptz | |

### `users`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | maps to Supabase `auth.users.id` |
| organization_id | uuid fk | |
| full_name | text | |
| email | text unique | |
| phone | text | |
| created_at | timestamptz | |

### `user_roles`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| user_id | uuid fk | |
| organization_id | uuid fk | |
| role | enum | owner / finance_manager / accounts_executive / managed_services |

### `customers`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| organization_id | uuid fk | |
| company_name | text | |
| contact_person | text | |
| phone | text | |
| email | text | |
| city | text | |
| industry | text | |
| payment_terms_days | int | |
| notes | text | |
| whatsapp_opt_in | boolean | consent flag, see §Integrations |
| created_at | timestamptz | |

### `invoices`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| organization_id | uuid fk | |
| customer_id | uuid fk | |
| invoice_number | text | unique per organization |
| invoice_date | date | |
| due_date | date | |
| amount | numeric(14,2) | |
| status | enum | unpaid / partially_paid / paid / overdue / disputed / cancelled |
| source | enum | manual / excel_import / tally / zoho_books |
| cancelled_reason | text nullable | required when status = cancelled |
| created_at | timestamptz | |
| deleted_at | timestamptz nullable | soft delete |

`status = overdue` should be computed (a view or scheduled job), not stored as the source of
truth, to avoid drift — or recomputed on every read.

### `payments`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| organization_id | uuid fk | |
| customer_id | uuid fk | |
| reference_number | text | |
| amount | numeric(14,2) | |
| method | enum | neft / rtgs / upi / cheque / cash |
| payment_date | date | |
| recorded_by | uuid fk → users | |
| reconciled | boolean | |
| created_at | timestamptz | |

### `invoice_payment_allocations`
Supports one payment being split across multiple invoices, or one invoice receiving multiple
partial payments.

| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| invoice_id | uuid fk | |
| payment_id | uuid fk | |
| allocated_amount | numeric(14,2) | |

### `follow_up_activities`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| organization_id | uuid fk | |
| customer_id | uuid fk | |
| invoice_id | uuid fk nullable | |
| channel | enum | email / whatsapp / phone_call |
| status | enum | scheduled / sent / responded / no_response / promise_to_pay |
| priority | enum | high / medium / low |
| promise_to_pay_date | date nullable | |
| next_action | text | |
| performed_by | uuid fk nullable → users | null if automated |
| created_at | timestamptz | |

### `reminder_templates`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| organization_id | uuid fk | |
| name | text | |
| channel | enum | email / whatsapp |
| trigger | enum | before_due / on_due / overdue_7 / overdue_15 / overdue_30 |
| subject | text nullable | email only |
| body_template | text | supports `{{customer_name}}`, `{{invoice_number}}`, etc. |
| whatsapp_template_id | text nullable | approved WhatsApp Business template ID |
| active | boolean | |

### `reminder_schedules`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| organization_id | uuid fk | |
| invoice_id | uuid fk | |
| template_id | uuid fk | |
| scheduled_for | timestamptz | |
| sent_at | timestamptz nullable | |
| delivery_status | enum | pending / sent / delivered / failed / opted_out |
| failure_reason | text nullable | |

### `disputes`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| organization_id | uuid fk | |
| invoice_id | uuid fk | |
| category | enum | quantity_mismatch / quality_issue / rate_difference / duplicate_billing / damaged_goods / short_delivery |
| description | text | |
| assigned_to | uuid fk → users | |
| status | enum | open / under_review / awaiting_customer / resolved / rejected |
| raised_date | date | |
| next_action_date | date nullable | |
| resolution_notes | text nullable | |
| supporting_documents | jsonb | array of file references (see storage note below) |

### `reports` (generated report metadata, optional — reports can also be computed on demand)
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| organization_id | uuid fk | |
| type | enum | ageing / customer_outstanding / overdue / payment_tracking / followup_activity / dispute |
| generated_at | timestamptz | |
| generated_by | uuid fk nullable | null if scheduled |
| file_url | text | link to exported CSV/PDF in storage |

### `audit_logs`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| organization_id | uuid fk | |
| actor_id | uuid fk nullable → users | null for system actions |
| action | text | e.g. "invoice.status_changed" |
| entity_type | text | |
| entity_id | uuid | |
| before | jsonb nullable | |
| after | jsonb nullable | |
| created_at | timestamptz | |

### `subscription_plans`
| Column | Type | Notes |
|---|---|---|
| id | uuid pk | |
| name | text | Starter / Growth / Business |
| monthly_price | numeric(10,2) | |
| active_invoice_limit | int nullable | null = unlimited |
| managed_services_included | boolean | |

### `organization_settings`
| Column | Type | Notes |
|---|---|---|
| organization_id | uuid pk/fk | |
| email_reminders_enabled | boolean | |
| whatsapp_reminders_enabled | boolean | |
| weekly_summary_enabled | boolean | |
| promise_to_pay_alerts_enabled | boolean | |

## Storage

Dispute supporting documents and uploaded invoice files (Excel/CSV) should go into object storage
(e.g. Supabase Storage / S3), with only a reference path stored in Postgres — never store binary
files in the database itself.

## Row-Level Security

Every table above except `subscription_plans` should have an RLS policy of the form:

```sql
create policy "org_isolation" on invoices
  using (organization_id = (select organization_id from users where id = auth.uid()));
```

applied consistently across tables, with separate, more restrictive policies for the
`managed_services` role where applicable.
