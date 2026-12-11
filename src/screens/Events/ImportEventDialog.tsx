import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Upload } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../components/ui/dialog';
import { importEventBundle, type EventBundle } from '../../api/adapters/events';
import { fmtDate } from './format';

/** Import a tournament exported from another PlayPass dashboard (e.g. staging), after one confirmation. */
export default function ImportEventDialog() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const input = useRef<HTMLInputElement>(null);
    const [bundle, setBundle] = useState<EventBundle | null>(null);

    const pick = async (file: File | undefined) => {
        if (!file) return;
        try {
            const parsed = JSON.parse(await file.text()) as EventBundle;
            if (parsed?.kind !== 'playpass-event' || !parsed.event) throw new Error();
            setBundle(parsed);
        } catch {
            toast.error("That file isn't a PlayPass event export.");
        } finally {
            if (input.current) input.current.value = '';
        }
    };

    const importMutation = useMutation({
        mutationFn: (b: EventBundle) => importEventBundle(b),
        onSuccess: (result) => {
            setBundle(null);
            const host = result.host ? ` under ${result.host.name}${result.host.created ? ' (new host)' : ''}` : '';
            toast.success(`${result.title} imported${host} with ${result.players} players.`);
            if (result.skipped.length) toast.warning(`Not added: ${result.skipped.join(', ')}`);
            void queryClient.invalidateQueries({ queryKey: ['admin-events-list'] });
            navigate(`/admin/events/${result.eventId}`);
        },
        onError: (err: { message?: string }) => toast.error(err.message || 'Could not import the tournament'),
    });

    const admins = bundle?.host?.members.filter((m) => m.role === 'admin') ?? [];

    return (
        <>
            <input ref={input} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
            <Button variant="outline" onClick={() => input.current?.click()}>
                <Upload className="mr-1.5 h-4 w-4" /> Import event
            </Button>
            <Dialog open={Boolean(bundle)} onOpenChange={(open) => !open && !importMutation.isPending && setBundle(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Import {bundle?.event.title}?</DialogTitle>
                        <DialogDescription>
                            This adds the tournament to this dashboard's database. Nothing that is already here is changed or removed.
                        </DialogDescription>
                    </DialogHeader>
                    {bundle && (
                        <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm">
                            <dt className="text-muted-foreground">When</dt>
                            <dd>{fmtDate(bundle.event.eventDate)} · {[bundle.event.venueName, bundle.event.venueArea].filter(Boolean).join(', ')}</dd>
                            <dt className="text-muted-foreground">Format</dt>
                            <dd>{bundle.event.format}</dd>
                            <dt className="text-muted-foreground">Host</dt>
                            <dd>{bundle.host ? `${bundle.host.name} (created if it isn't here yet)` : 'None'}</dd>
                            <dt className="text-muted-foreground">Admins</dt>
                            <dd>{admins.length ? admins.map((m) => m.name).join(', ') : '—'}</dd>
                            <dt className="text-muted-foreground">Players</dt>
                            <dd>{bundle.entrants.length}, with their teams and line-ups</dd>
                            <dt className="text-muted-foreground">Link</dt>
                            <dd className="break-all">/{bundle.event.slug}</dd>
                        </dl>
                    )}
                    <DialogFooter>
                        <Button variant="ghost" disabled={importMutation.isPending} onClick={() => setBundle(null)}>
                            Cancel
                        </Button>
                        <Button disabled={importMutation.isPending} onClick={() => bundle && importMutation.mutate(bundle)}>
                            {importMutation.isPending ? 'Importing…' : 'Import tournament'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
}
