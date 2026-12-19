import type {
  ActivityOutcome,
  ActivityType,
  DealStage,
  DeliverySetup,
  FitFlag,
  InventoryModel,
  NoAnswerFlag,
  OptionKind,
  PhoneStatus,
  RoleType,
  ServiceType,
} from "./types";

export const STAGES: { value: DealStage; label: string; hint: string }[] = [
  { value: "research", label: "Research", hint: "POC not found yet" },
  { value: "to_contact", label: "New", hint: "POC found, not called yet" },
  { value: "dnp", label: "DNP", hint: "Did not pick up" },
  { value: "wrong_number", label: "Wrong number", hint: "" },
  { value: "disconnected", label: "Disconnected", hint: "Switched off / not reachable" },
  { value: "connected", label: "Connected", hint: "Spoken to them" },
  { value: "interested", label: "Interested", hint: "Pitch deck or details sent" },
  { value: "meeting_scheduled", label: "Meeting fixed", hint: "" },
  { value: "won", label: "Closed", hint: "Deal won" },
  { value: "lost", label: "Not interested", hint: "Needs a reason" },
];
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.value, s.label])) as Record<DealStage, string>;
export const CLOSED_STAGES: DealStage[] = ["won", "lost"];
/** Stages set by call results, where unanswered attempts are counted. */
export const TRYING_STAGES: DealStage[] = ["dnp", "wrong_number", "disconnected"];
/** Stages that must always have a next step and a follow-up date. */
export const needsNextStep = (stage: DealStage) => !CLOSED_STAGES.includes(stage);

// Colours follow the team's sheet.
export const STAGE_TONE: Record<DealStage, string> = {
  research: "bg-pink-100 text-pink-800",
  to_contact: "bg-slate-100 text-slate-700",
  dnp: "bg-yellow-100 text-yellow-900",
  wrong_number: "bg-purple-800 text-white",
  disconnected: "bg-gray-300 text-gray-800",
  connected: "bg-orange-100 text-orange-900",
  interested: "bg-green-100 text-green-800",
  meeting_scheduled: "bg-green-800 text-white",
  won: "bg-blue-800 text-white",
  lost: "bg-red-700 text-white",
};

export const OPTION_KINDS: { value: OptionKind; label: string; plural: string }[] = [
  { value: "city", label: "City / HQ", plural: "Cities" },
  { value: "parent_company", label: "Parent company", plural: "Parent companies" },
  { value: "category", label: "Category", plural: "Categories" },
  { value: "lead_source", label: "Lead source", plural: "Lead sources" },
  { value: "lost_reason", label: "Lost reason", plural: "Lost reasons" },
  { value: "segment", label: "Segment", plural: "Segments" },
];

export const INVENTORY_MODELS: { value: InventoryModel; label: string }[] = [
  { value: "stocked", label: "Stocked" },
  { value: "made_to_order", label: "Made to order" },
];
export const DELIVERY_SETUPS: { value: DeliverySetup; label: string }[] = [
  { value: "none", label: "None" },
  { value: "third_party", label: "3PL" },
  { value: "own_quick_delivery", label: "Own same-day / 60-min delivery" },
];
export const FIT_FLAGS: { value: FitFlag; label: string }[] = [
  { value: "good", label: "Good fit" },
  { value: "too_small", label: "Too small" },
  { value: "not_suitable", label: "Not suitable" },
];
export const ROLE_TYPES: { value: RoleType; label: string }[] = [
  { value: "founder", label: "Founder" },
  { value: "ecommerce_head", label: "E-commerce head" },
  { value: "operations", label: "Operations / logistics" },
  { value: "marketing", label: "Marketing" },
  { value: "other", label: "Other" },
];
export const PHONE_STATUSES: { value: PhoneStatus; label: string }[] = [
  { value: "unverified", label: "Not checked" },
  { value: "valid", label: "Valid" },
  { value: "wrong", label: "Wrong number" },
  { value: "incoming_off", label: "Incoming off" },
  { value: "customer_care", label: "Customer care" },
  { value: "left_company", label: "Left the company" },
];
export const SERVICES: { value: ServiceType; label: string }[] = [
  { value: "delivery_60_min", label: "60-minute delivery" },
  { value: "delivery_3_hour", label: "3-hour delivery" },
  { value: "warehousing_only", label: "Warehousing only" },
  { value: "full_fulfilment", label: "Full fulfilment" },
];
export const NO_ANSWER_FLAGS: Record<NoAnswerFlag, string> = {
  needs_new_poc: "Find new POC",
  switch_channel: "Try DM / email",
};
export const ACTIVITY_TYPES: { value: ActivityType; label: string }[] = [
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "instagram_dm", label: "Instagram DM" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "meeting", label: "Meeting" },
  { value: "note", label: "Note" },
];
export const OUTCOMES: { value: ActivityOutcome; label: string; for: ActivityType[] }[] = [
  { value: "connected", label: "Connected", for: ["call", "whatsapp"] },
  { value: "no_answer", label: "No answer", for: ["call"] },
  { value: "busy", label: "Busy", for: ["call"] },
  { value: "switched_off", label: "Switched off / not reachable", for: ["call"] },
  { value: "wrong_number", label: "Wrong number", for: ["call", "whatsapp"] },
  { value: "sent", label: "Sent", for: ["whatsapp", "email", "instagram_dm", "linkedin"] },
  { value: "replied", label: "Replied", for: ["whatsapp", "email", "instagram_dm", "linkedin"] },
  { value: "no_reply", label: "No reply", for: ["whatsapp", "email", "instagram_dm", "linkedin"] },
  { value: "meeting_held", label: "Held", for: ["meeting"] },
  { value: "meeting_no_show", label: "No-show", for: ["meeting"] },
];

export const label = <T extends string>(list: { value: T; label: string }[], v: T | null | undefined) =>
  list.find((x) => x.value === v)?.label ?? "—";

export const formatINR = (n: number | null | undefined) =>
  n == null ? "—" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });

export const formatFollowers = (n: number | null | undefined) => {
  if (n == null) return "—";
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return String(n);
};

export const formatDate = (d: string | null | undefined) =>
  d ? new Date(d.length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const formatDateTime = (d: string) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Today's date in India as YYYY-MM-DD. */
export const todayIST = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
