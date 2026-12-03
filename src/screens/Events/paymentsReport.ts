/**
 * The "payments and refunds trail" file for the accountant: Summary, Money In, Refunds, Bank Settlements and Guide,
 * laid out like the template (navy headers = filled in, grey = calculated). Excel keeps live formulas; CSV is the same
 * figures as values, the tabs one after another in a single file.
 */
import type { PaymentsReport, ReportMoneyInRow, ReportRefundRow, ReportSettlementRow } from '../../api/adapters/events';

const ENTITY = 'Tower Overseas Ltd';
const MODES = ['Razorpay', 'UPI direct', 'Bank transfer', 'Cash', 'Other'] as const;
/** Formula ranges: room for 1000 payments, 1000 refunds and 200 settlements (data starts on row 5). */
const FIRST = 5;
const PAY_LAST = FIRST + 999;
const REF_LAST = FIRST + 999;
const SET_LAST = FIRST + 199;

const r2 = (n: number) => Math.round(n * 100) / 100;
const sum = (xs: number[]) => r2(xs.reduce((a, b) => a + b, 0));

// ── Dates: shown as the IST calendar day, e.g. 05-Oct-2026 ──────────────────
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const istParts = (isoText: string) => {
    const d = new Date(new Date(isoText).getTime() + 330 * 60_000);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() };
};
const dayText = (isoText: string | null) => {
    if (!isoText) return '';
    const p = istParts(isoText);
    return `${String(p.d).padStart(2, '0')}-${MON[p.m]}-${p.y}`;
};
/** A Date at UTC midnight of the IST day, so Excel shows that day whatever the viewer's timezone. */
const dayValue = (isoText: string | null) => {
    if (!isoText) return null;
    const p = istParts(isoText);
    return new Date(Date.UTC(p.y, p.m, p.d));
};

// ── Derived figures (same rules as the Excel formulas) ──────────────────────
type MoneyIn = ReportMoneyInRow & { feeExGst: number; net: number; refunded: number; stillDue: number; retained: number; status: string };
type Refund = ReportRefundRow & { registrationId: string; payerName: string; originalAmount: number | null; originalDate: string | null; check: string };
type Settlement = ReportSettlementRow & {
    payments: number;
    fees: number;
    refundsDeducted: number;
    refundCharges: number;
    adjustments: number;
    expected: number;
    remarks: string;
};

function derive(report: PaymentsReport) {
    const processed = report.refunds.filter((r) => r.status === 'Processed');
    const moneyIn: MoneyIn[] = report.moneyIn.map((m) => {
        const refunded = sum(processed.filter((r) => r.paymentRef && r.paymentRef === m.paymentRef).map((r) => r.amount));
        const stillDue = r2(Math.max(m.refundDue - refunded, 0));
        const status = m.amount > 0 && refunded >= m.amount ? 'Fully refunded' : stillDue > 0 ? 'Refund due' : refunded > 0 ? 'Partly refunded' : 'No refund due';
        return { ...m, feeExGst: r2(m.fee - m.feeGst), net: r2(m.amount - m.fee), refunded, stillDue, retained: r2(m.amount - refunded), status };
    });
    const byRef = new Map(moneyIn.map((m) => [m.paymentRef, m]));
    const refunds: Refund[] = report.refunds.map((r) => {
        const p = byRef.get(r.paymentRef);
        const complete = r.refundId && r.amount > 0 && r.status && r.mode && r.initiatedOn;
        return {
            ...r,
            registrationId: p?.registrationId ?? '',
            payerName: p?.payerName ?? '',
            originalAmount: p?.amount ?? null,
            originalDate: p?.paymentDate ?? null,
            check: !p ? 'No matching payment' : !complete ? 'Incomplete' : 'OK',
        };
    });
    const settlements: Settlement[] = report.settlements.map((s) => {
        const pays = moneyIn.filter((m) => m.settlementId === s.settlementId);
        const refs = processed.filter((r) => r.settlementId === s.settlementId);
        const payments = sum(pays.map((m) => m.amount));
        const fees = sum(pays.map((m) => m.fee));
        const refundsDeducted = sum(refs.map((r) => r.amount));
        const refundCharges = sum(refs.map((r) => r.charge));
        const eventOnly = r2(payments - fees - refundsDeducted - refundCharges);
        // Razorpay settles all products together: whatever else was in this settlement is an adjustment here.
        const adjustments = s.razorpayAmount == null ? 0 : r2(s.razorpayAmount - eventOnly);
        return {
            ...s,
            payments,
            fees,
            refundsDeducted,
            refundCharges,
            adjustments,
            expected: r2(eventOnly + adjustments),
            remarks:
                s.razorpayAmount == null
                    ? 'Could not read this settlement from Razorpay'
                    : adjustments !== 0
                      ? `Razorpay settled ₹${s.razorpayAmount.toLocaleString('en-IN')} in total; the adjustment is other payments, refunds or fees in the same settlement that are not from this event`
                      : '',
        };
    });

    const count = <T>(xs: T[], f: (x: T) => boolean) => xs.filter(f).length;
    const received = MODES.map((mode) => {
        const rows = moneyIn.filter((m) => m.paymentMode === mode);
        return { mode, count: rows.length, amount: sum(rows.map((m) => m.amount)) };
    });
    const refundedByMode = MODES.map((mode) => {
        const rows = processed.filter((r) => r.mode === mode);
        return { mode, count: rows.length, amount: sum(rows.map((r) => r.amount)) };
    });
    const pending = refunds.filter((r) => r.status === 'Pending');
    const failed = refunds.filter((r) => r.status === 'Failed');
    const due = moneyIn.filter((m) => m.stillDue > 0);
    const totalReceived = sum(received.map((x) => x.amount));
    const totalRefunded = sum(refundedByMode.map((x) => x.amount));
    const gateway = {
        feeExGst: sum(moneyIn.map((m) => m.feeExGst)),
        feeGst: sum(moneyIn.map((m) => m.feeGst)),
        refundExGst: sum(processed.map((r) => r.charge - r.chargeGst)),
        refundGst: sum(processed.map((r) => r.chargeGst)),
    };
    const totalGateway = sum(Object.values(gateway));
    const refs = moneyIn.map((m) => m.paymentRef).filter(Boolean);
    const refundIds = refunds.map((r) => r.refundId).filter(Boolean);
    const dupes = (xs: string[]) => xs.filter((x) => xs.indexOf(x) !== xs.lastIndexOf(x)).length;
    const settlementIds = new Set(settlements.map((s) => s.settlementId));
    const checks = [
        { label: 'Payments with an amount but no payment reference', count: count(moneyIn, (m) => m.amount > 0 && !m.paymentRef) },
        { label: 'Payment references used more than once', count: dupes(refs) },
        { label: 'Refund IDs used more than once', count: dupes(refundIds) },
        { label: 'Refund rows that are incomplete or do not match a payment', count: count(refunds, (r) => r.check !== 'OK') },
        { label: 'Payments refunded more than was received', count: count(moneyIn, (m) => m.refunded > m.amount) },
        { label: 'Payments with a refund still due', count: due.length },
        {
            label: 'Razorpay payments with no settlement listed on Bank Settlements',
            count: count(moneyIn, (m) => m.paymentMode === 'Razorpay' && !settlementIds.has(m.settlementId)),
        },
        { label: 'Settlements not yet matched to the bank', count: settlements.length },
    ];

    const dates = [...moneyIn.map((m) => m.paymentDate), ...refunds.map((r) => r.initiatedOn)].filter(Boolean).sort() as string[];
    const period = dates.length ? `${dayText(dates[0])} to ${dayText(dates[dates.length - 1])}` : '';

    return {
        moneyIn,
        refunds,
        settlements,
        summary: {
            period,
            received,
            totalReceived: { count: moneyIn.length, amount: totalReceived },
            refundedByMode,
            totalRefunded: { count: processed.length, amount: totalRefunded },
            pending: { count: pending.length, amount: sum(pending.map((r) => r.amount)) },
            failed: { count: failed.length, amount: sum(failed.map((r) => r.amount)) },
            due: { count: due.length, amount: sum(due.map((m) => m.stillDue)) },
            gateway,
            totalGateway,
            net: r2(totalReceived - totalRefunded - totalGateway),
            bank: {
                expected: { count: settlements.length, amount: sum(settlements.map((s) => s.expected)) },
                actual: { count: 0, amount: 0 },
            },
            checks,
        },
    };
}

