"use client";

import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { X, Copy, Check, Landmark } from "lucide-react";
import { getOfframpProfile } from "@/lib/team/team-auth-service";
import type { OfframpBank, OfframpProfile } from "@/lib/team/team-auth-service";
import type { SavedBankPayout } from "@/lib/bank-payouts";

interface BankDetailsModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account?: SavedBankPayout | OfframpBank | null;
}

function CopyField({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement("textarea");
      el.value = value;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="rounded-lg bg-[#F9FAFB] border border-[#F2F2F2] px-4 py-3">
      <p className="text-xs text-[#667085] mb-1">{label}</p>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-[#101928] break-all">{value}</p>
        <button
          onClick={handleCopy}
          className="shrink-0 text-[#667085] hover:text-[#101928] transition-colors"
          aria-label={`Copy ${label}`}
        >
          {copied ? (
            <Check className="h-4 w-4 text-green-500" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
        </button>
      </div>
    </div>
  );
}

function SkeletonField() {
  return (
    <div className="rounded-lg bg-[#F9FAFB] border border-[#F2F2F2] px-4 py-3">
      <div className="h-3 w-20 bg-[#e9eaec] rounded animate-pulse mb-2" />
      <div className="h-4 w-40 bg-[#e9eaec] rounded animate-pulse" />
    </div>
  );
}

export function BankDetailsModal({
  open,
  onOpenChange,
  account = null,
}: BankDetailsModalProps) {
  const [profile, setProfile] = useState<OfframpProfile | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (account) {
      setProfile(null);
      setError(null);
      setIsLoading(false);
      return;
    }

    let cancelled = false;

    const fetchProfile = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const data = await getOfframpProfile();
        if (!cancelled) setProfile(data);
      } catch (err) {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "Failed to load bank details.",
          );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchProfile();
    return () => {
      cancelled = true;
    };
  }, [open, account]);

  const bank = account ?? profile?.bank;
  const hasBankAccount = Boolean(
    bank?.bankName?.trim() ||
      bank?.accountNumber?.trim() ||
      bank?.accountName?.trim(),
  );
  const countryName = bank?.country
    ? (new Intl.DisplayNames(["en"], { type: "region" }).of(bank.country) ??
      bank.country)
    : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md gap-0 p-0 overflow-hidden"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">Bank Payout Details</DialogTitle>

        {/* Header */}
        <div className="flex items-start justify-between px-6 pt-6 pb-4 border-b border-[#F2F2F2]">
          <div>
            <h2 className="text-lg font-semibold text-[#101928]">
              Bank payout details
            </h2>
            <p className="text-sm text-[#667085] mt-0.5">
              Your linked bank account for payouts
            </p>
          </div>
          <button
            onClick={() => onOpenChange(false)}
            className="h-7 w-7 flex items-center justify-center rounded-full hover:bg-[#f2f2f2] transition-colors mt-0.5"
          >
            <X className="h-4 w-4 text-[#667085]" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-3">
          {error ? (
            <div className="rounded-lg bg-red-50 border border-red-100 px-4 py-3">
              <p className="text-sm text-red-600">{error}</p>
            </div>
          ) : isLoading ? (
            Array.from({ length: 5 }).map((_, i) => <SkeletonField key={i} />)
          ) : !hasBankAccount || !bank ? (
            <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#F2F4F7]">
                <Landmark className="h-5 w-5 text-[#667085]" aria-hidden />
              </div>
              <p className="text-sm font-medium text-[#101928]">
                No bank account added
              </p>
              <p className="mt-1 max-w-xs text-sm text-[#667085]">
                You haven&apos;t linked a bank account for payouts yet. Add your
                bank details to receive local currency payouts.
              </p>
            </div>
          ) : (
            <>
              <CopyField label="Bank name" value={bank.bankName} />
              <CopyField label="Account name" value={bank.accountName} />
              <CopyField label="Account number" value={bank.accountNumber} />
              <CopyField label="Currency" value={bank.currencyCode} />
              {bank.bankBranch ? (
                <CopyField label="Bank branch" value={bank.bankBranch} />
              ) : null}
              <CopyField label="Country" value={countryName} />
              {"isDefault" in bank && bank.isDefault ? (
                <CopyField label="Default account" value="Yes" />
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
