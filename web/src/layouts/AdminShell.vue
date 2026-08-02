<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { useOrganizationsStore } from '../stores/organizations';

export interface NavItem {
  label: string;
  routeName: string;
  icon: 'organizations' | 'dashboard' | 'settings' | 'events' | 'create-event' | 'billing';
}

const ICON_PATHS: Record<NavItem['icon'], string> = {
  organizations: '<path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 9h.01M9 13h.01M9 17h.01M15 9h.01M15 13h.01M15 17h.01"/>',
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  events: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  'create-event': '<circle cx="12" cy="12" r="10"/><path d="M12 8v8M8 12h8"/>',
  billing: '<rect x="1" y="4" width="22" height="16" rx="2"/><path d="M1 10h22"/>',
};

defineProps<{ title: string; subtitle?: string; navItems: NavItem[] }>();

const auth = useAuthStore();
const orgs = useOrganizationsStore();
const router = useRouter();

const initials = computed(() => (auth.user?.email ?? '?').slice(0, 2).toUpperCase());

function logout() {
  auth.logout();
  router.push({ name: 'login' });
}

async function onEndImpersonation() {
  await orgs.endImpersonation();
  router.push({ name: 'super-admin-organizations' });
}
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar">
      <div class="brand">
        <div class="brand-mark">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10v4M6 6v12M10 3v18M14 6v12M18 8v8M22 10v4"/></svg>
        </div>
        <div class="brand-name">Voc<span>Nix</span></div>
      </div>

      <div class="nav-section-label">{{ auth.user?.role === 'super_admin' ? 'Platform' : 'Workspace' }}</div>
      <router-link v-for="item in navItems" :key="item.routeName" class="nav-item" :to="{ name: item.routeName }">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" v-html="ICON_PATHS[item.icon]"></svg>
        {{ item.label }}
      </router-link>

      <div style="margin-top: auto;">
        <hr class="divider" style="margin-bottom: 10px;">
        <a class="nav-item danger" href="#" @click.prevent="logout">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/></svg>
          Logout
        </a>
      </div>
    </aside>

    <main class="main">
      <div v-if="orgs.impersonatingOrganizationId" class="mock-banner" style="background: linear-gradient(90deg, #7C2D12, #C2410C);">
        Impersonating organization <b>{{ orgs.impersonatingOrganizationId }}</b>
        <a href="#" style="color: #fff; text-decoration: underline; margin-left: 8px;" @click.prevent="onEndImpersonation">End impersonation</a>
      </div>

      <div class="topbar">
        <div>
          <div class="page-title">{{ title }}</div>
          <div v-if="subtitle" class="page-subtitle">{{ subtitle }}</div>
        </div>
        <div style="display: flex; align-items: center; gap: 14px;">
          <div class="avatar">{{ initials }}</div>
        </div>
      </div>

      <div class="content">
        <slot />
      </div>
    </main>
  </div>
</template>
