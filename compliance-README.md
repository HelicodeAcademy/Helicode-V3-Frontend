# Compliance and taxes — Frontend Integration

Backend for three screens:

- The optional **Tax & compliance** step when adding or editing a person.
- The **Compliance & Taxes** desk: overview, countries, obligations, filings, documents, and alerts.
- The **payroll setup wizard** (countries, legal entities, schedules, assignment, statutory cards, review).

Nothing on pay-now or scheduled payroll changes. A missing pension ID does not block a salary run. This API does not calculate PAYE, pension, or any other statutory amount. The employer records the figure when they remit.

```json
{ "status": true, "statusCode": 200, "message": "…", "data": {} }
```

```http
Authorization: Bearer <employer or company-admin access token>
x-company-id: <companyId>
```

Dates are ISO 8601 in UTC. Country names use the catalog spelling (`Nigeria`, `Ghana`). `nigeria` is stored as `Nigeria`. A second row for the same country is rejected.

---

## Feature flag

The desk and the tax step stay hidden until the backend turns the flag on for that company.

| Caller | Where to read it |
| --- | --- |
| Employer | `complianceEnabled` on `GET /company/me` |
| Company admin | `complianceEnabled` on `GET /company-admins/auth/me`, and on `user` in the login response |

While it is `false`:

- Do not show the tax step or the Compliance & Taxes page.
- Every `/compliance` route, including payroll setup, returns **403** `"Compliance and taxes are not enabled."`
- Tax fields sent to add, edit, bulk add, or CSV are ignored and not saved.
- `GET /teams` does **not** include `taxProfile`. The rest of that response is unchanged.

While it is `true`, `GET /teams` adds `taxProfile` on each person (`null` when they skipped the step).

---

## Who can do what

Employers can do all of this. A company admin needs the permission below. `WRITE` includes read.

| Action | Permission |
| --- | --- |
| Read the desk | `VIEW_TRANSACTIONS` `READ` |
| Create countries, rules, filings, documents, schedules | `PAYROLL_GROUP_CREATE` `WRITE` |
| Add a person, including the tax step | `TEAM_INVITE` `WRITE` |
| Edit a person's tax step | `TEAM_INFO_UPDATE` `WRITE` |

---

## 1. Tax step on a person

All seven fields are optional. Omit them, or send them blank, to skip. Each value is at most 80 characters. A value is stored as typed. There is no fixed list for registration status.

| Field | Meaning |
| --- | --- |
| `workCountry` | Country this person is taxed in. Used by the desk when it differs from residence |
| `taxResidencyCountry` | Tax residency |
| `taxIdentificationNumber` | TIN |
| `taxRegistrationStatus` | For example `Registered` |
| `pensionRegistrationStatus` | Pension registration |
| `pensionIdentificationNumber` | Pension ID. Empty is what raises the missing-pension alert |
| `socialSecurityNumber` | SSN or the local equivalent |

Sending a field updates that field. Omitting it, or sending it blank, leaves the stored value as it is. A re-add of the same person with no tax fields does not wipe a profile already saved.

### Add one person — `POST /teams/add`

Same multipart request as today. `contract` is still the optional file. Put the tax fields in the form body next to `firstName`, `country`, and the rest.

### Edit — `PATCH /teams/:id`

`:id` is the person's `id` from `GET /teams`. Same multipart body. Same optional tax fields.

### Bulk JSON — `POST /teams/bulk-add`

```json
{
  "members": [
    {
      "firstName": "Jane",
      "lastName": "Adeyemi",
      "email": "jane.adeyemi@company.com",
      "country": "Nigeria",
      "role": "Engineer",
      "department": "Engineering",
      "type": "EMPLOYEE",
      "startDate": "2026-01-15",
      "amount": "500",
      "frequency": "MONTHLY",
      "currency": "USDC",
      "workCountry": "Nigeria",
      "taxIdentificationNumber": "1234567890",
      "pensionIdentificationNumber": "PEN-100"
    }
  ]
}
```

