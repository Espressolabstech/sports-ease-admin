// Trusted raters (from the prototype): only PlayPass can grant rating access. Raters sign in at the organiser app's /rater
// with this mobile number. Removing a rater signs them out and their ratings stop counting.
import { useState } from 'react';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { addRater, listRaters, removeRater, type RaterRow } from '../../api/adapters/raters';
import { useAdminAuth } from '../../contexts/AdminAuthContext';

export default function Raters() {
    const { can } = useAdminAuth();
    const queryClient = useQueryClient();
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const { data, isLoading } = useQuery({ queryKey: ['admin-raters'], queryFn: listRaters });
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-raters'] });
    const add = useMutation({
        mutationFn: () => addRater(name.trim(), phone),
        onSuccess: () => {
            toast.success(`${name.trim()} can now rate players.`);
            setName('');
            setPhone('');
            refresh();
        },
        onError: (e: { message?: string }) => toast.error(e.message || 'Could not add the rater'),
    });
    const remove = useMutation({
        mutationFn: (r: RaterRow) => removeRater(r.id),
        onSuccess: (_x, r) => {
            toast.success(`${r.name} removed.`);
            refresh();
        },
        onError: (e: { message?: string }) => toast.error(e.message || 'Could not remove the rater'),
    });
    const active = (data?.raters ?? []).filter((r) => r.active);
    const manage = can('players.manage');

    return (
        <div className="max-w-2xl space-y-6">
            <div>
                <h1 className="text-2xl font-semibold">Trusted raters</h1>
                <p className="text-sm text-muted-foreground">
                    Only the platform can grant rating access. Raters sign in to the rater console with this mobile number.
                    {data ? ` ${data.selfRatedPlayers} players have a self-rating.` : ''}
                </p>
            </div>
            {manage && (
                <form
                    className="flex flex-col gap-2 sm:flex-row"
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (name.trim() && phone.length === 10) add.mutate();
                    }}
                >
                    <Input aria-label="Rater name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Rater name" maxLength={60} className="h-11" />
                    <Input
                        aria-label="Mobile number"
                        value={phone}
                        inputMode="numeric"
                        maxLength={10}
                        onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                        placeholder="10-digit mobile"
                        className="h-11 sm:max-w-[180px]"
                    />
                    <Button type="submit" className="h-11" disabled={!name.trim() || phone.length !== 10 || add.isPending}>
                        Add rater
                    </Button>
                </form>
            )}
            <ul className="divide-y rounded-xl border bg-card">
                {active.map((r) => (
                    <li key={r.id} className="flex items-center justify-between px-4 py-3">
                        <div>
                            <p className="font-medium">{r.name}</p>
                            <p className="text-xs text-muted-foreground">
                                {r.phone} · {r.ratingsGiven} {r.ratingsGiven === 1 ? 'rating' : 'ratings'} given
                            </p>
                        </div>
                        {manage && (
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Remove ${r.name}`}
                                disabled={remove.isPending}
                                onClick={() => {
                                    if (window.confirm(`Remove ${r.name}? They'll be signed out and their ratings stop counting.`)) remove.mutate(r);
                                }}
                            >
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        )}
                    </li>
                ))}
                {!isLoading && !active.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">No raters yet</li>}
                {isLoading && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Loading…</li>}
            </ul>
        </div>
    );
}
