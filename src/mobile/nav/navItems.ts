export interface NavItem {
  key: string
  labelKey: string
  to: string
  iconPath: string
  // The item shows only for a user of an organization who has this permission.
  permission?: string
}

// New module = one entry here + one route in mobile/router/routes.ts.
// An item with a `permission` is filtered by the bottom tab bar.
export const navItems: NavItem[] = [
  {
    key: 'water',
    labelKey: 'nav.waterQuality',
    to: '/m/water',
    iconPath: 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  },
  {
    key: 'batches',
    labelKey: 'nav.batches',
    to: '/m/batches',
    // layers
    iconPath: 'M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
    permission: 'batch:read',
  },
  {
    key: 'dashboard',
    labelKey: 'nav.dashboard',
    to: '/m/dashboard',
    iconPath: 'M3 3v18h18M7 15l4-4 3 3 5-6',
  },
  {
    key: 'profile',
    labelKey: 'nav.profile',
    to: '/m/profile',
    iconPath:
      'M12 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8zM5.5 21c0-4.2 2.9-6.5 6.5-6.5s6.5 2.3 6.5 6.5',
  },
]
