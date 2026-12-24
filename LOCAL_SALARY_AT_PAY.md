# Local salary at payment — Frontend Integration

This change keeps a team member’s **local salary** as the amount they are owed,
and quotes the USDC debit when the payment runs. Dollar salaries stay
dollar-for-dollar.

| Endpoint | Change |
| --- | --- |
| `POST /payroll-groups/pay-preview` | **New.** Live USDC debit, fee, and local salary before pay-now |
| `POST /payroll-groups/pay-now/:teamId` | Saved local salary is quoted at pay time |
| `POST /payroll-groups/pay-now/all` | Same |
| `POST /payroll-groups/:id/pay-now` | Same |
| Scheduled payroll run | Same, including first-run proration |
| `GET /teams` | Local salary, plus a live USDC estimate in `amount` |
| `GET /payroll-groups` | `totalPayoutAmount` uses the live quote |
| `GET /payroll-groups/:id` | Local salary beside the live USDC estimate |
| `GET /payroll-groups/:id/payslips` | Local salary; totals use the live quote |
| `GET /company/me` | New `localSalaryAtPayEnabled` |
| `GET /team/me` | New `localSalaryAtPayEnabled`; local balance can be marked estimated |
| `GET /team/wallet/details` | `localBalance` and `localCurrency` beside the USDC balance |
| `GET /company/wallet` | `nextPayoutAmount` uses the live quote |

Nothing is removed or renamed. With the new flag off, pay-now still spends the
USDC amount stored when the salary was saved.

API base (live): **https://helicode-backend.onrender.com**

Sample rows below are from **KrosWeb Enterprise Inc**
(`33f06d69-71c9-4c3d-b82c-a608edd6646f`) as of 22 Dec 2026. Elizabeth
Joshua-Firima and Sani Nura were saved on 7 Dec 2026 at **1,456.5 NGN per
USDC**. Payment-time figures use a worked live rate of **1,500 NGN per USDC**
so the debit is different from that frozen save-time amount. The live rate on
payday comes from the same Yellow Card quote used for team cash-out.

---

## 1. Feature flags

Both flags must be on. Either flag off keeps today’s payment behaviour.

| Flag | Off (default) | On |
| --- | --- | --- |
| `PAYROLL_LOCAL_CURRENCY_ENABLED` | Local salary save, quote, and team local balance stay off | Local salaries can be saved; team wallets can show a local balance |
| `PAYROLL_LOCAL_SALARY_AT_PAY_ENABLED` | Payments spend the USDC amount stored at save time | Payments quote the saved local salary at the live rate |

`PAYROLL_LOCAL_SALARY_AT_PAY_ENABLED` does nothing unless
`PAYROLL_LOCAL_CURRENCY_ENABLED` is also true.

Apply migration `20261222140000_payroll_payment_fx` before turning the new flag
on. It adds `fxRate` and `fxQuotedAt` on `TeamWalletLedgerEntry`.

Read the flags from:

```json
{
  "localCurrencyPayEnabled": true,
  "localSalaryAtPayEnabled": true
}
```

Those two fields are on `GET /company/me` (top level and inside `kyc`) and on
`GET /team/me`.

---

## 2. Auth and envelope

Company routes:

```
Authorization: Bearer <employer or company-admin access token>
X-Company-ID: <companyId>
```

Team routes:

```
Authorization: Bearer <team access token>
```

Every success response uses the usual envelope:

```json
{ "status": true, "statusCode": 200, "message": "…", "data": { } }
```

Errors:

```json
{ "status": false, "statusCode": 400, "message": "Could not fetch payout rate", "data": null, "error": null }
```

USDC amounts are rounded to cents. `fxRate` is local currency units for **1
USDC**. Dates are ISO 8601 in **UTC**.

Payroll fee is still `PAYROLL_DEVELOPER_FEE_PERCENT` (live default **0.8%**) on
the quoted USDC net. The company pays the fee; the member is credited the net
USDC.

---

## 3. What is stored today

KrosWeb has three active members and no payroll groups.

