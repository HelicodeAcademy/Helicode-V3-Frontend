"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  File,
  Loader2,
  Plus,
  Search,
  Sparkles,
} from "lucide-react";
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
import { getCompanyDetails } from "@/lib/company-details";
import {
  approveComplianceVersion,
  createComplianceDocument,
  getComplianceAlerts,
  getComplianceCountry,
  getComplianceDocuments,
  getComplianceFilings,
  getComplianceObligations,
  getComplianceOverview,
  updateComplianceFiling,
  type ComplianceAlert,
  type ComplianceCountry,
  type ComplianceCountryDetail,
  type ComplianceDocument,
  type ComplianceDocumentType,
  type ComplianceFiling,
  type ComplianceObligationGroup,
  type ComplianceOverview,
} from "@/lib/compliance-service";
import {
  alertKindClass,
  alertKindLabel,
  alertTitle,
  documentTypeLabel,
  filingStatusClass,
  filingStatusLabel,
  formatDay,
  formatDayYear,
  formatMoney,
  formatMonthYear,
  registrationStatusClass,
  registrationStatusLabel,
  versionStatusClass,
  versionStatusLabel,
} from "@/components/tax-compliance/compliance-format";
import {
  CountryMark,
  countryCode,
} from "@/components/tax-compliance/country-mark";

type DeskTab =
  | "overview"
  | "countries"
  | "obligations"
  | "filings"
  | "documents"
  | "alerts";

const TABS: { id: DeskTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "countries", label: "Countries" },
  { id: "obligations", label: "Obligations" },
  { id: "filings", label: "Filings & remittances" },
  { id: "documents", label: "Documents" },
  { id: "alerts", label: "Alerts" },
];

