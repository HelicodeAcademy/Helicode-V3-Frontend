import type { BankDetailsSubmissionData } from "@/lib/team/team-kyc-service";
import type { CompanyDetailsResponse } from "@/lib/company-details";
import type { TeamMeResponse } from "@/store/team/team-auth-store";

export const MAX_BANK_PAYOUT_ACCOUNTS = 10;

export interface SavedBankPayout {
  id: string;
  companyId?: string;
  membershipId?: string;
  accountType?: "bank" | "momo";
  country: string;
  currencyCode: string;
  bankName: string;
  bankBranch?: string;
  bankCode?: string;
  accountName: string;
  accountNumber: string;
  isDefault: boolean;
  updatedAt?: string;
}

export interface BankPayoutVerifyResult {
  verified: boolean;
  accountType?: "bank" | "momo";
  country: string;
  currencyCode: string;
  bankName: string;
  bankCode?: string;
  accountNumber: string;
  enteredAccountName: string;
  accountName: string;
  nameMatches: boolean;
}

export interface BankPayoutDeleteResult {
  id: string;
  deleted: boolean;
}

export type BankPayoutFormMode = "default" | "add" | "edit";

export function isCompanyMultipleBankPayoutsEnabled(
  company:
    | Pick<CompanyDetailsResponse, "multipleBankPayoutsEnabled" | "kyc">
    | null
    | undefined,
): boolean {
  return Boolean(
    company?.multipleBankPayoutsEnabled ??
      company?.kyc?.multipleBankPayoutsEnabled,
  );
}

export function isTeamMultipleBankPayoutsEnabled(
  teamMember: Pick<TeamMeResponse, "multipleBankPayoutsEnabled"> | null | undefined,
): boolean {
  return Boolean(teamMember?.multipleBankPayoutsEnabled);
}

export function bankPayoutIdForRequest(
  account: SavedBankPayout | null | undefined,
): string | undefined {
  if (!account || account.isDefault) return undefined;
  return account.id;
}

export function isMaskedPayoutValue(value: string | undefined): boolean {
  if (!value) return false;
  return value.includes("*");
}

export function formatBankPayoutLabel(account: SavedBankPayout): string {
  const bank = account.bankName || "Bank account";
  const number = account.accountNumber || "";
  return number ? `${bank} · ${number}` : bank;
}

export function sortBankPayouts(accounts: SavedBankPayout[]): SavedBankPayout[] {
  return [...accounts].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

export function defaultBankPayout(
  accounts: SavedBankPayout[],
): SavedBankPayout | undefined {
  return accounts.find((account) => account.isDefault) ?? accounts[0];
}

export function buildBankPayoutSubmitData(
  data: BankDetailsSubmissionData,
  bankCode?: string,
): BankDetailsSubmissionData {
  return {
    ...data,
    ...(bankCode ? { bankCode } : {}),
  };
}