| Member | Team id | Salary saved | Stored USDC | Wallet USDC |
| --- | --- | --- | --- | --- |
| Joshua Firima | `c9539bf8-4ce5-4388-90ab-b85ea37f94fc` | 2,000 USDC | 2,000 | 18,457.91 |
| Elizabeth Joshua-Firima | `ac50e0fb-f133-41f1-98ec-e56c58e1c218` | 250,000 NGN | 171.64 | 712.76 |
| Sani Nura | `f0cc0174-f2b8-4a3a-bccf-bc2cc21c8567` | 450,000 NGN | 308.96 | 419.91 |

With the new flag **off**, paying Elizabeth still debits **171.64 USDC**. At
1,500 NGN per USDC that 171.64 USDC is worth about 257,460 NGN, which is more
than the 250,000 NGN salary.

With the new flag **on**, the salary stays **250,000 NGN**. The USDC debit is
`250000 / 1500 = 166.67`.

Members who already have `localAmount` and `localCurrency` switch over with no
salary rewrite. Dollar members such as Joshua stay on 2,000 USDC.

---

## 4. `POST /payroll-groups/pay-preview` (new)

Call this before the verification-code step. It does not move money.

**Who:** employer, or a company admin with `PAY_NOW` READ.

The flag must be on. Otherwise the route returns **400**
`"Payment-time local salary quoting is not enabled."`

Preview uses the same pay-now checks: company wallet provisioned, company
KYC/TOS, an active group, Bridge wallet on each payable member, and member
KYC/TOS approved. A missing live rate returns **400**
`"Could not fetch payout rate"`.

### Body

Send one of: `teamId`, `teamIds`, `payrollGroupId`, or `all: true`.

| Field | Type | Notes |
| --- | --- | --- |
| `teamId` | uuid | One member |
| `teamIds` | uuid[] | Selected members. There is no separate pay-selected route; pay each id, or use this preview then pay one / pay all |
| `payrollGroupId` | uuid | Everyone in that group |
| `all` | boolean | Every active member with a payroll |
| `amount` | number | Optional override. Only with one member |
| `currency` | string | With `amount`: omit / `USD` / `USDC` keeps dollars; `NGN` quotes naira |

Pay one member:

```http
POST /payroll-groups/pay-preview
Authorization: Bearer <accessToken>
X-Company-ID: 33f06d69-71c9-4c3d-b82c-a608edd6646f
Content-Type: application/json

{
  "teamId": "ac50e0fb-f133-41f1-98ec-e56c58e1c218"
}
```

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Payroll preview ready",
  "data": {
    "members": [
      {
        "teamId": "ac50e0fb-f133-41f1-98ec-e56c58e1c218",
        "fullName": "Elizabeth Joshua-Firima",
        "country": "Nigeria",
        "amount": 166.67,
        "fee": 1.34,
        "totalDebited": 168.01,
        "localAmount": 250000,
        "localCurrency": "NGN",
        "fxRate": 1500,
        "fxQuotedAt": "2026-12-22T12:50:00.000Z"
      }
    ],
    "totalUsdc": 166.67,
    "totalFee": 1.34,
    "totalDebited": 168.01
  }
}
```

Selected local salaries:

```json
{
  "teamIds": [
    "ac50e0fb-f133-41f1-98ec-e56c58e1c218",
    "f0cc0174-f2b8-4a3a-bccf-bc2cc21c8567"
  ]
}
```

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Payroll preview ready",
  "data": {
    "members": [
      {
        "teamId": "ac50e0fb-f133-41f1-98ec-e56c58e1c218",
        "fullName": "Elizabeth Joshua-Firima",
        "country": "Nigeria",
        "amount": 166.67,
        "fee": 1.34,
        "totalDebited": 168.01,
        "localAmount": 250000,
        "localCurrency": "NGN",
        "fxRate": 1500,
        "fxQuotedAt": "2026-12-22T12:50:00.000Z"
      },
      {
        "teamId": "f0cc0174-f2b8-4a3a-bccf-bc2cc21c8567",
        "fullName": "Sani Nura",
        "country": "Nigeria",
        "amount": 300,
        "fee": 2.41,
        "totalDebited": 302.41,
        "localAmount": 450000,
        "localCurrency": "NGN",
        "fxRate": 1500,
        "fxQuotedAt": "2026-12-22T12:50:00.000Z"
      }
    ],
    "totalUsdc": 466.67,
    "totalFee": 3.75,
    "totalDebited": 470.42
  }
}
```