export function ComplianceDesk() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<DeskTab>("overview");
  const [overview, setOverview] = useState<ComplianceOverview | null>(null);
  const [countryDetail, setCountryDetail] =
    useState<ComplianceCountryDetail | null>(null);
  const [obligations, setObligations] = useState<ComplianceObligationGroup[]>(
    [],
  );
  const [filings, setFilings] = useState<ComplianceFiling[]>([]);
  const [documents, setDocuments] = useState<ComplianceDocument[]>([]);
  const [alerts, setAlerts] = useState<ComplianceAlert[]>([]);
  const [selectedCountryId, setSelectedCountryId] = useState<string | null>(
    null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const company = await getCompanyDetails();
      if (company.complianceEnabled !== true) {
        setEnabled(false);
        setLoading(false);
        return;
      }
      setEnabled(true);
      const [
        overviewData,
        obligationData,
        filingData,
        documentData,
        alertData,
      ] = await Promise.all([
        getComplianceOverview(),
        getComplianceObligations(),
        getComplianceFilings(),
        getComplianceDocuments(),
        getComplianceAlerts(),
      ]);
      setOverview(overviewData);
      setObligations(obligationData);
      setFilings(filingData);
      setDocuments(documentData);
      setAlerts(alertData.length ? alertData : (overviewData.alerts ?? []));
      setSelectedCountryId(
        (current) => current ?? overviewData.countries[0]?.id ?? null,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load compliance.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selectedCountryId || tab !== "countries") return;
    let cancelled = false;
    void getComplianceCountry(selectedCountryId)
      .then((detail) => {
        if (!cancelled) setCountryDetail(detail);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(
            err instanceof Error ? err.message : "Could not load country.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedCountryId, tab]);

  const openCountry = (countryId: string) => {
    setSelectedCountryId(countryId);
    setTab("countries");
  };

  const remit = async (filing: ComplianceFiling) => {
    setBusyId(filing.id);
    try {
      await updateComplianceFiling(filing.id, { status: "REMITTED" });
      toast.success(`${filing.obligation} marked remitted.`);
      await load();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not remit filing.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const approve = async (versionId: string) => {
    setBusyId(versionId);
    try {
      await approveComplianceVersion(versionId);
      toast.success("Rule version approved.");
      await load();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not approve version.",
      );
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-[#667085]">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  if (enabled === false) {
    return (
      <div className="px-6 py-10">
        <p className="mt-2 max-w-xl mx-auto text-center text-sm text-[#667085]">
          Compliance and taxes are not enabled for this company.
        </p>
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="px-6 py-10">
        <p className="mt-2 text-sm text-[#B42318]">
          {error || "Could not load compliance."}
        </p>
        <Button className="mt-4" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  const alertCount = alerts.length;

  return (
    <div className="px-6 py-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {tab === "countries" && countryDetail ? (
            <p className="mb-2 text-sm text-[#667085]">
              Compliance & Taxes
              <span className="px-1.5">›</span>
              <span className="text-[#101828]">{countryDetail.country}</span>
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            {tab === "countries" && countryDetail ? (
              <CountryMark
                country={countryDetail.country}
                className="h-4 w-6"
              />
            ) : null}
            <h1 className="text-[28px] font-semibold tracking-tight text-[#101828]">
              {tab === "countries" && countryDetail
                ? countryDetail.country
                : "Compliance & Taxes"}
            </h1>
            {tab === "countries" &&
            countryDetail &&
            countryDetail.openAlertCount > 0 ? (
              <span className="rounded-full bg-[#FFFAEB] px-2 py-0.5 text-xs font-medium text-[#B54708]">
                Action needed
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-[#66748C]">
            {tab === "countries" && countryDetail
              ? `${countryDetail.legalEntityName || "No legal entity yet"} · ${countryDetail.employeeCount} employees`
              : "Track obligations in every payroll country. The rules here drive your payroll calculations."}
          </p>
        </div>
        <HeaderAction
          tab={tab}
          filings={filings}
          documents={documents}
          countries={overview.countries}
          selectedCountryId={selectedCountryId}
          onSelectCountry={setSelectedCountryId}
          onUploaded={() => void load()}
        />
      </div>

      <div className="mt-5 flex gap-6 border-b border-[#EAECF0]">
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`-mb-px flex items-center gap-1.5 border-b-2 pb-3 text-sm font-medium ${
                active
                  ? "border-[#0052FF] text-[#0C1424]"
                  : "border-transparent text-[#667085] hover:text-[#344054]"
              }`}
            >
              {item.label}
              {item.id === "alerts" && alertCount > 0 ? (
                <span className="rounded-full bg-[#FEF3F2] px-1.5 text-xs font-semibold text-[#B42318]">
                  {alertCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        {tab === "overview" && (
          <OverviewPanel
            overview={overview}
            alerts={alerts}
            onOpenCountry={openCountry}
            onOpenAlerts={() => setTab("alerts")}
            onOpenFilings={() => setTab("filings")}
          />
        )}
        {tab === "countries" && (
          <CountryPanel
            countries={overview.countries}
            detail={countryDetail}
            selectedCountryId={selectedCountryId}
            onSelectCountry={setSelectedCountryId}
            onOpenFilings={() => setTab("filings")}
          />
        )}
        {tab === "obligations" && (
          <ObligationsPanel groups={obligations} onOpenCountry={openCountry} />
        )}
        {tab === "filings" && (
          <FilingsPanel
            filings={filings}
            countries={overview.countries}
            busyId={busyId}
            onRemit={(filing) => void remit(filing)}
          />
        )}
        {tab === "documents" && (
          <DocumentsPanel
            documents={documents}
            countries={overview.countries}
          />
        )}
        {tab === "alerts" && (
          <AlertsPanel
            alerts={alerts}
            busyId={busyId}
            onApprove={(id) => void approve(id)}
            onRemit={(filingId) => {
              const filing = filings.find((item) => item.id === filingId);
              if (filing) void remit(filing);
            }}
          />
        )}
      </div>
    </div>
  );
}

function HeaderAction({
  tab,
  filings,
  countries,
  selectedCountryId,
  onSelectCountry,
  onUploaded,
}: {
  tab: DeskTab;
  filings: ComplianceFiling[];
  documents: ComplianceDocument[];
  countries: ComplianceCountry[];
  selectedCountryId: string | null;
  onSelectCountry: (id: string) => void;
  onUploaded: () => void;
}) {
  if (tab === "filings") {
    return (
      <Button
        variant="outline"
        className="bg-white"
        onClick={() => exportFilings(filings)}
      >
        <Download className="h-4 w-4" />
        Export
      </Button>
    );
  }
  if (tab === "documents") {
    return (
      <UploadDocumentButton
        countries={countries}
        filings={filings}
        onUploaded={onUploaded}
      />
    );
  }
  if (tab === "alerts") {
    return (
      <Button
        variant="outline"
        className="h-9 rounded-lg border-[#E4E7EC] bg-white text-sm font-medium text-[#344054] shadow-none"
        type="button"
      >
        <Sparkles className="h-4 w-4" />
        Alert settings
      </Button>
    );
  }
  if (tab === "countries") {
    return (
      <div className="flex items-center gap-2">
        <Select
          value={selectedCountryId ?? undefined}
          onValueChange={onSelectCountry}
        >
          <SelectTrigger className="h-9 w-40 rounded-lg border-[#E4E7EC] bg-white text-sm font-medium">
            <SelectValue placeholder="Switch country" />
          </SelectTrigger>
          <SelectContent>
            {countries.map((country) => (
              <SelectItem key={country.id} value={country.id}>
                <span className="flex items-center gap-2">
                  <CountryMark country={country.country} />
                  {country.country}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          className="h-9 rounded-lg bg-[#155EEF] px-3 text-sm font-medium text-white hover:bg-[#004EEB]"
          type="button"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-white" />
          Open statutory configuration
        </Button>
      </div>
    );
  }
  if (tab === "obligations") {
    return (
      <Button
        className="h-9 rounded-lg bg-[#155EEF] px-3 text-sm font-medium text-white hover:bg-[#004EEB]"
        type="button"
      >
        Open statutory configuration
      </Button>
    );
  }
  return (
    <Button variant="outline" className="bg-white" type="button">
      <Image
        src="/compliance/setup.png"
        alt="Sparkles"
        width={16}
        height={16}
      />
      Open payroll setup
    </Button>
  );
}

function OverviewPanel({
  overview,
  alerts,
  onOpenCountry,
  onOpenAlerts,
  onOpenFilings,
}: {
  overview: ComplianceOverview;
  alerts: ComplianceAlert[];
  onOpenCountry: (id: string) => void;
  onOpenAlerts: () => void;
  onOpenFilings: () => void;
}) {
  const status = overview.complianceStatus;
  const needsAttention = status.label === "NEEDS_ATTENTION";
  const dueCountries =
    overview.dueInNext7Days.countries.join(" and ") || "No countries";
  const onTime = overview.onTimeThisYear;
  const rule = overview.ruleUpdates.items[0];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Compliance status">
          <p
            className={`text-2xl font-semibold ${needsAttention ? "text-[#9A5B00]" : "text-[#027A48]"}`}
          >
            {needsAttention ? "Needs attention" : "On track"}
          </p>
          <p className="text-xs text-[#66748C]">
            {status.overdue} overdue · {status.dueToday} due today
          </p>
        </Metric>
        <Metric label="Due in next 7 days">
          <p className="text-2xl font-semibold text-[#0C1424]">
            {overview.dueInNext7Days.count} filings
          </p>
          <p className="text-xs text-[#66748C]">{dueCountries}</p>
        </Metric>
        <Metric label="On-time this year">
          <p className="text-2xl font-semibold text-[#0C1424]">
            {onTime.percent == null ? "—" : `${onTime.percent}%`}
          </p>
          <p className="text-xs text-[#66748C]">
            {onTime.onTime} of {onTime.total} filings
          </p>
        </Metric>
        <Metric label="Rule updates">
          <p className="text-2xl font-semibold text-[#0C1424]">
            {overview.ruleUpdates.count} to review
          </p>
          <p className="text-xs text-[#66748C]">
            {rule
              ? `${rule.summary || rule.version} · ${formatDayYear(rule.effectiveFrom)}`
              : "None waiting"}
          </p>
        </Metric>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {overview.countries.map((country) => (
          <article
            key={country.id}
            className="rounded-xl border border-[#E4E7EC] bg-white p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <CountryMark country={country.country} />
                <div>
                  <p className="text-sm font-semibold text-[#101828]">
                    {country.country}
                  </p>
                  <p className="text-xs text-[#667085]">
                    {country.legalEntityName || "Legal entity not set"} ·{" "}
                    {country.employeeCount} employees
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  country.openAlertCount > 0
                    ? "bg-[#FFFAEB] text-[#B54708]"
                    : "bg-[#ECFDF3] text-[#027A48]"
                }`}
              >
                {country.openAlertCount > 0 ? "Action needed" : "On track"}
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-xs text-[#667085]">Active rule version</dt>
                <dd className="mt-1 font-medium text-[#101828]">
                  {country.activeVersion?.version ?? "Not set"}
                </dd>
                <dd className="text-xs text-[#667085]">
                  {country.activeVersion
                    ? `since ${formatDayYear(country.activeVersion.effectiveFrom)}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#667085]">Next deadline</dt>
                <dd className="mt-1 font-medium text-[#101828]">
                  {country.nextDeadline?.obligation ?? "None"}
                </dd>
                <dd className="text-xs text-[#667085]">
                  {country.nextDeadline
                    ? formatDay(country.nextDeadline.dueOn)
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#667085]">Alerts</dt>
                <dd className="mt-1 font-medium text-[#101828]">
                  {country.openAlertCount} open
                </dd>
              </div>
            </dl>
            <div className="mt-4 flex items-center justify-between text-xs text-[#667085]">
              <span>
                {country.payrollGroups[0]
                  ? `Used by: ${country.payrollGroups[0].name}`
                  : "No payroll schedule yet"}
              </span>
              <button
                type="button"
                className="font-medium text-[#155EEF]"
                onClick={() => onOpenCountry(country.id)}
              >
                View {country.country} →
              </button>
            </div>
          </article>
        ))}
        {overview.unconfiguredCountries.map((country) => (
          <article
            key={country.country}
            className="rounded-xl border border-[#E4E7EC] bg-white p-4"
          >
            <p className="flex items-center gap-2 text-sm font-semibold text-[#101828]">
              <CountryMark country={country.country} />
              {country.country}
            </p>
            <p className="mt-1 text-sm text-[#667085]">
              {country.employeeCount} people are paid here and this country is
              not set up yet.
            </p>
          </article>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <section className="rounded-xl border border-[#E4E7EC] bg-white">
          <div className="flex items-center justify-between px-4 py-3">
            <div>
              <h2 className="text-sm font-semibold text-[#101828]">
                Upcoming deadlines
              </h2>
              <p className="text-xs text-[#667085]">
                Calculated from your payroll runs
              </p>
            </div>
            <button
              type="button"
              className="flex items-center gap-1 text-sm font-medium text-[#0052FF]"
              onClick={onOpenFilings}
            >
              All filings <ArrowRight className="h-4 w-4 text-[#0052FF]" />
            </button>
          </div>
          <FilingTable filings={overview.upcomingFilings} compact />
        </section>
        <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#101828]">
              Open alerts
            </h2>
            <button
              type="button"
              className="flex items-center gap-1 text-sm font-medium text-[#0052FF]"
              onClick={onOpenAlerts}
            >
              View all <ArrowRight className="h-4 w-4 text-[#0052FF]" />
            </button>
          </div>
          <ul className="mt-3 space-y-3">
            {alerts.length === 0 ? (
              <li className="text-sm text-[#667085]">No open alerts.</li>
            ) : (
              alerts.slice(0, 5).map((alert, index) => (
                <li key={`${alert.kind}-${index}`} className="text-sm">
                  <p className="font-medium text-[#101828]">
                    {alertTitle(alert)}
                  </p>
                  <p className="text-xs text-[#66748C]">
                    {[
                      alert.country,
                      alert.periodLabel,
                      alert.dueOn ? formatDay(alert.dueOn) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}

function CountryPanel({
  countries,
  detail,
  selectedCountryId,
  // onSelectCountry,
  onOpenFilings,
}: {
  countries: ComplianceCountry[];
  detail: ComplianceCountryDetail | null;
  selectedCountryId: string | null;
  onSelectCountry: (id: string) => void;
  onOpenFilings: () => void;
}) {
  if (countries.length === 0) {
    return <Empty text="No payroll countries are set up yet." />;
  }
  if (!detail || detail.id !== selectedCountryId) {
    return (
      <div className="flex justify-center py-16 text-[#667085]">
        <Loader2 className="h-5 w-5 animate-spin" />
      </div>
    );
  }

  const active =
    detail.versions?.find((version) => version.status === "ACTIVE") ??
    (detail.activeVersion
      ? {
          ...detail.activeVersion,
          status: detail.activeVersion.status ?? "ACTIVE",
          obligations: detail.activeVersion.obligations ?? [],
        }
      : null);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.8fr)]">
        <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#101828]">
              Active rule version{active ? ` · ${active.version}` : ""}
            </h2>
            <div className="flex items-center gap-3">
              {active?.status ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${versionStatusClass(active.status)}`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  {versionStatusLabel(active.status)}
                </span>
              ) : null}
              <button
                type="button"
                className="text-sm font-medium text-[#155EEF]"
              >
                Compare versions →
              </button>
            </div>
          </div>
          <p className="mt-1 text-xs text-[#667085]">
            {active
              ? `Effective ${formatDayYear(active.effectiveFrom)}`
              : "No active version yet."}
          </p>
          <ul className="mt-4 divide-y divide-[#F2F4F7]">
            {(active?.obligations ?? []).map((item) => (
              <li
                key={item.id || item.name}
                className="grid grid-cols-[140px_1fr] gap-3 py-2 text-sm"
              >
                <span className="font-medium text-[#101828]">{item.name}</span>
                <span className="text-[#475467]">
                  {item.rateLabel}
                  {item.paidBy ? ` · ${item.paidBy}` : ""}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-[#667085]">
            Edits are made in Payroll setup → Statutory configuration and create
            a new version.
          </p>
        </section>
        <section className="rounded-xl border border-[#E4E7EC] bg-white p-4">
          <h2 className="text-sm font-semibold text-[#101828]">
            Registrations
          </h2>
          <ul className="mt-3 space-y-3">
            {(detail.registrations ?? []).length === 0 ? (
              <li className="text-sm text-[#667085]">
                No registrations saved.
              </li>
            ) : (
              detail.registrations.map((item) => (
                <li
                  key={item.label}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-[#101828]">{item.label}</p>
                    <p className="text-xs text-[#667085]">
                      {item.reference ||
                        (item.expiresAt
                          ? `Expires ${formatDay(item.expiresAt)}`
                          : "—")}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${registrationStatusClass(item.status)}`}
                  >
                    {item.status === "EXPIRES" && item.expiresAt
                      ? `Expires ${formatDay(item.expiresAt)}`
                      : registrationStatusLabel(item.status)}
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>

      <section className="rounded-xl border border-[#E4E7EC] bg-white">
        <div className="px-4 py-3">
          <h2 className="text-sm font-semibold text-[#101828]">
            Rule version history
          </h2>
          <p className="text-xs text-[#667085]">
            Past runs keep the version they used.
          </p>
        </div>
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-[#667085]">
            <tr className="border-t border-[#F2F4F7]">
              <th className="px-4 py-2 font-medium">Version</th>
              <th className="px-4 py-2 font-medium">What changed</th>
              <th className="px-4 py-2 font-medium">Effective</th>
              <th className="px-4 py-2 font-medium">Runs</th>
              <th className="px-4 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {(detail.versions ?? []).map((version) => (
              <tr key={version.id} className="border-t border-[#F2F4F7]">
                <td className="px-4 py-3 font-medium text-[#101828]">
                  {version.version}
                </td>
                <td className="px-4 py-3 text-[#475467]">
                  {version.summary || "—"}
                </td>
                <td className="px-4 py-3 text-[#475467]">
                  {formatMonthYear(version.effectiveFrom)}
                </td>
                <td className="px-4 py-3 text-[#155EEF]">—</td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${versionStatusClass(version.status)}`}
                  >
                    {versionStatusLabel(version.status)}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="rounded-xl border border-[#E4E7EC] bg-white">
        <div className="flex items-center justify-between px-4 py-3">
          <h2 className="text-sm font-semibold text-[#101828]">
            Payroll obligations
          </h2>
          <button
            type="button"
            className="text-sm font-medium text-[0052FF]"
            onClick={onOpenFilings}
          >
            Filings <ArrowRight className="h-4 w-4 text-[#0052FF]" />
          </button>
        </div>
        <ul className="divide-y divide-[#F2F4F7]">
          {(detail.filings ?? []).slice(0, 6).map((filing) => (
            <li
              key={filing.id}
              className="flex items-center justify-between px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium text-[#101828]">
                  {filing.obligation}
                </p>
                <p className="text-xs text-[#667085]">
                  {formatMoney(filing.amount, filing.currency)} · due{" "}
                  {formatDay(filing.dueOn)}
                </p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${filingStatusClass(filing.status)}`}
              >
                {filingStatusLabel(filing.status)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function ObligationsPanel({
  groups,
  onOpenCountry,
}: {
  groups: ComplianceObligationGroup[];
  onOpenCountry: (id: string) => void;
}) {
  const [country, setCountry] = useState("all");
  const names = groups.map((group) => group.country);
  const visible =
    country === "all"
      ? groups
      : groups.filter((group) => group.country === country);

  if (groups.length === 0)
    return <Empty text="No statutory obligations yet." />;

  const obligationCount = visible.reduce(
    (total, group) =>
      total +
      (group.activeVersion?.obligations ?? group.obligations ?? []).length,
    0,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <FilterChip
            active={country === "all"}
            onClick={() => setCountry("all")}
          >
            All countries
          </FilterChip>
          {names.map((name) => (
            <FilterChip
              key={name}
              active={country === name}
              onClick={() => setCountry(name)}
            >
              <span className="inline-flex items-center gap-1.5">
                <CountryMark country={name} />
                {name}
              </span>
            </FilterChip>
          ))}
        </div>
        <p className="text-sm text-[#667085]">
          {obligationCount} obligations · from active rule versions
        </p>
      </div>
      <div className="flex items-start gap-2 rounded-lg border border-[#D1E0FF] bg-[#F5F8FF] px-3 py-2 text-sm text-[#344054]">
        <span className="mt-0.5 text-[#155EEF]">↻</span>
        <p>
          Rates and due dates are applied automatically in every payroll run.
          Changing one in Statutory configuration creates a new rule version
          with an effective date — runs before that date are unaffected.
        </p>
      </div>
      {visible.map((group) => {
        const rows =
          group.activeVersion?.obligations ?? group.obligations ?? [];
        return (
          <section
            key={group.countryId || group.country}
            className="rounded-xl border border-[#E4E7EC] bg-white"
          >
            <div className="flex items-center justify-between px-4 py-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold text-[#101828]">
                  <CountryMark country={group.country} />
                  {group.country}
                </h2>
                <p className="text-xs text-[#667085]">
                  {group.legalEntityName || "Legal entity not set"}
                  {group.activeVersion
                    ? ` · active rule version ${group.activeVersion.version}`
                    : ""}
                </p>
              </div>
              {group.countryId ? (
                <button
                  type="button"
                  className="text-sm font-medium text-[#155EEF]"
                  onClick={() => onOpenCountry(group.countryId!)}
                >
                  Country details →
                </button>
              ) : null}
            </div>
            <table className="w-full text-left text-sm">
              <thead className="border-t border-[#F2F4F7] text-xs text-[#667085]">
                <tr>
                  <th className="px-4 py-2 font-medium">Obligation</th>
                  <th className="px-4 py-2 font-medium">Paid by</th>
                  <th className="px-4 py-2 font-medium">Rate</th>
                  <th className="px-4 py-2 font-medium">Frequency · due</th>
                  <th className="px-4 py-2 font-medium">Rule</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id || row.name}
                    className="border-t border-[#F2F4F7]"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#101828]">{row.name}</p>
                      {row.authority ? (
                        <p className="text-xs text-[#667085]">
                          {row.authority}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <PaidByPill paidBy={row.paidBy} />
                    </td>
                    <td className="px-4 py-3 text-[#344054]">
                      {row.rateLabel}
                    </td>
                    <td className="px-4 py-3 text-[#344054]">
                      {row.frequencyLabel}
                      {row.dueRule ? ` · ${row.dueRule}` : ""}
                    </td>
                    <td className="px-4 py-3 text-[#155EEF]">
                      {group.activeVersion?.version ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}

function FilingsPanel({
  filings,
  countries,
  busyId,
  onRemit,
}: {
  filings: ComplianceFiling[];
  countries: ComplianceCountry[];
  busyId: string | null;
  onRemit: (filing: ComplianceFiling) => void;
}) {
  const [status, setStatus] = useState<"all" | "overdue" | "due" | "done">(
    "all",
  );
  const [countryId, setCountryId] = useState("all");
  const [runId, setRunId] = useState("all");
  const filtered = filings.filter((filing) => {
    if (countryId !== "all" && filing.countryId !== countryId) return false;
    if (runId !== "all" && filing.payrollRun?.id !== runId) return false;
    if (status === "overdue") return filing.status === "OVERDUE";
    if (status === "due")
      return filing.status === "DUE" || filing.status === "READY";
    if (status === "done") return filing.status === "REMITTED";
    return true;
  });
  const overdue = filings.filter((filing) => filing.status === "OVERDUE");
  const dueSoon = filings.filter(
    (filing) => filing.status === "DUE" || filing.status === "READY",
  );
  const remitted = filings.filter((filing) => filing.status === "REMITTED");

  const onTime = filings.filter((filing) => {
    if (filing.status !== "REMITTED" || !filing.remittedAt) return false;
    return (
      new Date(filing.remittedAt).getTime() <= new Date(filing.dueOn).getTime()
    );
  });
  const runs = Array.from(
    new Map(
      filings
        .filter((filing) => filing.payrollRun?.id)
        .map((filing) => [
          filing.payrollRun!.id,
          filing.payrollGroup?.name || filing.periodLabel,
        ]),
    ).entries(),
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-[#E4E7EC] bg-white sm:grid-cols-2 xl:grid-cols-4">
        <FilingStat
          label="Overdue"
          value={String(overdue.length)}
          note={
            overdue[0]
              ? `${formatMoney(overdue[0].amount, overdue[0].currency)} · ${overdue[0].obligation}`
              : "None"
          }
          valueClass="text-[#B42318]"
        />
        <FilingStat
          label="Due this week"
          value={String(dueSoon.length)}
          note={dueSoon[0]?.obligation ?? "None"}
        />
        <FilingStat
          label="Remitted"
          value={String(remitted.length)}
          note={
            remitted[0]
              ? `${formatMoney(remitted[0].amount, remitted[0].currency)} · ${remitted[0].obligation}`
              : "—"
          }
        />
        <FilingStat
          label="Filed on time"
          value={`${onTime.length} of ${filings.length}`}
          note={
            filings.length
              ? `${Math.round((onTime.length / filings.length) * 100)}% on-time rate`
              : "No filings yet"
          }
        />
      </div>
      <p className="text-xs text-[#667085]">
        How a filing moves: Calculated in run
        <span className="px-1 text-[#98A2B3]">›</span>
        Ready to remit
        <span className="px-1 text-[#98A2B3]">›</span>
        Remitted
        <span className="px-1 text-[#98A2B3]">›</span>
        <span className="text-[#027A48]">Filed · receipt saved</span>
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <FilterChip
            active={status === "all"}
            onClick={() => setStatus("all")}
          >
            All {filings.length}
          </FilterChip>
          <FilterChip
            active={status === "overdue"}
            onClick={() => setStatus("overdue")}
          >
            Overdue {overdue.length}
          </FilterChip>
          <FilterChip
            active={status === "due"}
            onClick={() => setStatus("due")}
          >
            Due soon {dueSoon.length}
          </FilterChip>
          <FilterChip
            active={status === "done"}
            onClick={() => setStatus("done")}
          >
            Done {remitted.length}
          </FilterChip>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={countryId} onValueChange={setCountryId}>
            <SelectTrigger className="h-9 w-36 rounded-lg border-[#E4E7EC] bg-white text-sm">
              <SelectValue placeholder="Country" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Country: All</SelectItem>
              {countries.map((country) => (
                <SelectItem key={country.id} value={country.id}>
                  {country.country}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={runId} onValueChange={setRunId}>
            <SelectTrigger className="h-9 w-44 rounded-lg border-[#E4E7EC] bg-white text-sm">
              <SelectValue placeholder="Runs" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Runs: All</SelectItem>
              {runs.map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <section className="rounded-xl border border-[#E4E7EC] bg-white">
        <FilingTable filings={filtered} busyId={busyId} onRemit={onRemit} />
      </section>
    </div>
  );
}

function documentSizeLabel(document: ComplianceDocument) {
  if (document.sizeLabel) return document.sizeLabel;
  if (document.sizeBytes == null) return "";
  if (document.sizeBytes < 1024) return `${document.sizeBytes} B`;
  return `${Math.max(1, Math.round(document.sizeBytes / 1024))} KB`;
}

function documentLinkLabel(document: ComplianceDocument) {
  if (document.linkedLabel) return document.linkedLabel;
  if (document.filing?.obligation && document.periodLabel) {
    return `${document.filing.obligation} · ${document.periodLabel}`;
  }
  return document.filing?.obligation || document.filing?.periodLabel || "";
}

function DocumentsPanel({
  documents,
  countries,
}: {
  documents: ComplianceDocument[];
  countries: ComplianceCountry[];
}) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"all" | ComplianceDocumentType>("all");
  const [countryId, setCountryId] = useState("all");
  const [page, setPage] = useState(1);
  const filtered = documents.filter((document) => {
    if (type !== "all" && document.type !== type) return false;
    if (countryId !== "all" && document.countryId !== countryId) return false;
    if (!query.trim()) return true;
    return document.name.toLowerCase().includes(query.trim().toLowerCase());
  });
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const rows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const start = rows.length === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = (page - 1) * pageSize + rows.length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-70">
          <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#98A2B3]" />
          <Input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Search documents"
            className="h-9 rounded-full border-[#E4E7EC] bg-white pl-9 text-sm shadow-none"
          />
        </div>
        {(
          [
            ["all", "All"],
            ["RECEIPT", "Receipts"],
            ["RETURN", "Returns"],
            ["CERTIFICATE", "Certificates"],
            ["RUN_REPORT", "Run reports"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setType(value);
              setPage(1);
            }}
            className={`h-9 rounded-full px-3.5 text-sm font-medium ${
              type === value
                ? "bg-[#101828] text-white"
                : "border border-[#E4E7EC] bg-white text-[#344054]"
            }`}
          >
            {label}
          </button>
        ))}
        <Select
          value={countryId}
          onValueChange={(value) => {
            setCountryId(value);
            setPage(1);
          }}
        >
          <SelectTrigger className="ml-auto h-9 w-37 rounded-lg border-[#E4E7EC] bg-white text-sm shadow-none">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Country: All</SelectItem>
            {countries.map((country) => (
              <SelectItem key={country.id} value={country.id}>
                {country.country}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <section className="overflow-hidden rounded-xl border border-[#E6E8EE] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-230 border-collapse text-left text-sm">
            <thead className="text-[11px] font-medium tracking-[0.04em] text-[#98A2B3] uppercase">
              <tr className="border-b border-[#EAECF0] bg-[#FBFCFE]">
                <th className="px-4 py-3 font-medium">Document</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Country</th>
                <th className="px-4 py-3 font-medium">Period</th>
                <th className="px-4 py-3 font-medium">Linked to</th>
                <th className="px-4 py-3 font-medium">Added</th>
                <th className="w-14 px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-[#667085]"
                  >
                    No documents yet.
                  </td>
                </tr>
              ) : (
                rows.map((document) => {
                  const linked = documentLinkLabel(document);
                  const size = documentSizeLabel(document);
                  return (
                    <tr key={document.id} className="border-t border-[#F2F4F7]">
                      <td className="px-4 py-3.5">
                        <div className="flex items-start gap-3">
                          <File
                            className="mt-0.5 h-5 w-5 shrink-0 text-[#98A2B3]"
                            strokeWidth={1.75}
                          />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-[#101828]">
                              {document.name}
                            </span>
                            <span className="mt-0.5 block text-xs text-[#98A2B3]">
                              {size}
                              {document.expiresAt ? (
                                <span className="text-[#B42318]">
                                  {size ? " · " : ""}
                                  Expires {formatDay(document.expiresAt)}
                                </span>
                              ) : null}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex rounded-md bg-[#F2F4F7] px-2 py-0.5 text-xs font-medium text-[#344054]">
                          {documentTypeLabel(document.type)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {document.country ? (
                          <span className="inline-flex items-center gap-1.5 text-sm text-[#344054]">
                            <CountryMark country={document.country} />
                            {countryCode(document.country)}
                          </span>
                        ) : (
                          <span className="text-[#98A2B3]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[#344054]">
                        {document.periodLabel || "—"}
                      </td>
                      <td className="px-4 py-3.5">
                        {linked ? (
                          <span className="font-medium text-[#155EEF]">
                            {linked}
                          </span>
                        ) : (
                          <span className="text-[#98A2B3]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="block text-[#101828]">
                          {formatDayYear(document.createdAt)}
                        </span>
                        {document.addedBy ? (
                          <span className="mt-0.5 block text-xs text-[#98A2B3]">
                            {document.addedBy}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        {document.url ? (
                          <a
                            href={document.url}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={`Download ${document.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E7EC] text-[#344054] hover:bg-[#F9FAFB]"
                          >
                            <Download className="h-4 w-4" />
                          </a>
                        ) : (
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E7EC] text-[#D0D5DD]">
                            <Download className="h-4 w-4" />
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[#F2F4F7] px-4 py-3 text-sm text-[#667085]">
          <span>
            Showing {start}–{end} of {filtered.length} documents
          </span>
          <PageNumbers
            page={page}
            pageCount={pageCount}
            onPageChange={setPage}
          />
        </div>
      </section>
      <p className="flex items-center gap-2 text-xs text-[#0B7A55]">
        <Check className="h-3.5 w-3.5" />
        <span className="text-[#66748C]">
          Receipts are saved automatically when you remit through Helicode.
          Documents are kept for at least 6 years.
        </span>
      </p>
    </div>
  );
}

function AlertsPanel({
  alerts,
  busyId,
  onApprove,
  onRemit,
}: {
  alerts: ComplianceAlert[];
  busyId: string | null;
  onApprove: (versionId: string) => void;
  onRemit: (filingId: string) => void;
}) {
  const [index, setIndex] = useState(0);
  const [group, setGroup] = useState<"all" | "deadline" | "rule" | "data">(
    "all",
  );
  const visible = alerts.filter((item) => {
    if (group === "deadline")
      return (
        item.severity === "DEADLINE" ||
        item.kind.startsWith("FILING") ||
        item.kind.includes("EXPIR")
      );
    if (group === "rule") return item.kind === "RULE_CHANGE";
    if (group === "data") return item.kind === "MISSING_PENSION_ID";
    return true;
  });
  const alert = visible[index] ?? null;
  if (alerts.length === 0) return <Empty text="No open alerts." />;

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div>
        <div className="mb-3 flex flex-wrap gap-2">
          {(
            [
              ["all", "All", alerts.length],
              [
                "deadline",
                "Deadlines",
                alerts.filter(
                  (item) =>
                    item.severity === "DEADLINE" ||
                    item.kind.startsWith("FILING") ||
                    item.kind.includes("EXPIR"),
                ).length,
              ],
              [
                "rule",
                "Rules",
                alerts.filter((item) => item.kind === "RULE_CHANGE").length,
              ],
              [
                "data",
                "Data",
                alerts.filter((item) => item.kind === "MISSING_PENSION_ID")
                  .length,
              ],
            ] as const
          ).map(([id, label, count]) => (
            <FilterChip
              key={id}
              active={group === id}
              onClick={() => {
                setGroup(id);
                setIndex(0);
              }}
            >
              {label} {count}
            </FilterChip>
          ))}
        </div>
        <div className="space-y-2">
          {visible.map((item, itemIndex) => (
            <button
              key={`${item.kind}-${item.filingId || item.versionId || itemIndex}`}
              type="button"
              onClick={() => setIndex(itemIndex)}
              className={`w-full rounded-xl border bg-white p-3 text-left ${
                itemIndex === index ? "border-[#155EEF]" : "border-[#E4E7EC]"
              }`}
            >
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${alertKindClass(item.kind)}`}
              >
                {alertKindLabel(item.kind)}
              </span>
              <p className="mt-2 text-sm font-semibold text-[#101828]">
                {alertTitle(item)}
              </p>
              <p className="mt-1 text-xs text-[#667085]">
                {[item.country, item.summary, item.periodLabel]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </button>
          ))}
        </div>
      </div>
      <section className="rounded-xl border border-[#E4E7EC] bg-white p-5">
        {!alert ? (
          <p className="text-sm text-[#667085]">No alerts in this group.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${alertKindClass(alert.kind)}`}
              >
                {alertKindLabel(alert.kind)}
              </span>
              {alert.country ? (
                <span className="text-xs text-[#667085]">
                  <CountryMark country={alert.country} /> {alert.country}
                </span>
              ) : null}
            </div>
            <h2 className="mt-3 text-xl font-semibold text-[#101828]">
              {alertTitle(alert)}
            </h2>
            {alert.summary ? (
              <p className="mt-2 text-sm text-[#475467]">{alert.summary}</p>
            ) : null}
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              {alert.version ? (
                <Detail label="Version" value={alert.version} />
              ) : null}
              {alert.effectiveFrom ? (
                <Detail
                  label="Effective"
                  value={formatDayYear(alert.effectiveFrom)}
                />
              ) : null}
              {alert.dueOn ? (
                <Detail label="Due" value={formatDayYear(alert.dueOn)} />
              ) : null}
              {alert.amount != null ? (
                <Detail
                  label="Amount"
                  value={formatMoney(alert.amount, alert.currency)}
                />
              ) : null}
              {alert.expiresAt ? (
                <Detail
                  label="Expires"
                  value={formatDayYear(alert.expiresAt)}
                />
              ) : null}
            </dl>
            {alert.members && alert.members.length > 0 ? (
              <ul className="mt-4 divide-y divide-[#F2F4F7] rounded-lg border border-[#E4E7EC]">
                {alert.members.map((member) => (
                  <li
                    key={member.teamId || member.name}
                    className="px-3 py-2 text-sm text-[#101828]"
                  >
                    {member.name}
                    <span className="ml-2 text-xs text-[#667085]">
                      {member.country}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              {alert.kind === "RULE_CHANGE" && alert.versionId ? (
                <Button
                  className="bg-[#155EEF] text-white hover:bg-[#004EEB]"
                  disabled={busyId === alert.versionId}
                  onClick={() => onApprove(alert.versionId!)}
                >
                  {busyId === alert.versionId ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )}
                  Approve & schedule
                </Button>
              ) : null}
              {alert.filingId && alert.kind !== "RULE_CHANGE" ? (
                <Button
                  className="bg-[#155EEF] text-white hover:bg-[#004EEB]"
                  disabled={busyId === alert.filingId}
                  onClick={() => onRemit(alert.filingId!)}
                >
                  Remit now
                </Button>
              ) : null}
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function FilingTable({
  filings,
  compact,
  busyId,
  onRemit,
}: {
  filings: ComplianceFiling[];
  compact?: boolean;
  busyId?: string | null;
  onRemit?: (filing: ComplianceFiling) => void;
}) {
  if (filings.length === 0) {
    return (
      <p className="px-4 py-6 text-sm text-[#667085] text-center">
        No filings in this view.
      </p>
    );
  }
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-xs text-[#667085]">
        <tr className="border-t border-[#F2F4F7]">
          <th className="px-4 py-2 font-medium">Obligation</th>
          <th className="px-4 py-2 font-medium">Country</th>
          {!compact ? (
            <th className="px-4 py-2 font-medium">Payroll run · rule</th>
          ) : (
            <th className="px-4 py-2 font-medium">Payroll run</th>
          )}
          <th className="px-4 py-2 font-medium">Amount</th>
          <th className="px-4 py-2 font-medium">Due</th>
          <th className="px-4 py-2 font-medium">Status</th>
          {!compact ? <th className="px-4 py-2" /> : null}
        </tr>
      </thead>
      <tbody>
        {filings.map((filing) => (
          <tr key={filing.id} className="border-t border-[#F2F4F7]">
            <td className="px-4 py-3">
              <p className="font-medium text-[#101828]">{filing.obligation}</p>
              <p className="text-xs text-[#667085]">{filing.periodLabel}</p>
            </td>
            <td className="px-4 py-3 text-[#344054]">
              <span className="inline-flex items-center gap-1.5">
                <CountryMark country={filing.country} />
                {compact ? countryCode(filing.country) : filing.country}
              </span>
            </td>
            <td className="px-4 py-3">
              <p className="font-medium text-[#155EEF]">
                {filing.payrollGroup?.name || "—"}
              </p>
              {!compact && filing.ruleVersionId ? (
                <p className="text-xs text-[#667085]">Rule on file</p>
              ) : null}
            </td>
            <td className="px-4 py-3 font-medium text-[#101828]">
              {formatMoney(filing.amount, filing.currency)}
            </td>
            <td
              className={`px-4 py-3 font-medium ${
                filing.status === "OVERDUE" || filing.status === "DUE"
                  ? "text-[#B42318]"
                  : "text-[#344054]"
              }`}
            >
              {formatDay(filing.dueOn)}
            </td>
            <td className="px-4 py-3">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${filingStatusClass(filing.status)}`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {filingStatusLabel(filing.status)}
              </span>
            </td>
            {!compact ? (
              <td className="px-4 py-3 text-right">
                <FilingAction
                  filing={filing}
                  busy={busyId === filing.id}
                  onRemit={onRemit}
                />
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function UploadDocumentButton({
  countries,
  filings,
  onUploaded,
}: {
  countries: ComplianceCountry[];
  filings: ComplianceFiling[];
  onUploaded: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState<ComplianceDocumentType>("RECEIPT");
  const [url, setUrl] = useState("");
  const [countryId] = useState(countries[0]?.id ?? "");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!name.trim()) {
      toast.error("Enter a document name.");
      return;
    }
    setSaving(true);
    try {
      await createComplianceDocument({
        name: name.trim(),
        type,
        ...(url.trim() ? { url: url.trim() } : {}),
        ...(countryId ? { countryId } : {}),
        ...(filings[0]
          ? { filingId: filings[0].id, periodLabel: filings[0].periodLabel }
          : {}),
      });
      toast.success("Document saved.");
      setOpen(false);
      setName("");
      setUrl("");
      onUploaded();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not save document.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <Button
        className="h-9 rounded-lg bg-[#155EEF] px-3.5 text-sm font-medium text-white hover:bg-[#004EEB]"
        onClick={() => setOpen(true)}
      >
        <Plus className="h-4 w-4" />
        Upload document
      </Button>
    );
  }

  return (
    <div className="w-full max-w-sm space-y-2 rounded-xl border border-[#E4E7EC] bg-white p-3">
      <Input
        value={name}
        onChange={(event) => setName(event.target.value)}
        placeholder="Document name"
      />
      <Input
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        placeholder="File URL"
      />
      <Select
        value={type}
        onValueChange={(value) => setType(value as ComplianceDocumentType)}
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="RECEIPT">Receipt</SelectItem>
          <SelectItem value="RETURN">Return</SelectItem>
          <SelectItem value="CERTIFICATE">Certificate</SelectItem>
          <SelectItem value="RUN_REPORT">Run report</SelectItem>
          <SelectItem value="RULE_RECORD">Rule record</SelectItem>
        </SelectContent>
      </Select>
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button
          className="bg-[#155EEF] text-white"
          disabled={saving}
          onClick={() => void save()}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Save
        </Button>
      </div>
    </div>
  );
}

function FilingStat({
  label,
  value,
  note,
  valueClass = "text-[#101828]",
}: {
  label: string;
  value: string;
  note: string;
  valueClass?: string;
}) {
  return (
    <div className="border-[#EEF0F4] px-5 py-4 xl:border-l xl:first:border-l-0">
      <p className="text-xs text-[#667085]">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${valueClass}`}>{value}</p>
      <p className="mt-1 text-xs text-[#667085]">{note}</p>
    </div>
  );
}

function FilingAction({
  filing,
  busy,
  onRemit,
}: {
  filing: ComplianceFiling;
  busy: boolean;
  onRemit?: (filing: ComplianceFiling) => void;
}) {
  if (filing.status === "REMITTED") {
    return (
      <span className="text-sm font-medium text-[#0052FF]">View receipt</span>
    );
  }
  if (filing.status === "SCHEDULED") {
    return <span className="text-sm font-medium text-[#344054]">Schedule</span>;
  }
  if (filing.status === "READY") {
    return (
      <Button
        size="sm"
        variant="outline"
        className="h-8 rounded-lg border-[#E4E7EC] bg-white"
        disabled={busy || !onRemit}
        onClick={() => onRemit?.(filing)}
      >
        Remit
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      className="h-8 rounded-lg bg-[#155EEF] px-3 text-white hover:bg-[#004EEB]"
      disabled={busy || !onRemit}
      onClick={() => onRemit?.(filing)}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      Remit now
    </Button>
  );
}

function PaidByPill({ paidBy }: { paidBy: string }) {
  const value = paidBy.toLowerCase();
  const both = value.includes("employee") && value.includes("employer");
  const employerOnly = value.includes("employer") && !both;
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
        both
          ? "border border-[#B2CCFF] bg-white text-[#155EEF]"
          : employerOnly
            ? "bg-[#F2F4F7] text-[#344054]"
            : "bg-[#EEF4FF] text-[#3538CD]"
      }`}
    >
      {paidBy}
    </span>
  );
}

function visiblePageNumbers(page: number, pageCount: number) {
  if (pageCount <= 4) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }
  if (page <= 2) return [1, 2, 3, pageCount];
  if (page >= pageCount - 1) {
    return [1, pageCount - 2, pageCount - 1, pageCount];
  }
  return [1, page - 1, page, page + 1, pageCount];
}

function PageNumbers({
  page,
  pageCount,
  onPageChange,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}) {
  const pages = visiblePageNumbers(page, pageCount);
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#667085] disabled:text-[#D0D5DD]"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        aria-label="Previous page"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      {pages.map((item, index) => {
        const previous = pages[index - 1];
        const current = item === page;
        return (
          <span key={item} className="flex items-center">
            {previous && item - previous > 1 ? (
              <span className="px-1.5 text-sm text-[#98A2B3]">...</span>
            ) : null}
            <button
              type="button"
              onClick={() => onPageChange(item)}
              aria-current={current ? "page" : undefined}
              className={
                current
                  ? "flex h-8 w-8 items-center justify-center rounded-lg bg-[#EEF4FF] text-sm font-semibold text-[#155EEF]"
                  : "flex h-8 min-w-8 items-center justify-center px-1 text-sm font-medium text-[#667085] hover:text-[#344054]"
              }
            >
              {item}
            </button>
          </span>
        );
      })}
      <button
        type="button"
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4E7EC] bg-white text-[#344054] disabled:text-[#D0D5DD]"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
        aria-label="Next page"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}

function Metric({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-[#E4E7EC] bg-white px-4 py-3">
      <p className="text-xs text-[#66748C]">{label}</p>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-sm font-medium ${
        active
          ? "bg-[#101828] text-white"
          : "bg-white text-[#344054] ring-1 ring-[#E4E7EC]"
      }`}
    >
      {children}
    </button>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-[#667085]">{label}</dt>
      <dd className="mt-1 font-medium text-[#101828]">{value}</dd>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-[#E4E7EC] bg-white px-4 py-10 text-center text-sm text-[#667085]">
      {text}
    </div>
  );
}

function exportFilings(filings: ComplianceFiling[]) {
  const header = [
    "Obligation",
    "Country",
    "Period",
    "Amount",
    "Currency",
    "Due",
    "Status",
  ];
  const lines = filings.map((filing) =>
    [
      filing.obligation,
      filing.country,
      filing.periodLabel,
      filing.amount ?? "",
      filing.currency,
      filing.dueOn,
      filing.status,
    ]
      .map((value) => `"${String(value).replaceAll('"', '""')}"`)
      .join(","),
  );
  const blob = new Blob([[header.join(","), ...lines].join("\n")], {
    type: "text/csv",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "compliance-filings.csv";
  link.click();
  URL.revokeObjectURL(url);
}
