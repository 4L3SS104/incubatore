<script setup lang="ts">
/** Avatar (foto profilo, o iniziali se manca) che apre il menu dell'account: profilo, modifica, le mie richieste, esci. */
import Menu from 'primevue/menu';
import type { MenuItem } from 'primevue/menuitem';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const { t } = useI18n();
const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const menu = ref<InstanceType<typeof Menu> | null>(null);

const initials = computed(() => `${auth.user?.firstName[0] ?? ''}${auth.user?.lastName[0] ?? ''}`.toUpperCase());
const name = computed(() => (auth.user ? `${auth.user.firstName} ${auth.user.lastName}` : ''));

const items = computed<MenuItem[]>(() => {
  const isAdmin = auth.user?.role === 'ADMIN';
  const userItems: MenuItem[] = isAdmin
    ? []
    : [
        { label: t('nav.myProfile'), command: () => router.push({ name: 'my-profile' }) },
        { label: t('nav.editProfile'), command: () => router.push({ name: 'profile-edit' }) },
        { label: t('nav.myRequests'), command: () => router.push({ query: { ...route.query, richieste: '1' } }) },
        { separator: true },
      ];
  return [...userItems, { label: t('nav.logout'), command: logout }];
});

async function logout() {
  await auth.logout();
  await router.replace({ name: 'login' });
}
</script>

<template>
  <button
    type="button"
    class="avatar"
    :aria-label="t('nav.account', { name })"
    aria-haspopup="menu"
    aria-controls="account-menu"
    @click="menu?.toggle($event)"
  >
    <img v-if="auth.user?.avatarUrl" :src="auth.user.avatarUrl" alt="">
    <span v-else aria-hidden="true">{{ initials }}</span>
  </button>
  <Menu id="account-menu" ref="menu" :model="items" popup />
</template>

<style scoped>
.avatar {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--nido-accent-soft);
  color: var(--nido-text);
  font: inherit;
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  cursor: pointer;
}
.avatar img {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}
.avatar:focus-visible {
  outline: 2px solid var(--nido-accent);
  outline-offset: 2px;
}
</style>