Pay everyone at KrosWeb. Joshua stays 2,000 USDC; the two naira salaries are
quoted:

```json
{ "all": true }
```

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Payroll preview ready",
  "data": {
    "members": [
      {
        "teamId": "c9539bf8-4ce5-4388-90ab-b85ea37f94fc",
        "fullName": "Joshua Firima",
        "country": "Nigeria",
        "amount": 2000,
        "fee": 16.12,
        "totalDebited": 2016.12,
        "localAmount": null,
        "localCurrency": null,
        "fxRate": null,
        "fxQuotedAt": null
      },
      {
        "teamId": "ac50e0fb-f133-41f1-98ec-e56c58e1c218",
        "fullName": "Elizabeth Joshua-Firima",
        "country": "Nigeria",
        "amount": 166.67,
        "fee": 1.34,
        "totalDebited": 168.01,
        "localAmount": 250000,
        "localCurrency": "NGN",
        "fxRate": 1500,
        "fxQuotedAt": "2026-12-22T12:50:00.000Z"
      },
      {
        "teamId": "f0cc0174-f2b8-4a3a-bccf-bc2cc21c8567",
        "fullName": "Sani Nura",
        "country": "Nigeria",
        "amount": 300,
        "fee": 2.41,
        "totalDebited": 302.41,
        "localAmount": 450000,
        "localCurrency": "NGN",
        "fxRate": 1500,
        "fxQuotedAt": "2026-12-22T12:50:00.000Z"
      }
    ],
    "totalUsdc": 2466.67,
    "totalFee": 19.87,
    "totalDebited": 2486.54
  }
}
```

Override one payment in naira:

```json
{
  "teamId": "ac50e0fb-f133-41f1-98ec-e56c58e1c218",
  "amount": 125000,
  "currency": "NGN"
}
```

That quotes 125,000 NGN, not the saved 250,000 NGN salary.

Show `localAmount` / `localCurrency` as the salary, `amount` as the USDC the
member is credited, and `totalDebited` as what leaves the company wallet. If
the rate cannot be loaded, preview returns **400** `"Could not fetch payout
rate"`. Do not fall back to the stored USDC amount on the pay screen.

Preview includes only active members who have a payroll and a wallet, matching
pay all. Members without a wallet are left out of the totals.

The preview can differ by a cent from the later pay-now response if the rate
moves between the two calls. Pay-now quotes again.

---

## 5. Pay now (changed)

Existing bodies stay the same. Pay-now still needs the emailed
`verificationCode`, and `code2fa` when 2FA is on.

```http
POST /payroll-groups/pay-now/ac50e0fb-f133-41f1-98ec-e56c58e1c218
Authorization: Bearer <accessToken>
X-Company-ID: 33f06d69-71c9-4c3d-b82c-a608edd6646f
Content-Type: application/json

{
  "verificationCode": "123456"
}
```