A member object with no tax fields is a skip for that row.

### CSV — `POST /teams/bulk-upload-csv`

Required headers are unchanged. These extra headers are optional, and the sample CSV includes them empty:

`workCountry`, `taxResidencyCountry`, `taxIdentificationNumber`, `taxRegistrationStatus`, `pensionRegistrationStatus`, `pensionIdentificationNumber`, `socialSecurityNumber`

A cell longer than 80 characters rejects that row. An empty cell is a skip.

### Read back — `GET /teams`

Only when `complianceEnabled` is true, each person includes:

```json
"taxProfile": {
  "workCountry": "Nigeria",
  "taxResidencyCountry": "Nigeria",
  "taxIdentificationNumber": "1234567890",
  "taxRegistrationStatus": "Registered",
  "pensionRegistrationStatus": null,
  "pensionIdentificationNumber": null,
  "socialSecurityNumber": null
}
```

`taxProfile` is `null` when nothing was saved. Prefill the edit form from this object.

The desk treats a person's country as `taxProfile.workCountry`, and falls back to `country` (residence) when work country is empty.

---

## 2. Desk screens

| Screen | Call |
| --- | --- |
| Overview | `GET /compliance` |
| Countries | `GET /compliance/countries` |
| Country detail | `GET /compliance/countries/:countryId` |
| Obligations | `GET /compliance/obligations` |
| Filings & remittances | `GET /compliance/filings` |
| Documents | `GET /compliance/documents` |
| Alerts | `GET /compliance/alerts` |

Alerts are also embedded on the overview. Country cards include `openAlertCount`.

### Suggested setup order

1. `POST /compliance/countries` for each country you pay people in. `unconfiguredCountries` on the overview lists countries that already have people and no setup.
2. `PUT /compliance/countries/:countryId/registrations` with the pension, tax, and social-security registrations.
3. `POST /compliance/countries/:countryId/versions` with that country's obligations (PAYE, pension 8%, pension 10%, and so on). Rate, frequency, and due rule are labels the employer writes. The API stores them. It does not compute them.
4. After a payroll run, `POST /compliance/filings/from-run` opens one filing per active obligation for each country paid in that run. `amount` is `null`.
5. When the money is sent, `PATCH /compliance/filings/:filingId` with the amount and `"status": "REMITTED"`.
6. `POST /compliance/documents` attaches a receipt or return. Upload the file with the existing upload flow and send the URL.

### `GET /compliance`

```json
{
  "complianceStatus": { "label": "ON_TRACK", "overdue": 0, "dueToday": 0 },
  "dueInNext7Days": { "count": 1, "countries": ["Nigeria"] },
  "onTimeThisYear": { "percent": null, "onTime": 0, "total": 0 },
  "ruleUpdates": {
    "count": 1,
    "items": [
      {
        "id": "version-id",
        "countryId": "country-id",
        "version": "2026.2",
        "status": "PENDING_REVIEW",
        "effectiveFrom": "2026-12-01T00:00:00.000Z",
        "summary": "Pension employee rate moves to 8.5%"
      }
    ]
  },
  "countries": [],
  "unconfiguredCountries": [{ "country": "Ghana", "employeeCount": 4 }],
  "upcomingFilings": [],
  "alerts": []
}
```

`complianceStatus.label` is `NEEDS_ATTENTION` when something is due today or overdue, otherwise `ON_TRACK`.

`onTimeThisYear.percent` is `null` when nothing due this year has been remitted or has passed its due date. A filing that is still scheduled for later this year is left out. A filing counts as on time when it was marked remitted on or before the due date.

`dueInNext7Days` is filings that are still open and due today through the next 7 days. Overdue filings are in `complianceStatus.overdue` and in alerts, not in this count.

### Country card

Used by the overview and `GET /compliance/countries`.

