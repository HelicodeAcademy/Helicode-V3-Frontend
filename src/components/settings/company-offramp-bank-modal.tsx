"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CompanyOfframpBankForm } from "./company-offramp-bank-form";
import type { BankPayoutFormMode, SavedBankPayout } from "@/lib/bank-payouts";

interface CompanyOfframpBankModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  mode?: "add" | "update";
  formMode?: BankPayoutFormMode;
  payoutId?: string;
  initialAccount?: SavedBankPayout | null;
}

export function CompanyOfframpBankModal({
  open,
  onOpenChange,
  onSuccess,
  mode = "add",
  formMode,
  payoutId,
  initialAccount = null,
}: CompanyOfframpBankModalProps) {
  const resolvedFormMode = formMode ?? "default";
  const isUpdate = mode === "update" || resolvedFormMode === "edit";
  const isExtraAdd = resolvedFormMode === "add";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl text-[#101828]">
            {isUpdate
              ? "Update bank details"
              : isExtraAdd
                ? "Add another payout account"
                : "Add bank details"}
          </DialogTitle>
          <DialogDescription className="text-[#667085] mt-2">
            {isUpdate
              ? "Update your bank account details for local payout processing."
              : "Add your bank account details for local payout processing."}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4">
          <CompanyOfframpBankForm
            mode={resolvedFormMode}
            payoutId={payoutId}
            initialAccount={initialAccount}
            onSuccess={() => {
              onSuccess?.();
              onOpenChange(false);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
