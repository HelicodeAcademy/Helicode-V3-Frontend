"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  MAX_BANK_PAYOUT_ACCOUNTS,
  type SavedBankPayout,
} from "@/lib/bank-payouts";
import {
  deleteCompanyBankPayout,
  setDefaultCompanyBankPayout,
} from "@/lib/company-offramp-service";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";

interface CompanyBankPayoutsListProps {
  accounts: SavedBankPayout[];
  canWrite: boolean;
  loading?: boolean;
  onAdd: () => void;
  onEdit: (account: SavedBankPayout) => void;
  onView: (account: SavedBankPayout) => void;
  onChanged: () => void;
}

export function CompanyBankPayoutsList({
  accounts,
  canWrite,
  loading = false,
  onAdd,
  onEdit,
  onView,
  onChanged,
}: CompanyBankPayoutsListProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const atLimit = accounts.length >= MAX_BANK_PAYOUT_ACCOUNTS;

  const handleSetDefault = async (account: SavedBankPayout) => {
    try {
      setBusyId(account.id);
      await setDefaultCompanyBankPayout(account.id);
      toast.success("Default payout account updated");
      onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Failed to set the default account",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (account: SavedBankPayout) => {
    try {
      setBusyId(account.id);
      await deleteCompanyBankPayout(account.id);
      toast.success("Payout account deleted");
      setConfirmDeleteId(null);
      onChanged();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to delete the account",
      );
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin text-[#667085]" />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {accounts.map((account) => {
        const isBusy = busyId === account.id;
        return (
          <div
            key={account.id}
            className="rounded-xl border border-[#EAEAEA] bg-[#F9FAFB] px-4 py-3"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-[#101828]">
                    {account.bankName}
                  </p>
                  {account.isDefault && (
                    <span className="rounded-md bg-[#E4F4EC] px-2 py-0.5 text-xs font-medium text-[#0B7A55]">
                      Default
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-[#667085]">
                  {account.accountName} · {account.accountNumber}
                </p>
                <p className="text-xs text-[#98A2B3]">
                  {account.currencyCode}
                  {account.country ? ` · ${account.country}` : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-8 rounded-full px-3 text-xs"
                  onClick={() => onView(account)}
                >
                  View
                </Button>
                {canWrite && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 rounded-full px-3 text-xs"
                      onClick={() => onEdit(account)}
                      disabled={isBusy}
                    >
                      Edit
                    </Button>
                    {!account.isDefault && (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-8 rounded-full px-3 text-xs"
                        onClick={() => void handleSetDefault(account)}
                        disabled={isBusy}
                      >
                        Set default
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      className="h-8 rounded-full px-3 text-xs text-[#B42318]"
                      onClick={() => setConfirmDeleteId(account.id)}
                      disabled={isBusy}
                    >
                      Delete
                    </Button>
                  </>
                )}
              </div>
            </div>

            {confirmDeleteId === account.id && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2">
                <p className="text-xs text-[#667085]">
                  Delete this payout account?
                  {account.isDefault
                    ? " The oldest remaining account will become the default."
                    : ""}
                </p>
                <Button
                  type="button"
                  className="h-8 rounded-full px-3 text-xs"
                  onClick={() => void handleDelete(account)}
                  disabled={isBusy}
                >
                  {isBusy ? "Deleting..." : "Confirm delete"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-8 rounded-full px-3 text-xs"
                  onClick={() => setConfirmDeleteId(null)}
                  disabled={isBusy}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        );
      })}

      {canWrite && (
        <Button
          type="button"
          onClick={onAdd}
          disabled={atLimit}
          className="h-9 rounded-full bg-[#0052FF] px-4 text-sm font-medium text-white hover:bg-[#0041CC]"
        >
          {atLimit ? "10 account limit reached" : "Add another account"}
        </Button>
      )}
    </div>
  );
}
