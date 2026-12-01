import { get, patch, post } from "./api-client";

export type ComplianceStatusLabel = "ON_TRACK" | "NEEDS_ATTENTION";
export type FilingDisplayStatus =
  | "SCHEDULED"
  | "READY"
  | "DUE"
  | "OVERDUE"
  | "REMITTED";
export type RegistrationStatus =
  | "VERIFIED"
  | "REGISTERED"
  | "EXPIRES"
  | "MISSING";
export type RuleVersionStatus =
  | "PENDING_REVIEW"
  | "SCHEDULED"
  | "ACTIVE"
  | "SUPERSEDED";
export type ComplianceDocumentType =
  | "RECEIPT"
  | "RETURN"
  | "CERTIFICATE"
  | "RUN_REPORT"
  | "RULE_RECORD";
export type ComplianceAlertKind =
  | "MISSING_PENSION_ID"
  | "FILING_OVERDUE"
  | "FILING_DUE"
  | "TAX_CLEARANCE_EXPIRING"
  | "REGISTRATION_EXPIRING"
  | "RULE_CHANGE";

export interface ComplianceObligation {
  id: string;
  name: string;
  paidBy: string;
  authority?: string | null;
  rateLabel: string;
  frequencyLabel: string;
  dueRule: string;
  sortOrder?: number;
  enabled?: boolean;
}

export interface ComplianceVersion {
  id: string;
  version: string;
  status: RuleVersionStatus;
  effectiveFrom: string;
  summary?: string | null;
  obligations?: ComplianceObligation[];
}

export interface ComplianceFiling {
  id: string;
  countryId: string;
  country: string;
  obligationId: string;
  obligation: string;
  authority?: string | null;
  periodLabel: string;
  amount: number | null;
  currency: string;
  dueOn: string;
  status: FilingDisplayStatus;
  storedStatus?: "SCHEDULED" | "REMITTED";
  remittedAt?: string | null;
  note?: string | null;
  payrollGroup?: { id: string; name: string } | null;
  payrollRun?: { id: string; scheduledFor: string } | null;
  ruleVersionId?: string | null;
}

export interface ComplianceRegistration {
  label: string;
  reference: string | null;
  status: RegistrationStatus;
  expiresAt: string | null;
}

export interface ComplianceCountry {
  id: string;
  country: string;
  legalEntityName?: string | null;
  registrationNumber?: string | null;
  taxClearanceExpiresAt?: string | null;
  employeeCount: number;
  activeVersion: {
    id: string;
    version: string;
    effectiveFrom: string;
    status?: RuleVersionStatus;
    summary?: string | null;
    obligations?: ComplianceObligation[];
  } | null;
  nextDeadline: {
    filingId: string;
    obligation: string;
    dueOn: string;
    status: FilingDisplayStatus;
  } | null;
  openAlertCount: number;
  payrollGroups: { id: string; name: string }[];
}

export interface ComplianceCountryDetail extends ComplianceCountry {
  registrations: ComplianceRegistration[];
  versions: ComplianceVersion[];
  filings: ComplianceFiling[];
}

export interface UnconfiguredCountry {
  country: string;
  employeeCount: number;
}

export interface ComplianceRuleUpdate {
  id: string;
  countryId: string;
  version: string;
  status: RuleVersionStatus;
  effectiveFrom: string;
  summary?: string | null;
}

export interface ComplianceAlert {
  kind: ComplianceAlertKind;
  severity?: string;
  message?: string;
  country?: string;
  countryId?: string;
  count?: number;
  members?: {
    membershipId?: string;
    teamId?: string;
    name: string;
    country?: string;
  }[];
  filingId?: string;
  obligation?: string;
  periodLabel?: string;
  dueOn?: string;
  amount?: number | null;
  currency?: string;
  status?: string;
  versionId?: string;
  version?: string;
  effectiveFrom?: string;
  summary?: string | null;
  label?: string;
  expiresAt?: string;
}

export interface ComplianceOverview {
  complianceStatus: {
    label: ComplianceStatusLabel;
    overdue: number;
    dueToday: number;
  };
  dueInNext7Days: { count: number; countries: string[] };
  onTimeThisYear: { percent: number | null; onTime: number; total: number };
  ruleUpdates: { count: number; items: ComplianceRuleUpdate[] };
  countries: ComplianceCountry[];
  unconfiguredCountries: UnconfiguredCountry[];
  upcomingFilings: ComplianceFiling[];
  alerts: ComplianceAlert[];
}

