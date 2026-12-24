import { defineStore } from "pinia";
import { ref } from "vue";

import { getHttp } from "~/composables/use-api";
import { useStorage } from "~/composables/use-storage";
import { API_ENDPOINTS } from "~/config/constants";
import { isApiError } from "~/utils/error";

// Cache duration: 5 minutes
const AUTH_CHECK_INTERVAL = 5 * 60 * 1000;
const USER_DATA_KEY = "user_data";
export const AUTH_LOGOUT_STORAGE_KEY = "admin:auth-logout";

export const useAuthStore = defineStore("auth", () => {
  const http = getHttp();
  const storage = useStorage();
  // State
  const isAuthenticated = ref(false);
  const unAuthorizedError = ref(false);
  const authCheckUnavailable = ref(false);
  const authCheckRetryPath = ref<string | null>(null);
  const isCheckingAuth = ref(false);
  const lastAuthCheck = ref<number>(0); // Track last check time
  let authCheckPromise: Promise<void> | null = null;

  const user = ref<{
    id: number | null;
    email: string;
    name: string;
    phone: string;
    role?: string;
    avatar?: string;
    is_active?: boolean;
    role_id?: number | null;
    last_login_at?: string | null;
  }>({
    id: null,
    email: "",
    name: "",
    phone: "",
    role: "",
    avatar: "",
  });

  const permissions = ref<string[]>([]);

  // Load user data from localStorage on store initialization
  const loadUserFromStorage = () => {
    try {
      const storedUser = localStorage.getItem(USER_DATA_KEY);
      if (storedUser) {
        const parsed = JSON.parse(storedUser);
        user.value = { ...user.value, ...parsed };
        // If we have stored user data and tokens, assume authenticated
        // (will be verified on next check)
        if (storage.hasTokens()) {
          isAuthenticated.value = true;
        }
      }
    }
    catch {
      // Ignore errors, just proceed without cached data
    }
  };

  // Save user data to localStorage (profile only; permissions are not persisted)
  const saveUserToStorage = () => {
    try {
      localStorage.setItem(USER_DATA_KEY, JSON.stringify({
        id: user.value.id,
        email: user.value.email,
        name: user.value.name,
        phone: user.value.phone,
        avatar: user.value.avatar,
        is_active: user.value.is_active,
        role_id: user.value.role_id,
        last_login_at: user.value.last_login_at,
      }));
    }
    catch {
      // Ignore storage errors
    }
  };

  // Initialize: Load cached user data if available
  loadUserFromStorage();

  // Actions

  const clearAuthData = () => {
    isAuthenticated.value = false;
    lastAuthCheck.value = 0;
    authCheckUnavailable.value = false;
    authCheckRetryPath.value = null;
    user.value = {
      id: null,
      email: "",
      name: "",
      phone: "",
      role: "",
      avatar: "",
    };
    permissions.value = [];
    try {
      localStorage.removeItem(USER_DATA_KEY);
    }
    catch {
      // Ignore storage errors
    }
  };

  const clearData = () => {
    clearAuthData();
  };

  const logout = async (revokeServerSession = true): Promise<void> => {
    const logoutRequest = revokeServerSession && storage.getAccessToken()
      ? http.post(API_ENDPOINTS.AUTH.LOGOUT, {}).catch(() => undefined)
      : Promise.resolve();
    try {
      storage.removeTokens();
      clearData();
    }
    catch (error: unknown) {
      console.error(error, "Logout Error");
    }
    if (revokeServerSession) {
      try {
        localStorage.setItem(AUTH_LOGOUT_STORAGE_KEY, String(Date.now()));
      }
      catch {
        // Continue local logout when storage is unavailable.
      }
    }
    await logoutRequest;
  };

  const performAuthCheck = async (force: boolean): Promise<void> => {
    const now = Date.now();

    // If no tokens, clear auth immediately
    if (!storage.hasTokens()) {
      clearAuthData();
      return;
    }

    // Skip if recently checked (unless forced)
    if (!force && (now - lastAuthCheck.value) < AUTH_CHECK_INTERVAL) {
      return; // Use cached auth state
    }

    isCheckingAuth.value = true;
    try {
      const payload = await http.get<{
        id?: number;
        email?: string;
        fullName?: string;
        phoneNumber?: string;
        role?: string;
        adminRole?: { id?: number | null };
        permissions?: string[];
      } | null>(API_ENDPOINTS.AUTH.ME);
      if (!payload) {
        throw new Error("Unable to verify your session. Please try again.");
      }
      isAuthenticated.value = true;
      user.value.id = payload.id ?? null;
      user.value.email = payload.email ?? "";
      user.value.name = payload.fullName ?? "";
      user.value.phone = payload.phoneNumber ?? "";
      user.value.role = payload.role ?? "";
      user.value.role_id = payload.adminRole?.id ?? null;
      permissions.value = Array.isArray(payload.permissions) ? payload.permissions : [];
      saveUserToStorage();
      lastAuthCheck.value = now;
      authCheckUnavailable.value = false;
    }
    catch (error: unknown) {
      console.error(error, "Check Auth Error");
      lastAuthCheck.value = 0;
      if (isApiError(error) && error.status === 401) {
        clearAuthData();
        void logout(false);
      }
      throw error;
    }
    finally {
      isCheckingAuth.value = false;
    }
  };

  const setAuthCheckUnavailable = (retryPath: string): void => {
    authCheckRetryPath.value = retryPath;
    authCheckUnavailable.value = true;
  };

  const clearAuthCheckRetryPath = (): void => {
    authCheckRetryPath.value = null;
  };

  const checkAuth = async (force = false): Promise<void> => {
    if (!authCheckPromise) {
      authCheckPromise = performAuthCheck(force).finally(() => {
        authCheckPromise = null;
      });
    }
    await authCheckPromise;
  };

  // Smart check: only checks if needed (cached)
  const checkAuthIfNeeded = async (): Promise<void> => {
    // Always check on first load (no previous check)
    if (lastAuthCheck.value === 0) {
      await checkAuth(true);
      return;
    }

    // Otherwise use cached check
    await checkAuth(false);
  };

  const login = async (payload: { email: string; password: string; rememberMe: boolean }): Promise<{ requiresPasswordChange: true; passwordSetupToken: string } | void> => {
    try {
      unAuthorizedError.value = false;
      // Let any previous session check finish before storing the new session.
      if (authCheckPromise) {
        await authCheckPromise.catch(() => {});
      }
      const response = await http.post<{ accessToken?: string; refreshToken?: string; refreshTokenExpiresIn?: number; requiresPasswordChange?: boolean; passwordSetupToken?: string }>(API_ENDPOINTS.AUTH.LOGIN, { email: payload.email, password: payload.password, rememberMe: payload.rememberMe });
      if (response.requiresPasswordChange) {
        if (!response.passwordSetupToken)
          throw new Error("Password setup could not be started. Please try again.");
        void logout(false);
        return { requiresPasswordChange: true, passwordSetupToken: response.passwordSetupToken };
      }
      const { accessToken, refreshToken } = response;
      if (!accessToken || !refreshToken) {
        throw new Error("Invalid login response. Please try again.");
      }
      if (!storage.setTokens(accessToken, refreshToken, response.refreshTokenExpiresIn, payload.rememberMe)) {
        void logout(false);
        throw new Error("Unable to save your session. Please try again.");
      }
      await checkAuth(true);
      if (!isAuthenticated.value) {
        throw new Error("Unable to verify your session. Please try again.");
      }
    }
    catch (error: unknown) {
      console.error(error, "Login Error");
      throw error;
    }
  };

  const updatePassword = async (payload: { currentPassword: string; newPassword: string }): Promise<void> => {
    try {
      return await http.patch(API_ENDPOINTS.AUTH.UPDATE_PASSWORD, payload) as any;
    }
    catch (error: unknown) {
      console.error(error, "Update Password Error");
      throw error;
    }
  };

  const setUnAuthorizedError = (value: boolean): void => {
    unAuthorizedError.value = value;
  };

  const updateProfile = async (payload: { fullName: string; phone: string }): Promise<void> => {
    try {
      return await http.patch(API_ENDPOINTS.AUTH.UPDATE_PROFILE, payload) as any;
    }
    catch (error: unknown) {
      console.error(error, "Update Profile Error");
      throw error;
    }
  };

  const forgotPassword = async (payload: { email: string }): Promise<void> => {
    try {
      return await http.post(API_ENDPOINTS.AUTH.FORGOT_PASSWORD, payload) as any;
    }
    catch (error: unknown) {
      console.error(error, "Forgot Password Error");
      throw error;
    }
  };

  const verifyResetOtp = async (payload: { email: string; code: string }): Promise<void> => {
    try {
      return await http.post(API_ENDPOINTS.AUTH.VERIFY_OTP, payload) as any;
    }
    catch (error: unknown) {
      console.error(error, "Verify OTP Error");
      throw error;
    }
  };

  const resetPassword = async (payload: { code: string; newPassword: string; email: string }): Promise<void> => {
    try {
      return await http.post(API_ENDPOINTS.AUTH.RESET_PASSWORD, payload) as any;
    }
    catch (error: unknown) {
      console.error(error, "Reset Password Error");
      throw error;
    }
  };

  return {
    isAuthenticated,
    isCheckingAuth,
    unAuthorizedError,
    authCheckUnavailable,
    authCheckRetryPath,
    user,
    permissions,
    checkAuth,
    checkAuthIfNeeded,
    setAuthCheckUnavailable,
    clearAuthCheckRetryPath,
    login,
    logout,
    updatePassword,
    setUnAuthorizedError,
    updateProfile,
    forgotPassword,
    verifyResetOtp,
    resetPassword,
  };
});
