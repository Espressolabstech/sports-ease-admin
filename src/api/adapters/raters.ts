import apiClient from '../client/apiClient';

export interface RaterRow {
    id: string;
    name: string;
    phone: string;
    active: boolean;
    createdAt: string;
    ratingsGiven: number;
}

export const listRaters = () => apiClient<{ raters: RaterRow[]; selfRatedPlayers: number }>({ url: '/admin/raters', method: 'GET' });
export const addRater = (name: string, phone: string) => apiClient<{ rater: RaterRow }>({ url: '/admin/raters', method: 'POST', data: { name, phone } });
export const removeRater = (id: string) => apiClient({ url: `/admin/raters/${id}`, method: 'DELETE' });
