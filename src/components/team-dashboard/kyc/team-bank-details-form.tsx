"use client";

import { useEffect, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";

import { useTeamKYCStore } from "@/store/team/team-kyc-store";
import {
  BankDetailsSubmissionData,
  submitTeamBankDetails,
  getSupportedCountries,
  getSupportedBanks,
  BankDetailsResponse,
  getQuidaxBanks,
  QuidaxBank,
  verifyTeamBankDetails,
  addTeamBankPayout,
  updateTeamBankPayout,
} from "@/lib/team/team-kyc-service";
import {
  buildBankPayoutSubmitData,
  isMaskedPayoutValue,
  type BankPayoutFormMode,
  type BankPayoutVerifyResult,
  type SavedBankPayout,
} from "@/lib/bank-payouts";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";

interface TeamBankDetailsFormProps {
  onSuccess?: (bankDetails: BankDetailsResponse) => void;
  mode?: BankPayoutFormMode;
  payoutId?: string;
  initialAccount?: SavedBankPayout | null;
}

interface CountryOption {
  code: string;
  name: string;
  currency?: string;
}

interface BankOption {
  code: string;
  name: string;
  id: string;
  channelId: string;
}

type QuidaxBankOption = QuidaxBank;

export function TeamBankDetailsForm({
  onSuccess,
  mode = "default",
  payoutId,
  initialAccount = null,
}: TeamBankDetailsFormProps) {
  const {
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
    reset,
    setValue,
    getValues,
  } = useForm<BankDetailsSubmissionData>({
    defaultValues: {
      accountType: "bank",
      country: "",
      currencyCode: "",
      bankName: "",
      bankBranch: "",
      accountName: "",
      accountNumber: "",
    },
  });

  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [banks, setBanks] = useState<BankOption[]>([]);
  const [quidaxBanks, setQuidaxBanks] = useState<QuidaxBankOption[]>([]);
  const [loadingCountries, setLoadingCountries] = useState(true);
  const [loadingBanks, setLoadingBanks] = useState(false);
  const [selectedBankCode, setSelectedBankCode] = useState<string>("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [verifyResult, setVerifyResult] =
    useState<BankPayoutVerifyResult | null>(null);
  const [verifyError, setVerifyError] = useState("");
  const selectedCountry = watch("country");
  const selectedAccountType = watch("accountType");
  const { setTeamMember, teamMember } = useTeamKYCStore();

  const isQuidaxCountry = selectedCountry === "NG" || selectedCountry === "GH";

  useEffect(() => {
    fetchCountries();
  }, []);

  useEffect(() => {
    if (!initialAccount) return;
    reset({
      accountType: initialAccount.accountType ?? "bank",
      country: initialAccount.country || "",
      currencyCode: initialAccount.currencyCode || "",
      bankName: initialAccount.bankName || "",
      bankBranch: initialAccount.bankBranch || "",
      accountName: isMaskedPayoutValue(initialAccount.accountName)
        ? ""
        : initialAccount.accountName || "",
      accountNumber: isMaskedPayoutValue(initialAccount.accountNumber)
        ? ""
        : initialAccount.accountNumber || "",
    });
    setSelectedBankCode(initialAccount.bankCode || "");
    setVerifyResult(null);
    setVerifyError("");
  }, [initialAccount, reset]);

  const fetchCountries = async () => {
    try {
      setLoadingCountries(true);
      const response = await getSupportedCountries();
      setCountries(response.countries as CountryOption[]);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to load countries";
      toast.error(errorMessage);
      console.error("Error fetching countries:", error);
    } finally {
      setLoadingCountries(false);
    }
  };

  useEffect(() => {
    if (!selectedCountry || countries.length === 0) return;
    const country = countries.find((c) => c.code === selectedCountry);
    if (country?.currency) {
      setValue("currencyCode", country.currency);
      fetchBanks(
        selectedCountry,
        country.currency,
        selectedAccountType === "momo" ? "momo" : "bank",
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCountry, selectedAccountType, countries]);

  const fetchBanks = async (
    countryCode: string,
    currencyCode: string,
    payoutType: "bank" | "momo",
  ) => {
    try {
      setLoadingBanks(true);
      if (countryCode === "NG" || countryCode === "GH") {
        const response = await getQuidaxBanks(countryCode, payoutType);
        setQuidaxBanks(response.banks || []);
        setBanks([]);
      } else {
        const response = await getSupportedBanks(countryCode, currencyCode);
        const uniqueBanks = Array.from(
          new Map(response.banks.map((bank) => [bank.name, bank])).values(),
        );
        setBanks(uniqueBanks as BankOption[]);
        setQuidaxBanks([]);
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to load banks";
      toast.error(errorMessage);
      console.error("Error fetching banks:", error);

      setBanks([]);
      setQuidaxBanks([]);
    } finally {
      setLoadingBanks(false);
    }
  };

  const buildSubmitData = (data: BankDetailsSubmissionData) =>
    buildBankPayoutSubmitData(
      data,
      isQuidaxCountry && selectedBankCode ? selectedBankCode : data.bankCode,
    );

  const handleVerify = async () => {
    const data = getValues();
    if (!data.bankName || !data.accountName || !data.accountNumber) {
      toast.error("Fill in the bank, account name, and account number first.");
      return;
    }
    if (isQuidaxCountry && !selectedBankCode) {
      toast.error("Select a bank or mobile money provider before verifying.");
      return;
    }

    try {
      setIsVerifying(true);
      setVerifyError("");
      const result = await verifyTeamBankDetails(buildSubmitData(data));
      setVerifyResult(result);
      if (result.nameMatches) {
        toast.success("Account verified");
      }
    } catch (error) {
      setVerifyResult(null);
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Could not verify this account number. Check the bank and account number.";
      setVerifyError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setIsVerifying(false);
    }
  };

  const finishSave = (
    response: BankDetailsResponse,
    data: BankDetailsSubmissionData,
  ) => {
    if (teamMember) {
      setTeamMember({
        ...teamMember,
        bankPayoutStatus: true,
      });
    }

    const payout = response.bankPayout;
    const savedBank = {
      id: payout?.id ?? "",
      country: payout?.country || data.country,
      currencyCode: payout?.currencyCode || data.currencyCode,
      channelId: payout?.channelId ?? "",
      networkId: payout?.networkId ?? "",
      bankName: payout?.bankName || data.bankName,
      bankBranch: payout?.bankBranch || data.bankBranch,
      accountName: payout?.accountName || data.accountName,
      accountNumber: payout?.accountNumber || data.accountNumber,
      isDefault: payout?.isDefault,
      updatedAt: payout?.updatedAt ?? "",
    };

    reset();
    setSelectedBankCode("");
    setVerifyResult(null);
    onSuccess?.({
      ...response,
      bankPayout: savedBank,
    });
  };

  const onSubmit = async (data: BankDetailsSubmissionData) => {
    try {
      const submitData = buildSubmitData(data);
      let response: BankDetailsResponse;

      if (mode === "add") {
        response = await addTeamBankPayout(submitData);
      } else if (mode === "edit" && payoutId) {
        response = await updateTeamBankPayout(payoutId, submitData);
      } else {
        response = await submitTeamBankDetails(submitData);
      }

      toast.success("Bank details saved successfully!");
      finishSave(response, submitData);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to save bank details";
      toast.error(errorMessage);
      console.error("Bank details submission error:", error);
    }
  };

  const selectedCountryData = countries.find((c) => c.code === selectedCountry);

  const uniqueCountries = countries.filter(
    (country, index, self) =>
      index === self.findIndex((c) => c.name === country.name),
  );

  if (loadingCountries) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-6 w-6 text-[#667085] animate-spin" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {mode === "edit" && (
        <p className="text-sm text-[#667085]">
          Re-enter the account name and number if they are hidden, then verify
          before saving.
        </p>
      )}

      <div>
        <label className="block text-sm font-medium text-[#0F112A] mb-2.5">
          Account Type <span className="text-[#FF3F3F]">*</span>
        </label>
        <Controller
          name="accountType"
          control={control}
          rules={{ required: "Account type is required" }}
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={(value) => {
                field.onChange(value);
                setValue("bankName", "");
                setSelectedBankCode("");
                setVerifyResult(null);
              }}
            >
              <SelectTrigger className="w-full border-[#D0D5DD] focus:border-[#0084FD]">
                <SelectValue placeholder="Select account type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bank">Bank Account</SelectItem>
                <SelectItem value="momo">Mobile Money (Momo)</SelectItem>
              </SelectContent>
            </Select>
          )}
        />
        {errors.accountType && (
          <p className="text-[#DC2626] text-sm mt-1">
            {errors.accountType.message}
          </p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-[#0F112A] mb-2.5">
          Country <span className="text-[#FF3F3F]">*</span>
        </label>
        <Controller
          name="country"
          control={control}
          rules={{ required: "Country is required" }}
          render={({ field }) => (
            <SearchableSelect
              value={field.value}
              onValueChange={(value) => {
                field.onChange(value);
                setValue("bankName", "");
                setSelectedBankCode("");
                setVerifyResult(null);
              }}
              placeholder="Select country"
              searchPlaceholder="Search country..."
              emptyText="No country found"
              options={uniqueCountries.map((country) => ({
                value: country.code,
                label: country.name,
              }))}
            />
          )}
        />
        {errors.country && (
          <p className="text-[#DC2626] text-sm mt-1">
            {errors.country.message}
          </p>
        )}
      </div>

      {selectedCountryData?.currency && (
        <div>
          <label className="block text-sm font-medium text-[#0F112A] mb-2.5">
            Currency
          </label>
          <div className="w-full px-3 py-2 text-sm border border-[#D0D5DD] rounded-md bg-[#F9FAFB] text-[#344054]">
            {selectedCountryData.currency}
          </div>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-[#0F112A] mb-2.5">
          {selectedAccountType === "momo" ? "Momo Provider" : "Bank Name"}{" "}
          <span className="text-[#FF3F3F]">*</span>
        </label>
        <Controller
          name="bankName"
          control={control}
          rules={{
            required: `${selectedAccountType === "momo" ? "Momo provider" : "Bank name"} is required`,
          }}
          render={({ field }) => {
            if (quidaxBanks.length > 0 && !loadingBanks) {
              return (
                <SearchableSelect
                  value={field.value}
                  placeholder={
                    selectedAccountType === "momo"
                      ? "Select provider"
                      : "Select bank"
                  }
                  searchPlaceholder="Search..."
                  emptyText="No result found"
                  options={quidaxBanks.map((bank) => ({
                    value: bank.name,
                    label: bank.name,
                  }))}
                  onValueChange={(value) => {
                    field.onChange(value);
                    const selectedBank = quidaxBanks.find(
                      (bank) => bank.name === value,
                    );
                    if (selectedBank) {
                      setSelectedBankCode(selectedBank.code);
                    }
                    setVerifyResult(null);
                  }}
                />
              );
            }
            if (
              banks.length > 0 &&
              selectedAccountType === "bank" &&
              !loadingBanks
            ) {
              return (
                <SearchableSelect
                  value={field.value}
                  onValueChange={field.onChange}
                  placeholder="Select or type bank name"
                  searchPlaceholder="Search bank..."
                  emptyText="No bank found"
                  options={banks.map((bank) => ({
                    value: bank.name,
                    label: bank.name,
                  }))}
                />
              );
            }
            return (
              <Input
                {...field}
                placeholder={
                  selectedAccountType === "momo"
                    ? "e.g., MTN, Vodafone"
                    : "e.g., Access Bank"
                }
                className="border-[#D0D5DD] focus:border-[#0084FD]"
                disabled={loadingBanks}
              />
            );
          }}
        />
        {loadingBanks && (
          <p className="text-[#667085] text-sm mt-1">Loading banks...</p>
        )}
        {errors.bankName && (
          <p className="text-[#DC2626] text-sm mt-1">
            {errors.bankName.message}
          </p>
        )}
      </div>

      {isQuidaxCountry && selectedBankCode && (
        <div>
          <label className="block text-sm font-medium text-[#0F112A] mb-2.5">
            Bank Code
          </label>
          <div className="w-full px-3 py-2 text-sm border border-[#D0D5DD] rounded-md bg-[#F9FAFB] text-[#344054]">
            {selectedBankCode}
          </div>
          <p className="text-[#667085] text-xs mt-1">
            Auto-populated from bank selection
          </p>
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-[#0F112A] mb-2.5">
          {selectedAccountType === "momo" ? "Branch/Region" : "Bank Branch"}{" "}
          <span className="text-[#FF3F3F]">*</span>
        </label>
        <Controller
          name="bankBranch"
          control={control}
          rules={{
            required: `${selectedAccountType === "momo" ? "Branch/Region" : "Bank branch"} is required`,
          }}
          render={({ field }) => (
            <Input
              {...field}
              placeholder={
                selectedAccountType === "momo" ? "e.g., Kigali" : "bank branch"
              }
              className=""
            />
          )}
        />
        {errors.bankBranch && (
          <p className="text-[#DC2626] text-sm mt-1">
            {errors.bankBranch.message}
          </p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-[#0F112A] mb-2.5">
          Account Name <span className="text-[#FF3F3F]">*</span>
        </label>
        <Controller
          name="accountName"
          control={control}
          rules={{ required: "Account name is required" }}
          render={({ field }) => (
            <Input
              {...field}
              placeholder="Your name as shown in bank"
              onChange={(event) => {
                field.onChange(event);
                setVerifyResult(null);
              }}
            />
          )}
        />
        {errors.accountName && (
          <p className="text-[#ED2525] text-sm mt-1">
            {errors.accountName.message}
          </p>
        )}
      </div>

      <div>
        <label className="block text-sm font-medium text-[#0F112A] mb-2.5">
          Account Number <span className="text-[#FF3F3F]">*</span>
        </label>
        <Controller
          name="accountNumber"
          control={control}
          rules={{ required: "Account number is required" }}
          render={({ field }) => (
            <Input
              {...field}
              placeholder="Your account number"
              onChange={(event) => {
                field.onChange(event);
                setVerifyResult(null);
              }}
            />
          )}
        />
        {errors.accountNumber && (
          <p className="text-[#ED2525] text-sm mt-1">
            {errors.accountNumber.message}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => void handleVerify()}
          disabled={isVerifying}
          className="w-full"
        >
          {isVerifying ? (
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              Verifying...
            </div>
          ) : (
            "Verify account"
          )}
        </Button>
        {verifyResult && (
          <div className="rounded-lg border border-[#EAEAEA] bg-[#F9FAFB] px-3 py-2">
            <p className="text-sm text-[#101828]">
              Resolved name:{" "}
              <span className="font-medium">{verifyResult.accountName}</span>
            </p>
            {!verifyResult.nameMatches && (
              <div className="mt-2 space-y-2">
                <p className="text-xs text-[#9A5B00]">
                  The resolved name does not match the name you entered. You can
                  keep the resolved name or correct the form before saving.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={() => {
                    setValue("accountName", verifyResult.accountName);
                    setVerifyResult({ ...verifyResult, nameMatches: true });
                  }}
                >
                  Use resolved name
                </Button>
              </div>
            )}
          </div>
        )}
        {verifyError && (
          <p className="text-xs text-[#DC2626]">
            {verifyError} You can still save after checking the details.
          </p>
        )}
      </div>

      <Button type="submit" disabled={isSubmitting} className="mt-6">
        {isSubmitting ? (
          <div className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            Saving...
          </div>
        ) : (
          "Save Bank Details"
        )}
      </Button>
    </form>
  );
}