With the flag on, omitting `amount` pays the saved local salary at the live
rate:

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Payroll paid successfully",
  "data": {
    "ledgerEntryId": "0f1e2d3c-4b5a-4000-8000-000000000001",
    "teamId": "ac50e0fb-f133-41f1-98ec-e56c58e1c218",
    "amount": 166.67,
    "date": "2026-12-22T12:51:00.000Z",
    "reference": "PAY-0F1E2D3C",
    "fee": 1.34,
    "totalDebited": 168.01,
    "paymentType": null,
    "note": null,
    "localAmount": 250000,
    "localCurrency": "NGN",
    "fxRate": 1500,
    "fxQuotedAt": "2026-12-22T12:51:00.000Z"
  }
}
```

`ledgerEntryId`, `date`, and `reference` above are placeholders. `amount`,
`localAmount`, and the fee follow the live quote.

Rules:

- Saved local salary, no override: quote `localAmount`.
- Override with omitted / `USD` / `USDC` currency: pay that many dollars.
- Override with a local code: quote that local amount.
- Dollar salary: pay `amount` as today.
- Company balance is checked against the live quotes, including the payroll fee.
- If the rate cannot be loaded, pay-now returns **400** and no one is paid.
- The ledger stores the quoted USDC, the local amount paid, `fxRate`, and
  `fxQuotedAt`.

`POST /payroll-groups/pay-now/all` and `POST /payroll-groups/:id/pay-now` use
the same quote. Their success `data` is unchanged (`paidCount`, `date`, and
for a group also `payrollGroupId` / `runId`).

A scheduled run prorates the **local** amount first, then quotes. A half first
payment of Elizabeth’s salary is 125,000 NGN, then that figure is quoted
(83.33 USDC at 1,500). If the rate cannot be loaded, the run stays due and the
next cron pass retries. A first-run fraction of zero skips that member instead
of failing the whole run. A Bridge transfer retry reuses the USDC already
written for that payment.

Funding reminder emails use the live quote when the flag is on. If that quote
fails, the reminder falls back to the saved USDC estimate. The payment itself
still stops when the rate is missing.

---

## 6. Company lists (changed)

### `GET /teams`

With the flag on, each local salary row includes the local amount. `amount` is
the live USDC estimate, not the frozen save-time figure.

```http
GET /teams
Authorization: Bearer <accessToken>
X-Company-ID: 33f06d69-71c9-4c3d-b82c-a608edd6646f
```

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Teams fetched successfully",
  "data": [
    {
      "id": "c9539bf8-4ce5-4388-90ab-b85ea37f94fc",
      "fullName": "Joshua Firima",
      "country": "Nigeria",
      "type": "EMPLOYEE",
      "department": "Admin",
      "role": "CEO/CTO",
      "amount": 2000,
      "status": "Active",
      "hasBridgeWallet": true,
      "dateJoined": "2025-11-01T00:00:00.000Z"
    },
    {
      "id": "ac50e0fb-f133-41f1-98ec-e56c58e1c218",
      "fullName": "Elizabeth Joshua-Firima",
      "country": "Nigeria",
      "type": "EMPLOYEE",
      "department": "General",
      "role": "General/Operations Specialist",
      "amount": 166.67,
      "localAmount": 250000,
      "localCurrency": "NGN",
      "status": "Active",
      "hasBridgeWallet": true,
      "dateJoined": "2025-12-01T00:00:00.000Z"
    },
    {
      "id": "f0cc0174-f2b8-4a3a-bccf-bc2cc21c8567",
      "fullName": "Sani Nura",
      "country": "Nigeria",
      "type": "EMPLOYEE",
      "department": "Engineering",
      "role": "Telephony Engineer",
      "amount": 300,
      "localAmount": 450000,
      "localCurrency": "NGN",
      "status": "Active",
      "hasBridgeWallet": true,
      "dateJoined": "2026-09-21T00:00:00.000Z"
    }
  ]
}
```

`status` and `hasBridgeWallet` follow the existing derived membership state.
Show **250,000 NGN** as Elizabeth’s salary, with **166.67 USDC** as the current
estimate.

If the live rate fails, the list still loads and `amount` stays the saved USDC
estimate.

### Payroll group screens

KrosWeb has no payroll groups today. After a group exists, with the flag on:

- `GET /payroll-groups` `totalPayoutAmount` is the live USDC sum.
- `GET /payroll-groups/:id` member `payroll.amount` is the live USDC estimate,
  with `localAmount` and `localCurrency` when a local salary is saved.
- `GET /payroll-groups/:id/payslips` member rows include `localAmount` /
  `localCurrency`, and `totalAmount` uses the live USDC quotes.

With the flag off, group detail keeps `amount`, `frequency`, and `currency`
only.

Salary save is unchanged: `POST /teams/payroll/quote`, add, bulk add, CSV, and
edit still store `localAmount` / `localCurrency` and a USDC `amount` estimate.

