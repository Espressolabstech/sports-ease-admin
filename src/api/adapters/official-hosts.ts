import axios from 'axios';
import apiClient from '../client/apiClient';

export type HostRole = 'admin' | 'member';
export type MemberAccess = 'scoring' | 'events' | 'manage';

export interface OfficialHostRow {
    id: string;
    name: string;
    logoUrl: string | null;
    city: string | null;
    addedAt: string;
    admins: number;
    teamMembers: number;
    tournaments: number;
}
export interface HostApplicationRow {
    id: string;
    name: string;
    phone: string;
    city: string;
    appliedAt: string;
}
export interface HostMember {
    id: string;
    name: string;
    phone: string;
    role: HostRole;
    userId: string;
}
export interface OfficialHost {
    id: string;
    name: string;
    logoUrl: string | null;
    city: string | null;
    description: string | null;
    url: string | null;
    memberAccess: MemberAccess;
    addedAt: string;
    tournaments: number;
    members: HostMember[];
}

export const listOfficialHosts = () => apiClient<{ hosts: OfficialHostRow[]; applications: HostApplicationRow[] }>({ url: '/admin/official-hosts', method: 'GET' });
export const addOfficialHost = (data: { name: string; adminName?: string; phone: string; city?: string }) => apiClient<OfficialHost>({ url: '/admin/official-hosts', method: 'POST', data });
export const getOfficialHost = (id: string) => apiClient<OfficialHost>({ url: `/admin/official-hosts/${id}`, method: 'GET' });
export const updateOfficialHost = (id: string, data: Partial<{ name: string; description: string; url: string; logoUrl: string; memberAccess: MemberAccess }>) =>
    apiClient<OfficialHost>({ url: `/admin/official-hosts/${id}`, method: 'PUT', data });
export const removeOfficialHost = (id: string) => apiClient({ url: `/admin/official-hosts/${id}`, method: 'DELETE' });
export const addHostMember = (id: string, data: { name: string; phone: string; role: HostRole }) => apiClient<OfficialHost>({ url: `/admin/official-hosts/${id}/members`, method: 'POST', data });
export const setHostMemberRole = (id: string, memberId: string, role: HostRole) => apiClient<OfficialHost>({ url: `/admin/official-hosts/${id}/members/${memberId}`, method: 'PUT', data: { role } });
export const removeHostMember = (id: string, memberId: string) => apiClient<OfficialHost>({ url: `/admin/official-hosts/${id}/members/${memberId}`, method: 'DELETE' });
export const dismissHostApplication = (id: string) => apiClient({ url: `/admin/host-applications/${id}`, method: 'DELETE' });

/** Uploads a logo straight to storage and returns its public URL. */
export async function uploadHostLogo(id: string, file: File): Promise<string> {
    const { uploadUrl, publicUrl } = await apiClient<{ uploadUrl: string; publicUrl: string }>({ url: `/admin/official-hosts/${id}/logo-upload-url`, method: 'POST', data: { mimetype: file.type } });
    await axios.put(uploadUrl, file, { headers: { 'Content-Type': file.type } });
    return publicUrl;
}

export interface ActivityRow {
    id: string;
    at: string;
    kind: 'money' | 'tournaments' | 'registration';
    action: string;
    subject: string | null;
    subjectId: string | null;
    who: string | null;
    detail: string | null;
    amountInr: number | null;
}
export const listActivity = (kind: string, page: number) => apiClient<{ rows: ActivityRow[]; page: number; hasMore: boolean }>({ url: '/admin/activity', method: 'GET', params: { kind, page } });
