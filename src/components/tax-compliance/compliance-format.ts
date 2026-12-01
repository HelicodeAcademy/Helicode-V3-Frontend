import type {
  ComplianceAlertKind,
  ComplianceDocumentType,
  FilingDisplayStatus,
  RegistrationStatus,
  RuleVersionStatus,
} from "@/lib/compliance-service";

export function countryFlag(country: string) {
  const flags: Record<string, string> = {
    Nigeria: "🇳🇬",
    Ghana: "🇬🇭",
    Kenya: "🇰🇪",
    Rwanda: "🇷🇼",
    "Côte d'Ivoire": "🇨🇮",
    Egypt: "🇪🇬",
  };
  return flags[country] ?? "🏳️";
}

export function formatDay(iso?: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function formatDayYear(iso?: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatMonthYear(iso?: string | null) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatMoney(amount: number | null | undefined, currency?: string | null) {
  if (amount == null) return "—";
  const code = currency || "USD";
  const symbols: Record<string, string> = {
    NGN: "₦",
    GHS: "GH₵",
    USD: "$",
    USDC: "$",
  };
  const symbol = symbols[code];
  const formatted = amount.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return symbol ? `${symbol}${formatted}` : `${formatted} ${code}`;
}

export function filingStatusLabel(status: FilingDisplayStatus) {
  if (status === "DUE") return "Due today";
  if (status === "OVERDUE") return "Overdue";
  if (status === "READY") return "Ready";
  if (status === "REMITTED") return "Remitted";
  return "Scheduled";
}

export function filingStatusClass(status: FilingDisplayStatus) {
  if (status === "OVERDUE") return "bg-[#FEF3F2] text-[#B42318]";
  if (status === "DUE") return "bg-[#FFFAEB] text-[#B54708]";
  if (status === "READY" || status === "REMITTED") return "bg-[#ECFDF3] text-[#027A48]";
  return "bg-[#F2F4F7] text-[#344054]";
}

export function versionStatusLabel(status: RuleVersionStatus) {
  if (status === "PENDING_REVIEW") return "Needs review";
  if (status === "SUPERSEDED") return "Superseded";
  if (status === "SCHEDULED") return "Scheduled";
  return "Active";
}

export function versionStatusClass(status: RuleVersionStatus) {
  if (status === "ACTIVE") return "bg-[#ECFDF3] text-[#027A48]";
  if (status === "PENDING_REVIEW") return "bg-[#EFF8FF] text-[#175CD3]";
  if (status === "SCHEDULED") return "bg-[#F2F4F7] text-[#344054]";
  return "bg-[#F2F4F7] text-[#667085]";
}

export function registrationStatusLabel(status: RegistrationStatus) {
  if (status === "VERIFIED") return "Verified";
  if (status === "REGISTERED") return "Registered";
  if (status === "EXPIRES") return "Expires";
  return "Missing";
}

export function registrationStatusClass(status: RegistrationStatus) {
  if (status === "MISSING") return "bg-[#FEF3F2] text-[#B42318]";
  if (status === "EXPIRES") return "bg-[#FFFAEB] text-[#B54708]";
  return "bg-[#ECFDF3] text-[#027A48]";
}

export function documentTypeLabel(type: ComplianceDocumentType) {
  if (type === "RECEIPT") return "Receipt";
  if (type === "RETURN") return "Return";
  if (type === "CERTIFICATE") return "Certificate";
  if (type === "RUN_REPORT") return "Run report";
  return "Rule record";
}

export function alertKindLabel(kind: ComplianceAlertKind) {
  if (kind === "RULE_CHANGE") return "Rule change";
  if (kind === "MISSING_PENSION_ID") return "Missing data";
  if (kind === "FILING_OVERDUE") return "Overdue";
  if (kind === "FILING_DUE") return "Due today";
  if (kind === "TAX_CLEARANCE_EXPIRING") return "Expiring";
  return "Expiring";
}

export function alertKindClass(kind: ComplianceAlertKind) {
  if (kind === "RULE_CHANGE") return "bg-[#EFF8FF] text-[#175CD3]";
  if (kind === "MISSING_PENSION_ID") return "bg-[#FFFAEB] text-[#B54708]";
  if (kind === "FILING_OVERDUE") return "bg-[#FEF3F2] text-[#B42318]";
  if (kind === "FILING_DUE") return "bg-[#FFFAEB] text-[#B54708]";
  return "bg-[#F2F4F7] text-[#344054]";
}

export function alertTitle(alert: {
  kind: ComplianceAlertKind;
  message?: string;
  obligation?: string;
  periodLabel?: string;
  country?: string;
  summary?: string | null;
  version?: string;
  count?: number;
  label?: string;
}) {
  if (alert.message) return alert.message;
  if (alert.kind === "RULE_CHANGE") {
    return alert.summary || `${alert.country ?? "Rule"} version ${alert.version ?? ""}`.trim();
  }
  if (alert.kind === "MISSING_PENSION_ID") {
    return `${alert.count ?? alert.message ?? "People"} missing a Pension ID`;
  }
  if (alert.kind === "FILING_OVERDUE" || alert.kind === "FILING_DUE") {
    return `${alert.obligation ?? "Filing"}${alert.periodLabel ? ` for ${alert.periodLabel}` : ""}`;
  }
  if (alert.kind === "TAX_CLEARANCE_EXPIRING") {
    return "Tax clearance certificate";
  }
  return alert.label || "Registration expiring";
}
