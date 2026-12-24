"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getTeamTransactions,
  initiateWalletWithdrawal,
} from "@/lib/team/team-transaction-service";
import { useTeamKYCStore } from "@/store/team/team-kyc-store";
import { Loader2 } from "lucide-react";
import { EmailVerificationCodeStep } from "@/components/ui/email-verification-code-step";
import { requestTeamTransactionVerificationCode } from "@/lib/team/transaction-verification-service";
import { getOffRampQuote, type OffRampQuoteResponse } from "@/lib/kyc-service";
import { useDebounce } from "@/hooks/use-debounce";
import { OfframpFiatQuoteSummary } from "@/components/wallet/offramp-quote-summary";
import { getOfframpProfile } from "@/lib/team/team-auth-service";
import { listTeamBankPayouts } from "@/lib/team/team-kyc-service";
import {
  bankPayoutIdForRequest,
  defaultBankPayout,
  isTeamMultipleBankPayoutsEnabled,
  sortBankPayouts,
  type SavedBankPayout,
} from "@/lib/bank-payouts";
import { BankPayoutAccountPicker } from "@/components/wallet/bank-payout-account-picker";
import {
  currencySymbol,
  formatPayrollMoney,
  isDollarCurrency,
  isLocalPayrollCurrency,
} from "@/lib/local-currency-payroll";
import { useMoneyTwoFa } from "@/hooks/use-money-two-fa";

interface TeamWithdrawalFormProps {
  onSuccess?: () => void;
}

type WithdrawalStep = "form" | "verification";

interface WithdrawalFormData {
  amount: number;
  reason: string;
}