// ── Column layouts ──────────────────────────────────────────────────────────
type Col = { h: string; w: number; calc?: boolean; money?: boolean; date?: boolean };
const MONEY_IN_COLS: Col[] = [
    { h: 'S. No.', w: 7 },
    { h: 'Registration ID', w: 28 },
    { h: 'Payer name', w: 24 },
    { h: 'Mobile', w: 15 },
    { h: 'Players covered', w: 18 },
    { h: 'Paid for', w: 18 },
    { h: 'Payment date', w: 13, date: true },
    { h: 'Payment mode', w: 14 },
    { h: 'Received into', w: 14 },
    { h: 'Razorpay Order ID', w: 24 },
    { h: 'Payment reference (unique)', w: 24 },
    { h: 'Bank UTR / RRN', w: 18 },
    { h: 'Invoice / receipt no.', w: 14 },
    { h: 'Amount received', w: 13, money: true },
    { h: 'Razorpay fee incl. GST', w: 13, money: true },
    { h: 'GST within fee', w: 11, money: true },
    { h: 'Fee excl. GST', w: 11, money: true, calc: true },
    { h: 'Net after fee', w: 12, money: true, calc: true },
    { h: 'Settlement ID', w: 22 },
    { h: 'Auction outcome', w: 14 },
    { h: 'Refund due', w: 12, money: true },
    { h: 'Refunded', w: 12, money: true, calc: true },
    { h: 'Refund still due', w: 12, money: true, calc: true },
    { h: 'Amount retained', w: 12, money: true, calc: true },
    { h: 'Refund status', w: 15, calc: true },
    { h: 'Remarks', w: 40 },
];
const MONEY_IN_GROUPS = [
    { label: 'WHO', from: 1, to: 6 },
    { label: 'HOW IT CAME IN', from: 7, to: 13 },
    { label: 'AMOUNT AND FEES', from: 14, to: 19 },
    { label: 'REFUND TRAIL', from: 20, to: 26 },
];
const REFUND_COLS: Col[] = [
    { h: 'S. No.', w: 7 },
    { h: 'Original payment reference', w: 24 },
    { h: 'Registration ID', w: 28, calc: true },
    { h: 'Payer name', w: 24, calc: true },
    { h: 'Original amount', w: 12, money: true, calc: true },
    { h: 'Original payment date', w: 13, date: true, calc: true },
    { h: 'Refund ID / reference (unique)', w: 24 },
    { h: 'Refund initiated on', w: 13, date: true },
    { h: 'Refund processed on', w: 13, date: true },
    { h: 'Refund mode', w: 13 },
    { h: 'Speed', w: 9 },
    { h: 'Reason', w: 16 },
    { h: 'Refund amount', w: 12, money: true },
    { h: 'Refund charge incl. GST', w: 12, money: true },
    { h: 'GST within charge', w: 11, money: true },
    { h: 'Status', w: 11 },
    { h: 'Bank ref (ARN / RRN / UTR)', w: 22 },
    { h: 'Settlement ID (deducted from)', w: 22 },
    { h: 'Credit note no.', w: 12 },
    { h: 'Approved by', w: 14 },
    { h: 'Check', w: 18, calc: true },
    { h: 'Remarks', w: 40 },
];
const REFUND_GROUPS = [
    { label: 'ORIGINAL PAYMENT', from: 1, to: 6 },
    { label: 'REFUND', from: 7, to: 12 },
    { label: 'AMOUNT AND CHARGES', from: 13, to: 16 },
    { label: 'PROOF AND APPROVAL', from: 17, to: 22 },
];
const SETTLEMENT_COLS: Col[] = [
    { h: 'Settlement ID', w: 24 },
    { h: 'Settlement date', w: 13, date: true },
    { h: 'Settlement UTR', w: 22 },
    { h: 'Payments in settlement', w: 13, money: true, calc: true },
    { h: 'Fees incl. GST', w: 12, money: true, calc: true },
    { h: 'Refunds deducted', w: 12, money: true, calc: true },
    { h: 'Refund charges', w: 12, money: true, calc: true },
    { h: 'Other adjustments (+/-)', w: 13, money: true },
    { h: 'Expected bank credit', w: 13, money: true, calc: true },
    { h: 'Actual bank credit', w: 13, money: true },
    { h: 'Bank credit date', w: 13, date: true },
    { h: 'Difference', w: 12, money: true, calc: true },
    { h: 'Status', w: 13, calc: true },
    { h: 'Remarks', w: 50 },
];
const SETTLEMENT_GROUPS = [
    { label: 'SETTLEMENT', from: 1, to: 3 },
    { label: 'WHAT SHOULD HAVE ARRIVED', from: 4, to: 9 },
    { label: 'WHAT THE BANK SHOWS', from: 10, to: 13 },
];

