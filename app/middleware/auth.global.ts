import { useAuthStore } from "~/stores/auth";
import { isApiError } from "~/utils/error";

export default defineNuxtRouteMiddleware(async (to, _from) => {
  const authStore = useAuthStore();

  try {
    await authStore.checkAuthIfNeeded();
  }
  catch (error) {
    console.error(error, "Auth Global Middleware Error");
    if (isApiError(error) && error.status === 401) {
      if (to.name !== "login") {
        return navigateTo({ name: "login" });
      }
      return;
    }

    authStore.setAuthCheckUnavailable(to.fullPath);
    if (useNuxtApp().isHydrating) {
      return abortNavigation(createError({ statusCode: 503 }));
    }
    return abortNavigation();
  }

  if (to.meta.auth === true) {
    if (!authStore.isAuthenticated) {
      return navigateTo({ name: "login" });
    }
    const permission = to.meta.permission as string | undefined;
    if (typeof permission === "string" && permission.length > 0) {
      if (!authStore.permissions.includes(permission)) {
        throw createError({ statusCode: 404, statusMessage: "Page Not Found" });
      }
    }
    return;
  }

  if (to.meta.auth === false && authStore.isAuthenticated) {
    return navigateTo({ name: "index" });
  }
});
