"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { TeamMember } from "@/store/team-store";

import { toast } from "react-hot-toast";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { paySingleTeamMember } from "@/lib/team-service";
import { EmailVerificationCodeStep } from "@/components/ui/email-verification-code-step";
import { requestTransactionVerificationCode } from "@/lib/transaction-verification-service";
import { useMoneyTwoFa } from "@/hooks/use-money-two-fa";
import {
  currencySymbol,
  formatPayrollMoney,
  isLocalPayrollCurrency,
  payrollCurrencyOptionsForCountry,
} from "@/lib/local-currency-payroll";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  getCompanyDetails,
  isLocalSalaryAtPayEnabled,
} from "@/lib/company-details";
import {
  previewPayrollPay,
  type PayPreviewResponse,
} from "@/lib/payroll-service";

interface PayTeamMemberModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  member: TeamMember | null;
}

type PayStep = "pay" | "verification" | "success";

export function PayTeamMemberModal({
  open,
  onOpenChange,
  member,
}: PayTeamMemberModalProps) {
  const router = useRouter();
  const [step, setStep] = useState<PayStep>("pay");
  const [amount, setAmount] = useState("");
  const [payCurrency, setPayCurrency] = useState("USD");
  const [amountError, setAmountError] = useState("");
  const [verificationError, setVerificationError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending] = useState(false);
  const [localSalaryAtPayEnabled, setLocalSalaryAtPayEnabled] = useState(false);
  const [payPreview, setPayPreview] = useState<PayPreviewResponse | null>(null);
  const [previewError, setPreviewError] = useState("");
  const { requireAuthenticator, handleSubmitError } = useMoneyTwoFa();

  const currencyOptions = payrollCurrencyOptionsForCountry(
    member?.country ?? "",
  );
  const prefix = currencySymbol(payCurrency);
  const previewMember = payPreview?.members[0];

  // Reset on open
  useEffect(() => {
    if (open && member) {
      setStep("pay");
      const defaultCurrency =
        member.localCurrency && isLocalPayrollCurrency(member.localCurrency)
          ? member.localCurrency
          : "USD";
      setPayCurrency(defaultCurrency);
      setAmount(
        member.localAmount != null && defaultCurrency !== "USD"
          ? String(member.localAmount)
          : String(member.amount),
      );
      setAmountError("");
      setVerificationError("");
      setPayPreview(null);
      setPreviewError("");
      void getCompanyDetails()
        .then((company) => {
          setLocalSalaryAtPayEnabled(isLocalSalaryAtPayEnabled(company));
        })
        .catch(() => {
          setLocalSalaryAtPayEnabled(false);
        });
    }
  }, [open, member]);

  const loadPreview = async () => {
    if (!member) return false;
    setIsSubmitting(true);
    setPreviewError("");
    try {
      const preview = await previewPayrollPay({
        teamId: member.id,
        amount: Number(amount),
        currency: isLocalPayrollCurrency(payCurrency) ? payCurrency : "USD",
      });
      setPayPreview(preview);
      return true;
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not fetch payout rate";
      setPreviewError(message);
      setPayPreview(null);
      toast.error(message);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleContinueToPay = async () => {
    if (!amount || isNaN(Number(amount)) || Number(amount) <= 0) {
      setAmountError("Enter a valid amount.");
      return;
    }
    setAmountError("");

    if (localSalaryAtPayEnabled && !payPreview) {
      const previewed = await loadPreview();
      if (!previewed) return;
      return;
    }

    // Request verification code before showing verification step
    requestCode();
  };

  const requestCode = async () => {
    setIsSubmitting(true);
    try {
      await requestTransactionVerificationCode("COMPANY_PAY_NOW_MEMBER");
      toast.success("Verification code sent to your email!");
      setStep("verification");
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Failed to send verification code";
      toast.error(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRequestCode = async () => {
    try {
      await requestTransactionVerificationCode("COMPANY_PAY_NOW_MEMBER");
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

  const handleConfirmCode = async (code: string, code2fa?: string) => {
    if (!member) return;
    setIsSubmitting(true);
    setVerificationError("");
    try {
      await paySingleTeamMember(
        member.id,
        code,
        Number(amount),
        isLocalPayrollCurrency(payCurrency) ? payCurrency : undefined,
        { code2fa },
      );
      setStep("success");
    } catch (err: unknown) {
      const message = await handleSubmitError(err, handleRequestCode);
      setVerificationError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoHome = () => {
    onOpenChange(false);
    router.push("/dashboard");
  };

  if (!member) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "gap-0 p-0 overflow-hidden rounded-xl",
          step === "success" ? "sm:max-w-md" : "sm:max-w-sm",
        )}
        showCloseButton={false}
      >
        {/* ── Step: Pay ── */}
        {step === "pay" && (
          <div className="bg-[#F8F8F8]">
            <DialogTitle className="sr-only">Pay</DialogTitle>
            <div className="bg[#f5f5f5] px-5 pt-5 pb-4">
              {/* Header */}
              <div className="flex items-start justify-between mb-5">
                <div>
                  <h2 className="text-2xl font-semibold text-black">Pay</h2>
                  <p className="text-sm text-[#667085] mt-1.5">
                    Send an instant payout
                  </p>
                </div>
                <button
                  onClick={() => onOpenChange(false)}
                  className="h-7 w-7 flex items-center justify-center rounded-full hover:bg-black/10 transition-colors"
                >
                  <X className="h-4 w-4 text-[#101928]" />
                </button>
              </div>

              {/* Recipient card */}
              <div className="bg-white rounded-xl px-4 py-3.5 mb-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-[#667085]">Recipient</span>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-[#101928]">
                      {member.fullName}
                    </p>

                    <p className="text-xs text-[#667085]">{member.role}</p>
                  </div>
                </div>
              </div>

              {/* Amount card */}
              <div className="bg-white rounded-xl px-4 pt-3.5 pb-4">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <p className="text-sm text-[#667085]">Amount</p>
                  {currencyOptions.length > 1 && (
                    <Select
                      value={payCurrency}
                      onValueChange={(value) => {
                        setPayCurrency(value);
                        setPayPreview(null);
                        setPreviewError("");
                      }}
                    >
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
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 text-[2rem] font-bold text-[#101928]">
                    {prefix || ""}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setAmountError("");
                      setPayPreview(null);
                      setPreviewError("");
                    }}
                    onWheel={(e) => e.currentTarget.blur()}
                    placeholder="0.00"
                    className={`w-full text-[2rem] font-bold text-[#101928] bg-transparent outline-none border-none placeholder:text-[#d0d5dd] ${
                      prefix ? "pl-8" : "pl-0"
                    }`}
                  />
                </div>
                {!prefix && payCurrency && (
                  <p className="mt-1 text-xs text-[#667085]">{payCurrency}</p>
                )}
                {amountError && (
                  <p className="text-xs text-red-500 mt-1">{amountError}</p>
                )}
              </div>

              {localSalaryAtPayEnabled && previewMember && payPreview && (
                <div className="mt-3 space-y-2 rounded-xl bg-white px-4 py-3.5 text-sm">
                  {previewMember.localAmount != null &&
                    previewMember.localCurrency && (
                      <div className="flex justify-between text-[#667085]">
                        <span>Salary</span>
                        <span className="font-semibold text-[#101928]">
                          {formatPayrollMoney(
                            previewMember.localAmount,
                            previewMember.localCurrency,
                          )}
                        </span>
                      </div>
                    )}
                  <div className="flex justify-between text-[#667085]">
                    <span>Member receives</span>
                    <span className="font-semibold text-[#101928]">
                      {formatPayrollMoney(previewMember.amount, "USDC")}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#667085]">
                    <span>Fee</span>
                    <span className="font-semibold text-[#101928]">
                      {formatPayrollMoney(payPreview.totalFee, "USDC")}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#667085]">
                    <span>Total debit</span>
                    <span className="font-semibold text-[#101928]">
                      {formatPayrollMoney(payPreview.totalDebited, "USDC")}
                    </span>
                  </div>
                  {previewMember.fxRate != null && (
                    <p className="text-xs text-[#667085]">
                      Live rate: {previewMember.fxRate.toLocaleString()}{" "}
                      {previewMember.localCurrency} per USDC
                    </p>
                  )}
                </div>
              )}
              {previewError && (
                <p className="mt-3 text-xs text-red-500">{previewError}</p>
              )}
            </div>

            {/* Footer */}
            <div className="flex justify-end px-5 py-4">
              <Button
                variant="primary"
                onClick={() => void handleContinueToPay()}
                disabled={isSubmitting}
                className="hover:bg-[#101828]/90"
              >
                {isSubmitting
                  ? localSalaryAtPayEnabled && !payPreview
                    ? "Getting quote..."
                    : "Sending code..."
                  : localSalaryAtPayEnabled && !payPreview
                    ? "Preview payment"
                    : "Continue"}
              </Button>
            </div>
          </div>
        )}

        {/* ── Step: Verification ── */}
        {step === "verification" && (
          <>
            <DialogTitle className="sr-only">
              Verify with email code
            </DialogTitle>
            <div className="px-6 py-8">
              <EmailVerificationCodeStep
                onBack={() => setStep("pay")}
                onConfirm={handleConfirmCode}
                isSubmitting={isSubmitting}
                error={verificationError}
                onResendCode={handleRequestCode}
                isResending={isResending}
                requireAuthenticator={requireAuthenticator}
              />
            </div>
          </>
        )}

        {/* ── Step: Success ── */}
        {step === "success" && (
          <>
            <DialogTitle className="sr-only">Payment Sent</DialogTitle>

            <div className="p-2 flex flex-col">
              <Image
                src="/payroll/modal-illu.svg"
                alt="Success"
                width={384}
                height={220}
                className="w-full rounded-md"
                priority
              />
              <div className="px-4 pt-6 pb-6">
                <h2 className="text-2xl font-bold text-[#000000] mb-4">
                  Payment Sent!
                </h2>
                <Button
                  variant="primary"
                  onClick={handleGoHome}
                  className="hover:bg-[#101828]/90"
                >
                  Done
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
