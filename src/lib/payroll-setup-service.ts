import { get, patch, post } from "./api-client";

export type SetupStepStatus = "DONE" | "CURRENT" | "NOT_STARTED";

export interface SetupProgressStep {
  step: number;
  label: string;
  status: SetupStepStatus;
}

export interface SetupReview {
  excludedFromSalaryTotal: unknown[];
  fundingGap: number;
  note?: string;
  ready: boolean;
  salaryCurrency: string;
  salaryTotal: number;
  walletBalance: number;
  warnings: Array<
    | string
    | {
        kind?: string;
        message?: string;
        teamId?: string;
        amount?: number;
        currency?: string;
      }
  >;
}

export interface SetupSchedule {
  id: string;
  name: string;
  frequency: string;
  startDate?: string | null;
  nextRunAt?: string | null;
  isActive?: boolean;
  setupManaged?: boolean;
  cadence?: string | null;
  complianceCountry?:
    | string
    | { id: string; country: string; legalEntityName?: string | null }
    | null;
  complianceCountryId?: string | null;
  cutoffDay?: number | null;
  processingDay?: number | null;
  paydayDay?: number | null;
  preview?: SchedulePreview | null;
  legalEntityName?: string | null;
  employeeCount?: number | null;
}

export interface SchedulePreview {
  cutoff?: unknown;
  processing?: unknown;
  payday?: unknown;
  fundedBy?: unknown;
  shiftedFrom?: unknown;
  note?: string | null;
  [key: string]: unknown;
}

export interface SetupCountry {
  id: string;
  country: string;
  legalEntityName?: string | null;
  employeeCount?: number;
  missingEntityFields?: Array<{ field: string; label: string }>;
  registrationNumber?: string | null;
  taxIdentificationNumber?: string | null;
  employerPensionCode?: string | null;
  stateTaxId?: string | null;
  socialSecurityEmployerNumber?: string | null;
  businessType?: string | null;
  registeredAddress?: string | null;
  activeVersion?: {
    id: string;
    version: string;
    obligations?: SetupObligation[];
  } | null;
}

export interface SetupObligation {
  id: string;
  name: string;
  paidBy: string;
  authority?: string | null;
  rateLabel: string;
  frequencyLabel: string;
  dueRule: string;
  enabled?: boolean;
  required?: boolean;
  category?: string | null;
}

export interface PayrollSetup {
  activatedAt: string | null;
  activatedBy?: string | null;
  assignment: {
    assigned: number;
    inPayrollCountries: number;
    unassigned: number;
  };
  calculatesAmounts: boolean;
  countries: SetupCountry[];
  progress: {
    completed: number;
    total: number;
    steps: SetupProgressStep[];
  };
  review: SetupReview;
  schedules: SetupSchedule[];
  unconfiguredCountries: Array<{ country: string; employeeCount: number }>;
}

export interface CatalogCountry {
  country: string;
  currencyCode: string;
  currencyName: string;
  status: "SUPPORTED" | "COMING_SOON" | string;
  entityFields: Array<{ field: string; label: string }>;
}

export interface CatalogTemplateItem {
  name: string;
  paidBy: string;
  authority?: string;
  rateLabel: string;
  frequencyLabel: string;
  dueRule: string;
  category?: string;
  required?: boolean;
}

export interface PayrollCatalog {
  calculatesAmounts: boolean;
  countries: CatalogCountry[];
  templates: Array<{
    country: string;
    summary?: string;
    calculatesAmounts: boolean;
    items: CatalogTemplateItem[];
  }>;
}

export interface AssignmentPerson {
  teamId: string;
  membershipId: string;
  name: string;
  role: string;
  country: string;
  legalEntityName: string | null;
  scheduleName: string | null;
  payrollGroupId: string | null;
  setupPayrollGroupId: string | null;
  pensionIdentificationNumber: string | null;
}

export interface PayrollAssignment {
  assigned: number;
  unassigned: number;
  total: number;
  people: AssignmentPerson[];
  schedules: SetupSchedule[];
}

export async function getPayrollSetup() {
  const response = await get<PayrollSetup>("/compliance/setup");
  return response.data;
}

export async function getPayrollCatalog() {
  const response = await get<PayrollCatalog>("/compliance/catalog");
  return response.data;
}

export async function getPayrollAssignment() {
  const response = await get<PayrollAssignment>("/compliance/assignment");
  return response.data;
}

export async function createPayrollCountry(country: string) {
  const response = await post<SetupCountry>("/compliance/countries", { country });
  return response.data;
}

export async function updatePayrollCountry(
  countryId: string,
  body: Record<string, string>,
) {
  const response = await patch<SetupCountry>(
    `/compliance/countries/${countryId}`,
    body,
  );
  return response.data;
}

export async function getPayrollCountryDetail(countryId: string) {
  const response = await get<SetupCountry & { versions?: Array<{ obligations?: SetupObligation[] }> }>(
    `/compliance/countries/${countryId}`,
  );
  return response.data;
}

export async function createPayrollSchedule(body: {
  name: string;
  complianceCountryId: string;
  startDate: string;
  frequency: "WEEKLY" | "MONTHLY";
  cutoffDay: number;
  processingDay: number;
  paydayDay: number;
}) {
  const response = await post<SetupSchedule>("/compliance/schedules", body);
  return response.data;
}

export async function updatePayrollSchedule(
  payrollGroupId: string,
  body: {
    name?: string;
    startDate?: string;
    frequency?: "WEEKLY" | "MONTHLY";
    cutoffDay?: number;
    processingDay?: number;
    paydayDay?: number;
  },
) {
  const response = await patch<SetupSchedule>(
    `/compliance/schedules/${payrollGroupId}`,
    body,
  );
  return response.data;
}

export async function assignPayrollPeople(body: {
  teamIds: string[];
  payrollGroupId: string | null;
}) {
  const response = await post<PayrollAssignment>("/compliance/assignment", body);
  return response.data;
}

export async function applyPayrollTemplate(
  countryId: string,
  body: { version: string; effectiveFrom: string; disabledNames?: string[] },
) {
  const response = await post<unknown>(
    `/compliance/countries/${countryId}/apply-template`,
    body,
  );
  return response.data;
}

export async function updatePayrollObligation(
  obligationId: string,
  enabled: boolean,
) {
  const response = await patch<SetupObligation>(
    `/compliance/obligations/${obligationId}`,
    { enabled },
  );
  return response.data;
}

export async function activatePayrollSetup() {
  const response = await post<PayrollSetup>("/compliance/setup/activate", {});
  return response.data;
}