```json
{
  "id": "country-id",
  "country": "Nigeria",
  "legalEntityName": "Helicode Nigeria Ltd",
  "registrationNumber": "RC-123",
  "taxClearanceExpiresAt": "2027-03-01T00:00:00.000Z",
  "employeeCount": 12,
  "activeVersion": {
    "id": "version-id",
    "version": "2026.1",
    "effectiveFrom": "2026-01-01T00:00:00.000Z"
  },
  "nextDeadline": {
    "filingId": "filing-id",
    "obligation": "PAYE",
    "dueOn": "2026-11-21T00:00:00.000Z",
    "status": "READY"
  },
  "openAlertCount": 1,
  "payrollGroups": [{ "id": "group-id", "name": "Nigeria monthly" }]
}
```

`employeeCount` and `payrollGroups` come from real memberships. A group is listed when one of its members works in that country. `nextDeadline` is `null` when every filing for the country is remitted or none exist. `activeVersion` is `null` until a version is active.

`unconfiguredCountries` is returned beside `countries` on the list as well as the overview.

### Country detail — `GET /compliance/countries/:countryId`

The country card, plus:

| Field | Contents |
| --- | --- |
| `registrations` | Rows saved for this country, in the order they were sent |
| `activeVersion` | The active version and its `obligations`, or `null` |
| `versions` | Every version, newest effective date first, each with `obligations` |
| `filings` | Filings for this country, same shape as the filings list |
| `payrollGroups` | Groups that pay people in this country |

### Create a country — `POST /compliance/countries`

```json
{
  "country": "Nigeria",
  "legalEntityName": "Helicode Nigeria Ltd",
  "registrationNumber": "RC-123",
  "taxClearanceExpiresAt": "2027-03-01"
}
```

Only `country` is required. A second country with the same name returns **400** `"Nigeria is already set up"`.

`PATCH /compliance/countries/:countryId` updates `legalEntityName`, `registrationNumber`, and `taxClearanceExpiresAt`. Send `taxClearanceExpiresAt: null` to clear it. The country name cannot be renamed.

### Registrations — `PUT /compliance/countries/:countryId/registrations`

Replaces the whole list. Send `[]` to clear it.

```json
{
  "registrations": [
    {
      "label": "Pension",
      "reference": "PEN-00921",
      "status": "VERIFIED",
      "expiresAt": "2027-06-30"
    },
    {
      "label": "Tax clearance",
      "reference": null,
      "status": "EXPIRES",
      "expiresAt": "2026-12-15"
    }
  ]
}
```

`status`: `VERIFIED`, `REGISTERED`, `EXPIRES`, `MISSING`.

### Obligations and rule versions

`GET /compliance/obligations` returns one entry per country. Optional query `countryId`. Each entry has the country, the active version (`null` if none), and that version's obligations.

`POST /compliance/countries/:countryId/versions`

```json
{
  "version": "2026.1",
  "summary": "Current Nigeria statutory card",
  "effectiveFrom": "2026-01-01",
  "obligations": [
    {
      "name": "PAYE",
      "paidBy": "Employee",
      "authority": "FIRS",
      "rateLabel": "Banded",
      "frequencyLabel": "Monthly",
      "dueRule": "10th of the following month"
    },
    {
      "name": "Pension",
      "paidBy": "Employee",
      "authority": "PenCom",
      "rateLabel": "8%",
      "frequencyLabel": "Monthly",
      "dueRule": "7 days after payday"
    }
  ]
}
```

At least one obligation is required. `authority` is optional.

The first version for a country becomes `ACTIVE` immediately when `effectiveFrom` is today or earlier. A later version is saved as `PENDING_REVIEW` and does not change what the desk uses until it is approved. Only one version may be `PENDING_REVIEW` or `SCHEDULED` at a time. A duplicate version name returns **400** `"A rule version with that name already exists"`.

`POST /compliance/versions/:versionId/approve`

- Effective date today or earlier: that version becomes `ACTIVE`. The previous active version becomes `SUPERSEDED`.
- Effective date in the future: the version becomes `SCHEDULED`. On the first read on or after `effectiveFrom`, it becomes `ACTIVE` and the previous one is superseded.

