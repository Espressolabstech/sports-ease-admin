// One official host (from the prototype): logo and details, members with roles, and what team members may do.
import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { ArrowLeft, Check, ImagePlus, Minus, Trash2 } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Textarea } from '../../components/ui/textarea';
import { cn } from '../../utils/twMerge';
import { useAdminAuth } from '../../contexts/AdminAuthContext';
import {
    addHostMember,
    getOfficialHost,
    removeHostMember,
    setHostMemberRole,
    updateOfficialHost,
    uploadHostLogo,
    type HostRole,
    type MemberAccess,
    type OfficialHost,
} from '../../api/adapters/official-hosts';

const ROLES: HostRole[] = ['admin', 'member'];
const ROLE_LABEL: Record<HostRole, string> = { admin: 'Admin', member: 'Team member' };
const DESCRIPTION_MAX = 500;
const ABILITIES = [
    { id: 'scoring', label: 'Enter scores and run match day' },
    { id: 'registrations', label: 'See and manage registrations' },
    { id: 'tournaments', label: 'Create and edit tournaments' },
    { id: 'money', label: 'See payments and ask for refunds' },
    { id: 'team', label: 'Add or remove members and edit the host profile' },
] as const;
const MEMBER_ACCESS: { id: MemberAccess; label: string; note: string; can: string[] }[] = [
    { id: 'scoring', label: 'Scoring only', note: 'Helpers on match day: they enter scores and nothing else.', can: ['scoring'] },
    { id: 'events', label: 'Run events', note: "They handle registrations and scoring, but can't create tournaments or see money.", can: ['scoring', 'registrations'] },
    { id: 'manage', label: 'Manage events', note: 'Everything an admin can do, except managing members and the host profile.', can: ['scoring', 'registrations', 'tournaments', 'money'] },
];
const roleCan = (access: MemberAccess, role: HostRole, ability: string) => role === 'admin' || (MEMBER_ACCESS.find((a) => a.id === access)?.can ?? []).includes(ability);
const selectClass = 'h-11 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export const formatPhone = (phone: string) => `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`;

/** The host's logo, or its initials when none is uploaded. */
export function HostLogo({ host, className }: { host: { name: string; logoUrl: string | null }; className?: string }) {
    const initials = host.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase())
        .join('');
    return host.logoUrl ? (
        <img src={host.logoUrl} alt={`${host.name} logo`} className={cn('shrink-0 rounded-xl border bg-white object-contain', className)} />
    ) : (
        <span aria-hidden className={cn('flex shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--admin-navy))] font-semibold text-[hsl(var(--admin-lime))]', className)}>
            {initials}
        </span>
    );
}

