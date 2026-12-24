<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";

import { AUTH_LOGOUT_STORAGE_KEY, useAuthStore } from "~/stores/auth";

useSeoMeta({
  title: "Kora | Administration",
  description: "Kora",
});

const authStore = useAuthStore();
const toasterOptions = { position: "top-right" as const };

const { error: showError } = useNotification();

const router = useRouter();

const unAuthorizedError = computed(() => authStore.unAuthorizedError);
const idleWarningOpen = ref(false);
const IDLE_TIMEOUT_MS = 60 * 60 * 1000;
const IDLE_WARNING_MS = IDLE_TIMEOUT_MS - 2 * 60 * 1000;
const ACTIVITY_STORAGE_KEY = "admin:last-activity-at";
const ACTIVITY_STORAGE_WRITE_INTERVAL_MS = 5 * 1000;
let idleWarningTimer: ReturnType<typeof setTimeout> | undefined;
let idleLogoutTimer: ReturnType<typeof setTimeout> | undefined;
let lastLocalActivityAt = 0;
const activityEvents: Array<keyof WindowEventMap> = [
  "pointerdown",
  "pointermove",
  "keydown",
  "scroll",
  "touchstart",
];

function clearIdleTimers() {
  if (idleWarningTimer)
    clearTimeout(idleWarningTimer);
  if (idleLogoutTimer)
    clearTimeout(idleLogoutTimer);
  idleWarningTimer = undefined;
  idleLogoutTimer = undefined;
}

function readSharedActivityAt(): number | null {
  try {
    const storedActivityAt = Number(localStorage.getItem(ACTIVITY_STORAGE_KEY));
    return Number.isFinite(storedActivityAt) && storedActivityAt > 0
      ? storedActivityAt
      : null;
  }
  catch {
    return null;
  }
}

function getLastActivityAt(): number {
  return Math.max(lastLocalActivityAt, readSharedActivityAt() ?? 0);
}

function persistActivity(at: number, force = false) {
  const sharedActivityAt = readSharedActivityAt() ?? 0;
  if (!force && at - sharedActivityAt < ACTIVITY_STORAGE_WRITE_INTERVAL_MS)
    return;
  try {
    localStorage.setItem(ACTIVITY_STORAGE_KEY, String(at));
  }
  catch {
    // Keep the current tab's timer working when storage is unavailable.
  }
}

function logOutAfterIdle() {
  if (!authStore.isAuthenticated)
    return;
  idleWarningOpen.value = false;
  void authStore.logout().finally(() => {
    showError({ message: "You were signed out after 60 minutes without activity." });
    void router.push({ name: "login" });
  });
}

function scheduleIdleTimeout() {
  clearIdleTimers();
  if (!authStore.isAuthenticated)
    return;

  const now = Date.now();
  const sharedActivityAt = readSharedActivityAt();
  if (sharedActivityAt === null) {
    lastLocalActivityAt = now;
    persistActivity(now, true);
  }
  else {
    lastLocalActivityAt = Math.max(lastLocalActivityAt, sharedActivityAt);
  }

  const idleForMs = Math.max(0, now - getLastActivityAt());
  idleWarningTimer = setTimeout(() => {
    if (!authStore.isAuthenticated)
      return;
    const currentIdleForMs = Date.now() - getLastActivityAt();
    if (currentIdleForMs < IDLE_WARNING_MS) {
      scheduleIdleTimeout();
      return;
    }
    idleWarningOpen.value = true;
  }, Math.max(0, IDLE_WARNING_MS - idleForMs));
  idleLogoutTimer = setTimeout(() => {
    if (!authStore.isAuthenticated)
      return;
    if (Date.now() - getLastActivityAt() < IDLE_TIMEOUT_MS) {
      scheduleIdleTimeout();
      return;
    }
    logOutAfterIdle();
  }, Math.max(0, IDLE_TIMEOUT_MS - idleForMs));
}

function recordActivity(forcePersist = false) {
  if (!authStore.isAuthenticated)
    return;
  const now = Date.now();
  lastLocalActivityAt = now;
  persistActivity(now, forcePersist);
  idleWarningOpen.value = false;
  scheduleIdleTimeout();
}

function handleActivity() {
  recordActivity();
}

async function staySignedIn() {
  try {
    await authStore.checkAuth(true);
    recordActivity(true);
  }
  catch {
    // Auth check handles expired/revoked sessions and the existing route guard.
  }
}

async function retryAuthCheck() {
  const retryPath = authStore.authCheckRetryPath;
  try {
    await authStore.checkAuth(true);
    authStore.clearAuthCheckRetryPath();
    if (retryPath) {
      await router.replace({ path: retryPath, force: true });
    }
  }
  catch {
    // Keep the connection error screen visible until a check succeeds.
  }
}

watch(unAuthorizedError, (unAuthorizedError) => {
  if (unAuthorizedError) {
    void authStore.logout(false);
    showError({ message: "Your session has expired. Please login again." });
    router.push({ name: "login" });
  }
});

watch(() => authStore.isAuthenticated, (isAuthenticated, wasAuthenticated) => {
  if (isAuthenticated && !wasAuthenticated) {
    lastLocalActivityAt = Date.now();
    persistActivity(lastLocalActivityAt, true);
    idleWarningOpen.value = false;
  }
  scheduleIdleTimeout();
});

function handleStorageChange(event: StorageEvent) {
  if (event.key === AUTH_LOGOUT_STORAGE_KEY && event.newValue) {
    clearIdleTimers();
    idleWarningOpen.value = false;
    void authStore.logout(false);
    void router.push({ name: "login" });
    return;
  }

  if (event.key !== ACTIVITY_STORAGE_KEY || !event.newValue)
    return;
  const activityAt = Number(event.newValue);
  if (!Number.isFinite(activityAt) || activityAt <= 0)
    return;

  lastLocalActivityAt = Math.max(lastLocalActivityAt, activityAt);
  idleWarningOpen.value = false;
  scheduleIdleTimeout();
}

onMounted(() => {
  activityEvents.forEach(event => window.addEventListener(event, handleActivity, { passive: true }));
  window.addEventListener("storage", handleStorageChange);
  scheduleIdleTimeout();
});

onBeforeUnmount(() => {
  clearIdleTimers();
  activityEvents.forEach(event => window.removeEventListener(event, handleActivity));
  window.removeEventListener("storage", handleStorageChange);
});
</script>

<template>
  <UApp class="bg-background" :toaster="toasterOptions">
    <NuxtLoadingIndicator color="bg-primary" />
    <SplashScreen />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <UModal v-model:open="idleWarningOpen" :dismissible="false">
      <template #title>
        Still working?
      </template>
      <template #description>
        You’ll be signed out in 2 minutes after inactivity. Stay signed in to keep working.
      </template>
      <template #footer>
        <div class="flex justify-end">
          <UButton
            color="primary"
            @pointerdown.stop
            @keydown.stop
            @click="staySignedIn"
          >
            Stay signed in
          </UButton>
        </div>
      </template>
    </UModal>
    <div
      v-if="authStore.authCheckUnavailable"
      class="fixed inset-0 z-[100] flex items-center justify-center bg-background/95 p-6"
      role="alert"
    >
      <div class="w-full max-w-md rounded-xl border border-border bg-card p-6 text-center shadow-lg">
        <h1 class="text-lg font-semibold text-foreground">
          Can't connect to the server
        </h1>
        <p class="mt-2 text-sm text-muted-foreground">
          Please check your internet and try again.
        </p>
        <UButton class="mt-5" color="primary" @click="retryAuthCheck">
          Try again
        </UButton>
      </div>
    </div>
  </UApp>
</template>