const moneyInValues = (m: MoneyIn, i: number) => [
    i + 1,
    m.registrationId,
    m.payerName,
    m.mobile,
    m.playersCovered,
    m.paidFor,
    m.paymentDate,
    m.paymentMode,
    m.receivedInto,
    m.orderId,
    m.paymentRef,
    m.bankRef,
    m.invoiceNo,
    m.amount,
    m.fee,
    m.feeGst,
    m.feeExGst,
    m.net,
    m.settlementId,
    m.auctionOutcome,
    m.refundDue,
    m.refunded,
    m.stillDue,
    m.retained,
    m.status,
    m.remarks,
];
const refundValues = (r: Refund, i: number) => [
    i + 1,
    r.paymentRef,
    r.registrationId,
    r.payerName,
    r.originalAmount,
    r.originalDate,
    r.refundId,
    r.initiatedOn,
    r.processedOn,
    r.mode,
    r.speed,
    r.reason,
    r.amount,
    r.charge,
    r.chargeGst,
    r.status,
    r.bankRef,
    r.settlementId,
    r.creditNote,
    r.approvedBy,
    r.check,
    r.remarks,
];
const settlementValues = (s: Settlement) => [
    s.settlementId,
    s.date,
    s.utr,
    s.payments,
    s.fees,
    s.refundsDeducted,
    s.refundCharges,
    s.adjustments,
    s.expected,
    null,
    null,
    null,
    'Not matched',
    s.remarks,
];