export default function HostProfile() {
    const { id = '' } = useParams();
    const { can } = useAdminAuth();
    const manage = can('events.manage');
    const queryClient = useQueryClient();
    const key = ['admin-official-host', id];
    const { data: host, isLoading } = useQuery({ queryKey: key, queryFn: () => getOfficialHost(id) });
    const fileRef = useRef<HTMLInputElement>(null);
    const [draft, setDraft] = useState<{ name?: string; description?: string; url?: string }>({});
    const [detailsError, setDetailsError] = useState('');
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [role, setRole] = useState<HostRole>('member');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const back = (
        <Link to="/admin/hosts" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            All hosts
        </Link>
    );
    if (isLoading) return <div className="max-w-2xl space-y-4">{back}</div>;
    if (!host)
        return (
            <div className="max-w-2xl space-y-4">
                {back}
                <p className="rounded-xl border bg-card px-4 py-8 text-center text-sm text-muted-foreground">This host isn't on the list any more.</p>
            </div>
        );

    /** Runs a change; the server's reply is the fresh host. Shows the reason when the rules refuse it. */
    const run = async (change: () => Promise<OfficialHost>, done?: string) => {
        setBusy(true);
        try {
            const next = await change();
            queryClient.setQueryData(key, next);
            queryClient.invalidateQueries({ queryKey: ['admin-official-hosts'] });
            if (done) toast.success(done);
            return '';
        } catch (e) {
            const message = (e as { message?: string })?.message || 'Please try again.';
            toast.error(message);
            return message;
        } finally {
            setBusy(false);
        }
    };

    const pickLogo = async (file?: File) => {
        if (!file) return;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast.error('Choose a PNG, JPG or WebP for the logo.');
        await run(async () => updateOfficialHost(host.id, { logoUrl: await uploadHostLogo(host.id, file) }), 'Logo saved.');
    };

    const access = host.memberAccess;
    const admins = host.members.filter((m) => m.role === 'admin').length;
    const form = { name: draft.name ?? host.name, description: draft.description ?? host.description ?? '', url: draft.url ?? host.url ?? '' };
    const changed = form.name.trim() !== host.name || form.description.trim() !== (host.description ?? '') || form.url.trim() !== (host.url ?? '');
    const edit = (change: typeof draft) => {
        setDraft((d) => ({ ...d, ...change }));
        setDetailsError('');
    };

    return (
        <div className="max-w-2xl space-y-8">
            {back}

            <section aria-label="Host profile" className="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-4">
                <HostLogo host={host} className="h-20 w-20 text-2xl" />
                <div className="min-w-0 flex-1 space-y-2">
                    <h1 className="truncate text-2xl font-semibold">{host.name}</h1>
                    <p className="text-xs text-muted-foreground">{[host.city, `${host.tournaments} ${host.tournaments === 1 ? 'tournament' : 'tournaments'}`, `Added ${format(new Date(host.addedAt), 'd MMM yyyy')}`].filter(Boolean).join(' · ')}</p>
                    {host.description ? <p className="whitespace-pre-line text-sm text-muted-foreground">{host.description}</p> : null}
                    {host.url ? (
                        <a href={host.url} target="_blank" rel="noopener noreferrer" className="block truncate text-sm font-medium text-primary underline-offset-4 hover:underline">
                            {host.url.replace(/^https?:\/\//, '')}
                        </a>
                    ) : null}
                    {manage && (
                        <div className="flex flex-wrap gap-2">
                            <input
                                ref={fileRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                aria-label="Host logo"
                                className="sr-only"
                                onChange={(e) => {
                                    void pickLogo(e.target.files?.[0]);
                                    e.target.value = '';
                                }}
                            />
                            <Button type="button" variant="outline" size="sm" className="h-9" disabled={busy} onClick={() => fileRef.current?.click()}>
                                <ImagePlus className="mr-1.5 h-4 w-4" />
                                {host.logoUrl ? 'Change logo' : 'Upload logo'}
                            </Button>
                            {host.logoUrl ? (
                                <Button type="button" variant="ghost" size="sm" className="h-9" disabled={busy} onClick={() => run(() => updateOfficialHost(host.id, { logoUrl: '' }), 'Logo removed.')}>
                                    Remove logo
                                </Button>
                            ) : null}
                        </div>
                    )}
                </div>
            </section>

            {manage && (
                <form
                    className="space-y-3 rounded-xl border bg-card p-4"
                    noValidate
                    onSubmit={async (e) => {
                        e.preventDefault();
                        const problem = await run(() => updateOfficialHost(host.id, form), 'Host details saved.');
                        setDetailsError(problem);
                        if (!problem) setDraft({});
                    }}
                >
                    <div className="space-y-1.5">
                        <Label htmlFor="host-org-name">Host name</Label>
                        <Input id="host-org-name" value={form.name} maxLength={60} onChange={(e) => edit({ name: e.target.value })} className="h-11" />
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="host-description">Description</Label>
                        <Textarea id="host-description" value={form.description} maxLength={DESCRIPTION_MAX} rows={4} onChange={(e) => edit({ description: e.target.value })} placeholder="A few lines about this host" />
                        <p className="text-right text-xs tabular-nums text-muted-foreground">{`${form.description.length}/${DESCRIPTION_MAX}`}</p>
                    </div>
                    <div className="space-y-1.5">
                        <Label htmlFor="host-url">Link</Label>
                        <Input id="host-url" type="url" inputMode="url" value={form.url} maxLength={200} onChange={(e) => edit({ url: e.target.value })} placeholder="Website or Instagram link" className="h-11" />
                    </div>
                    {detailsError ? (
                        <p role="alert" className="text-sm text-destructive">
                            {detailsError}
                        </p>
                    ) : null}
                    <Button type="submit" variant="outline" className="h-11" disabled={!changed || busy}>
                        Save details
                    </Button>
                </form>
            )}

            <section aria-label="Members" className="space-y-2">
                <h2 className="text-sm font-semibold text-muted-foreground">{`${admins} ${admins === 1 ? 'admin' : 'admins'} · ${host.members.length - admins} ${host.members.length - admins === 1 ? 'team member' : 'team members'}`}</h2>
                <ul className="divide-y rounded-xl border bg-card">
                    {host.members.map((m) => (
                        <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                            <div className="min-w-0">
                                <p className="truncate font-medium">{m.name}</p>
                                <p className="text-xs tabular-nums text-muted-foreground">{formatPhone(m.phone)}</p>
                            </div>
                            {manage && (
                                <div className="flex shrink-0 items-center gap-1">
                                    <select aria-label={`Role for ${m.name}`} value={m.role} disabled={busy} onChange={(e) => run(() => setHostMemberRole(host.id, m.id, e.target.value as HostRole))} className={cn(selectClass, 'h-9')}>
                                        {ROLES.map((r) => (
                                            <option key={r} value={r}>
                                                {ROLE_LABEL[r]}
                                            </option>
                                        ))}
                                    </select>
                                    <Button variant="ghost" size="icon" aria-label={`Remove ${m.name}`} disabled={busy} onClick={() => run(() => removeHostMember(host.id, m.id), `${m.name} can no longer sign in for ${host.name}.`)}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
            </section>

            {manage && (
                <form
                    className="space-y-3 rounded-xl border bg-card p-4"
                    noValidate
                    onSubmit={async (e) => {
                        e.preventDefault();
                        const added = name.trim();
                        const problem = await run(() => addHostMember(host.id, { name, phone, role }), `${added} can now sign in for ${host.name}.`);
                        setError(problem);
                        if (!problem) {
                            setName('');
                            setPhone('');
                        }
                    }}
                >
                    <h2 className="font-semibold">Add a member</h2>
                    <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5">
                            <Label htmlFor="member-name">Name</Label>
                            <Input id="member-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Full name" className="h-11" />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="member-phone">Mobile number</Label>
                            <Input id="member-phone" type="tel" inputMode="numeric" value={phone} maxLength={16} onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, ''))} placeholder="10-digit mobile" className="h-11" />
                        </div>
                        <div className="space-y-1.5">
                            <Label htmlFor="member-role">Role</Label>
                            <select id="member-role" value={role} onChange={(e) => setRole(e.target.value as HostRole)} className={cn(selectClass, 'w-full')}>
                                {ROLES.map((r) => (
                                    <option key={r} value={r}>
                                        {ROLE_LABEL[r]}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    {error ? (
                        <p role="alert" className="text-sm text-destructive">
                            {error}
                        </p>
                    ) : null}
                    <Button type="submit" className="h-11" disabled={busy}>
                        Add member
                    </Button>
                </form>
            )}

            <section aria-label="Roles and access" className="space-y-3 rounded-xl border bg-card p-4">
                <div>
                    <h2 className="font-semibold">Roles and access</h2>
                    <p className="text-sm text-muted-foreground">Admins can always do everything. Choose what team members at {host.name} can do.</p>
                </div>
                <div role="radiogroup" aria-label="Team member access" className="grid gap-2 sm:grid-cols-3">
                    {MEMBER_ACCESS.map((level) => {
                        const on = access === level.id;
                        return (
                            <button
                                key={level.id}
                                type="button"
                                role="radio"
                                aria-checked={on}
                                disabled={!manage || busy}
                                onClick={() => {
                                    if (!on) void run(() => updateOfficialHost(host.id, { memberAccess: level.id }), `Team members at ${host.name}: ${level.label}.`);
                                }}
                                className={cn('rounded-xl border p-3 text-left transition-colors', on ? 'border-[hsl(var(--admin-navy))] bg-[hsl(var(--admin-navy))] text-white' : 'hover:bg-muted/50')}
                            >
                                <span className={cn('block text-sm font-semibold', on && 'text-[hsl(var(--admin-lime))]')}>{level.label}</span>
                                <span className={cn('mt-1 block text-xs leading-snug', on ? 'text-white/75' : 'text-muted-foreground')}>{level.note}</span>
                            </button>
                        );
                    })}
                </div>
                <table className="w-full text-sm">
                    <thead>
                        <tr className="border-b text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                            <th scope="col" className="py-2 pr-3 font-medium">
                                What they can do
                            </th>
                            {ROLES.map((r) => (
                                <th key={r} scope="col" className="w-24 py-2 text-center font-medium">
                                    {ROLE_LABEL[r]}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {ABILITIES.map((a) => (
                            <tr key={a.id}>
                                <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                                    {a.label}
                                </th>
                                {ROLES.map((r) => (
                                    <td key={r} className="py-2.5 text-center">
                                        {roleCan(access, r, a.id) ? <Check role="img" aria-label="Yes" className="mx-auto h-4 w-4 text-[hsl(var(--admin-status-lime))]" /> : <Minus role="img" aria-label="No" className="mx-auto h-4 w-4 text-muted-foreground/60" />}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
                <p className="text-xs text-muted-foreground">This records the rule for each host. The host screens don't hide anything by role yet.</p>
            </section>
        </div>
    );
}
