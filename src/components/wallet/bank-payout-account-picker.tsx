"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  formatBankPayoutLabel,
  type SavedBankPayout,
} from "@/lib/bank-payouts";

interface BankPayoutAccountPickerProps {
  accounts: SavedBankPayout[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}

export function BankPayoutAccountPicker({
  accounts,
  value,
  onChange,
  disabled = false,
}: BankPayoutAccountPickerProps) {
  if (accounts.length === 0) return null;

  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-[#101828]">
        Payout account
      </label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger className="w-full border-[#D0D5DD] focus:border-[#0084FD]">
          <SelectValue placeholder="Select a payout account" />
        </SelectTrigger>
        <SelectContent>
          {accounts.map((account) => (
            <SelectItem key={account.id} value={account.id}>
              {formatBankPayoutLabel(account)}
              {account.isDefault ? " (Default)" : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