const GUIDE_POINTS = [
    'Fill three tabs: Money In, Refunds and Bank Settlements. In Summary, fill only rows 3 to 6.',
    'One row per successful payment on Money In. Leave out failed payments. A double charge is two rows.',
    'One row per refund on Refunds. A payment refunded in parts gets several rows with the same original payment reference.',
    'Include money received or refunded outside Razorpay (direct UPI, bank, cash).',
    "Razorpay API amounts are in paise: divide by 100. Razorpay's 'fee' already includes GST; 'tax' is the GST part.",
    "Razorpay's settlement recon report gives the settlement ID for each payment and refund.",
    'Room for 1000 payments, 1000 refunds and 200 settlements. Rows beyond that are not counted.',
    'Paste values only, so that dropdowns, formats and formulas stay intact. Keep IDs and mobile numbers as text.',
    'For the accountant to decide: GST treatment of the fees collected, credit notes on refunds, and input credit on gateway GST.',
];
const GUIDE_ROWS: [string, string, string, string, string][] = [
    ['Money In', 'S. No.', 'Running number.', 'Developer', '1'],
    ['Money In', 'Registration ID', 'Our registration reference.', 'PlayPass database', 'REG-0001'],
    ['Money In', 'Payer name', 'Person who paid.', 'PlayPass database', 'First Last'],
    ['Money In', 'Mobile', "Payer's mobile.", 'PlayPass database', '+91XXXXXXXXXX'],
    ['Money In', 'Players covered', 'Only if one payment covers more than one person.', 'PlayPass database', 'Name 1, Name 2'],
    ['Money In', 'Paid for', 'What the money was for. Options: Player registration, Team fee, Sponsorship, Other.', 'Developer / Amar', 'Player registration'],
    ['Money In', 'Payment date', 'Date the payment was captured or received.', 'Razorpay or bank statement', '05-Oct-2026'],
    ['Money In', 'Payment mode', 'How the money came in. Options: Razorpay, UPI direct, Bank transfer, Cash, Other.', 'PlayPass database', 'Razorpay'],
    ['Money In', 'Received into', 'Account or UPI ID that received it. No full bank account numbers.', 'Developer / Amar', 'Razorpay'],
    ['Money In', 'Razorpay Order ID', 'Blank if not through Razorpay.', 'Razorpay', 'order_XXXXXXXXXXXXXX'],
    ['Money In', 'Payment reference (unique)', 'Razorpay Payment ID, else UPI/bank UTR, else a made-up unique ref such as CASH-001. Refunds link on this.', 'Razorpay / bank statement', 'pay_XXXXXXXXXXXXXX'],
    ['Money In', 'Bank UTR / RRN', "Bank's reference for the payment.", 'Razorpay or bank statement', '12-digit number'],
    ['Money In', 'Invoice / receipt no.', 'Blank if none was issued.', 'Accounts', 'INV-001'],
    ['Money In', 'Amount received', 'Gross amount the payer paid. Successful payments only.', 'Razorpay amount ÷ 100', '1000.00'],
    ['Money In', 'Razorpay fee incl. GST', 'Total fee deducted. 0 or blank if not Razorpay.', 'Razorpay fee ÷ 100', '23.60'],
    ['Money In', 'GST within fee', 'GST part of that fee.', 'Razorpay tax ÷ 100', '3.60'],
    ['Money In', 'Fee excl. GST', 'Fee minus GST.', 'Calculated', '20.00'],
    ['Money In', 'Net after fee', 'Amount received minus fee.', 'Calculated', '976.40'],
    ['Money In', 'Settlement ID', 'Razorpay settlement that paid this out. Blank if received directly.', 'Razorpay settlement recon', 'setl_XXXXXXXXXXXXXX'],
    ['Money In', 'Auction outcome', 'Result for the player. Options: Picked, Not picked, Not applicable.', 'PlayPass database', 'Not picked'],
    ['Money In', 'Refund due', 'What should be refunded under the event terms. 0 or blank if nothing.', 'Developer / Amar', '1000.00'],
    ['Money In', 'Refunded', 'Total of Processed refunds on this payment.', 'Calculated', '1000.00'],
    ['Money In', 'Refund still due', 'Refund due minus refunded.', 'Calculated', '0.00'],
    ['Money In', 'Amount retained', 'Amount received minus refunded (before fees).', 'Calculated', '0.00'],
    ['Money In', 'Refund status', 'Where this payment stands.', 'Calculated', 'Fully refunded'],
    ['Money In', 'Remarks', 'Anything the accountant should know.', 'Developer / Amar', ''],
    ['Refunds', 'S. No.', 'Running number.', 'Developer', '1'],
    ['Refunds', 'Original payment reference', 'Must exactly match the Payment reference on Money In.', 'Razorpay payment_id', 'pay_XXXXXXXXXXXXXX'],
    ['Refunds', 'Registration ID', 'Pulled from Money In.', 'Calculated', ''],
    ['Refunds', 'Payer name', 'Pulled from Money In.', 'Calculated', ''],
    ['Refunds', 'Original amount', 'Pulled from Money In.', 'Calculated', ''],
    ['Refunds', 'Original payment date', 'Pulled from Money In.', 'Calculated', ''],
    ['Refunds', 'Refund ID / reference (unique)', 'Razorpay Refund ID, else the UTR of the manual refund.', 'Razorpay / bank statement', 'rfnd_XXXXXXXXXXXXXX'],
    ['Refunds', 'Refund initiated on', 'Date the refund was started.', 'Razorpay or bank statement', '01-Dec-2026'],
    ['Refunds', 'Refund processed on', 'Date it was marked processed. Blank if not yet.', 'Razorpay or bank statement', '02-Dec-2026'],
    ['Refunds', 'Refund mode', 'How the money went back. Options: Razorpay, UPI direct, Bank transfer, Cash, Other.', 'Razorpay / Amar', 'Razorpay'],
    ['Refunds', 'Speed', 'Speed actually processed. Options: Normal, Instant, N/A.', 'Razorpay', 'Normal'],
    ['Refunds', 'Reason', 'Why it was refunded. Options: Not picked, Withdrew, Duplicate payment, Event cancelled, Other.', 'Developer / Amar', 'Not picked'],
    ['Refunds', 'Refund amount', 'Amount returned to the payer.', 'Razorpay amount ÷ 100', '1000.00'],
    ['Refunds', 'Refund charge incl. GST', 'Extra charge for the refund (instant only). 0 for normal.', 'Razorpay', '0.00'],
    ['Refunds', 'GST within charge', 'GST part of that charge.', 'Razorpay', '0.00'],
    ['Refunds', 'Status', 'Only Processed refunds count in totals. Options: Processed, Pending, Failed.', 'Razorpay', 'Processed'],
    ['Refunds', 'Bank ref (ARN / RRN / UTR)', "Bank's proof of the refund. May arrive a few days late.", 'Razorpay or bank statement', ''],
    ['Refunds', 'Settlement ID (deducted from)', 'Settlement the refund was netted against. Blank if refunded directly.', 'Razorpay settlement recon', 'setl_XXXXXXXXXXXXXX'],
    ['Refunds', 'Credit note no.', 'Only where a GST invoice had been issued. Confirm with accountant.', 'Accounts', 'CN-001'],
    ['Refunds', 'Approved by', 'Who approved the refund.', 'Amar', 'Name'],
    ['Refunds', 'Check', 'Flags rows that do not tie back or are incomplete.', 'Calculated', 'OK'],
    ['Refunds', 'Remarks', 'Anything the accountant should know.', 'Developer / Amar', ''],
    ['Bank Settlements', 'Settlement ID', 'One row per Razorpay settlement.', 'Razorpay', 'setl_XXXXXXXXXXXXXX'],
    ['Bank Settlements', 'Settlement date', 'Date Razorpay settled.', 'Razorpay', '07-Oct-2026'],
    ['Bank Settlements', 'Settlement UTR', 'Find this on the bank statement.', 'Razorpay', 'UTR number'],
    ['Bank Settlements', 'Payments in settlement', 'From Money In.', 'Calculated', ''],
    ['Bank Settlements', 'Fees incl. GST', 'From Money In.', 'Calculated', ''],
    ['Bank Settlements', 'Refunds deducted', 'From Refunds.', 'Calculated', ''],
    ['Bank Settlements', 'Refund charges', 'From Refunds.', 'Calculated', ''],
    ['Bank Settlements', 'Other adjustments (+/-)', 'Anything else in the settlement, including non-event items. Explain in Remarks.', 'Razorpay', '0.00'],
    ['Bank Settlements', 'Expected bank credit', 'Payments less fees, refunds and charges, plus adjustments.', 'Calculated', ''],
    ['Bank Settlements', 'Actual bank credit', 'Amount on the bank statement.', 'Bank statement', '976.40'],
    ['Bank Settlements', 'Bank credit date', 'Date on the bank statement.', 'Bank statement', '08-Oct-2026'],
    ['Bank Settlements', 'Difference', 'Actual minus expected.', 'Calculated', '0.00'],
    ['Bank Settlements', 'Status', 'Matched when the difference is zero.', 'Calculated', 'Matched'],
    ['Bank Settlements', 'Remarks', 'Explain any adjustment or difference.', 'Developer / Amar', ''],
];