export function TeamWithdrawalForm({ onSuccess }: TeamWithdrawalFormProps) {
  const [step, setStep] = useState<WithdrawalStep>("form");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  const [withdrawalData, setWithdrawalData] =
    useState<WithdrawalFormData | null>(null);
  const [quote, setQuote] = useState<OffRampQuoteResponse | null>(null);
  const [isQuoteLoading, setIsQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [inputCurrency, setInputCurrency] = useState("USD");
  const [bankCurrency, setBankCurrency] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<SavedBankPayout[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const { teamMember } = useTeamKYCStore();
  const multipleBankPayoutsEnabled =
    isTeamMultipleBankPayoutsEnabled(teamMember);
  const { requireAuthenticator, handleSubmitError } = useMoneyTwoFa(true);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
    reset,
  } = useForm<WithdrawalFormData>({
    defaultValues: {
      reason: "",
      amount: undefined,
    },
  });

  const walletBalance = teamMember?.wallet?.balance || 0;
  const requestedAmount = watch("amount");
  const debouncedAmount = useDebounce(requestedAmount, 500);
  const prefix = currencySymbol(inputCurrency);
  const currencyOptions = [
    { value: "USD", label: "USD" },
    ...(bankCurrency && isLocalPayrollCurrency(bankCurrency)
      ? [{ value: bankCurrency, label: bankCurrency }]
      : []),
  ];
  const selectedAccount =
    accounts.find((account) => account.id === selectedAccountId) ?? null;
  const selectedBankPayoutId = multipleBankPayoutsEnabled
    ? bankPayoutIdForRequest(selectedAccount)
    : undefined;

  useEffect(() => {
    const loadBank = async () => {
      try {
        if (multipleBankPayoutsEnabled) {
          const data = sortBankPayouts(await listTeamBankPayouts());
          setAccounts(data);
          const selected = defaultBankPayout(data);
          setSelectedAccountId(selected?.id ?? "");
          setBankCurrency(selected?.currencyCode?.toUpperCase() || null);
          return;
        }

        const profile = await getOfframpProfile();
        const code = profile.bank?.currencyCode?.toUpperCase() || null;
        setBankCurrency(code);
        setAccounts([]);
        setSelectedAccountId("");
      } catch {
        setBankCurrency(null);
        setAccounts([]);
        setSelectedAccountId("");
      }
    };
    void loadBank();
  }, [multipleBankPayoutsEnabled]);

  useEffect(() => {
    if (!multipleBankPayoutsEnabled || !selectedAccount) return;
    setBankCurrency(selectedAccount.currencyCode?.toUpperCase() || null);
    setInputCurrency("USD");
  }, [multipleBankPayoutsEnabled, selectedAccount]);

  useEffect(() => {
    const amount = Number(debouncedAmount);

    if (!debouncedAmount || Number.isNaN(amount) || amount <= 0) {
      setQuote(null);
      setQuoteError("");
      return;
    }

    const fetchQuote = async () => {
      setIsQuoteLoading(true);
      setQuoteError("");

      try {
        const quoteResponse = await getOffRampQuote(
          amount,
          isLocalPayrollCurrency(inputCurrency) ? inputCurrency : undefined,
          selectedBankPayoutId,
        );
        setQuote(quoteResponse);

        const debitUsdc = quoteResponse.amountUsdc ?? amount;
        if (isDollarCurrency(inputCurrency) && amount > walletBalance) {
          setQuoteError("Insufficient balance");
          setQuote(null);
        } else if (
          isLocalPayrollCurrency(inputCurrency) &&
          debitUsdc > walletBalance
        ) {
          setQuoteError("Insufficient balance");
          setQuote(null);
        }
      } catch (error) {
        setQuote(null);
        const errorMessage =
          error instanceof Error ? error.message : "Unable to load quote";
        setQuoteError(errorMessage);
      } finally {
        setIsQuoteLoading(false);
      }
    };

    void fetchQuote();
  }, [debouncedAmount, walletBalance, inputCurrency, selectedBankPayoutId]);

  const handleRequestCode = async () => {
    try {
      await requestTeamTransactionVerificationCode("TEAM_WITHDRAWAL_FIAT");
      toast.success("Verification code sent to your email!");
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Failed to send verification code";
      toast.error(errorMessage);
      throw error;
    }
  };

  const onSubmit = async (data: WithdrawalFormData) => {
    try {
      if (!data.amount || data.amount <= 0) {
        toast.error("Please enter a valid amount");
        return;
      }

      if (!quote || quoteError) {
        toast.error(quoteError || "Please wait for a valid quote");
        return;
      }

      if (isDollarCurrency(inputCurrency) && data.amount > walletBalance) {
        toast.error("Insufficient balance");
        return;
      }

      setWithdrawalData(data);

      setIsSubmitting(true);
      try {
        await requestTeamTransactionVerificationCode("TEAM_WITHDRAWAL_FIAT");
        toast.success("Verification code sent to your email!");
        setStep("verification");
      } catch (error) {
        const errorMessage =
          error instanceof Error
            ? error.message
            : "Failed to send verification code";
        toast.error(errorMessage);
        setWithdrawalData(null);
      } finally {
        setIsSubmitting(false);
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to prepare withdrawal";
      toast.error(errorMessage);
      console.error("Withdrawal error:", error);
    }
  };

  const handleConfirmCode = async (code: string, code2fa?: string) => {
    if (!withdrawalData) return;
    setIsSubmitting(true);
    setVerificationError("");

    try {
      await initiateWalletWithdrawal({
        amount: withdrawalData.amount,
        verificationCode: code,
        reason: withdrawalData.reason,
        ...(isLocalPayrollCurrency(inputCurrency)
          ? { currency: inputCurrency }
          : {}),
        ...(code2fa ? { code2fa } : {}),
        ...(selectedBankPayoutId ? { bankPayoutId: selectedBankPayoutId } : {}),
      });

      toast.success("Withdrawal initiated successfully!");
      getTeamTransactions();
      reset();
      setStep("form");
      setWithdrawalData(null);
      onSuccess?.();
    } catch (error) {
      const errorMessage = await handleSubmitError(error, handleRequestCode);
      setVerificationError(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (step === "verification") {
    return (
      <div className="space-y-4">
        <div className="mb-6">
          <h3 className="text-lg font-semibold text-[#101828] mb-2">
            Verify Withdrawal
          </h3>
          <p className="text-sm text-[#667085]">
            Amount:{" "}
            {formatPayrollMoney(withdrawalData?.amount ?? 0, inputCurrency)}
          </p>
        </div>

        <EmailVerificationCodeStep
          onBack={() => {
            setStep("form");
            setWithdrawalData(null);
            setVerificationError("");
          }}
          onConfirm={handleConfirmCode}
          isSubmitting={isSubmitting}
          error={verificationError}
          onResendCode={handleRequestCode}
          isResending={isResending}
          requireAuthenticator={requireAuthenticator}
        />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      {multipleBankPayoutsEnabled && (
        <BankPayoutAccountPicker
          accounts={accounts}
          value={selectedAccountId}
          onChange={setSelectedAccountId}
        />
      )}

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <label className="block text-sm font-medium text-[#101828]">
            Amount to Withdraw
          </label>
          {currencyOptions.length > 1 && (
            <Select value={inputCurrency} onValueChange={setInputCurrency}>
              <SelectTrigger className="h-8 w-28 border-[#E4E7EC] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {currencyOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <div className="relative">
          <Input
            type="number"
            placeholder="0.00"
            step="0.01"
            min="0"
            {...register("amount", {
              required: "Amount is required",
              valueAsNumber: true,
              validate: (value) => {
                if (!value || value <= 0)
                  return "Amount must be greater than 0";
                return true;
              },
            })}
            className={prefix ? "pl-8" : ""}
          />
          {prefix && (
            <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-[#667085]">
              {prefix}
            </span>
          )}
        </div>
        <p className="text-xs text-[#667085] mt-2">
          Available balance: ${walletBalance.toFixed(2)}
          {isLocalPayrollCurrency(inputCurrency)
            ? " (wallet debit is in USD)"
            : ""}
        </p>
        {isQuoteLoading && (
          <p className="text-xs text-[#667085] mt-2">Loading quote...</p>
        )}
        {quote && !quoteError && <OfframpFiatQuoteSummary quote={quote} />}
        {quoteError && (
          <p className="text-xs text-[#dc2626] mt-2">{quoteError}</p>
        )}
        {errors.amount && (
          <p className="text-xs text-[#dc2626] mt-1">{errors.amount.message}</p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-[#101828] mb-1.5">
          Withdrawal Reason
        </label>
        <Input
          placeholder="Enter withdrawal reason"
          {...register("reason", {
            required: "Withdrawal reason is required",
          })}
        />
        {errors.reason && (
          <p className="text-xs text-[#dc2626] mt-1">{errors.reason.message}</p>
        )}
      </div>

      <Button
        type="submit"
        disabled={isSubmitting || isQuoteLoading || !!quoteError || !quote}
        className="mt-6"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Processing...
          </>
        ) : (
          "Initiate Withdrawal"
        )}
      </Button>
    </form>
  );
}
