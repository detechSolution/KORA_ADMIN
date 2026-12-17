import { defineStore } from "pinia";
import { ref } from "vue";

import type { FounderSignupFilters, FounderSignupResponse } from "~/types/founder-signup";

import { getHttp } from "~/composables/use-api";
import { API_ENDPOINTS } from "~/config/constants";
import { buildQueryString } from "~/utils/common";

export const useFounderSignupsStore = defineStore("founder-signups", () => {
  const http = getHttp();
  const signups = ref<FounderSignupResponse>({
    data: [],
    meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
  });
  const loading = ref(false);
  const exporting = ref(false);

  async function fetchSignups(filters: FounderSignupFilters): Promise<void> {
    loading.value = true;
    try {
      const query = buildQueryString(filters);
      signups.value = await http.get<FounderSignupResponse>(
        `${API_ENDPOINTS.FOUNDER_SIGNUPS.BASE}?${query}`,
      );
    }
    finally {
      loading.value = false;
    }
  }

  async function exportSignups(filters: FounderSignupFilters) {
    exporting.value = true;
    try {
      const query = buildQueryString({
        q: filters.q,
        interest: filters.interest,
        signedUpFrom: filters.signedUpFrom,
        signedUpTo: filters.signedUpTo,
      });
      return await http.get<{ filename: string; csv: string }>(
        `${API_ENDPOINTS.FOUNDER_SIGNUPS.EXPORT}?${query}`,
      );
    }
    finally {
      exporting.value = false;
    }
  }

  return { signups, loading, exporting, fetchSignups, exportSignups };
});