const fileBase = (report: PaymentsReport) =>
    `${report.event.title.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-')}-payments-and-refunds-${dayText(report.generatedAt)}`;

function download(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ── CSV ─────────────────────────────────────────────────────────────────────
const csvCell = (v: unknown) => {
    if (v == null) return '';
    const s = typeof v === 'number' ? v.toFixed(Number.isInteger(v) ? 0 : 2) : String(v);
    return /[",\n\r]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const money2 = (n: number) => n.toFixed(2);

export function downloadCsv(report: PaymentsReport) {
    const d = derive(report);
    const s = d.summary;
    const lines: unknown[][] = [];
    const title = report.event.title;
    const fmtRow = (cols: Col[], vals: unknown[]) =>
        vals.map((v, i) => (cols[i]?.date ? dayText(v as string | null) : cols[i]?.money && typeof v === 'number' ? money2(v) : v));

    lines.push([`${title}: payments and refunds summary`]);
    lines.push(['Business entity', ENTITY]);
    lines.push(['Period covered', s.period]);
    lines.push(['Prepared by', '']);
    lines.push(['Prepared on', dayText(report.generatedAt)]);
    lines.push([]);
    lines.push(['1. Money received', 'Count', 'Amount (₹)']);
    for (const r of s.received) lines.push([r.mode, r.count, money2(r.amount)]);
    lines.push(['Total received', s.totalReceived.count, money2(s.totalReceived.amount)]);
    lines.push([]);
    lines.push(['2. Refunds processed', 'Count', 'Amount (₹)']);
    for (const r of s.refundedByMode) lines.push([r.mode, r.count, money2(r.amount)]);
    lines.push(['Total refunded', s.totalRefunded.count, money2(s.totalRefunded.amount)]);
    lines.push(['Not yet processed: Pending (not in total)', s.pending.count, money2(s.pending.amount)]);
    lines.push(['Not processed: Failed (not in total)', s.failed.count, money2(s.failed.amount)]);
    lines.push(['Refunds still due', s.due.count, money2(s.due.amount)]);
    lines.push([]);
    lines.push(['3. Payment gateway costs', '', 'Amount (₹)']);
    lines.push(['Razorpay fees on payments, excl. GST', '', money2(s.gateway.feeExGst)]);
    lines.push(['GST on those fees', '', money2(s.gateway.feeGst)]);
    lines.push(['Refund charges, excl. GST', '', money2(s.gateway.refundExGst)]);
    lines.push(['GST on refund charges', '', money2(s.gateway.refundGst)]);
    lines.push(['Total gateway costs', '', money2(s.totalGateway)]);
    lines.push([]);
    lines.push(['4. Net position', '', 'Amount (₹)']);
    lines.push(['Total received', '', money2(s.totalReceived.amount)]);
    lines.push(['Less: total refunded', '', money2(s.totalRefunded.amount)]);
    lines.push(['Less: total gateway costs', '', money2(s.totalGateway)]);
    lines.push(['Net amount left', '', money2(s.net)]);
    lines.push([]);
    lines.push(['5. Bank match (Razorpay settlements)', 'Count', 'Amount (₹)']);
    lines.push(['Expected bank credits', s.bank.expected.count, money2(s.bank.expected.amount)]);
    lines.push(['Actual bank credits', s.bank.actual.count, money2(s.bank.actual.amount)]);
    lines.push(['Difference (actual less expected)', '', '']);
    lines.push([]);
    lines.push(['6. Checks (each should be 0)', 'Count', 'Result']);
    for (const c of s.checks) lines.push([c.label, c.count, c.count === 0 ? 'OK' : 'CHECK']);
    lines.push([]);
    lines.push([]);

    lines.push([`${title}: money received (one row per successful payment)`]);
    lines.push(MONEY_IN_COLS.map((c) => c.h));
    d.moneyIn.forEach((m, i) => lines.push(fmtRow(MONEY_IN_COLS, moneyInValues(m, i))));
    lines.push([]);
    lines.push([]);

    lines.push([`${title}: refunds (one row per refund)`]);
    lines.push(REFUND_COLS.map((c) => c.h));
    d.refunds.forEach((r, i) => lines.push(fmtRow(REFUND_COLS, refundValues(r, i))));
    lines.push([]);
    lines.push([]);

    lines.push([`${title}: Razorpay settlements matched to the bank statement`]);
    lines.push(SETTLEMENT_COLS.map((c) => c.h));
    d.settlements.forEach((x) => lines.push(fmtRow(SETTLEMENT_COLS, settlementValues(x))));

    if (report.warnings.length) {
        lines.push([]);
        lines.push(['Notes from the export']);
        for (const w of report.warnings) lines.push([w]);
    }

    const text = '﻿' + lines.map((l) => l.map(csvCell).join(',')).join('\r\n');
    download(new Blob([text], { type: 'text/csv;charset=utf-8' }), `${fileBase(report)}.csv`);
}

// ── Excel ───────────────────────────────────────────────────────────────────
const NAVY = 'FF1E2A3E';
const GREY_HEAD = 'FFCDD3DD';
const GREY_CELL = 'FFEEF1F5';
const BORDER = { style: 'thin' as const, color: { argb: 'FFB8C0CC' } };
const BOX = { top: BORDER, left: BORDER, bottom: BORDER, right: BORDER };
const MONEY_FMT = '#,##0.00;-#,##0.00;"-"';
const DATE_FMT = 'dd-mmm-yyyy';

export async function downloadExcel(report: PaymentsReport) {
    const { default: ExcelJS } = await import('exceljs');
    type Sheet = import('exceljs').Worksheet;
    const d = derive(report);
    const s = d.summary;
    const wb = new ExcelJS.Workbook();
    wb.creator = 'PlayPass admin';
    wb.created = new Date();
    wb.calcProperties.fullCalcOnLoad = true;
    const title = report.event.title;

    const titleRows = (ws: Sheet, heading: string, sub: string) => {
        ws.getCell('A1').value = heading;
        ws.getCell('A1').font = { bold: true, size: 14 };
        ws.getCell('A2').value = sub;
        ws.getCell('A2').font = { italic: true, size: 9, color: { argb: 'FF5B6472' } };
    };

    /** A data tab: group row 3, header row 4, rows from 5. `formulas[col]` builds a calculated cell's formula for a row. */
    const dataSheet = (
        name: string,
        heading: string,
        cols: Col[],
        groups: { label: string; from: number; to: number }[],
        rows: unknown[][],
        formulas: Record<number, (r: number) => string>,
    ) => {
        const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 4 }] });
        titleRows(ws, heading, 'Navy headers: fill in (white cells). Grey headers and cells: calculated automatically, do not type over. Amounts in ₹. See the Guide tab.');
        cols.forEach((c, i) => (ws.getColumn(i + 1).width = c.w));
        for (const g of groups) {
            if (g.to > g.from) ws.mergeCells(3, g.from, 3, g.to);
            const cell = ws.getCell(3, g.from);
            cell.value = g.label;
            cell.font = { bold: true, size: 9, color: { argb: 'FF1E2A3E' } };
            cell.alignment = { horizontal: 'center' };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE3E8F0' } };
        }
        const head = ws.getRow(4);
        head.height = 32;
        cols.forEach((c, i) => {
            const cell = head.getCell(i + 1);
            cell.value = c.h;
            cell.font = { bold: true, size: 9, color: { argb: c.calc ? 'FF1E2A3E' : 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.calc ? GREY_HEAD : NAVY } };
            cell.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' };
            cell.border = BOX;
        });
        rows.forEach((vals, idx) => {
            const r = FIRST + idx;
            const row = ws.getRow(r);
            cols.forEach((c, i) => {
                const cell = row.getCell(i + 1);
                const v = vals[i];
                const f = formulas[i + 1];
                if (f) cell.value = { formula: f(r), result: c.date ? (dayValue(v as string | null) ?? '') : ((v ?? '') as string | number) };
                else if (c.date) cell.value = dayValue(v as string | null);
                else cell.value = v === '' || v == null ? null : (v as string | number);
                if (c.money) cell.numFmt = MONEY_FMT;
                if (c.date) cell.numFmt = DATE_FMT;
                if (c.calc) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREY_CELL } };
                cell.border = BOX;
                cell.font = { size: 10 };
            });
        });
        return ws;
    };

    // Summary first, filled in once the data tabs exist (its formulas point at them).
    const sum$ = wb.addWorksheet('Summary');

    const MI = "'Money In'";
    const RF = 'Refunds';
    const BS = "'Bank Settlements'";
    const pr = (col: string) => `${MI}!${col}${FIRST}:${col}${PAY_LAST}`;
    const rr = (col: string) => `${RF}!${col}${FIRST}:${col}${REF_LAST}`;
    const sr = (col: string) => `${BS}!${col}${FIRST}:${col}${SET_LAST}`;

    dataSheet('Money In', `${title}: money received (one row per successful payment)`, MONEY_IN_COLS, MONEY_IN_GROUPS, d.moneyIn.map(moneyInValues), {
        17: (r) => `O${r}-P${r}`,
        18: (r) => `N${r}-O${r}`,
        22: (r) => `SUMIFS(${rr('M')},${rr('B')},K${r},${rr('P')},"Processed")`,
        23: (r) => `MAX(U${r}-V${r},0)`,
        24: (r) => `N${r}-V${r}`,
        25: (r) => `IF(AND(N${r}>0,V${r}>=N${r}),"Fully refunded",IF(W${r}>0,"Refund due",IF(V${r}>0,"Partly refunded","No refund due")))`,
    });
    const look = (col: string, r: number) => `IFERROR(INDEX(${pr(col)},MATCH(B${r},${pr('K')},0)),"")`;
    dataSheet('Refunds', `${title}: refunds (one row per refund)`, REFUND_COLS, REFUND_GROUPS, d.refunds.map(refundValues), {
        3: (r) => look('B', r),
        4: (r) => look('C', r),
        5: (r) => look('N', r),
        6: (r) => look('G', r),
        21: (r) =>
            `IF(COUNTIF(${pr('K')},B${r})=0,"No matching payment",IF(OR(G${r}="",M${r}<=0,P${r}="",J${r}="",H${r}=""),"Incomplete","OK"))`,
    });
    dataSheet('Bank Settlements', `${title}: Razorpay settlements matched to the bank statement`, SETTLEMENT_COLS, SETTLEMENT_GROUPS, d.settlements.map(settlementValues), {
        4: (r) => `SUMIFS(${pr('N')},${pr('S')},A${r})`,
        5: (r) => `SUMIFS(${pr('O')},${pr('S')},A${r})`,
        6: (r) => `SUMIFS(${rr('M')},${rr('R')},A${r},${rr('P')},"Processed")`,
        7: (r) => `SUMIFS(${rr('N')},${rr('R')},A${r},${rr('P')},"Processed")`,
        9: (r) => `D${r}-E${r}-F${r}-G${r}+H${r}`,
        12: (r) => `IF(J${r}="","",J${r}-I${r})`,
        13: (r) => `IF(J${r}="","Not matched",IF(ABS(L${r})<0.01,"Matched","Difference"))`,
    });

    // ── Summary ──
    const ws = sum$;
    ws.getColumn(1).width = 58;
    ws.getColumn(2).width = 22;
    ws.getColumn(3).width = 16;
    titleRows(ws, `${title}: payments and refunds summary`, 'Fill in only the white boxes in rows 3 to 6. Everything below calculates from the other tabs.');
    const info: [string, string][] = [
        ['Business entity', ENTITY],
        ['Period covered', s.period],
        ['Prepared by', ''],
        ['Prepared on', dayText(report.generatedAt)],
    ];
    info.forEach(([k, v], i) => {
        const row = ws.getRow(3 + i);
        row.getCell(1).value = k;
        row.getCell(1).font = { bold: true, size: 10 };
        ws.mergeCells(3 + i, 2, 3 + i, 3);
        row.getCell(2).value = v || null;
        row.getCell(2).border = BOX;
    });

    let r = 8;
    const section = (label: string, c2: string, c3: string) => {
        const row = ws.getRow(r++);
        [label, c2, c3].forEach((v, i) => {
            const cell = row.getCell(i + 1);
            cell.value = v || null;
            cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
            if (i > 0) cell.alignment = { horizontal: 'right' };
        });
    };
    const line = (label: string, count: { f: string; v: number } | null, amount: { f: string; v: number | string } | null, bold = false) => {
        const row = ws.getRow(r++);
        row.getCell(1).value = label;
        if (count) row.getCell(2).value = { formula: count.f, result: count.v };
        if (amount) {
            row.getCell(3).value = { formula: amount.f, result: amount.v };
            if (typeof amount.v === 'number') row.getCell(3).numFmt = MONEY_FMT;
        }
        for (let i = 1; i <= 3; i++) {
            row.getCell(i).border = BOX;
            row.getCell(i).font = { size: 10, bold };
            if (i > 1) row.getCell(i).alignment = { horizontal: 'right' };
        }
        return r - 1;
    };

    section('1. Money received', 'Count', 'Amount (₹)');
    const recStart = r;
    for (const x of s.received) line(x.mode, { f: `COUNTIF(${pr('H')},"${x.mode}")`, v: x.count }, { f: `SUMIF(${pr('H')},"${x.mode}",${pr('N')})`, v: x.amount });
    const recTotal = line('Total received', { f: `SUM(B${recStart}:B${r - 1})`, v: s.totalReceived.count }, { f: `SUM(C${recStart}:C${r - 1})`, v: s.totalReceived.amount }, true);
    r++;
    section('2. Refunds processed', 'Count', 'Amount (₹)');
    const refStart = r;
    for (const x of s.refundedByMode)
        line(
            x.mode,
            { f: `COUNTIFS(${rr('J')},"${x.mode}",${rr('P')},"Processed")`, v: x.count },
            { f: `SUMIFS(${rr('M')},${rr('J')},"${x.mode}",${rr('P')},"Processed")`, v: x.amount },
        );
    const refTotal = line('Total refunded', { f: `SUM(B${refStart}:B${r - 1})`, v: s.totalRefunded.count }, { f: `SUM(C${refStart}:C${r - 1})`, v: s.totalRefunded.amount }, true);
    line('Not yet processed: Pending (not in total)', { f: `COUNTIF(${rr('P')},"Pending")`, v: s.pending.count }, { f: `SUMIF(${rr('P')},"Pending",${rr('M')})`, v: s.pending.amount });
    line('Not processed: Failed (not in total)', { f: `COUNTIF(${rr('P')},"Failed")`, v: s.failed.count }, { f: `SUMIF(${rr('P')},"Failed",${rr('M')})`, v: s.failed.amount });
    line('Refunds still due', { f: `COUNTIF(${pr('W')},">0")`, v: s.due.count }, { f: `SUM(${pr('W')})`, v: s.due.amount });
    r++;
    section('3. Payment gateway costs', '', 'Amount (₹)');
    const gStart = r;
    line('Razorpay fees on payments, excl. GST', null, { f: `SUM(${pr('Q')})`, v: s.gateway.feeExGst });
    line('GST on those fees', null, { f: `SUM(${pr('P')})`, v: s.gateway.feeGst });
    line('Refund charges, excl. GST', null, { f: `SUMIF(${rr('P')},"Processed",${rr('N')})-SUMIF(${rr('P')},"Processed",${rr('O')})`, v: s.gateway.refundExGst });
    line('GST on refund charges', null, { f: `SUMIF(${rr('P')},"Processed",${rr('O')})`, v: s.gateway.refundGst });
    const gTotal = line('Total gateway costs', null, { f: `SUM(C${gStart}:C${r - 1})`, v: s.totalGateway }, true);
    r++;
    section('4. Net position', '', 'Amount (₹)');
    line('Total received', null, { f: `C${recTotal}`, v: s.totalReceived.amount });
    line('Less: total refunded', null, { f: `C${refTotal}`, v: s.totalRefunded.amount });
    line('Less: total gateway costs', null, { f: `C${gTotal}`, v: s.totalGateway });
    line('Net amount left', null, { f: `C${recTotal}-C${refTotal}-C${gTotal}`, v: s.net }, true);
    r++;
    section('5. Bank match (Razorpay settlements)', 'Count', 'Amount (₹)');
    const exp = line('Expected bank credits', { f: `COUNTIF(${sr('A')},"?*")`, v: s.bank.expected.count }, { f: `SUM(${sr('I')})`, v: s.bank.expected.amount });
    const act = line('Actual bank credits', { f: `COUNT(${sr('J')})`, v: 0 }, { f: `SUM(${sr('J')})`, v: 0 });
    line('Difference (actual less expected)', null, { f: `C${act}-C${exp}`, v: r2(0 - s.bank.expected.amount) }, true);
    r++;
    section('6. Checks (each should be 0)', 'Count', 'Result');
    const checkFormulas = [
        `COUNTIFS(${pr('N')},">0",${pr('K')},"")`,
        `SUMPRODUCT((${pr('K')}<>"")*(COUNTIF(${pr('K')},${pr('K')})>1))`,
        `SUMPRODUCT((${rr('G')}<>"")*(COUNTIF(${rr('G')},${rr('G')})>1))`,
        `COUNTIFS(${rr('U')},"?*",${rr('U')},"<>OK")`,
        `SUMPRODUCT((${pr('V')}>${pr('N')})*1)`,
        `COUNTIF(${pr('W')},">0")`,
        `SUMPRODUCT((${pr('H')}="Razorpay")*(COUNTIF(${sr('A')},${pr('S')})=0))`,
        `COUNTIFS(${sr('A')},"?*",${sr('M')},"<>Matched")`,
    ];
    s.checks.forEach((c, i) => {
        const at = r;
        line(c.label, { f: checkFormulas[i], v: c.count }, { f: `IF(B${at}=0,"OK","CHECK")`, v: c.count === 0 ? 'OK' : 'CHECK' });
        ws.getRow(at).getCell(3).font = { bold: true, size: 10 };
    });

    if (report.warnings.length) {
        r++;
        ws.getRow(r++).getCell(1).value = 'Notes from the export';
        ws.getRow(r - 1).getCell(1).font = { bold: true, size: 10 };
        for (const w of report.warnings) {
            const cell = ws.getRow(r++).getCell(1);
            cell.value = w;
            cell.font = { size: 9, color: { argb: 'FF8A5A00' } };
        }
    }

    // ── Guide ──
    const g = wb.addWorksheet('Guide');
    [18, 28, 70, 26, 22].forEach((w, i) => (g.getColumn(i + 1).width = w));
    g.getCell('A1').value = 'Guide for whoever fills this in';
    g.getCell('A1').font = { bold: true, size: 14 };
    GUIDE_POINTS.forEach((p, i) => {
        g.getCell(3 + i, 1).value = `• ${p}`;
        g.getCell(3 + i, 1).font = { size: 10 };
    });
    const gh = 3 + GUIDE_POINTS.length + 1;
    ['Tab', 'Column', 'What goes in it', 'Where it comes from', 'Format example (not real data)'].forEach((h, i) => {
        const cell = g.getCell(gh, i + 1);
        cell.value = h;
        cell.font = { bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
    });
    GUIDE_ROWS.forEach((row, i) =>
        row.forEach((v, j) => {
            const cell = g.getCell(gh + 1 + i, j + 1);
            cell.value = v || null;
            cell.border = BOX;
            cell.font = { size: 10 };
            cell.alignment = { wrapText: j === 2, vertical: 'top' };
        }),
    );

    const buf = await wb.xlsx.writeBuffer();
    download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${fileBase(report)}.xlsx`);
}
