import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { useOrganizationsStore } from '../stores/organizations';

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean;
    requiresSuperAdmin?: boolean;
    requiresTenantAdmin?: boolean;
  }
}

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      redirect: '/login',
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/auth/Login.vue'),
    },
    {
      path: '/signup',
      name: 'signup',
      component: () => import('../views/auth/Signup.vue'),
    },
    {
      path: '/dashboard',
      name: 'dashboard',
      component: () => import('../views/tenant-admin/Dashboard.vue'),
      meta: { requiresAuth: true, requiresTenantAdmin: true },
    },
    {
      path: '/settings',
      name: 'tenant-settings',
      component: () => import('../views/tenant-admin/OrganizationSettings.vue'),
      meta: { requiresAuth: true, requiresTenantAdmin: true },
    },
    {
      path: '/events',
      name: 'events',
      component: () => import('../views/tenant-admin/Events.vue'),
      meta: { requiresAuth: true, requiresTenantAdmin: true },
    },
    {
      path: '/events/new',
      name: 'create-event',
      component: () => import('../views/tenant-admin/CreateEvent.vue'),
      meta: { requiresAuth: true, requiresTenantAdmin: true },
    },
    {
      path: '/events/:id',
      name: 'event-detail',
      component: () => import('../views/tenant-admin/EventDetail.vue'),
      meta: { requiresAuth: true, requiresTenantAdmin: true },
    },
    {
      path: '/t/:token',
      name: 'translator-login',
      component: () => import('../views/translator/TranslatorLogin.vue'),
    },
    {
      path: '/translator/broadcast',
      name: 'translator-broadcast',
      component: () => import('../views/translator/TranslatorBroadcast.vue'),
    },
    {
      path: '/l/:token',
      name: 'audience-select-language',
      component: () => import('../views/audience/SelectLanguage.vue'),
    },
    {
      path: '/audience/listen/:token',
      name: 'audience-listen',
      component: () => import('../views/audience/Listen.vue'),
    },
    {
      path: '/billing',
      name: 'billing',
      component: () => import('../views/tenant-admin/Billing.vue'),
      meta: { requiresAuth: true, requiresTenantAdmin: true },
    },
    {
      path: '/super-admin/vouchers',
      name: 'super-admin-vouchers',
      component: () => import('../views/super-admin/VoucherCodes.vue'),
      meta: { requiresAuth: true, requiresSuperAdmin: true },
    },
    {
      path: '/super-admin/organizations',
      name: 'super-admin-organizations',
      component: () => import('../views/super-admin/OrganizationsList.vue'),
      meta: { requiresAuth: true, requiresSuperAdmin: true },
    },
    {
      path: '/super-admin/organizations/:id',
      name: 'super-admin-organization-detail',
      component: () => import('../views/super-admin/OrganizationDetail.vue'),
      meta: { requiresAuth: true, requiresSuperAdmin: true },
    },
    {
      path: '/super-admin/livekit-configs',
      name: 'super-admin-livekit-configs',
      component: () => import('../views/super-admin/LiveKitConfigs.vue'),
      meta: { requiresAuth: true, requiresSuperAdmin: true },
    },
  ],
});

router.beforeEach((to) => {
  const auth = useAuthStore();

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login' };
  }

  if (to.meta.requiresSuperAdmin && auth.user?.role !== 'super_admin') {
    return { name: 'dashboard' };
  }

  if (to.meta.requiresTenantAdmin && auth.user?.role !== 'tenant_admin') {
    // A Super Admin actively impersonating a Tenant Admin (organizations
    // store's impersonatingOrganizationId) is allowed through the same
    // Tenant Admin views a real Tenant Admin sees — the backend scopes their
    // requests to the impersonated organization via the X-Impersonate-Org-Id
    // header these stores attach (see lib/authedFetch.ts).
    const orgs = useOrganizationsStore();
    const isImpersonating = auth.user?.role === 'super_admin' && !!orgs.impersonatingOrganizationId;
    if (!isImpersonating) {
      return { name: 'super-admin-organizations' };
    }
  }

  return true;
});

export default router;
