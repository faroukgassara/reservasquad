export const SOCKET_EVENTS = {
  CONTACT_MESSAGE_NEW: 'contact-message:new',
  NOTIFICATION_NEW: 'notification:new',
  /** Staff should re-fetch the bell list (fallback when a per-user push was missed). */
  NOTIFICATION_REFRESH: 'notification:refresh',
} as const;

export const SOCKET_ROOMS = {
    ADMINS: 'admins',
    STAFF: 'staff',
    user: (userId: string) => `user:${userId}`,
} as const;
