import type { NavItem } from './AdminShell.vue';

export const superAdminNavItems: NavItem[] = [
  { label: 'Organizations', routeName: 'super-admin-organizations', icon: 'organizations' },
  { label: 'Vouchers', routeName: 'super-admin-vouchers', icon: 'billing' },
  { label: 'LiveKit Services', routeName: 'super-admin-livekit-configs', icon: 'settings' },
];

export const tenantAdminNavItems: NavItem[] = [
  { label: 'Dashboard', routeName: 'dashboard', icon: 'dashboard' },
  { label: 'Events', routeName: 'events', icon: 'events' },
  { label: 'Create Event', routeName: 'create-event', icon: 'create-event' },
  { label: 'Billing', routeName: 'billing', icon: 'billing' },
  { label: 'Settings', routeName: 'tenant-settings', icon: 'settings' },
];
