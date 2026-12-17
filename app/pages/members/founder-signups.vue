<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import type { FounderSignupFilters } from "~/types/founder-signup";

import { useNotification } from "~/composables/use-notification";
import { usePagination } from "~/composables/use-pagination";
import { ICONS } from "~/config/icons";
import { PERMISSIONS_FOUNDER_SIGNUPS } from "~/config/permissions";
import { useFounderSignupsStore } from "~/stores/founder-signups";
import { formatDate } from "~/utils/common";
import { getApiErrorMessage } from "~/utils/error";
import { downloadCsv } from "~/utils/report-csv";

definePageMeta({
  auth: true,
  layout: "dashboard",
  permission: PERMISSIONS_FOUNDER_SIGNUPS.VIEW,
});

const interestOptions = [
  { label: "Founding Membership", value: "Founding Membership" },
  { label: "Movement & Strength", value: "Movement & Strength" },
  { label: "Thermal Recovery & Pool", value: "Thermal Recovery & Pool" },
  { label: "Yoga & Breathwork", value: "Yoga & Breathwork" },
  { label: "Spa & Bodywork", value: "Spa & Bodywork" },
  { label: "Private Coaching / PT", value: "Private Coaching / PT" },
  { label: "Physiotherapy & Rehab", value: "Physiotherapy & Rehab" },
  { label: "Nourishing Cafe & Community", value: "Nourishing Cafe & Community" },
  { label: "Corporate / Group Access", value: "Corporate / Group Access" },
];

const columns = [
  { accessorKey: "fullName", header: "Name" },
  { accessorKey: "email", header: "Email" },
  { accessorKey: "whatsappNumber", header: "WhatsApp" },
  {
    accessorKey: "interests",
    header: "Interests",
    accessorFn: (row: { interests?: string[] }) => row.interests?.join(", ") || "-",
  },
  {
    accessorKey: "signedUpAt",
    header: "Signed up",
    accessorFn: (row: { signedUpAt: string }) => formatDate(row.signedUpAt),
  },
];

const store = useFounderSignupsStore();
const { pagination } = usePagination();
const { error: showError } = useNotification();
const state = ref({
  search: "",
  interest: null as string | null,
  dateRange: { start: null as string | null, end: null as string | null },
});
const signups = computed(() => store.signups);
const hasActiveFilters = computed(() => Boolean(
  state.value.search.trim()
  || state.value.interest
  || state.value.dateRange.start
  || state.value.dateRange.end,
));

function getFilters(includePage = true): FounderSignupFilters {
  return {
    ...(includePage ? { page: pagination.value.page, limit: pagination.value.pageSize } : {}),
    q: state.value.search.trim(),
    interest: state.value.interest ?? undefined,
    signedUpFrom: state.value.dateRange.start,
    signedUpTo: state.value.dateRange.end,
  };
}

async function fetchSignups(): Promise<void> {
  try {
    await store.fetchSignups(getFilters());
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to fetch founder signups") });
  }
}

async function exportSignups(): Promise<void> {
  try {
    const file = await store.exportSignups(getFilters(false));
    downloadCsv(file);
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to export founder signups") });
  }
}

function search(): void {
  pagination.value.page = 1;
  void fetchSignups();
}

function clearFilters(): void {
  state.value = {
    search: "",
    interest: null,
    dateRange: { start: null, end: null },
  };
  pagination.value.page = 1;
  void fetchSignups();
}

onMounted(fetchSignups);
</script>

<template>
  <div class="flex flex-col gap-6">
    <base-page-header>
      <template #title>
        Founder signups
      </template>
      <template #description>
        Review priority access requests and contact details.
      </template>
      <template #actions>
        <base-button
          variant="outline"
          :leading-icon="ICONS.DOWNLOAD"
          :disabled="store.exporting"
          @click="exportSignups"
        >
          {{ store.exporting ? "Exporting..." : "Export CSV" }}
        </base-button>
      </template>
    </base-page-header>

    <div class="bg-card rounded-xl p-4 sm:p-6 page-content-height flex flex-col gap-4">
      <div class="flex flex-col lg:flex-row lg:items-end gap-3">
        <base-input
          v-model="state.search"
          name="search"
          label="Search"
          placeholder="Name, email, or phone"
          class="w-full lg:flex-1"
          :leading-icon="ICONS.SEARCH"
          @keyup.enter="search"
        />
        <base-date-picker
          v-model="state.dateRange"
          name="dateRange"
          label="Signup date"
          placeholder="Select date range"
          range
          :no-of-months="2"
          class="w-full lg:flex-1"
        />
        <base-select
          v-model="state.interest"
          name="interest"
          label="Interest"
          :options="interestOptions"
          placeholder="All interests"
          class="w-full lg:flex-1"
        />
        <div class="flex gap-2">
          <base-button
            variant="outline"
            :leading-icon="ICONS.SEARCH"
            @click="search"
          >
            Search
          </base-button>
          <base-button
            v-if="hasActiveFilters"
            variant="outline"
            @click="clearFilters"
          >
            Clear
          </base-button>
        </div>
      </div>

      <base-table
        :data="signups.data"
        :columns="columns"
        :loading="store.loading"
        empty-title="No founder signups found"
      />

      <base-pagination
        :page="pagination.page"
        :total="signups.meta.total"
        :items-per-page="pagination.pageSize"
        :disabled="store.loading"
        @update:page="(page: number) => { pagination.page = page; fetchSignups(); }"
      />
    </div>
  </div>
</template>