Approving a version that is not `PENDING_REVIEW` returns **400**.

Version `status`: `PENDING_REVIEW`, `SCHEDULED`, `ACTIVE`, `SUPERSEDED`.

An obligation row is `name`, `paidBy`, `authority`, `rateLabel`, `frequencyLabel`, `dueRule`, plus `id` and `sortOrder`.

### Filings

A filing is one obligation for one period. `amount` stays `null` until the employer records what was remitted. `currency` defaults to `USD`. Send the currency you want displayed (`NGN`, `GHS`, `USD`).

**Create from a payroll run** — `POST /compliance/filings/from-run`

```json
{ "payrollRunId": "run-id", "dueOn": "2026-11-21" }
```

`payrollRunId` must be a run that belongs to this company. The period label is taken from the run date (`October 2026`). One filing is created per **enabled contribution** for each country that was actually paid in that run. Switched-off lines and exemptions are skipped. Calling it again returns the filings already stored for that run and does not insert duplicates.

```json
{
  "periodLabel": "October 2026",
  "created": [],
  "skipped": [{ "country": "Ghana", "reason": "NO_ACTIVE_RULES" }]
}
```

`skipped` means people in that country were paid, but the country has no active rules yet, so no filings were opened. Show that as a prompt to finish setup. It does not mean the payroll failed.

**Create one filing** — `POST /compliance/filings`

```json
{
  "obligationId": "obligation-id",
  "payrollRunId": "run-id",
  "periodLabel": "October 2026",
  "amount": 250000,
  "currency": "NGN",
  "dueOn": "2026-11-21",
  "note": "Recorded from the FIRS receipt"
}
```

`payrollRunId`, `amount`, `currency`, and `note` are optional. When a run is sent, the filing is linked to that run and its payroll group.

**Update** — `PATCH /compliance/filings/:filingId`

Send any of `amount`, `currency`, `dueOn`, `note`, `status`. `status` is only `SCHEDULED` or `REMITTED`. Setting `REMITTED` stores `remittedAt` as now, unless you send `remittedAt`. Setting `SCHEDULED` clears `remittedAt`.

**List** — `GET /compliance/filings`

| Query | Notes |
| --- | --- |
| `countryId` | One country |
| `status` | Display status: `SCHEDULED`, `READY`, `DUE`, `OVERDUE`, `REMITTED` |
| `from`, `to` | Filter on `dueOn` |

Each filing:

```json
{
  "id": "filing-id",
  "countryId": "country-id",
  "country": "Nigeria",
  "obligationId": "obligation-id",
  "obligation": "PAYE",
  "authority": "FIRS",
  "periodLabel": "October 2026",
  "amount": null,
  "currency": "USD",
  "dueOn": "2026-11-21T00:00:00.000Z",
  "status": "READY",
  "storedStatus": "SCHEDULED",
  "remittedAt": null,
  "note": null,
  "payrollGroup": { "id": "group-id", "name": "Nigeria monthly" },
  "payrollRun": { "id": "run-id", "scheduledFor": "2026-10-28T00:00:00.000Z" },
  "ruleVersionId": "version-id"
}
```

Show `status`, not `storedStatus`. `storedStatus` is only `SCHEDULED` or `REMITTED`. The other labels follow the due date:

| `status` | When |
| --- | --- |
| `OVERDUE` | Due date is before today, and it is not remitted |
| `DUE` | Due today |
| `READY` | Due within the next 7 days |
| `SCHEDULED` | Due later than 7 days |
| `REMITTED` | Marked remitted, whatever the due date was |

`amount` is a number or `null`. Format it in `currency`. Do not invent a figure when it is `null`. Show an empty amount until the employer records one.

### Documents — `GET /compliance/documents`

Query: `countryId`, `type`.

`POST /compliance/documents`

