// Activity (from the prototype): one feed of what happened across PlayPass, built from the logs that already exist —
// refunds and payouts, tournament changes, and registration changes.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import { Skeleton } from '../../components/ui/skeleton';
import { Button } from '../../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select';
import { listActivity } from '../../api/adapters/official-hosts';
import { inr } from '../Events/format';

const KINDS = [
    { id: 'all', label: 'All activity' },
    { id: 'money', label: 'Refunds & payouts' },
    { id: 'tournaments', label: 'Tournament changes' },
    { id: 'registration', label: 'Registrations' },
];
const KIND_LABEL: Record<string, string> = { money: 'Money', tournaments: 'Tournament', registration: 'Registration' };

export default function Activity() {
    const [kind, setKind] = useState('all');
    const [page, setPage] = useState(0);
    const { data, isLoading } = useQuery({ queryKey: ['admin-activity', kind, page], queryFn: () => listActivity(kind, page) });
    const rows = data?.rows ?? [];

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Select
                    value={kind}
                    onValueChange={(v) => {
                        setKind(v);
                        setPage(0);
                    }}
                >
                    <SelectTrigger className="w-56">
                        <SelectValue placeholder="All activity" />
                    </SelectTrigger>
                    <SelectContent>
                        {KINDS.map((k) => (
                            <SelectItem key={k.id} value={k.id}>
                                {k.label}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            <div className="rounded-xl bg-card shadow-sm">
                {isLoading ? (
                    <div className="space-y-3 p-6">
                        {Array.from({ length: 5 }).map((_, i) => (
                            <Skeleton key={i} className="h-12 w-full" />
                        ))}
                    </div>
                ) : rows.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16">
                        <FileText className="h-12 w-12 text-muted-foreground/30" />
                        <p className="mt-4 text-sm font-medium text-muted-foreground">No activity entries found.</p>
                    </div>
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-border text-left">
                                        <th className="px-4 py-3 font-medium text-muted-foreground">Action</th>
                                        <th className="px-4 py-3 font-medium text-muted-foreground">Event or venue</th>
                                        <th className="px-4 py-3 font-medium text-muted-foreground">Who</th>
                                        <th className="px-4 py-3 font-medium text-muted-foreground">Notes</th>
                                        <th className="px-4 py-3 font-medium text-muted-foreground">Timestamp</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((r) => (
                                        <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/30">
                                            <td className="px-4 py-3">
                                                <span className="font-medium">{r.action}</span>
                                                {r.amountInr != null && <span className="ml-2 tabular-nums text-muted-foreground">{inr(r.amountInr, { decimals: true })}</span>}
                                                <span className="mt-0.5 block text-xs text-muted-foreground">{KIND_LABEL[r.kind]}</span>
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">
                                                {r.subjectId ? (
                                                    <Link to={`/admin/events/${r.subjectId}`} className="hover:text-foreground hover:underline">
                                                        {r.subject}
                                                    </Link>
                                                ) : (
                                                    r.subject || '—'
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-muted-foreground">{r.who || '—'}</td>
                                            <td className="max-w-xs truncate px-4 py-3 text-muted-foreground" title={r.detail ?? undefined}>
                                                {r.detail || '—'}
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{new Date(r.at).toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        {(page > 0 || data?.hasMore) && (
                            <div className="flex items-center justify-between border-t border-border px-4 py-3">
                                <p className="text-xs text-muted-foreground">Page {page + 1}</p>
                                <div className="flex gap-1">
                                    <Button size="icon" variant="ghost" aria-label="Previous page" onClick={() => setPage(page - 1)} disabled={page === 0}>
                                        <ChevronLeft className="h-4 w-4" />
                                    </Button>
                                    <Button size="icon" variant="ghost" aria-label="Next page" onClick={() => setPage(page + 1)} disabled={!data?.hasMore}>
                                        <ChevronRight className="h-4 w-4" />
                                    </Button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
