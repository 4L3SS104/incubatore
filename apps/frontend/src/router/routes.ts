import type { RouteRecordRaw } from 'vue-router';
import type { UserRole } from '@/stores/auth';

declare module 'vue-router' {
  interface RouteMeta {
    layout?: 'auth' | 'admin';
    /** Solo ospiti (chi è loggato va alla home). */
    guest?: boolean;
    /** Serve il login. */
    auth?: boolean;
    /** Ruoli ammessi; se manca, tutti i loggati. */
    roles?: UserRole[];
    /** Su mobile niente barra in basso: la pagina ha le sue azioni fisse in basso (frame Figma 09). */
    hideBottomNav?: boolean;
  }
}

const USERS: UserRole[] = ['STUDENTE', 'DOCENTE'];

// Rotte in italiano (visibili), nomi in inglese (codice). Fonte: mappa-pagine.md §5.
export const routes: RouteRecordRaw[] = [
  // Ospite
  { path: '/accedi', name: 'login', component: () => import('@/pages/auth/LoginPage.vue'), meta: { layout: 'auth', guest: true } },
  { path: '/registrati', name: 'register', component: () => import('@/pages/auth/RegisterPage.vue'), meta: { layout: 'auth', guest: true } },
  { path: '/verifica-email', name: 'verify-email', component: () => import('@/pages/auth/VerifyEmailPage.vue'), meta: { layout: 'auth' } },
  { path: '/password-dimenticata', name: 'forgot-password', component: () => import('@/pages/auth/ForgotPasswordPage.vue'), meta: { layout: 'auth', guest: true } },
  { path: '/reimposta-password', name: 'reset-password', component: () => import('@/pages/auth/ResetPasswordPage.vue'), meta: { layout: 'auth', guest: true } },

  // Pubblica, anche per chi è loggato (RN-05)
  { path: '/privacy', name: 'privacy', component: () => import('@/pages/PrivacyPage.vue') },

  // App
  { path: '/', name: 'home', component: () => import('@/pages/home/HomePage.vue'), meta: { auth: true } },
  { path: '/benvenuto', name: 'onboarding', component: () => import('@/pages/profile/OnboardingPage.vue'), meta: { auth: true, roles: USERS } },
  { path: '/progetti/nuovo', name: 'project-new', component: () => import('@/pages/projects/ProjectFormPage.vue'), meta: { auth: true, roles: USERS, hideBottomNav: true } },
  { path: '/progetti/:id', name: 'project-detail', component: () => import('@/pages/projects/ProjectDetailPage.vue'), meta: { auth: true } },
  { path: '/progetti/:id/modifica', name: 'project-edit', component: () => import('@/pages/projects/ProjectFormPage.vue'), meta: { auth: true, roles: USERS, hideBottomNav: true } },
  { path: '/esplora', name: 'explore', component: () => import('@/pages/explore/ExplorePage.vue'), meta: { auth: true } },
  { path: '/profilo', name: 'my-profile', component: () => import('@/pages/profile/ProfilePage.vue'), meta: { auth: true } },
  { path: '/profilo/modifica', name: 'profile-edit', component: () => import('@/pages/profile/ProfileEditPage.vue'), meta: { auth: true } },
  { path: '/utenti/:id', name: 'user-profile', component: () => import('@/pages/profile/ProfilePage.vue'), meta: { auth: true } },
  { path: '/casella', name: 'inbox', component: () => import('@/pages/inbox/InboxPage.vue'), meta: { auth: true } },
  { path: '/chat', name: 'chat', component: () => import('@/pages/chat/ChatPage.vue'), meta: { auth: true, roles: USERS } },
  { path: '/chat/:id', name: 'chat-thread', component: () => import('@/pages/chat/ChatPage.vue'), meta: { auth: true, roles: USERS, hideBottomNav: true } },

  // Admin
  {
    path: '/admin',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { auth: true, roles: ['ADMIN'], layout: 'admin' },
    children: [
      { path: '', name: 'admin-dashboard', component: () => import('@/pages/admin/DashboardPage.vue') },
      { path: 'approvazioni', name: 'admin-approvals', component: () => import('@/pages/admin/ApprovalsPage.vue') },
      { path: 'utenti', name: 'admin-users', component: () => import('@/pages/admin/UsersPage.vue') },
      { path: 'domini', name: 'admin-domains', component: () => import('@/pages/admin/DomainsPage.vue') },
      { path: 'cataloghi', name: 'admin-catalogs', component: () => import('@/pages/admin/CatalogsPage.vue') },
      { path: 'segnalazioni', name: 'admin-reports', component: () => import('@/pages/admin/ReportsPage.vue') },
      { path: 'log', name: 'admin-log', component: () => import('@/pages/admin/AuditLogPage.vue') },
    ],
  },

  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/pages/NotFoundPage.vue') },
];