```json
{
  "name": "PAYE receipt October 2026",
  "type": "RECEIPT",
  "url": "https://files.example/receipt.pdf",
  "periodLabel": "October 2026",
  "countryId": "country-id",
  "filingId": "filing-id",
  "versionId": null,
  "addedBy": "Nurudeen Rabiu"
}
```

`type`: `RECEIPT`, `RETURN`, `CERTIFICATE`, `RUN_REPORT`, `RULE_RECORD`.

`url`, `periodLabel`, `countryId`, `filingId`, `versionId`, and `addedBy` are optional. The API stores the link. It does not accept the file bytes. `countryId`, `filingId`, and `versionId` must belong to this company.

### Alerts — `GET /compliance/alerts`

An array. The same objects are on `GET /compliance` under `alerts`. Use `kind` to pick the icon and `message` for the line of copy.

| `kind` | `severity` | When |
| --- | --- | --- |
| `MISSING_PENSION_ID` | `DATA` | One or more people in Nigeria have no pension ID. Other countries are not included. `members` lists `membershipId`, `teamId`, `name`, `country`. `count` is the number of people |
| `FILING_OVERDUE` | `DEADLINE` | Open filing whose due date has passed |
| `FILING_DUE` | `DEADLINE` | Open filing due today |
| `TAX_CLEARANCE_EXPIRING` | `DEADLINE` | Country tax clearance date is within 60 days, or already past |
| `REGISTRATION_EXPIRING` | `DEADLINE` | A registration is `EXPIRES`, or its `expiresAt` is within 60 days |
| `RULE_CHANGE` | `RULE` | A version is `PENDING_REVIEW` or `SCHEDULED` |

Filing alerts include `filingId`, `obligation`, `periodLabel`, `dueOn`, `amount`, `currency`, and `status`. Rule alerts include `versionId`, `version`, `status`, `effectiveFrom`, and `summary`.

`MISSING_PENSION_ID` is a data warning. Do not block pay-now or a scheduled run because of it.

---

## 3. Payroll setup wizard (SU1–SU8)

Same flag, same permissions. These routes add the first-time setup flow on top of payroll groups and compliance countries. They do not change pay now, and they do not change when an existing payroll group runs.

A schedule created here is an inactive payroll group (`isActive: false`, `setupManaged: true`). The runner skips inactive groups. Cutoff day, processing day, and payday are stored for the screens. The runner still uses `frequency`, `startDate`, and `nextRunAt`. Send `frequency` as `WEEKLY`, `MONTHLY`, `DAILY`, or `HOURLY`. `EVERY_TWO_WEEKS` and `TWICE_A_MONTH` are rejected because the runner cannot honor them.

Opening the compliance overview does not change which rule version is active. A scheduled version becomes active when a filing is created or payroll setup is activated.

Activation turns on every inactive setup schedule only after the first five steps are done. A setup schedule with nobody on it is rejected. The live-wallet check is the **sum** of every setup schedule, including ones already turned on, plus the payroll fee, before any new schedule is turned on. People on the schedules being turned on must already have approved Bridge KYC, the same check the payroll-group APIs use. Mail goes out only after every schedule in the request has stayed on.

No statutory amount is calculated. Nigeria and Ghana templates are the labels from the setup frames. Salary totals are the stored USDC salary amounts of people on a setup schedule.

| Screen | Call |
| --- | --- |
| SU1 progress | `GET /compliance/setup` |
| SU2 country picker | `GET /compliance/catalog`, then `POST /compliance/countries` |
| SU3 legal entity | `PATCH /compliance/countries/:countryId` |
| SU4 schedule | `POST /compliance/schedules`, `PATCH /compliance/schedules/:payrollGroupId` |
| SU5 assignment | `GET /compliance/assignment`, `POST /compliance/assignment` |
| SU6 statutory card | `POST /compliance/countries/:countryId/apply-template`, `PATCH /compliance/obligations/:obligationId` |
| SU7 review | `GET /compliance/setup` → `review` |
| SU8 activate | `POST /compliance/setup/activate` |

`GET /compliance/setup` returns `progress` with six steps: `DONE`, `CURRENT`, or `NOT_STARTED`. A step is done when:

