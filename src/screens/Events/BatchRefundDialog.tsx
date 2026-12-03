import { useState } from 'react';
import { CheckCircle2, XCircle, Loader2, MailWarning } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { Progress } from '../../components/ui/progress';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { refundEventEntrant, type EventEntrantRow } from '../../api/adapters/events';
import { inr } from './format';

const lime = 'bg-[hsl(var(--admin-lime))] text-[hsl(var(--admin-lime-foreground))] hover:bg-[hsl(var(--admin-lime))]/90';

type Result = { id: string; name: string; ok: boolean; message: string; emailWarning?: string };

/**
 * Refunds several players one after another, using the same single-refund endpoint
 * (same checks, ledger entry and refund email per player). Stops nothing on a failure:
 * each player's result is listed so failed ones can be retried.
 */
export default function BatchRefundDialog({
    eventId,
    price,
    players,
    open,
    onClose,
    onFinished,
}: {
    eventId: string;
    price: number;
    players: EventEntrantRow[];
    open: boolean;
    onClose: () => void;
    /** Called after the run with the ids that were refunded. */
    onFinished: (refundedIds: string[]) => void;
}) {
    const [amount, setAmount] = useState(String(price));
    const [reason, setReason] = useState('');
    const [running, setRunning] = useState(false);
    const [current, setCurrent] = useState<string | null>(null);
    const [results, setResults] = useState<Result[]>([]);
    const done = results.length > 0 && !running;

    const amt = Number(amount);
    const valid = amt >= 1 && amt <= price && players.length > 0;

    const reset = () => {
        setAmount(String(price));
        setReason('');
        setResults([]);
        setCurrent(null);
    };

    const close = () => {
        if (running) return;
        reset();
        onClose();
    };

    const run = async () => {
        setRunning(true);
        setResults([]);
        const out: Result[] = [];
        for (const p of players) {
            setCurrent(p.name);
            try {
                const res = await refundEventEntrant(eventId, p.id, { amount: amt, reason: reason.trim() || undefined });
                out.push({
                    id: p.id,
                    name: p.name,
                    ok: true,
                    message: `${inr(res?.amount ?? amt, { decimals: true })} · ${res?.refundId ?? ''}`,
                    emailWarning: res?.emailedTo ? undefined : res && !res.hasEmail ? 'No email on file' : 'Email not sent',
                });
            } catch (err) {
                out.push({ id: p.id, name: p.name, ok: false, message: (err as { message?: string })?.message || 'Could not refund' });
            }
            setResults([...out]);
        }
        setCurrent(null);
        setRunning(false);
        onFinished(out.filter((r) => r.ok).map((r) => r.id));
    };

    const okCount = results.filter((r) => r.ok).length;
    const failCount = results.length - okCount;

    return (
        <Dialog open={open} onOpenChange={(o) => !o && close()}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {done ? 'Batch refund finished' : `Refund ${players.length} player${players.length === 1 ? '' : 's'}?`}
                    </DialogTitle>
                    <DialogDescription>
                        {done
                            ? `${okCount} refunded${failCount ? `, ${failCount} failed` : ''}. Razorpay sends refunds to their accounts in 5–7 working days.`
                            : 'Each player is refunded one at a time through Razorpay, gets the refund email, and is added to the ledger. Players who backed out are never included.'}
                    </DialogDescription>
                </DialogHeader>

                {!running && !done && (
                    <div className="space-y-3">
                        <div className="max-h-40 overflow-y-auto rounded-lg border border-border p-2 text-sm">
                            {players.map((p) => (
                                <div key={p.id} className="flex justify-between py-0.5">
                                    <span>{p.name}</span>
                                    <span className="text-muted-foreground">{p.phone ?? ''}</span>
                                </div>
                            ))}
                        </div>
                        <label className="block space-y-1">
                            <span className="text-sm font-medium">Amount per player (₹)</span>
                            <Input type="number" min={1} max={price} value={amount} onChange={(e) => setAmount(e.target.value)} />
                            <span className="text-xs text-muted-foreground">
                                Max {inr(price)} each · Total {inr((amt || 0) * players.length)}
                            </span>
                        </label>
                        <Textarea
                            placeholder="Reason (optional): saved in the ledger and shown to every player in the refund email"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                        />
                    </div>
                )}

                {(running || done) && (
                    <div className="space-y-3">
                        <Progress value={(results.length / players.length) * 100} />
                        <p className="text-sm text-muted-foreground">
                            {running ? (
                                <span className="inline-flex items-center gap-1.5">
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Refunding {results.length + 1} of {players.length}: {current}
                                </span>
                            ) : (
                                `${results.length} of ${players.length} processed`
                            )}
                        </p>
                        <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border p-2 text-sm">
                            {results.map((r) => (
                                <div key={r.id} className="flex items-start gap-2 py-0.5">
                                    {r.ok ? (
                                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[hsl(var(--admin-status-lime))]" />
                                    ) : (
                                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <span className="font-medium">{r.name}</span>
                                        <span className="ml-2 break-all text-xs text-muted-foreground">{r.message}</span>
                                        {r.ok && r.emailWarning && (
                                            <span className="ml-2 inline-flex items-center gap-1 text-xs text-[hsl(var(--admin-status-amber))]">
                                                <MailWarning className="h-3 w-3" /> {r.emailWarning}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                        {running && <p className="text-xs text-muted-foreground">Keep this window open until it finishes.</p>}
                    </div>
                )}

                <DialogFooter>
                    {done ? (
                        <Button onClick={close}>Close</Button>
                    ) : (
                        <>
                            <Button variant="outline" disabled={running} onClick={close}>
                                Cancel
                            </Button>
                            <Button className={lime} disabled={running || !valid} onClick={run}>
                                {running ? 'Refunding…' : `Refund ${players.length} · ${inr((amt || 0) * players.length)}`}
                            </Button>
                        </>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
