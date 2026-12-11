// Official hosts (from the prototype): each host has a profile with its logo, admins and team members.
// Only their mobile numbers can sign in to the host app.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Check, ChevronRight, Trash2, X } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import { addOfficialHost, dismissHostApplication, listOfficialHosts, removeOfficialHost } from '../../api/adapters/official-hosts';
import { HostLogo, formatPhone } from './HostProfile';

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function OfficialHosts() {
    const { can } = useAdminAuth();
    const manage = can('events.manage');
    const queryClient = useQueryClient();
    const { data, isLoading } = useQuery({ queryKey: ['admin-official-hosts'], queryFn: listOfficialHosts });
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-official-hosts'] });
    const [name, setName] = useState('');
    const [adminName, setAdminName] = useState('');
    const [phone, setPhone] = useState('');
    const [error, setError] = useState('');

    const add = useMutation({
        mutationFn: (input: { name: string; adminName?: string; phone: string; city?: string }) => addOfficialHost(input),
        onSuccess: (_d, input) => {
            toast.success(`${input.name.trim()} is now an official host.`);
            setName('');
            setAdminName('');
            setPhone('');
            setError('');
            refresh();
        },
        onError: (e: { message?: string }) => setError(e.message || 'Could not add the host'),
    });
    const makeOfficial = useMutation({
        mutationFn: (a: { name: string; phone: string; city: string }) => addOfficialHost(a),
        onSuccess: (_d, a) => {
            toast.success(`${a.name} is now an official host.`);
            refresh();
        },
        onError: (e: { message?: string }) => toast.error(e.message || 'Could not add the host'),
    });
    const remove = useMutation({
        mutationFn: (h: { id: string; name: string }) => removeOfficialHost(h.id),
        onSuccess: (_d, h) => {
            toast.success(`${h.name} and its members can no longer sign in as a host.`);
            refresh();
        },
        onError: (e: { message?: string }) => toast.error(e.message || 'Could not remove the host'),
    });
    const dismiss = useMutation({ mutationFn: dismissHostApplication, onSuccess: refresh });

    const hosts = data?.hosts ?? [];
    const applications = data?.applications ?? [];

    return (
        <div className="max-w-2xl space-y-8">
            <div>
                <h1 className="text-2xl font-semibold">Official hosts</h1>
                <p className="text-sm text-muted-foreground">Each host has a profile with its logo, admins and team members. Only their mobile numbers can sign in as a host.</p>
            </div>

            {manage && (
                <form
                    className="space-y-3 rounded-xl border bg-card p-4"
                    noValidate
                    onSubmit={(e) => {
                        e.preventDefault();
                        add.mutate({ name, adminName, phone });
                    }}
                >
                    <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="host-name">Host name</Label>
                            <Input id="host-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Organisation name" className="h-11" />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="host-admin">First admin</Label>
                            <Input id="host-admin" value={adminName} maxLength={60} onChange={(e) => setAdminName(e.target.value)} placeholder="Full name" className="h-11" />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="host-phone">Admin's mobile number</Label>
                            <Input id="host-phone" type="tel" inputMode="numeric" value={phone} maxLength={16} onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, ''))} placeholder="10-digit mobile" className="h-11" />
                        </div>
                    </div>
                    {error ? (
                        <p role="alert" className="text-sm text-destructive">
                            {error}
                        </p>
                    ) : null}
                    <Button type="submit" className="h-11" disabled={add.isPending}>
                        Add official host
                    </Button>
                </form>
            )}

            <section aria-label="Official hosts" className="space-y-2">
                <h2 className="text-sm font-semibold text-muted-foreground">{hosts.length === 1 ? '1 official host' : `${hosts.length} official hosts`}</h2>
                <ul className="divide-y rounded-xl border bg-card">
                    {hosts.map((h) => (
                        <li key={h.id} className="flex items-center gap-1 pr-2">
                            <Link to={`/admin/hosts/${h.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-muted/50">
                                <HostLogo host={h} className="h-10 w-10 text-sm" />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-medium">{h.name}</p>
                                    <p className="text-xs tabular-nums text-muted-foreground">
                                        {[count(h.admins, 'admin'), count(h.teamMembers, 'team member'), count(h.tournaments, 'tournament'), h.city, `Added ${format(new Date(h.addedAt), 'd MMM yyyy')}`].filter(Boolean).join(' · ')}
                                    </p>
                                </div>
                                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                            </Link>
                            {manage && (
                                <Button variant="ghost" size="icon" aria-label={`Remove ${h.name}`} disabled={remove.isPending} onClick={() => remove.mutate(h)}>
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            )}
                        </li>
                    ))}
                    {!hosts.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">{isLoading ? 'Loading…' : 'No official hosts yet. Nobody can sign in as a host until you add one.'}</li>}
                </ul>
            </section>

            <section aria-label="Applications" className="space-y-2">
                <h2 className="text-sm font-semibold text-muted-foreground">Applications from "Become a host"</h2>
                <ul className="divide-y rounded-xl border bg-card">
                    {applications.map((a) => (
                        <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="min-w-0">
                                <p className="truncate font-medium">{a.name}</p>
                                <p className="text-xs tabular-nums text-muted-foreground">{`${formatPhone(a.phone)} · ${a.city} · Applied ${format(new Date(a.appliedAt), 'd MMM yyyy')}`}</p>
                            </div>
                            {manage && (
                                <div className="flex shrink-0 gap-1">
                                    <Button size="sm" className="h-9" aria-label={`Make ${a.name} an official host`} disabled={makeOfficial.isPending} onClick={() => makeOfficial.mutate({ name: a.name, phone: a.phone, city: a.city })}>
                                        <Check className="mr-1 h-4 w-4" />
                                        Make official
                                    </Button>
                                    <Button variant="ghost" size="icon" aria-label={`Dismiss ${a.name}`} onClick={() => dismiss.mutate(a.id)}>
                                        <X className="h-4 w-4" />
                                    </Button>
                                </div>
                            )}
                        </li>
                    ))}
                    {!applications.length && <li className="px-4 py-6 text-center text-sm text-muted-foreground">No applications waiting</li>}
                </ul>
            </section>
        </div>
    );
}
