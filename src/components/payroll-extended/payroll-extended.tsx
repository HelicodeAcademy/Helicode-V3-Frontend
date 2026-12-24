"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  FileText,
  Info,
  Loader2,
  Mail,
  Search,
  Send,
  Wallet,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getCompanyDetails } from "@/lib/company-details";
import { getTeamMembers } from "@/lib/team-service";
import { useTeamStore } from "@/store/team-store";
import { useAuthStore } from "@/store/auth-store";
import { OneTimePaymentModal } from "@/components/payroll/one-time-payment-modal";
import {
  getComplianceObligations,
  type ComplianceObligationGroup,
} from "@/lib/compliance-service";
import {
  activatePayrollSetup,
  applyPayrollTemplate,
  assignPayrollPeople,
  createPayrollCountry,
  createPayrollSchedule,
  getPayrollAssignment,
  getPayrollCatalog,
  getPayrollCountryDetail,
  getPayrollSetup,
  updatePayrollCountry,
  updatePayrollObligation,
  updatePayrollSchedule,
  type AssignmentPerson,
  type CatalogCountry,
  type PayrollAssignment,
  type PayrollCatalog,
  type PayrollSetup,
  type SetupCountry,
  type SetupObligation,
  type SetupSchedule,
} from "@/lib/payroll-setup-service";

const FLAG_SRC: Record<string, string> = {
  Nigeria: "/compliance/flags/nigeria.svg",
  Ghana: "/compliance/flags/ghana.svg",
  Kenya: "/compliance/flags/kenya.svg",
  Rwanda: "/compliance/flags/rwanda.svg",
  "Côte d'Ivoire": "/compliance/flags/cote-divoire.svg",
  Egypt: "/compliance/flags/egypt.svg",
};

const STEP_COPY = [
  "Choose the countries where your company employs people and needs to run payroll.",
  "Connect employees to the correct registered business entity and add country-specific registration details.",
  "Configure pay frequency, payroll cutoff, processing date and payday.",
  "Assign existing employees from the People directory to a schedule.",
  "Configure taxes, pension, social security, employer contributions and exemptions.",
  "Validate all required information and activate payroll.",
];

