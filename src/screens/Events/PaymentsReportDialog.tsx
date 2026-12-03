import { useState } from 'react';
import { FileSpreadsheet, FileText, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { getPaymentsReport } from '../../api/adapters/events';
import { downloadCsv, downloadExcel } from './paymentsReport';

type Format = 'xlsx' | 'csv';

const OPTIONS: { key: Format; label: string; hint: string; icon: typeof FileText }[] = [
    {
        key: 'xlsx',
        label: 'Excel (.xlsx)',
        hint: 'Summary, Money In, Refunds, Bank Settlements and Guide tabs, with live formulas, like the template.',
        icon: FileSpreadsheet,
    },
    {
        key: 'csv',
        label: 'CSV (.csv)',
        hint: 'One file with the same figures as values: summary first, then each table one after another.',
        icon: FileText,
    },
];

/** Asks Excel or CSV, then downloads the payments and refunds trail for this event (read live from Razorpay). */
export default function PaymentsReportDialog({ eventId, open, onClose }: { eventId: string; open: boolean; onClose: () => void }) {
    const [format, setFormat] = useState<Format>('xlsx');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [warnings, setWarnings] = useState<string[] | null>(null);

    const close = () => {
        if (busy) return;
        setError(null);
        setWarnings(null);
        onClose();
    };

    const run = async () => {
        setBusy(true);
        setError(null);
        setWarnings(null);
        try {
            const report = await getPaymentsReport(eventId);
            if (format === 'xlsx') await downloadExcel(report);
            else downloadCsv(report);
            setWarnings(report.warnings);
        } catch (err) {
            setError((err as { message?: string })?.message || 'Could not build the report.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(o) => !o && close()}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Download payments and refunds report</DialogTitle>
                    <DialogDescription>
                        Every payment and refund for this event, with Razorpay fees, GST and settlements, in the accountant's template. Which format do you
                        want?
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-2" role="radiogroup" aria-label="File format">
                    {OPTIONS.map((o) => {
                        const on = format === o.key;
                        return (
                            <button
                                key={o.key}
                                type="button"
                                role="radio"
                                aria-checked={on}
                                disabled={busy}
                                onClick={() => setFormat(o.key)}
                                className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition-colors ${
                                    on ? 'border-[hsl(var(--admin-lime))] bg-[hsl(var(--admin-lime))]/10' : 'border-border hover:bg-muted/50'
                                }`}
                            >
                                <o.icon className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" />
                                <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-medium">{o.label}</span>
                                    <span className="block text-xs text-muted-foreground">{o.hint}</span>
                                </span>
                                <span
                                    className={`mt-1 h-4 w-4 shrink-0 rounded-full border-2 ${
                                        on ? 'border-[hsl(var(--admin-lime))] bg-[hsl(var(--admin-lime))]' : 'border-muted-foreground/40'
                                    }`}
                                />
                            </button>
                        );
                    })}
                </div>

                {busy && (
                    <p className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" /> Reading payments, refunds and settlements from Razorpay. This can take a minute.
                    </p>
                )}
                {error && <p className="text-sm text-destructive">{error}</p>}
                {warnings && (
                    <div className="space-y-1.5 text-sm">
                        <p className="inline-flex items-center gap-1.5 font-medium">
                            <CheckCircle2 className="h-4 w-4 text-[hsl(var(--admin-status-lime))]" /> Downloaded
                        </p>
                        {warnings.map((w) => (
                            <p key={w} className="flex gap-1.5 text-xs text-[hsl(var(--admin-status-amber))]">
                                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {w}
                            </p>
                        ))}
                    </div>
                )}

                <DialogFooter>
                    <Button variant="outline" disabled={busy} onClick={close}>
                        {warnings ? 'Close' : 'Cancel'}
                    </Button>
                    <Button
                        className="bg-[hsl(var(--admin-lime))] text-[hsl(var(--admin-lime-foreground))] hover:bg-[hsl(var(--admin-lime))]/90"
                        disabled={busy}
                        onClick={run}
                    >
                        {busy ? 'Preparing…' : `Download ${format === 'xlsx' ? 'Excel' : 'CSV'}`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
