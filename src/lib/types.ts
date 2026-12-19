// Row shapes for the tables in supabase/migrations. Kept by hand; regenerate with
// `supabase gen types typescript` once a project is linked if this grows.

export type TeamRole = "admin" | "rep";
export type OptionKind = "city" | "parent_company" | "category" | "lead_source" | "lost_reason" | "segment";
export type DealStage =
  | "research"
  | "to_contact"
  | "attempting"
  | "connected"
  | "interested"
  | "meeting_scheduled"
  | "meeting_done"
  | "contract_sent"
  | "won"
  | "lost"
  | "nurture"
  | "not_suitable"
  | "not_interested";
export type InventoryModel = "stocked" | "made_to_order";
export type DeliverySetup = "none" | "third_party" | "own_quick_delivery";
export type FitFlag = "good" | "too_small" | "not_suitable";
export type RoleType = "founder" | "ecommerce_head" | "operations" | "marketing" | "other";
export type PhoneStatus = "unverified" | "valid" | "wrong" | "incoming_off" | "customer_care" | "left_company";
export type ServiceType = "delivery_60_min" | "delivery_3_hour" | "warehousing_only" | "full_fulfilment";
export type NoAnswerFlag = "needs_new_poc" | "switch_channel";
export type ActivityType = "call" | "whatsapp" | "email" | "instagram_dm" | "linkedin" | "meeting" | "note";
export type ActivityOutcome =
  | "connected"
  | "no_answer"
  | "busy"
  | "switched_off"
  | "wrong_number"
  | "sent"
  | "replied"
  | "no_reply"
  | "meeting_held"
  | "meeting_no_show";

export interface TeamMember {
  id: string;
  email: string;
  full_name: string;
  role: TeamRole;
  active: boolean;
  user_id: string | null;
}

export interface Option {
  id: string;
  kind: OptionKind;
  label: string;
  code: string | null;
  sort_order: number;
  active: boolean;
}

export interface Company {
  id: string;
  name: string;
  website: string | null;
  website_domain: string | null;
  instagram_handle: string | null;
  follower_count: number | null;
  followers_updated_at: string | null;
  parent_company_id: string | null;
  city_id: string | null;
  category_id: string | null;
  segment_id: string | null;
  lead_source_id: string | null;
  inventory_model: InventoryModel | null;
  delivery_setup: DeliverySetup | null;
  fit_flag: FitFlag | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContactPhone {
  id: string;
  contact_id: string;
  phone_e164: string;
  status: PhoneStatus;
  is_primary: boolean;
}

export interface Contact {
  id: string;
  company_id: string;
  full_name: string;
  designation: string | null;
  role_type: RoleType | null;
  email: string | null;
  has_whatsapp: boolean | null;
  left_company: boolean;
  lead_source_id: string | null;
  notes: string | null;
  contact_phones?: ContactPhone[];
}

export interface Deal {
  id: string;
  company_id: string;
  owner_id: string;
  primary_contact_id: string | null;
  stage: DealStage;
  next_step: string | null;
  next_follow_up: string | null;
  service_interest: ServiceType[];
  quoted_price_per_order: number | null;
  expected_monthly_orders: number | null;
  deal_value: number | null;
  lost_reason_id: string | null;
  lost_note: string | null;
  revisit_date: string | null;
  attempt_count: number;
  no_answer_flag: NoAnswerFlag | null;
  stage_changed_at: string;
  closed_at: string | null;
  created_at: string;
}

export interface Activity {
  id: string;
  company_id: string;
  deal_id: string | null;
  contact_id: string | null;
  type: ActivityType;
  outcome: ActivityOutcome | null;
  notes: string | null;
  occurred_at: string;
  rep_id: string | null;
  rep_name: string | null;
  source: string;
}

export type BrandSpecStatus = "draft" | "sales_ready" | "tech_active" | "live";

export interface BrandSpec {
  id: string;
  company_id: string;
  deal_id: string | null;
  sales_owner_id: string | null;
  agreed_date: string | null;
  myshopify_domain: string | null;
  regions: string | null;
  brand_approval_contact: string | null;
  vertical_60min: boolean;
  vertical_60min_tech: string | null;
  vertical_3hour: boolean;
  vertical_3hour_tech: string | null;
  vertical_sameday: boolean;
  vertical_sameday_tech: string | null;
  charges_notes: string | null;
  d1_creator: string | null;
  d2_manages_checkout: boolean | null;
  d3_values_by: string | null;
  d4_theme_changes: boolean | null;
  d5_approval: string | null;
  warehouse_names: string | null;
  brand_pickup_address: string | null;
  cod_60min: boolean | null;
  cod_3hour: boolean | null;
  cod_sameday: boolean | null;
  sales_checklist_done: string[];
  tech_checklist_done: string[];
  jira_ticket: string | null;
  status: BrandSpecStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface BrandSpecChangelog {
  id: string;
  spec_id: string;
  changed_by: string | null;
  changed_at: string;
  field_label: string;
  old_value: string | null;
  new_value: string | null;
}

export interface JiraLink {
  id: string;
  company_id: string;
  jira_key: string;
  jira_summary: string | null;
  jira_status: string | null;
  jira_assignee: string | null;
  jira_priority: string | null;
  jira_type: string | null;
  jira_sprint: string | null;
  jira_sprint_state: string | null;
  jira_sprint_end: string | null;
  jira_story_points: number | null;
  jira_epic_key: string | null;
  jira_epic_name: string | null;
  jira_due_date: string | null;
  jira_labels: string[] | null;
  added_by: string | null;
  added_at: string;
  synced_at: string | null;
}

export interface DuplicateMatch {
  match_field: "name" | "website" | "instagram" | "phone";
  match_type: "exact" | "similar";
  company_id: string;
  company_name: string;
  owner_name: string | null;
  detail: string | null;
}
