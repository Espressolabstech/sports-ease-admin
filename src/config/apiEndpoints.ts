export const endpoints = {
    // Auth
    login: '/admin/login',
    verifyOtp: '/admin/verify-otp',
    loginWithPassword: '/admin/login-password',
    me: '/admin/me',
    mePassword: '/admin/me/password',

    // Dashboard
    dashboard: '/admin/dashboard',
    bookingsOverTime: '/admin/dashboard/bookings-over-time',

    // Venues
    venues: '/admin/venues',
    venuesPendingReview: '/admin/venues/pending-review',
    venueDetail: (id: string) => `/admin/venues/${id}`,
    venueStatus: (id: string) => `/admin/venues/${id}/status`,
    venueCommission: (id: string) => `/admin/venues/${id}/commission`,
    venueBookingsMonthly: (id: string) => `/admin/venues/${id}/bookings-monthly`,

    // Courts
    courts: '/admin/courts',

    // Bookings
    bookings: '/admin/bookings',
    bookingDetail: (id: string) => `/admin/bookings/${id}`,
    bookingStatus: (id: string) => `/admin/bookings/${id}/status`,

    // Payouts
    payouts: '/admin/payouts',
    payoutStatus: (id: string) => `/admin/payouts/${id}/status`,

    // Ledger
    ledger: '/admin/ledger',
    walletLedger: '/admin/ledger/wallet',
    ledgerSummary: '/admin/ledger/summary',

    // Players
    players: '/admin/players',
    playerDetail: (id: string) => `/admin/players/${id}`,
    playerStatus: (id: string) => `/admin/players/${id}/status`,
    playerWalletAdjustment: (id: string) => `/admin/players/${id}/wallet-adjustment`,

    // Events (tournaments, hosts, event financials)
    eventsSummary: '/admin/events/summary',
    events: '/admin/events',
    eventDetail: (id: string) => `/admin/events/${id}`,
    eventPaymentsReport: (id: string) => `/admin/events/${id}/payments-report`,
    eventHosts: '/admin/event-hosts',
    eventHostDetail: (id: string) => `/admin/event-hosts/${id}`,
    eventLedger: '/admin/events/ledger',
    eventPayouts: (eventId: string) => `/admin/events/${eventId}/payouts`,
    eventPayoutVoid: (payoutId: string) => `/admin/events/payouts/${payoutId}/void`,
    eventEntrantRefund: (eventId: string, entrantId: string) => `/admin/events/${eventId}/entrants/${entrantId}/refund`,
    eventRefundEmailTest: (eventId: string) => `/admin/events/${eventId}/refund-email/test`,
    eventSponsorsEnabled: (eventId: string) => `/admin/events/${eventId}/sponsors-enabled`,
    eventExport: (eventId: string) => `/admin/events/${eventId}/export`,
    eventImport: '/admin/events/import',
    eventRefundRequest: (eventId: string, entrantId: string) => `/admin/events/${eventId}/entrants/${entrantId}/refund-request`,
    eventLeagueLocks: (eventId: string) => `/admin/events/${eventId}/league/locks`,
    eventLeagueLog: (eventId: string) => `/admin/events/${eventId}/league/log`,
    eventLeagueReset: (eventId: string) => `/admin/events/${eventId}/league/reset`,
    organizers: '/admin/organizers',
    eventHostViewers: (eventId: string) => `/admin/events/${eventId}/host-viewers`,
    eventHostViewer: (eventId: string, viewerId: string) => `/admin/events/${eventId}/host-viewers/${viewerId}`,

    // Team & roles
    team: '/admin/team',
    teamMember: (id: string) => `/admin/team/${id}`,

    // Invitations
    invitations: '/admin/invitations',
    invitationRevoke: (id: string) => `/admin/invitations/${id}/revoke`,

    // Onboarding
    onboardGenerateMagicLink: '/onboard/generate-invite-magic-link',

    // Settings
    settingsTiers: '/admin/settings/tiers',
    settingsTier: (tier: string) => `/admin/settings/tiers/${tier}`,
    platformStats: '/admin/settings/platform-stats',
};