```http
POST /teams/payroll/quote
Authorization: Bearer <accessToken>
X-Company-ID: 33f06d69-71c9-4c3d-b82c-a608edd6646f
Content-Type: application/json

{
  "country": "Nigeria",
  "currency": "NGN",
  "amount": 250000
}
```

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Payroll quote ready",
  "data": {
    "country": "Nigeria",
    "currency": "NGN",
    "amount": 250000,
    "settlementCurrency": "USDC",
    "settlementAmount": 166.67,
    "rate": 1500,
    "quotedAt": "2026-12-22T12:50:00.000Z"
  }
}
```

That save-time quote is only an estimate. Payday quotes again.

---

## 7. Team balances (changed)

The wallet still holds USDC. `balance` stays USDC. When local-currency pay is
on and the member has one local salary currency, the same responses also
return `localBalance` and `localCurrency`, converted at the current rate.

With the new flag on, `localBalanceEstimated` is `true` when the live rate
failed and the last saved salary rate was used.

### `GET /team/me`

Elizabeth, using the worked live rate:

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Team details retrieved",
  "data": {
    "id": "ac50e0fb-f133-41f1-98ec-e56c58e1c218",
    "firstName": "Elizabeth",
    "lastName": "Joshua-Firima",
    "country": "Nigeria",
    "localCurrencyPayEnabled": true,
    "localSalaryAtPayEnabled": true,
    "wallet": {
      "id": "4c401b24-421f-4ee8-bb27-cb8cf6474eae",
      "balance": 712.76,
      "localBalance": 1069140,
      "localCurrency": "NGN",
      "localBalanceEstimated": false
    },
    "companies": [
      {
        "payroll": {
          "amount": 166.67,
          "frequency": "MONTHLY",
          "currency": "USDC",
          "localAmount": 250000,
          "localCurrency": "NGN",
          "fxRate": 1456.5,
          "fxQuotedAt": "2026-12-07T16:58:59.781Z"
        },
        "incomingPayrollAmount": 166.67,
        "incomingPayrollLocalAmount": 250000,
        "incomingPayrollLocalCurrency": "NGN"
      }
    ]
  }
}
```

Other `/team/me` fields are unchanged and left out above. Show **712.76 USDC**
and **1,069,140 NGN**. The incoming salary to show is **250,000 NGN**.
With the payment-time flag on, `payroll.amount` and `incomingPayrollAmount`
are the live USDC estimate (**166.67** at 1,500 NGN per USDC).

Sani’s wallet at the same rate: **419.91 USDC** and **629,865 NGN**.

Joshua has no local salary, so `wallet` stays USDC only.

### `GET /team/wallet/details`

Same local fields on `data`:

```json
{
  "status": true,
  "statusCode": 200,
  "message": "Wallet details fetched successfully",
  "data": {
    "id": "4c401b24-421f-4ee8-bb27-cb8cf6474eae",
    "balance": 712.76,
    "localBalance": 1069140,
    "localCurrency": "NGN",
    "localBalanceEstimated": false
  }
}
```

`GET /team/wallet/details` previously returned only the USDC balance. Local
fields appear when `PAYROLL_LOCAL_CURRENCY_ENABLED` is on.
`localBalanceEstimated` appears only when the payment-time flag is also on.

---

## 8. Limit of this change

Quoting at payment makes the USDC debit match the local salary on payday. The
member still receives **USDC**. If they withdraw later, the rate can move
again, so the bank credit can still differ from the salary. Guaranteeing the
local amount in the bank is a separate change.

---

## 9. Wiring the screens

| UI | Source |
| --- | --- |
| Show local-salary pay UI | `localSalaryAtPayEnabled` on `GET /company/me` |
| Team list salary | `localAmount` + `localCurrency`; `amount` is the live USDC estimate |
| Pay preview totals, fee, and per-person debit | `POST /payroll-groups/pay-preview` |
| Pay now confirmation | Preview first, then the existing pay-now routes |
| Team home balance | `wallet.balance` (USDC) and `wallet.localBalance` / `wallet.localCurrency` |
| Team wallet page | `GET /team/wallet/details` same local fields |
| Incoming salary on the team side | `incomingPayrollLocalAmount` + `incomingPayrollLocalCurrency` |
| Estimated local balance | `localBalanceEstimated: true` — label the naira figure as estimated |

Turn the flags on only after the migration is applied. Leave both flags off
until the frontend reads the new preview and local salary fields.