export interface ComplianceObligationGroup {
  id?: string;
  country: string;
  countryId?: string;
  legalEntityName?: string | null;
  employeeCount?: number;
  activeVersion: ComplianceVersion | null;
  obligations?: ComplianceObligation[];
}

export interface ComplianceDocument {
  id: string;
  name: string;
  type: ComplianceDocumentType;
  url?: string | null;
  periodLabel?: string | null;
  countryId?: string | null;
  country?: string | null;
  filingId?: string | null;
  filing?: { id: string; obligation?: string; periodLabel?: string } | null;
  versionId?: string | null;
  addedBy?: string | null;
  createdAt?: string;
  sizeLabel?: string | null;
  sizeBytes?: number | null;
  expiresAt?: string | null;
  linkedLabel?: string | null;
}

function listFrom<T>(data: T[] | { items?: T[]; countries?: T[]; documents?: T[]; filings?: T[] } | null | undefined): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return data.items ?? data.countries ?? data.documents ?? data.filings ?? [];
}

export async function getComplianceOverview() {
  const response = await get<ComplianceOverview>("/compliance");
  return response.data;
}

export async function getComplianceCountries() {
  const response = await get<
    | ComplianceCountry[]
    | { countries: ComplianceCountry[]; unconfiguredCountries?: UnconfiguredCountry[] }
  >("/compliance/countries");
  const data = response.data;
  if (Array.isArray(data)) {
    return { countries: data, unconfiguredCountries: [] as UnconfiguredCountry[] };
  }
  return {
    countries: data.countries ?? [],
    unconfiguredCountries: data.unconfiguredCountries ?? [],
  };
}

export async function getComplianceCountry(countryId: string) {
  const response = await get<ComplianceCountryDetail>(
    `/compliance/countries/${countryId}`,
  );
  return response.data;
}

export async function getComplianceObligations(countryId?: string) {
  const query = countryId ? `?countryId=${encodeURIComponent(countryId)}` : "";
  const response = await get<ComplianceObligationGroup[] | { items: ComplianceObligationGroup[] }>(
    `/compliance/obligations${query}`,
  );
  return listFrom(response.data);
}

export async function getComplianceFilings(params?: {
  countryId?: string;
  status?: FilingDisplayStatus;
}) {
  const search = new URLSearchParams();
  if (params?.countryId) search.set("countryId", params.countryId);
  if (params?.status) search.set("status", params.status);
  const query = search.toString();
  const response = await get<ComplianceFiling[] | { filings: ComplianceFiling[] }>(
    `/compliance/filings${query ? `?${query}` : ""}`,
  );
  return listFrom(response.data);
}

export async function updateComplianceFiling(
  filingId: string,
  body: { status: "REMITTED" | "SCHEDULED"; amount?: number; currency?: string },
) {
  const response = await patch<ComplianceFiling>(
    `/compliance/filings/${filingId}`,
    body,
  );
  return response.data;
}

export async function getComplianceDocuments(params?: {
  countryId?: string;
  type?: ComplianceDocumentType;
}) {
  const search = new URLSearchParams();
  if (params?.countryId) search.set("countryId", params.countryId);
  if (params?.type) search.set("type", params.type);
  const query = search.toString();
  const response = await get<ComplianceDocument[] | { documents: ComplianceDocument[] }>(
    `/compliance/documents${query ? `?${query}` : ""}`,
  );
  return listFrom(response.data);
}

export async function createComplianceDocument(body: {
  name: string;
  type: ComplianceDocumentType;
  url?: string;
  periodLabel?: string;
  countryId?: string;
  filingId?: string;
}) {
  const response = await post<ComplianceDocument>("/compliance/documents", body);
  return response.data;
}

export async function getComplianceAlerts() {
  const response = await get<ComplianceAlert[]>("/compliance/alerts");
  return Array.isArray(response.data) ? response.data : [];
}

export async function approveComplianceVersion(versionId: string) {
  const response = await post<ComplianceVersion>(
    `/compliance/versions/${versionId}/approve`,
    {},
  );
  return response.data;
}