1. At least one payroll country exists.
2. Every country's required entity fields are filled. Nigeria needs legal name, TIN, PenCom employer code, state tax ID, and address. Ghana needs legal name, company registration number, GRA TIN, SSNIT employer number, business type, and address. Any other country needs a legal name.
3. Every country has a schedule with cutoff, processing, and payday days.
4. Every person whose work country (or residence) matches a payroll country is on a **setup** schedule for that country, and there is at least one such person. A person who is only on a payroll group created outside this wizard does not count. `setupPayrollGroupId` is that setup schedule, or `null`.
5. Every country has an active rule version with at least one enabled contribution.
6. Steps 1–5 are done. This is "ready to review", not "activated".

`activatedAt` is set only after `POST /compliance/setup/activate` succeeds.

### Country catalog — `GET /compliance/catalog`

Supported: Nigeria (NGN), Ghana (GHS), Rwanda (RWF), Côte d'Ivoire (XOF), Kenya (KES). Egypt is `COMING_SOON`.

`POST /compliance/countries` with Egypt returns **400** `"Egypt is coming soon. Pay people there as contractors until payroll is supported."` A country that is not in the catalog can still be created. It has no statutory template.

Each catalog country includes the `entityFields` the legal-entity step asks for. `calculatesAmounts` is `false`.

### Legal entity fields

Send these on create or patch of a country. All optional. Blank clears the field on patch.

| Field | Nigeria | Ghana |
| --- | --- | --- |
| `legalEntityName` | Legal entity name | Legal entity name |
| `registrationNumber` | | Company registration number |
| `taxIdentificationNumber` | Tax ID (TIN) | Tax ID (GRA TIN) |
| `employerPensionCode` | PenCom employer code | |
| `stateTaxId` | State tax ID (LIRS) | |
| `socialSecurityEmployerNumber` | | SSNIT employer number |
| `businessType` | | Business type |
| `registeredAddress` | Registered address | Registered address |

Country responses include `missingEntityFields`: `{ field, label }[]`.

### Schedule — `POST /compliance/schedules`

```json
{
  "name": "Nigeria monthly",
  "complianceCountryId": "country-id",
  "startDate": "2026-11-28",
  "frequency": "MONTHLY",
  "cutoffDay": 20,
  "processingDay": 24,
  "paydayDay": 28
}
```

`frequency` is `WEEKLY`, `MONTHLY`, `DAILY`, or `HOURLY`. It defaults to `MONTHLY`. Do not send `cadence`.

The group is created **inactive**. It does not email anyone and it does not check the wallet yet. `preview` on the response is a calendar for the start date's month:

- cutoff, processing, and payday as dates
- a Saturday or Sunday payday moves to the Friday before, with `shiftedFrom` and a `note` (28 November 2026 is a Saturday, so the preview payday is 27 November)
- `fundedBy` is the day after processing, marked preview only. Nothing is debited then

`PATCH /compliance/schedules/:payrollGroupId` updates a setup schedule. A payroll group that was not created here is rejected unless the same request sends `includeInSetup: true`. `includeInSetup: false` removes an inactive setup schedule from this wizard. Once a setup schedule is active, `frequency` and `startDate` are rejected until it is deactivated. A schedule that has already run rejects a new `startDate`.

### Assignment — `POST /compliance/assignment`

```json
{ "teamIds": ["team-id"], "payrollGroupId": "group-id" }
```

`teamIds` are the person ids from `GET /teams` (`id`), not membership ids. The response lists `teamId`, `name`, `role`, `country`, `legalEntityName`, `scheduleName`, and `payrollGroupId`.

Sending `payrollGroupId: null` removes those people from inactive schedules. Taking someone off an **active** schedule, including moving them onto another one, returns **400** until that schedule is deactivated. Assigning someone runs the same Bridge KYC check as adding them to a payroll group.

### Statutory template — `POST /compliance/countries/:countryId/apply-template`