const PAGE_SIZE = 7;

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function money(amount: number, currency = "USD") {
  if (currency === "USDC" || currency === "USD") {
    return `$${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `${amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

function Flag({ country }: { country: string }) {
  const src = FLAG_SRC[country];
  if (!src) {
    return (
      <span className="inline-flex h-4 w-6 items-center justify-center rounded-[2px] bg-[#F2F4F7] text-[9px] font-semibold text-[#344054]">
        {country.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt=""
      width={24}
      height={16}
      className="h-4 w-6 rounded-[2px] object-cover ring-1 ring-black/10"
    />
  );
}

function previewDate(value: unknown) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const raw = record.date ?? record.on ?? record.day;
    if (typeof raw === "string") return raw;
  }
  return "";
}

function formatPreviewDay(value: unknown) {
  const raw = previewDate(value);
  if (!raw) return "—";
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function ordinal(day: number) {
  const mod = day % 10;
  const suffix =
    day % 100 >= 11 && day % 100 <= 13
      ? "th"
      : mod === 1
        ? "st"
        : mod === 2
          ? "nd"
          : mod === 3
            ? "rd"
            : "th";
  return `${day}${suffix}`;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function dateInputValue(value?: string | null) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 10);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function isIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function displayDate(value: string) {
  if (!value) return "";
  const date = parseISO(value);
  if (Number.isNaN(date.getTime())) return value;
  return format(date, "MMM d, yyyy");
}

const AVATAR_TONES = [
  { bg: "bg-[#EFF4FF]", text: "text-[#175CD3]" },
  { bg: "bg-[#ECFDF3]", text: "text-[#027A48]" },
  { bg: "bg-[#FFFAEB]", text: "text-[#B54708]" },
  { bg: "bg-[#F4F3FF]", text: "text-[#5925DC]" },
  { bg: "bg-[#FDF2FA]", text: "text-[#C11574]" },
  { bg: "bg-[#F2F4F7]", text: "text-[#344054]" },
];

function employeeInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function avatarTone(name: string) {
  const hash = Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function EmployeeAvatar({ name }: { name: string }) {
  const tone = avatarTone(name);
  return (
    <span
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${tone.bg} ${tone.text}`}
    >
      {employeeInitials(name)}
    </span>
  );
}

function obligationLines(group?: ComplianceObligationGroup | null) {
  return group?.activeVersion?.obligations ?? group?.obligations ?? [];
}

function warningKind(warning: PayrollSetup["review"]["warnings"][number]) {
  return typeof warning === "string" ? warning : warning.kind || "";
}

export function PayrollExtended() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [setup, setSetup] = useState<PayrollSetup | null>(null);
  const [catalog, setCatalog] = useState<PayrollCatalog | null>(null);
  const [assignment, setAssignment] = useState<PayrollAssignment | null>(null);
  const [obligations, setObligations] = useState<ComplianceObligationGroup[]>([]);
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [companyName, setCompanyName] = useState("Your company");
  const [teamCount, setTeamCount] = useState<number | null>(null);
  const [view, setView] = useState<"overview" | "wizard" | "activated">("overview");
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [payNowOpen, setPayNowOpen] = useState(false);
  const setMembers = useTeamStore((state) => state.setMembers);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const company = await getCompanyDetails();
      if (company.complianceEnabled !== true) {
        setError("Compliance and taxes are not enabled.");
        return;
      }
      const [nextSetup, nextCatalog, nextAssignment, nextObligations] =
        await Promise.all([
          getPayrollSetup(),
          getPayrollCatalog(),
          getPayrollAssignment(),
          getComplianceObligations(),
        ]);
      setSetup(nextSetup);
      setCatalog(nextCatalog);
      setAssignment(nextAssignment);
      setObligations(nextObligations);
      setWalletBalance(company.wallet?.balance ?? nextSetup.review.walletBalance);
      setCompanyName(company.name || "Your company");
      setTeamCount(nextAssignment.total);
      try {
        const team = await getTeamMembers({ limit: 100 });
        setMembers(team.data, team.total);
      } catch {
        // Pay now loads its own empty state if the directory is unavailable.
      }
      if (nextSetup.activatedAt) setView("activated");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [setMembers]);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = useCallback(async () => {
    const [nextSetup, nextAssignment, nextObligations] = await Promise.all([
      getPayrollSetup(),
      getPayrollAssignment(),
      getComplianceObligations(),
    ]);
    setSetup(nextSetup);
    setAssignment(nextAssignment);
    setObligations(nextObligations);
    return nextSetup;
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-[#667085]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading payroll setup
      </div>
    );
  }

  if (error || !setup || !catalog || !assignment) {
    return (
      <div className="px-6 py-10 text-sm text-[#B42318]">
        {error || "Payroll setup could not be loaded."}
      </div>
    );
  }

  const openStep = (nextStep: number) => {
    setStep(nextStep);
    setView(setup.activatedAt ? "activated" : "wizard");
  };

  if ((view === "activated" || setup.activatedAt) && view !== "wizard") {
    return (
      <ActivatedView
        setup={setup}
        assignment={assignment}
        companyName={companyName}
        onBack={() => setView("overview")}
        onOpenStep={(nextStep) => {
          setStep(nextStep);
          setView("wizard");
        }}
      />
    );
  }

  if (view === "overview") {
    return (
      <Overview
        setup={setup}
        walletBalance={walletBalance}
        teamCount={teamCount}
        onContinue={() => {
          const current =
            setup.progress.steps.find((item) => item.status === "CURRENT")?.step ??
            1;
          openStep(current);
        }}
        onEdit={openStep}
        onPayNow={() => setPayNowOpen(true)}
        payNowOpen={payNowOpen}
        onPayNowOpenChange={setPayNowOpen}
      />
    );
  }

  return (
    <Wizard
      step={step}
      setup={setup}
      catalog={catalog}
      assignment={assignment}
      obligations={obligations}
      busy={busy}
      setBusy={setBusy}
      onStep={setStep}
      onExit={() => setView("overview")}
      onRefresh={refresh}
      onActivated={() => setView("activated")}
    />
  );
}

function Overview({
  setup,
  walletBalance,
  teamCount,
  onContinue,
  onEdit,
  onPayNow,
  payNowOpen,
  onPayNowOpenChange,
}: {
  setup: PayrollSetup;
  walletBalance: number | null;
  teamCount: number | null;
  onContinue: () => void;
  onEdit: (step: number) => void;
  onPayNow: () => void;
  payNowOpen: boolean;
  onPayNowOpenChange: (open: boolean) => void;
}) {
  const countries = setup.countries.map((country) => country.country).join(" and ");
  const entities = setup.countries
    .map((country) => country.legalEntityName)
    .filter(Boolean)
    .join(" and ");
  const completed = setup.progress.completed;
  const total = setup.progress.total;
  const progressPercent = total > 0 ? (completed / total) * 100 : 0;
  const needs = [
    "Company registration details (CAC, GIPC)",
    "Employer tax IDs for each country",
    "Pension and social security employer codes",
    "Pay dates and cutoff for each schedule",
  ];

  return (
    <div className="px-6 py-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold text-[#101828]">Payroll</h1>
          <p className="mt-1 text-sm text-[#667085]">
            Run recurring payroll, send one-off payments and export records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={onPayNow}
            className="h-10 rounded-lg border-[#D0D5DD] bg-white px-3.5 text-sm font-medium text-[#0C1424] hover:bg-[#F9FAFB]"
          >
            <Send className="h-4 w-4" />
            Pay now
          </Button>
          <Button
            className="h-10 rounded-lg bg-[#0052FF] px-4 text-sm font-medium text-white hover:bg-[#0041CC]"
            onClick={onContinue}
          >
            Continue setup
          </Button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 overflow-hidden rounded-xl border border-[#EAECF0] bg-white md:grid-cols-4">
        <Metric
          label="Payroll wallet"
          value={walletBalance == null ? "—" : money(walletBalance)}
          hint="Fund before your first run"
        />
        <Metric
          label="Monthly payroll"
          value="—"
          hint="Calculated after setup"
          divided
        />
        <Metric
          label="Team"
          value={teamCount == null ? "—" : String(teamCount)}
          hint="Not yet on a schedule"
          divided
        />
        <Metric
          label="Next payroll"
          value="Not set up"
          hint="Finish setup to schedule"
          divided
          muted
        />
      </div>

      <section className="mt-6 rounded-2xl border border-[#E4E7EC] bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#101828]">
              Set up your payroll
            </h2>
            <p className="mt-1 text-sm text-[#667085]">
              Complete the following configuration to prepare your company for its first payroll.
            </p>
          </div>
          <div className="w-36 shrink-0">
            <p className="text-right text-sm font-medium text-[#101828]">
              {completed} of {total} complete
            </p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#EAECF0]">
              <div
                className="h-full rounded-full bg-[#0052FF]"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
          <ol>
            {setup.progress.steps.map((item, index) => {
              const done = item.status === "DONE";
              const current = item.status === "CURRENT";
              const last = index === setup.progress.steps.length - 1;
              return (
                <li key={item.step} className="flex gap-3">
                  <div className="flex w-6 shrink-0 flex-col items-center">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                        done
                          ? "bg-[#12B76A] text-white"
                          : current
                            ? "bg-[#0052FF] text-white"
                            : "bg-[#F2F4F7] text-[#98A2B3]"
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : item.step}
                    </span>
                    {last ? null : (
                      <span
                        className={`w-0.5 flex-1 ${done ? "bg-[#12B76A]" : "bg-[#D0D5DD]"}`}
                      />
                    )}
                  </div>
                  <div className={`flex min-w-0 flex-1 items-start justify-between gap-4 ${last ? "" : "pb-5"}`}>
                    <div className="min-w-0">
                      <p className="font-medium text-[#101828]">{item.label}</p>
                      <p className="mt-1 text-sm text-[#667085]">
                        {item.step === 1 && countries
                          ? `${countries} selected.`
                          : item.step === 2 && entities
                            ? `${entities} connected.`
                            : STEP_COPY[index]}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      {done ? (
                        <>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF3] px-2 py-0.5 text-xs font-medium text-[#027A48]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#12B76A]" />
                            Done
                          </span>
                          <button
                            type="button"
                            className="text-sm font-medium text-[#344054]"
                            onClick={() => onEdit(item.step)}
                          >
                            Edit
                          </button>
                        </>
                      ) : null}
                      {current ? (
                        <Button
                          className="h-8 rounded-lg bg-[#0052FF] px-3 text-sm font-medium text-white hover:bg-[#0041CC]"
                          onClick={() => onEdit(item.step)}
                        >
                          Continue
                        </Button>
                      ) : null}
                      {item.status === "NOT_STARTED" ? (
                        <span className="rounded-full bg-[#F2F4F7] px-2.5 py-1 text-xs font-medium text-[#667085]">
                          Not started
                        </span>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <aside className="h-fit rounded-xl bg-[#F9FAFB] p-4">
            <p className="text-sm font-semibold text-[#101828]">What you&apos;ll need</p>
            <ul className="mt-3 space-y-2.5">
              {needs.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-[#344054]">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#12B76A]" strokeWidth={2.5} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm font-semibold text-[#101828]">Need a hand?</p>
            <p className="mt-1 text-sm text-[#667085]">
              Our payroll team can walk you through country rules on a 20-minute call.
            </p>
            <a
              href="https://calendly.com/fiyin-helicode/30min"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex text-sm font-medium text-[#0052FF]"
            >
              Book a setup call →
            </a>
          </aside>
        </div>
      </section>

      <section className="mt-4 flex items-start gap-3 rounded-2xl border border-[#E4E7EC] bg-white px-5 py-4">
        <FileText className="mt-0.5 h-5 w-5 text-[#98A2B3]" />
        <div>
          <p className="font-medium text-[#101828]">Payment history</p>
          <p className="mt-1 text-sm text-[#667085]">
            No payroll runs yet. Runs and one-time payments will show here after your first payday.
          </p>
        </div>
      </section>

      <OneTimePaymentModal open={payNowOpen} onOpenChange={onPayNowOpenChange} />
    </div>
  );
}

function Metric({
  label,
  value,
  hint,
  divided,
  muted,
}: {
  label: string;
  value: string;
  hint: string;
  divided?: boolean;
  muted?: boolean;
}) {
  return (
    <div className={`px-4 py-4 ${divided ? "border-l border-[#EAECF0]" : ""}`}>
      <p className="text-sm text-[#667085]">{label}</p>
      <p className={`mt-2 text-2xl font-semibold ${muted ? "text-[#98A2B3]" : "text-[#101828]"}`}>
        {value}
      </p>
      <p className="mt-1 text-xs text-[#98A2B3]">{hint}</p>
    </div>
  );
}

function Wizard({
  step,
  setup,
  catalog,
  assignment,
  obligations,
  busy,
  setBusy,
  onStep,
  onExit,
  onRefresh,
  onActivated,
}: {
  step: number;
  setup: PayrollSetup;
  catalog: PayrollCatalog;
  assignment: PayrollAssignment;
  obligations: ComplianceObligationGroup[];
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onStep: (step: number) => void;
  onExit: () => void;
  onRefresh: () => Promise<PayrollSetup>;
  onActivated: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(
    setup.countries.map((country) => country.country),
  );
  const [countryQuery, setCountryQuery] = useState("");
  const [entityDrafts, setEntityDrafts] = useState<Record<string, Record<string, string>>>({});
  const [editingCountryId, setEditingCountryId] = useState<string | null>(
    setup.countries.find((country) => (country.missingEntityFields?.length ?? 0) > 0)?.id ??
      setup.countries[0]?.id ??
      null,
  );
  const [editingScheduleCountryId, setEditingScheduleCountryId] = useState<
    string | null
  >(setup.countries[0]?.id ?? null);

  useEffect(() => {
    let cancelled = false;
    const loadDetails = async () => {
      const drafts: Record<string, Record<string, string>> = {};
      for (const country of setup.countries) {
        try {
          const detail = await getPayrollCountryDetail(country.id);
          if (cancelled) return;
          const catalogCountry = catalog.countries.find(
            (item) => item.country === country.country,
          );
          const draft: Record<string, string> = {};
          for (const field of catalogCountry?.entityFields ?? []) {
            const value = detail[field.field as keyof typeof detail];
            draft[field.field] = typeof value === "string" ? value : "";
          }
          drafts[country.id] = draft;
        } catch {
          drafts[country.id] = {};
        }
      }
      if (!cancelled) setEntityDrafts(drafts);
    };
    if (step === 2) void loadDetails();
    return () => {
      cancelled = true;
    };
  }, [step, setup.countries, catalog.countries]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const continueFromCountries = () =>
    run(async () => {
      if (selected.length === 0) {
        toast.error("Choose at least one payroll country.");
        return;
      }
      const existing = new Set(setup.countries.map((country) => country.country));
      for (const country of selected) {
        if (!existing.has(country)) await createPayrollCountry(country);
      }
      await onRefresh();
      onStep(2);
    });

  const continueFromEntities = () =>
    run(async () => {
      for (const country of setup.countries) {
        const draft = entityDrafts[country.id];
        if (draft) await updatePayrollCountry(country.id, draft);
      }
      const next = await onRefresh();
      const missing = next.countries.some(
        (country) => (country.missingEntityFields?.length ?? 0) > 0,
      );
      if (missing) {
        toast.error("Fill the missing legal entity fields before continuing.");
        return;
      }
      onStep(3);
    });

  return (
    <div className="px-6 py-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-[#667085]">
            Payroll <span className="px-1">›</span> Set up payroll
          </p>
          <h1 className="mt-1 text-[28px] font-semibold text-[#101828]">
            Set up payroll
          </h1>
        </div>
        <Button variant="outline" className="bg-white" onClick={onExit}>
          Save & exit
        </Button>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="h-fit rounded-2xl border border-[#E4E7EC] bg-white p-4">
          <div className="flex items-center justify-between text-sm">
            <p className="font-medium text-[#101828]">Setup progress</p>
            <p className="text-[#667085]">
              {setup.progress.completed} of {setup.progress.total} complete
            </p>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#EAECF0]">
            <div
              className="h-full bg-[#155EEF]"
              style={{
                width: `${(setup.progress.completed / Math.max(setup.progress.total, 1)) * 100}%`,
              }}
            />
          </div>
          <ol className="mt-4">
            {setup.progress.steps.map((item, index) => {
              const done = item.status === "DONE";
              const current = item.step === step;
              const last = index === setup.progress.steps.length - 1;
              return (
                <li key={item.step} className="flex gap-3">
                  <div className="flex w-6 shrink-0 flex-col items-center self-stretch">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                        done
                          ? "bg-[#12B76A] text-white"
                          : current
                            ? "bg-[#0052FF] text-white"
                            : "bg-[#F2F4F7] text-[#98A2B3]"
                      }`}
                    >
                      {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : item.step}
                    </span>
                    {last ? null : (
                      <span
                        className={`w-0.5 flex-1 ${done ? "bg-[#12B76A]" : "bg-[#D0D5DD]"}`}
                      />
                    )}
                  </div>
                  <div className={last ? "pb-1" : "pb-4"}>
                    <p className="text-sm font-medium text-[#101828]">{item.label}</p>
                    <p className="mt-0.5 text-xs leading-4 text-[#667085]">
                      {STEP_COPY[index]}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        </aside>

        <section className="rounded-2xl border border-[#E4E7EC] bg-white p-6">
          {step === 1 ? (
            <CountriesStep
              catalog={catalog}
              selected={selected}
              query={countryQuery}
              locked={setup.countries.map((country) => country.country)}
              onQuery={setCountryQuery}
              onToggle={(country) =>
                setSelected((current) =>
                  current.includes(country)
                    ? current.filter((item) => item !== country)
                    : [...current, country],
                )
              }
            />
          ) : null}
          {step === 2 ? (
            <EntitiesStep
              countries={setup.countries}
              catalog={catalog}
              drafts={entityDrafts}
              editingId={editingCountryId}
              onEdit={setEditingCountryId}
              onChange={(countryId, field, value) =>
                setEntityDrafts((current) => ({
                  ...current,
                  [countryId]: { ...current[countryId], [field]: value },
                }))
              }
            />
          ) : null}
          {step === 3 ? (
            <SchedulesStep
              setup={setup}
              editingCountryId={editingScheduleCountryId}
              busy={busy}
              onEdit={setEditingScheduleCountryId}
              onSaved={async () => {
                await onRefresh();
              }}
              setBusy={setBusy}
            />
          ) : null}
          {step === 4 ? (
            <AssignmentStep
              assignment={assignment}
              busy={busy}
              setBusy={setBusy}
              onRefresh={onRefresh}
            />
          ) : null}
          {step === 5 ? (
            <StatutoryStep
              setup={setup}
              catalog={catalog}
              assignment={assignment}
              obligations={obligations}
              busy={busy}
              setBusy={setBusy}
              onRefresh={onRefresh}
            />
          ) : null}
          {step === 6 ? (
            <ReviewStep
              setup={setup}
              catalog={catalog}
              assignment={assignment}
              obligations={obligations}
              onEdit={onStep}
            />
          ) : null}

          <div className="mt-6 flex items-center justify-between border-t border-[#F2F4F7] pt-4">
            <p className="flex items-center gap-2 text-xs text-[#667085]">
              <Check className="h-3.5 w-3.5 text-[#12B76A]" />
              Progress saves automatically
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="bg-white"
                disabled={busy || step === 1}
                onClick={() => onStep(step - 1)}
              >
                Back
              </Button>
              {step < 6 ? (
                <Button
                  className="bg-[#0052FF] text-white hover:bg-[#0041CC]"
                  disabled={busy}
                  onClick={() => {
                    if (step === 1) void continueFromCountries();
                    else if (step === 2) void continueFromEntities();
                    else
                      void run(async () => {
                        const next = await onRefresh();
                        const current = next.progress.steps.find(
                          (item) => item.step === step,
                        );
                        if (current?.status !== "DONE") {
                          toast.error("Finish this step before continuing.");
                          return;
                        }
                        onStep(step + 1);
                      });
                  }}
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Continue
                </Button>
              ) : (
                <Button
                  className="bg-[#0052FF] text-white hover:bg-[#0041CC]"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const next = await onRefresh();
                      if (!next.review.ready) {
                        toast.error("Finish the setup steps before activating payroll.");
                        return;
                      }
                      await activatePayrollSetup();
                      const activated = await onRefresh();
                      if (!activated.activatedAt) {
                        toast.error("Payroll setup could not be activated.");
                        return;
                      }
                      onActivated();
                    })
                  }
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Activate payroll
                </Button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function CountriesStep({
  catalog,
  selected,
  query,
  locked,
  onQuery,
  onToggle,
}: {
  catalog: PayrollCatalog;
  selected: string[];
  query: string;
  locked: string[];
  onQuery: (value: string) => void;
  onToggle: (country: string) => void;
}) {
  const countries = catalog.countries.filter((country) => {
    const haystack = `${country.country} ${country.currencyName} ${country.currencyCode}`.toLowerCase();
    return haystack.includes(query.trim().toLowerCase());
  });

  return (
    <div>
      <p className="text-sm font-medium text-[#155EEF]">Step 1 of 6</p>
      <h2 className="mt-1 text-xl font-semibold text-[#101828]">Payroll countries</h2>
      <p className="mt-1 text-sm text-[#667085]">
        Choose the countries where your company employs people and needs to run payroll. You can add more countries later.
      </p>
      <div className="relative mt-5">
        <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
        <Input
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search countries or currencies"
          className="h-11 rounded-lg border-[#E4E7EC] pl-9"
        />
      </div>
      <div className="mt-5 flex items-center justify-between">
        <p className="text-sm font-medium text-[#101828]">Supported countries</p>
        <p className="text-sm font-medium text-[#155EEF]">{selected.length} selected</p>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {countries.map((country) => (
          <CountryCard
            key={country.country}
            country={country}
            selected={selected.includes(country.country)}
            locked={locked.includes(country.country)}
            onToggle={() => onToggle(country.country)}
          />
        ))}
      </div>
      <div className="mt-4 flex gap-2 rounded-lg bg-[#EFF4FF] px-3 py-3 text-sm text-[#175CD3]">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Hiring somewhere that isn&apos;t listed? Pay people there as contractors from the Team page — they don&apos;t need a payroll country.
        </p>
      </div>
    </div>
  );
}

function CountryCard({
  country,
  selected,
  locked,
  onToggle,
}: {
  country: CatalogCountry;
  selected: boolean;
  locked: boolean;
  onToggle: () => void;
}) {
  const comingSoon = country.status === "COMING_SOON";
  return (
    <button
      type="button"
      disabled={comingSoon || locked}
      onClick={onToggle}
      className={`rounded-xl border p-4 text-left ${
        selected
          ? "border-[#155EEF] bg-[#F5F8FF]"
          : "border-[#E4E7EC] bg-white"
      } ${comingSoon ? "opacity-70" : ""}`}
    >
      <div className="flex items-start justify-between">
        <Flag country={country.country} />
        <span
          className={`flex h-4 w-4 items-center justify-center rounded border ${
            selected ? "border-[#155EEF] bg-[#155EEF] text-white" : "border-[#D0D5DD] bg-white"
          }`}
        >
          {selected ? <Check className="h-3 w-3" /> : null}
        </span>
      </div>
      <p className="mt-3 font-semibold text-[#101828]">{country.country}</p>
      <p className="text-sm text-[#667085]">
        {country.currencyCode} · {country.currencyName}
      </p>
      <span
        className={`mt-3 inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
          comingSoon
            ? "bg-[#F2F4F7] text-[#667085]"
            : "bg-[#ECFDF3] text-[#027A48]"
        }`}
      >
        {comingSoon ? "Coming soon" : "Supported"}
      </span>
    </button>
  );
}

function EntitiesStep({
  countries,
  catalog,
  drafts,
  editingId,
  onEdit,
  onChange,
}: {
  countries: SetupCountry[];
  catalog: PayrollCatalog;
  drafts: Record<string, Record<string, string>>;
  editingId: string | null;
  onEdit: (id: string) => void;
  onChange: (countryId: string, field: string, value: string) => void;
}) {
  return (
    <div>
      <p className="text-sm font-medium text-[#155EEF]">Step 2 of 6</p>
      <h2 className="mt-1 text-xl font-semibold text-[#101828]">Legal entities</h2>
      <p className="mt-1 text-sm text-[#667085]">
        Add the registered business entity that employs people in each payroll country. These details appear on payslips and statutory filings.
      </p>
      <div className="mt-5 space-y-4">
        {countries.map((country) => {
          const fields =
            catalog.countries.find((item) => item.country === country.country)
              ?.entityFields ?? [];
          const draft = drafts[country.id] ?? {};
          const missing = fields.filter((field) => !(draft[field.field] ?? "").trim()).length;
          const editing = editingId === country.id || missing > 0;
          return (
            <div
              key={country.id}
              className={`rounded-xl border p-4 ${
                editing ? "border-[#155EEF]" : "border-[#E4E7EC]"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Flag country={country.country} />
                  <div>
                    <p className="font-semibold text-[#101828]">
                      {draft.legalEntityName || country.legalEntityName || country.country}
                    </p>
                    <p className="text-sm text-[#667085]">
                      {country.country}
                      {country.employeeCount != null
                        ? ` · ${country.employeeCount} employees`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusPill
                    tone={missing > 0 ? "warning" : "success"}
                    label={
                      missing > 0
                        ? `${missing} field${missing === 1 ? "" : "s"} missing`
                        : "Complete"
                    }
                  />
                  <button
                    type="button"
                    className="text-sm font-medium text-[#155EEF]"
                    onClick={() => onEdit(country.id)}
                  >
                    Edit
                  </button>
                </div>
              </div>
              {editing ? (
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {fields.map((field) => (
                    <label key={field.field} className="block text-sm">
                      <span className="font-medium text-[#344054]">{field.label}</span>
                      <Input
                        value={draft[field.field] ?? ""}
                        onChange={(event) =>
                          onChange(country.id, field.field, event.target.value)
                        }
                        className="mt-1 h-10 rounded-lg border-[#E4E7EC]"
                      />
                    </label>
                  ))}
                </div>
              ) : (
                <div className="mt-4 grid gap-3 md:grid-cols-4">
                  {fields
                    .filter((field) => field.field !== "legalEntityName")
                    .map((field) => (
                      <div key={field.field}>
                        <p className="text-xs text-[#667085]">{field.label}</p>
                        <p className="mt-1 text-sm font-medium text-[#101828]">
                          {draft[field.field] || "—"}
                        </p>
                      </div>
                    ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function scheduleCountryId(schedule: SetupSchedule) {
  if (schedule.complianceCountryId) return schedule.complianceCountryId;
  if (schedule.complianceCountry && typeof schedule.complianceCountry === "object") {
    return schedule.complianceCountry.id;
  }
  return null;
}

function scheduleCountryName(schedule: SetupSchedule) {
  if (typeof schedule.complianceCountry === "string") return schedule.complianceCountry;
  if (schedule.complianceCountry && typeof schedule.complianceCountry === "object") {
    return schedule.complianceCountry.country;
  }
  return null;
}

function scheduleForCountry(country: SetupCountry, schedules: SetupSchedule[]) {
  return schedules.find(
    (schedule) =>
      schedule.setupManaged &&
      (scheduleCountryId(schedule) === country.id ||
        scheduleCountryName(schedule) === country.country),
  );
}

function scheduleConfigured(schedule: SetupSchedule | undefined) {
  return Boolean(
    schedule?.startDate &&
      schedule.cutoffDay &&
      schedule.processingDay &&
      schedule.paydayDay,
  );
}

function SchedulesStep({
  setup,
  editingCountryId,
  busy,
  onEdit,
  onSaved,
  setBusy,
}: {
  setup: PayrollSetup;
  editingCountryId: string | null;
  busy: boolean;
  onEdit: (id: string | null) => void;
  onSaved: () => Promise<void>;
  setBusy: (busy: boolean) => void;
}) {
  return (
    <div>
      <p className="text-sm font-medium text-[#155EEF]">Step 3 of 6</p>
      <h2 className="mt-1 text-xl font-semibold text-[#101828]">Payroll schedules</h2>
      <p className="mt-1 text-sm text-[#667085]">
        Set how often each group is paid and the dates that drive every run: when changes lock, when payroll is processed and when money lands.
      </p>
      <div className="mt-5 space-y-3">
        {setup.countries.map((country) => {
          const schedule = scheduleForCountry(country, setup.schedules);
          const configured = scheduleConfigured(schedule);
          if (editingCountryId === country.id) {
            return (
              <ScheduleEditor
                key={country.id}
                country={country}
                schedule={schedule}
                busy={busy}
                onSaved={async () => {
                  await onSaved();
                  onEdit(null);
                }}
                setBusy={setBusy}
              />
            );
          }
          return (
            <div
              key={country.id}
              className="flex items-center justify-between rounded-xl border border-[#E4E7EC] px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <Flag country={country.country} />
                <div>
                  <p className="font-medium text-[#101828]">
                    {schedule?.name || `${country.country} monthly`}
                  </p>
                  <p className="text-sm text-[#667085]">
                    {country.legalEntityName || country.country}
                    {schedule?.frequency ? ` · ${schedule.frequency === "WEEKLY" ? "Weekly" : "Monthly"}` : ""}
                    {schedule?.paydayDay ? ` · payday ${ordinal(schedule.paydayDay)}` : ""}
                    {country.employeeCount != null ? ` · ${country.employeeCount} people` : ""}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {configured ? <StatusPill tone="success" label="Configured" /> : null}
                <button
                  type="button"
                  className="text-sm font-medium text-[#155EEF]"
                  onClick={() => onEdit(country.id)}
                >
                  Edit
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ScheduleEditor({
  country,
  schedule,
  busy,
  onSaved,
  setBusy,
}: {
  country: SetupCountry;
  schedule?: SetupSchedule;
  busy: boolean;
  onSaved: () => Promise<void>;
  setBusy: (busy: boolean) => void;
}) {
  const [name, setName] = useState(
    schedule?.name || `${country.country} monthly`,
  );
  const [frequency, setFrequency] = useState<"WEEKLY" | "MONTHLY">(
    schedule?.frequency === "WEEKLY" ? "WEEKLY" : "MONTHLY",
  );
  const [startDate, setStartDate] = useState(dateInputValue(schedule?.startDate));
  const [cutoffDay, setCutoffDay] = useState(schedule?.cutoffDay ?? 20);
  const [processingDay, setProcessingDay] = useState(schedule?.processingDay ?? 24);
  const [paydayDay, setPaydayDay] = useState(schedule?.paydayDay ?? 28);
  const [startDateOpen, setStartDateOpen] = useState(false);
  const selectedStartDate = startDate ? parseISO(startDate) : undefined;
  const preview = schedule?.preview;

  const save = async () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      toast.error("Enter a schedule name.");
      return;
    }
    if (!isIsoDate(startDate)) {
      toast.error("Enter a valid start date.");
      return;
    }
    if (![cutoffDay, processingDay, paydayDay].every((day) => day >= 1 && day <= 28)) {
      toast.error("Cutoff, processing, and payday must be between 1 and 28.");
      return;
    }
    setBusy(true);
    try {
      if (schedule) {
        await updatePayrollSchedule(schedule.id, {
          name: trimmedName,
          startDate,
          frequency,
          cutoffDay,
          processingDay,
          paydayDay,
        });
      } else {
        await createPayrollSchedule({
          name: trimmedName,
          complianceCountryId: country.id,
          startDate,
          frequency,
          cutoffDay,
          processingDay,
          paydayDay,
        });
      }
      await onSaved();
      toast.success("Schedule saved");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#155EEF] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Flag country={country.country} />
          <div>
            <p className="font-semibold text-[#101828]">{name || `${country.country} monthly`}</p>
            <p className="text-sm text-[#667085]">
              {country.legalEntityName || country.country}
            </p>
          </div>
        </div>
        <StatusPill tone="info" label="Editing" />
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <label className="text-sm">
          <span className="font-medium text-[#344054]">Schedule name</span>
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1.5 h-10 rounded-lg border-[#E4E7EC]"
          />
        </label>
        <label className="text-sm">
          <span className="font-medium text-[#344054]">Legal entity</span>
          <Input
            readOnly
            value={country.legalEntityName || country.country}
            className="mt-1.5 h-10 rounded-lg border-[#E4E7EC] bg-[#F9FAFB]"
          />
        </label>
      </div>
      <p className="mt-4 text-sm font-medium text-[#344054]">Pay frequency</p>
      <div className="mt-2 grid grid-cols-2 rounded-lg bg-[#F2F4F7] p-1">
        {(["WEEKLY", "MONTHLY"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setFrequency(item)}
            className={`rounded-md py-2 text-sm font-medium ${
              frequency === item ? "bg-white text-[#101828] shadow-sm" : "text-[#667085]"
            }`}
          >
            {item === "WEEKLY" ? "Weekly" : "Monthly"}
          </button>
        ))}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <label className="text-sm">
          <span className="font-medium text-[#344054]">Start date</span>
          <Popover open={startDateOpen} onOpenChange={setStartDateOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                className="mt-1.5 flex h-10 w-full items-center justify-between rounded-lg border border-[#E4E7EC] bg-white px-3 text-sm"
              >
                <span className={startDate ? "text-[#101828]" : "text-[#98A2B3]"}>
                  {startDate ? displayDate(startDate) : "Pick a date"}
                </span>
                <CalendarIcon className="h-4 w-4 text-[#667085]" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-auto p-0">
              <Calendar
                mode="single"
                selected={selectedStartDate}
                onSelect={(date) => {
                  if (!date) return;
                  setStartDate(format(date, "yyyy-MM-dd"));
                  setStartDateOpen(false);
                }}
                autoFocus
                captionLayout="dropdown-years"
              />
            </PopoverContent>
          </Popover>
        </label>
        <DaySelect label="Payroll cutoff" value={cutoffDay} onChange={setCutoffDay} />
        <DaySelect label="Processing date" value={processingDay} onChange={setProcessingDay} />
        <DaySelect label="Payday" value={paydayDay} onChange={setPaydayDay} />
      </div>
      {preview ? (
        <div className="mt-4 grid gap-3 rounded-lg bg-[#F9FAFB] p-3 text-sm md:grid-cols-4">
          <PreviewBit label="Cutoff" value={preview.cutoff} hint="Changes lock" />
          <PreviewBit label="Processing" value={preview.processing} hint="Payslips generated" />
          <PreviewBit label="Funded by" value={preview.fundedBy} hint="Wallet must cover run" />
          <PreviewBit label="Payday" value={preview.payday} hint="Money lands" />
        </div>
      ) : null}
      {preview?.note ? (
        <p className="mt-2 text-xs text-[#667085]">{preview.note}</p>
      ) : null}
      <Button
        className="mt-4 bg-[#0052FF] text-white hover:bg-[#0041CC]"
        disabled={busy}
        onClick={() => void save()}
      >
        Save schedule
      </Button>
    </div>
  );
}

function StatusPill({
  tone,
  label,
}: {
  tone: "success" | "warning" | "info";
  label: string;
}) {
  const styles = {
    success: "bg-[#ECFDF3] text-[#027A48]",
    warning: "bg-[#FFFAEB] text-[#B54708]",
    info: "bg-[#EFF4FF] text-[#155EEF]",
  }[tone];
  const dot = {
    success: "bg-[#12B76A]",
    warning: "bg-[#F79009]",
    info: "bg-[#155EEF]",
  }[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${styles}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

function DaySelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="text-sm">
      <span className="font-medium text-[#344054]">{label}</span>
      <Select value={String(value)} onValueChange={(next) => onChange(Number(next))}>
        <SelectTrigger className="mt-1.5 h-10 w-full rounded-lg border-[#E4E7EC]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Array.from({ length: 28 }, (_, index) => index + 1).map((day) => (
            <SelectItem key={day} value={String(day)}>
              {ordinal(day)} of each month
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
}

function PreviewBit({
  label,
  value,
  hint,
}: {
  label: string;
  value: unknown;
  hint: string;
}) {
  return (
    <div>
      <p className="text-xs text-[#667085]">{label}</p>
      <p className="font-medium text-[#101828]">{formatPreviewDay(value)}</p>
      <p className="text-xs text-[#98A2B3]">{hint}</p>
    </div>
  );
}

function AssignmentStep({
  assignment,
  busy,
  setBusy,
  onRefresh,
}: {
  assignment: PayrollAssignment;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onRefresh: () => Promise<PayrollSetup>;
}) {
  const [filter, setFilter] = useState<"all" | "unassigned" | "assigned">("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkSchedule, setBulkSchedule] = useState("");
  const [page, setPage] = useState(1);
  const setupSchedules = assignment.schedules.filter((schedule) => schedule.setupManaged);

  const people = assignment.people.filter((person) => {
    const assigned = Boolean(person.setupPayrollGroupId);
    if (filter === "unassigned" && assigned) return false;
    if (filter === "assigned" && !assigned) return false;
    if (!query.trim()) return true;
    return person.name.toLowerCase().includes(query.trim().toLowerCase());
  });
  const pageCount = Math.max(1, Math.ceil(people.length / PAGE_SIZE));
  const rows = people.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const assign = async (teamIds: string[], payrollGroupId: string | null) => {
    setBusy(true);
    try {
      await assignPayrollPeople({ teamIds, payrollGroupId });
      await onRefresh();
      setSelected([]);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="text-sm font-medium text-[#155EEF]">Step 4 of 6</p>
      <h2 className="mt-1 text-xl font-semibold text-[#101828]">Employee assignment</h2>
      <p className="mt-1 text-sm text-[#667085]">
        Assign people from the Team directory to a payroll schedule. Only people on a schedule are included in payroll runs.
      </p>
      <div className="mt-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          {(
            [
              ["all", `All · ${assignment.total}`],
              ["unassigned", `Unassigned · ${assignment.unassigned}`],
              ["assigned", `Assigned · ${assignment.assigned}`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setFilter(id);
                setPage(1);
              }}
              className={`h-8 whitespace-nowrap rounded-lg px-3 text-sm font-medium ${
                filter === id
                  ? "bg-white text-[#101828] shadow-[0_1px_2px_rgba(16,24,40,0.06)] ring-1 ring-[#E4E7EC]"
                  : "text-[#667085]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
          <Input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Search people"
            className="h-9 w-52 rounded-lg border-[#E4E7EC] pl-9"
          />
        </div>
      </div>
      {selected.length > 0 ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-[#EFF4FF] px-4 py-2.5">
          <p className="text-sm font-medium text-[#175CD3]">
            {selected.length} selected
            <span className="ml-2 font-normal">Assign to</span>
          </p>
          <div className="ml-auto flex items-center gap-2">
            <Select value={bulkSchedule} onValueChange={setBulkSchedule}>
              <SelectTrigger className="h-9 w-48 rounded-lg border-[#E4E7EC] bg-white">
                <SelectValue placeholder="Choose schedule" />
              </SelectTrigger>
              <SelectContent>
                {setupSchedules.map((schedule) => (
                  <SelectItem key={schedule.id} value={schedule.id}>
                    {schedule.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              className="h-9 rounded-lg bg-[#0052FF] px-4 text-white hover:bg-[#0041CC]"
              disabled={busy || !bulkSchedule}
              onClick={() => void assign(selected, bulkSchedule)}
            >
              Apply
            </Button>
          </div>
        </div>
      ) : null}
      <div className="mt-4 overflow-x-auto rounded-xl border border-[#E4E7EC]">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-[#EAECF0] text-[11px] tracking-wide text-[#667085] uppercase">
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-[#D0D5DD]"
                  checked={rows.length > 0 && rows.every((row) => selected.includes(row.teamId))}
                  onChange={(event) =>
                    setSelected(event.target.checked ? rows.map((row) => row.teamId) : [])
                  }
                />
              </th>
              <th className="px-3 py-3 font-medium">Employee</th>
              <th className="px-3 py-3 font-medium">Country</th>
              <th className="px-3 py-3 font-medium">Entity</th>
              <th className="px-3 py-3 font-medium">Schedule</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((person) => (
              <PersonRow
                key={person.teamId}
                person={person}
                schedules={setupSchedules}
                checked={selected.includes(person.teamId)}
                disabled={busy}
                onCheck={(checked) =>
                  setSelected((current) =>
                    checked
                      ? [...current, person.teamId]
                      : current.filter((id) => id !== person.teamId),
                  )
                }
                onAssign={(scheduleId) => void assign([person.teamId], scheduleId)}
              />
            ))}
          </tbody>
        </table>
        <div className="flex items-center justify-between px-4 py-3 text-xs text-[#667085]">
          <span>
            Showing {rows.length} of {people.length} people
          </span>
          <span>
            {assignment.assigned} of {assignment.total} assigned
          </span>
        </div>
      </div>
      {pageCount > 1 ? (
        <div className="mt-2 flex justify-end gap-2">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            disabled={page >= pageCount}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function PersonRow({
  person,
  schedules,
  checked,
  disabled,
  onCheck,
  onAssign,
}: {
  person: AssignmentPerson;
  schedules: SetupSchedule[];
  checked: boolean;
  disabled: boolean;
  onCheck: (checked: boolean) => void;
  onAssign: (scheduleId: string | null) => void;
}) {
  const assigned = Boolean(person.setupPayrollGroupId);
  return (
    <tr className={`border-t border-[#F2F4F7] ${checked ? "bg-[#F5F8FF]" : "bg-white"}`}>
      <td className="px-4 py-3">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-[#D0D5DD]"
          checked={checked}
          onChange={(event) => onCheck(event.target.checked)}
        />
      </td>
      <td className="px-3 py-3">
        <div className="flex items-center gap-3">
          <EmployeeAvatar name={person.name} />
          <div className="min-w-0">
            <p className="truncate font-medium text-[#101828]">{person.name}</p>
            <p className="truncate text-xs text-[#667085]">{person.role}</p>
          </div>
        </div>
      </td>
      <td className="px-3 py-3">
        <span className="inline-flex items-center gap-2 text-[#344054]">
          <Flag country={person.country} />
          {person.country}
        </span>
      </td>
      <td className="px-3 py-3 text-[#344054]">{person.legalEntityName || "—"}</td>
      <td className="px-3 py-3">
        <Select
          value={person.setupPayrollGroupId ?? "none"}
          disabled={disabled}
          onValueChange={(value) => onAssign(value === "none" ? null : value)}
        >
          <SelectTrigger
            className={`h-9 w-44 rounded-lg bg-white ${
              assigned ? "border-[#E4E7EC]" : "border-[#FEC84B]"
            }`}
          >
            <SelectValue placeholder="Choose schedule" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Choose schedule</SelectItem>
            {schedules.map((schedule) => (
              <SelectItem key={schedule.id} value={schedule.id}>
                {schedule.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </td>
    </tr>
  );
}

function lineCategory(
  line: SetupObligation,
  template?: PayrollCatalog["templates"][number],
) {
  if (line.category) return line.category;
  return template?.items.find((item) => item.name === line.name)?.category ?? "CONTRIBUTION";
}

function lineRequired(
  line: SetupObligation,
  template?: PayrollCatalog["templates"][number],
) {
  if (line.required) return true;
  return Boolean(template?.items.find((item) => item.name === line.name)?.required);
}

function StatutoryToggle({
  on,
  disabled,
  onToggle,
}: {
  on: boolean;
  disabled?: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onToggle}
      className={`relative h-6 w-11 shrink-0 rounded-full ${on ? "bg-[#0052FF]" : "bg-[#E4E7EC]"} ${
        disabled ? "opacity-60" : ""
      }`}
      aria-pressed={on}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${
          on ? "left-5" : "left-0.5"
        }`}
      />
    </button>
  );
}

function StatutoryCountryCard({
  countryName,
  lines,
  template,
  busy,
  readOnly,
  onToggle,
}: {
  countryName: string;
  lines: SetupObligation[];
  template?: PayrollCatalog["templates"][number];
  busy: boolean;
  readOnly?: boolean;
  onToggle: (line: SetupObligation, enabled: boolean) => void;
}) {
  const incomeTax = lines.filter((line) => lineRequired(line, template) || /paye/i.test(line.name));
  const contributions = lines.filter(
    (line) =>
      !incomeTax.includes(line) && lineCategory(line, template) !== "EXEMPTION",
  );
  const exemptions = lines.filter((line) => lineCategory(line, template) === "EXEMPTION");

  if (lines.length === 0) {
    return (
      <div className="mt-5 rounded-xl border border-[#E4E7EC] p-4 text-sm text-[#667085]">
        {template
          ? "Loading this country's statutory card."
          : "No statutory template for this country. Add the obligations yourself."}
      </div>
    );
  }

  return (
    <div className="mt-5 space-y-5">
      {incomeTax.map((line) => (
        <div key={line.id} className="rounded-xl border border-[#E4E7EC] p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <p className="font-semibold text-[#101828]">{line.name}</p>
                {lineRequired(line, template) ? (
                  <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-xs font-medium text-[#027A48]">
                    Required
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-[#667085]">{line.rateLabel}</p>
            </div>
            <StatutoryToggle
              on={line.enabled !== false}
              disabled={busy || readOnly || lineRequired(line, template)}
              onToggle={() => onToggle(line, line.enabled === false)}
            />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <p className="text-xs text-[#667085]">Remitted to</p>
              <p className="mt-1 text-sm font-medium text-[#101828]">{line.authority || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-[#667085]">Filing</p>
              <p className="mt-1 text-sm font-medium text-[#101828]">{line.frequencyLabel}</p>
            </div>
            <div>
              <p className="text-xs text-[#667085]">Tax-free band</p>
              <p className="mt-1 text-sm font-medium text-[#101828]">{line.dueRule}</p>
            </div>
          </div>
        </div>
      ))}

      {contributions.length > 0 ? (
        <div>
          <div className="grid grid-cols-[minmax(0,1.4fr)_110px_minmax(0,1fr)_44px] gap-3 px-1 text-[11px] font-medium tracking-wide text-[#667085] uppercase">
            <span>Deduction / contribution</span>
            <span>Paid by</span>
            <span>Rate</span>
            <span />
          </div>
          <div className="mt-2 divide-y divide-[#F2F4F7] rounded-xl border border-[#E4E7EC]">
            {contributions.map((line) => (
              <div
                key={line.id}
                className="grid grid-cols-[minmax(0,1.4fr)_110px_minmax(0,1fr)_44px] items-center gap-3 px-4 py-3"
              >
                <div>
                  <p className="font-medium text-[#101828]">{line.name}</p>
                  <p className="text-xs text-[#667085]">{line.dueRule}</p>
                </div>
                <span
                  className={`inline-flex w-fit rounded-full px-2 py-0.5 text-xs font-medium ${
                    line.paidBy.toLowerCase() === "employer"
                      ? "bg-[#F2F4F7] text-[#344054]"
                      : "bg-[#EFF4FF] text-[#175CD3]"
                  }`}
                >
                  {line.paidBy}
                </span>
                <p className="text-sm text-[#344054]">{line.rateLabel}</p>
                <StatutoryToggle
                  on={line.enabled !== false}
                  disabled={busy || readOnly || lineRequired(line, template)}
                  onToggle={() => onToggle(line, line.enabled === false)}
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {exemptions.length > 0 ? (
        <div>
          <p className="text-[11px] font-medium tracking-wide text-[#667085] uppercase">
            Exemptions & reliefs
          </p>
          <div className="mt-2 divide-y divide-[#F2F4F7] rounded-xl border border-[#E4E7EC]">
            {exemptions.map((line) => (
              <div key={line.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div>
                  <p className="font-medium text-[#101828]">{line.name}</p>
                  <p className="text-xs text-[#667085]">
                    {[line.rateLabel, line.dueRule].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <StatutoryToggle
                  on={line.enabled !== false}
                  disabled={busy || readOnly}
                  onToggle={() => onToggle(line, line.enabled === false)}
                />
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <p className="sr-only">{countryName}</p>
    </div>
  );
}

function StatutoryStep({
  setup,
  catalog,
  assignment,
  obligations,
  busy,
  setBusy,
  onRefresh,
}: {
  setup: PayrollSetup;
  catalog: PayrollCatalog;
  assignment: PayrollAssignment;
  obligations: ComplianceObligationGroup[];
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onRefresh: () => Promise<PayrollSetup>;
}) {
  const orderedCountries = [...setup.countries].sort((a, b) => {
    const aIndex = catalog.countries.findIndex((item) => item.country === a.country);
    const bIndex = catalog.countries.findIndex((item) => item.country === b.country);
    return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex);
  });
  const [countryName, setCountryName] = useState(orderedCountries[0]?.country ?? "");
  const reviewing = countryName === "Review";
  const country = setup.countries.find((item) => item.country === countryName);
  const group = obligations.find((item) => item.country === countryName);
  const lines = obligationLines(group).map((line) => ({
    id: line.id,
    name: line.name,
    paidBy: line.paidBy,
    authority: line.authority,
    rateLabel: line.rateLabel,
    frequencyLabel: line.frequencyLabel,
    dueRule: line.dueRule,
    enabled: line.enabled,
  }));
  const template = catalog.templates.find((item) => item.country === countryName);
  const missingPension = assignment.people.filter(
    (person) => person.country === "Nigeria" && !person.pensionIdentificationNumber,
  );

  useEffect(() => {
    let cancelled = false;
    const applyMissing = async () => {
      const pending = setup.countries.filter((item) => {
        const itemTemplate = catalog.templates.find((entry) => entry.country === item.country);
        const itemLines = obligationLines(
          obligations.find((entry) => entry.country === item.country),
        );
        return Boolean(itemTemplate) && itemLines.length === 0;
      });
      if (pending.length === 0) return;
      setBusy(true);
      try {
        for (const item of pending) {
          if (cancelled) return;
          await applyPayrollTemplate(item.id, {
            version: "2026.1",
            effectiveFrom: todayIso(),
          });
        }
        if (!cancelled) await onRefresh();
      } catch (error) {
        if (!cancelled) toast.error(errorMessage(error));
      } finally {
        if (!cancelled) setBusy(false);
      }
    };
    void applyMissing();
    return () => {
      cancelled = true;
    };
  }, [catalog.templates, obligations, onRefresh, setBusy, setup.countries]);

  const toggle = async (line: SetupObligation, enabled: boolean) => {
    setBusy(true);
    try {
      await updatePayrollObligation(line.id, enabled);
      await onRefresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="text-sm font-medium text-[#0052FF]">Step 5 of 6</p>
      <h2 className="mt-1 text-xl font-semibold text-[#101828]">Statutory configuration</h2>
      <p className="mt-1 text-sm text-[#667085]">
        Helicode pre-fills each country&apos;s taxes and contributions. Review the rates, switch off anything that doesn&apos;t apply and add exemptions.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {orderedCountries.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setCountryName(item.country)}
            className={`inline-flex h-8 items-center gap-2 rounded-lg px-3 text-sm font-medium ${
              countryName === item.country
                ? "bg-[#EFF4FF] text-[#0052FF]"
                : "text-[#344054]"
            }`}
          >
            <Flag country={item.country} />
            {item.country}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setCountryName("Review")}
          className={`h-8 rounded-lg px-3 text-sm font-medium ${
            reviewing ? "bg-[#FFFAEB] text-[#B54708]" : "text-[#B54708]"
          }`}
        >
          Review
        </button>
      </div>

      {reviewing ? (
        <div className="mt-2 space-y-6">
          {orderedCountries.map((item) => (
            <div key={item.id}>
              <p className="mt-4 flex items-center gap-2 font-medium text-[#101828]">
                <Flag country={item.country} />
                {item.country}
              </p>
              <StatutoryCountryCard
                countryName={item.country}
                lines={obligationLines(
                  obligations.find((entry) => entry.country === item.country),
                ).map((line) => ({
                  id: line.id,
                  name: line.name,
                  paidBy: line.paidBy,
                  authority: line.authority,
                  rateLabel: line.rateLabel,
                  frequencyLabel: line.frequencyLabel,
                  dueRule: line.dueRule,
                  enabled: line.enabled,
                }))}
                template={catalog.templates.find((entry) => entry.country === item.country)}
                busy={busy}
                readOnly
                onToggle={() => undefined}
              />
            </div>
          ))}
        </div>
      ) : (
        <StatutoryCountryCard
          countryName={country?.country ?? countryName}
          lines={lines}
          template={template}
          busy={busy}
          onToggle={(line, enabled) => void toggle(line, enabled)}
        />
      )}

      {missingPension.length > 0 ? (
        <div className="mt-5 flex items-start gap-2 rounded-lg bg-[#FFFAEB] px-3 py-3 text-sm text-[#B54708]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            {missingPension.length}{" "}
            {missingPension.length === 1 ? "employee is" : "employees are"} missing a Pension ID.
            Payroll can still run — their pension is held until it&apos;s added.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function ReviewStep({
  setup,
  catalog,
  assignment,
  obligations,
  onEdit,
}: {
  setup: PayrollSetup;
  catalog: PayrollCatalog;
  assignment: PayrollAssignment;
  obligations: ComplianceObligationGroup[];
  onEdit: (step: number) => void;
}) {
  const review = setup.review;
  const setupSchedules = setup.schedules.filter((schedule) => schedule.setupManaged);
  const checks = setup.progress.steps.filter((item) => item.step < 6);
  const passed = checks.filter((item) => item.status === "DONE").length;
  const pensionWarnings = review.warnings.filter(
    (warning) => warningKind(warning) === "MISSING_PENSION_ID",
  );
  const walletWarning = review.warnings.find(
    (warning) => warningKind(warning) === "WALLET_SHORTFALL",
  );
  const warningCount =
    (pensionWarnings.length > 0 ? 1 : 0) +
    (review.fundingGap > 0 || walletWarning ? 1 : 0) +
    review.warnings.filter((warning) => {
      const kind = warningKind(warning);
      return kind !== "MISSING_PENSION_ID" && kind !== "WALLET_SHORTFALL";
    }).length;
  const paydayLabels = setupSchedules
    .map((schedule) => {
      const payday = formatPreviewDay(schedule.preview?.payday);
      return payday !== "—" ? payday : schedule.paydayDay ? `payday ${ordinal(schedule.paydayDay)}` : "";
    })
    .filter(Boolean);
  const firstPayday = setupSchedules
    .map((schedule) => previewDate(schedule.preview?.payday) || schedule.nextRunAt || "")
    .filter(Boolean)
    .sort()[0];
  const summaryCountries = [...setup.countries].sort((a, b) => {
    const aIndex = catalog.countries.findIndex((item) => item.country === a.country);
    const bIndex = catalog.countries.findIndex((item) => item.country === b.country);
    return (aIndex === -1 ? 99 : aIndex) - (bIndex === -1 ? 99 : bIndex);
  });

  return (
    <div>
      <p className="text-sm font-medium text-[#0052FF]">Step 6 of 6</p>
      <h2 className="mt-1 text-xl font-semibold text-[#101828]">Review setup</h2>
      <p className="mt-1 text-sm text-[#667085]">
        Check everything before you activate. You can still change any of this after payroll is live.
      </p>
      <div
        className={`mt-4 flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium ${
          review.ready ? "bg-[#ECFDF3] text-[#027A48]" : "bg-[#FFFAEB] text-[#B54708]"
        }`}
      >
        {review.ready ? <Check className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
        <span>
          {review.ready ? "Ready to activate" : "Finish the setup steps before activating payroll."}
          {` · ${passed} checks passed`}
          {warningCount > 0 ? `, ${warningCount} warning${warningCount === 1 ? "" : "s"}` : ""}
        </span>
      </div>
      <ul className="mt-4">
        <ReviewCheck
          done={setup.progress.steps.find((item) => item.step === 1)?.status === "DONE"}
          title={`${setup.countries.length} payroll ${setup.countries.length === 1 ? "country" : "countries"}`}
          detail={summaryCountries.map((country) => country.country).join(", ")}
        />
        <ReviewCheck
          done={setup.progress.steps.find((item) => item.step === 2)?.status === "DONE"}
          title={`${setup.countries.filter((country) => country.legalEntityName).length} legal ${
            setup.countries.filter((country) => country.legalEntityName).length === 1
              ? "entity"
              : "entities"
          }`}
          detail={
            setup.progress.steps.find((item) => item.step === 2)?.status === "DONE"
              ? "Registration and tax details complete"
              : "Fill the missing legal entity fields"
          }
        />
        <ReviewCheck
          done={setup.progress.steps.find((item) => item.step === 3)?.status === "DONE"}
          title={`${setupSchedules.length} payroll ${setupSchedules.length === 1 ? "schedule" : "schedules"}`}
          detail={
            paydayLabels.length
              ? `Next paydays ${paydayLabels.join(", ")}`
              : "Add cutoff, processing, and payday for each country"
          }
        />
        <ReviewCheck
          done={setup.progress.steps.find((item) => item.step === 4)?.status === "DONE"}
          title={`${setup.assignment.assigned} of ${setup.assignment.inPayrollCountries} employees assigned`}
          detail={
            setup.progress.steps.find((item) => item.step === 4)?.status === "DONE"
              ? "Everyone in a payroll country has a schedule"
              : `${setup.assignment.unassigned} still need a schedule`
          }
        />
        {pensionWarnings.length > 0 ? (
          <ReviewCheck
            warning
            title={`${pensionWarnings.length} employee${pensionWarnings.length === 1 ? "" : "s"} missing a Pension ID`}
            detail="Pension is held until it's added"
            action={
              <Link
                href="/dashboard/team"
                className="shrink-0 text-sm font-medium text-[#0052FF] hover:text-[#0041CC]"
              >
                Fix
              </Link>
            }
          />
        ) : null}
        {review.fundingGap > 0 || walletWarning ? (
          <ReviewCheck
            warning
            title={`Payroll wallet needs ${money(review.fundingGap, review.salaryCurrency)}`}
            detail={`Fund by the next processing date so payday can run on time`}
            action={
              <Link
                href="/dashboard/accounts"
                className="shrink-0 whitespace-nowrap text-sm font-medium text-[#0052FF] hover:text-[#0041CC]"
              >
                Fund wallet
              </Link>
            }
          />
        ) : null}
      </ul>
      <div className="mt-5 rounded-xl border border-[#E4E7EC] px-4 py-3">
        <div className="flex items-center justify-between pb-3">
          <p className="text-xs font-medium tracking-wide text-[#667085] uppercase">
            Configuration summary
          </p>
          <button
            type="button"
            className="text-sm font-medium text-[#0052FF]"
            onClick={() => onEdit(5)}
          >
            Edit
          </button>
        </div>
        <div>
          {summaryCountries.map((country) => {
            const schedule = scheduleForCountry(country, setup.schedules);
            const people = assignment.people.filter(
              (person) => person.setupPayrollGroupId === schedule?.id,
            ).length;
            const lines = obligationLines(
              obligations.find((item) => item.country === country.country),
            ).filter((line) => line.enabled !== false);
            return (
              <div
                key={country.id}
                className="grid gap-1 border-t border-[#EAECF0] py-3 sm:grid-cols-[88px_minmax(0,1fr)]"
              >
                <p className="font-medium text-[#101828]">{country.country}</p>
                <p className="text-sm text-[#667085]">
                  {[
                    country.legalEntityName,
                    schedule?.name,
                    `${people} ${people === 1 ? "person" : "people"}`,
                    ...lines.map((line) => `${line.name} ${line.rateLabel}`),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between rounded-xl bg-[#EFF4FF] px-4 py-3">
        <div className="flex items-start gap-3">
          <CalendarIcon className="mt-0.5 h-5 w-5 text-[#0052FF]" />
          <div>
            <p className="font-medium text-[#101828]">
              First payroll
              {firstPayday
                ? ` · ${new Date(firstPayday).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}`
                : ""}
            </p>
            <p className="text-sm text-[#667085]">
              {setup.assignment.assigned} people across {setupSchedules.length}{" "}
              {setupSchedules.length === 1 ? "schedule" : "schedules"} · gross pay
            </p>
          </div>
        </div>
        <p className="text-xl font-semibold text-[#0052FF]">
          {money(review.salaryTotal, review.salaryCurrency)}
        </p>
      </div>
    </div>
  );
}

function ReviewCheck({
  done,
  warning,
  title,
  detail,
  action,
}: {
  done?: boolean;
  warning?: boolean;
  title: string;
  detail: string;
  action?: ReactNode;
}) {
  return (
    <li className="flex items-start justify-between gap-3 border-b border-[#EAECF0] py-3 last:border-b-0">
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-5 w-5 items-center justify-center rounded-full ${
            warning ? "bg-[#FFFAEB] text-[#B54708]" : done ? "bg-[#ECFDF3] text-[#12B76A]" : "bg-[#F2F4F7] text-[#98A2B3]"
          }`}
        >
          {warning ? <AlertCircle className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
        </span>
        <div>
          <p className="font-medium text-[#101828]">{title}</p>
          <p className="text-sm text-[#667085]">{detail}</p>
        </div>
      </div>
      {action}
    </li>
  );
}

function ActivatedView({
  setup,
  assignment,
  companyName,
  onBack,
  onOpenStep,
}: {
  setup: PayrollSetup;
  assignment: PayrollAssignment;
  companyName: string;
  onBack: () => void;
  onOpenStep: (step: number) => void;
}) {
  const schedules = setup.schedules.filter((schedule) => schedule.setupManaged);
  const members = useTeamStore((state) => state.members);
  const user = useAuthStore((state) => state.user);
  const missingPension = assignment.people.filter(
    (person) => person.country === "Nigeria" && !person.pensionIdentificationNumber,
  );
  const activatedBy =
    setup.activatedBy ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") ||
    "";
  const fundedBy = schedules
    .map((schedule) => previewDate(schedule.preview?.fundedBy) || previewDate(schedule.preview?.processing))
    .filter(Boolean)
    .sort()[0];
  const cutoff = schedules
    .map((schedule) => previewDate(schedule.preview?.cutoff))
    .filter(Boolean)
    .sort()[0];

  const scheduleTotal = (scheduleId: string) =>
    assignment.people
      .filter((person) => person.setupPayrollGroupId === scheduleId)
      .reduce((sum, person) => {
        const member = members.find((item) => item.id === person.teamId);
        if (!member) return sum;
        if (member.currency && member.currency !== "USD" && member.currency !== "USDC") {
          return sum;
        }
        return sum + (member.amount || 0);
      }, 0);

  return (
    <div className="px-6 py-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-[#667085]">
            Payroll <span className="px-1">›</span> Set up payroll
          </p>
          <h1 className="mt-1 text-[28px] font-semibold text-[#101828]">Set up payroll</h1>
        </div>
        <Button variant="outline" className="bg-white" onClick={onBack}>
          Save & exit
        </Button>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="h-fit rounded-2xl border border-[#E4E7EC] bg-white p-4">
          <div className="flex items-center justify-between text-sm">
            <p className="font-medium text-[#101828]">Setup progress</p>
            <p className="text-[#667085]">
              {setup.progress.total} of {setup.progress.total} complete
            </p>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#EAECF0]">
            <div className="h-full w-full bg-[#12B76A]" />
          </div>
          <ol className="mt-4">
            {setup.progress.steps.map((item, index) => {
              const last = index === setup.progress.steps.length - 1;
              return (
                <li key={item.step} className="flex gap-3">
                  <div className="flex w-6 shrink-0 flex-col items-center self-stretch">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#12B76A] text-white">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                    {last ? null : <span className="w-0.5 flex-1 bg-[#12B76A]" />}
                  </div>
                  <div className={last ? "pb-1" : "pb-4"}>
                    <p className="text-sm font-medium text-[#101828]">{item.label}</p>
                    <p className="mt-0.5 text-xs leading-4 text-[#667085]">{STEP_COPY[index]}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </aside>

        <section className="rounded-2xl border border-[#E4E7EC] bg-white p-6">
          <p className="text-sm font-medium text-[#0052FF]">Setup complete</p>
          <h2 className="mt-1 text-xl font-semibold text-[#101828]">Payroll is active</h2>
          <p className="mt-1 text-sm text-[#667085]">
            {companyName} is ready to run payroll
            {setup.countries.length
              ? ` in ${setup.countries.map((country) => country.country).join(" and ")}`
              : ""}
            . Here&apos;s what happens next.
          </p>
          <div className="mt-5 rounded-xl bg-[#ECFDF3] px-4 py-8 text-center">
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#12B76A] text-white">
              <Check className="h-5 w-5" />
            </span>
            <p className="mt-3 font-semibold text-[#101828]">Payroll activated</p>
            <p className="mt-1 text-sm text-[#027A48]">
              {setup.countries.length} countries · {setup.countries.length} entities ·{" "}
              {schedules.length} schedules · {setup.assignment.assigned} people
            </p>
          </div>

          <div className="mt-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium tracking-wide text-[#667085] uppercase">
                Upcoming runs
              </p>
              <Link href="/dashboard/payroll" className="text-sm font-medium text-[#0052FF]">
                View schedules
              </Link>
            </div>
            <div className="mt-2 divide-y divide-[#F2F4F7] rounded-xl border border-[#E4E7EC]">
              {schedules.map((schedule) => {
                const people = assignment.people.filter(
                  (person) => person.setupPayrollGroupId === schedule.id,
                ).length;
                const total = scheduleTotal(schedule.id);
                const needsFunding = setup.review.fundingGap > 0;
                return (
                  <div key={schedule.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <p className="font-medium text-[#101828]">{schedule.name}</p>
                      <p className="text-sm text-[#667085]">
                        {schedule.nextRunAt
                          ? new Date(schedule.nextRunAt).toLocaleDateString("en-GB", {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                            })
                          : "Next run not scheduled"}
                        {` · ${people} ${people === 1 ? "person" : "people"}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {needsFunding ? (
                        <StatusPill tone="warning" label="Needs funding" />
                      ) : null}
                      <p className="text-sm font-medium text-[#101828]">
                        {money(total, setup.review.salaryCurrency)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6">
            <p className="text-sm font-semibold text-[#101828]">Next steps</p>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-[#E4E7EC] p-4">
                <Wallet className="h-5 w-5 text-[#0052FF]" />
                <p className="mt-3 font-medium text-[#101828]">Fund payroll wallet</p>
                <p className="mt-1 text-sm text-[#667085]">
                  {setup.review.fundingGap > 0
                    ? `Add ${money(setup.review.fundingGap, setup.review.salaryCurrency)}`
                    : "The wallet covers the stored salary total"}
                  {fundedBy
                    ? ` by ${new Date(fundedBy).toLocaleDateString("en-GB", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })}`
                    : ""}
                  .
                </p>
                <Link
                  href="/dashboard/accounts"
                  className="mt-3 inline-flex h-9 items-center rounded-lg bg-[#0052FF] px-3 text-sm font-medium text-white"
                >
                  Fund wallet
                </Link>
              </div>
              <div className="rounded-xl border border-[#E4E7EC] p-4">
                <Mail className="h-5 w-5 text-[#0052FF]" />
                <p className="mt-3 font-medium text-[#101828]">Collect missing details</p>
                <p className="mt-1 text-sm text-[#667085]">
                  {missingPension.length} {missingPension.length === 1 ? "person needs" : "people still need"} a
                  Pension ID.
                </p>
                <Link
                  href="/dashboard/team"
                  className="mt-3 inline-flex h-9 items-center rounded-lg border border-[#D0D5DD] px-3 text-sm font-medium text-[#344054]"
                >
                  View team
                </Link>
              </div>
              <div className="rounded-xl border border-[#E4E7EC] p-4">
                <FileText className="h-5 w-5 text-[#0052FF]" />
                <p className="mt-3 font-medium text-[#101828]">Review first run</p>
                <p className="mt-1 text-sm text-[#667085]">
                  {cutoff
                    ? `Drafts open at cutoff on ${new Date(cutoff).toLocaleDateString("en-GB", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })} for approval.`
                    : "Open the schedule to review the first run."}
                </p>
                <button
                  type="button"
                  className="mt-3 inline-flex h-9 items-center rounded-lg border border-[#D0D5DD] px-3 text-sm font-medium text-[#344054]"
                  onClick={() => onOpenStep(3)}
                >
                  View schedule
                </button>
              </div>
            </div>
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-[#F2F4F7] pt-4">
            <p className="flex items-center gap-2 text-xs text-[#667085]">
              <Check className="h-3.5 w-3.5 text-[#12B76A]" />
              {setup.activatedAt
                ? `Activated ${new Date(setup.activatedAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}`
                : "Activated"}
              {activatedBy ? ` by ${activatedBy}` : ""}
            </p>
            <Link
              href="/dashboard/payroll"
              className="inline-flex h-10 items-center rounded-lg bg-[#0052FF] px-4 text-sm font-medium text-white"
            >
              Go to Payroll
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