```json
{
  "version": "2026.1",
  "effectiveFrom": "2026-01-01",
  "disabledNames": ["National Housing Fund", "Rent relief"]
}
```

This creates a rule version through the same path as `POST /compliance/countries/:countryId/versions`. The first version still becomes active when `effectiveFrom` is today or earlier. A required line (Nigeria PAYE, Ghana PAYE) cannot be named in `disabledNames`.

`PATCH /compliance/obligations/:obligationId` with `{ "enabled": false }` switches a line off. A required line returns **400**.

Nigeria's template is PAYE, pension 8% employee, pension 10% employer, NHF 2.5%, NSITF 1%, ITF 1%, rent relief, and the pension/NHF/NHIS relief. Ghana's template is PAYE, SSNIT 5.5% employee, and SSNIT 13% employer. `rateLabel` is text. Do not multiply it by a salary.

### Review and activate

`review` on `GET /compliance/setup`:

| Field | Meaning |
| --- | --- |
| `salaryTotal` | Sum of stored USDC salaries for people on a setup schedule. Not the Figma gross, and not a tax figure |
| `walletBalance` | Stored company wallet balance. Activation rechecks the live wallet and adds the payroll fee |
| `fundingGap` | How far the wallet is short of `salaryTotal`, or `0` |
| `excludedFromSalaryTotal` | People whose salary is not USD/USDC, left out of the sum |
| `warnings` | `MISSING_PENSION_ID` and `WALLET_SHORTFALL` |

`POST /compliance/setup/activate` turns on every inactive `setupManaged` schedule. It does not turn on other inactive payroll groups. The wallet check covers every setup schedule, including ones already on. A setup schedule with no people is rejected before anything is turned on. If one group fails the funding or KYC check, the ones turned on in that request are switched back off and the error from the payroll group check is returned.

---

## Errors to show as-is

| Status | Message | Cause |
| --- | --- | --- |
| 403 | Compliance and taxes are not enabled. | Flag is off. Hide the page |
| 400 | Nigeria is already set up | Duplicate country |
| 400 | 2026.2 is still PENDING_REVIEW. Approve it before adding another version. | A version is already waiting |
| 400 | 2026.1 is ACTIVE and cannot be approved | Approve was called on the wrong version |
| 400 | A rule version with that name already exists | Duplicate `version` for that country |
| 400 | Payroll run is not part of this company | Bad `payrollRunId` |
| 404 | Compliance country not found | Bad `countryId` |
| 404 | Obligation not found | Bad `obligationId` |
| 404 | Filing not found | Bad `filingId` |
| 404 | Rule version not found | Bad `versionId` |
| 400 | Egypt is coming soon. Pay people there as contractors until payroll is supported. | Coming-soon catalog country |
| 400 | No statutory template for Kenya. Add the obligations yourself. | That country has no prefilled card |
| 400 | PAYE income tax is required and cannot be switched off | Required statutory line |
| 400 | A payroll schedule with that name already exists | Duplicate schedule name |
| 400 | This schedule has already run. Change the next run from the payroll group page. | `startDate` on a group that has run |
| 400 | The payroll runner cannot honor this cadence. Set frequency to WEEKLY, MONTHLY, DAILY, or HOURLY. | `cadence` was sent |
| 400 | Finish the setup steps before activating payroll. | Activate before the five setup steps are done |
| 400 | Add a payroll schedule in setup before activating | Activate with no setup schedule |
| 400 | Add people to Ghana monthly before activating payroll. | A setup schedule has nobody on it |
| 400 | Deactivate the payroll group before changing when it runs. | `frequency` or `startDate` on an active setup schedule |
| 400 | This payroll group is not part of setup. Pass includeInSetup before changing it here. | Schedule patch on a group outside setup |
| 400 | Deactivate Nigeria monthly before moving people off it | Assign or unassign would leave an active schedule |

An invalid body (unknown enum, missing required field) can still come back as **500** `"Something went wrong. Please try again."` Send only the values listed above.
