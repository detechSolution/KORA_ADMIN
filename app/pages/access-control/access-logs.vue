<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import { usePagination } from "~/composables/use-pagination";
import { ICONS } from "~/config/icons";
import { useAccessControlStore } from "~/stores/access-control";
import { formatNepalTime, formatShortDate } from "~/utils/common";

definePageMeta({
  auth: true,
  layout: "dashboard",
  permission: "access_logs.view",
});

const typeOptions = [
  { label: "Member", value: "member" },
  { label: "Non-Member", value: "non_member" },
];
const gateOptions = [
  { label: "Main Gate", value: "1" },
  { label: "Recovery Space", value: "2" },
  { label: "Restaurant", value: "3" },
];
const columns = [
  { id: "client", accessorKey: "clientName", header: "User" },
  { id: "type", accessorKey: "type", header: "Type" },
  { id: "gate", accessorKey: "gate", header: "Gate" },
  { id: "entryMethod", accessorKey: "entryMethod", header: "Entry Method" },
  { id: "accessResult", accessorKey: "accessResult", header: "Result" },
  {
    id: "entryDateTime",
    accessorKey: "entryDateTime",
    header: "Entry Date & Time",
  },
];
const store = useAccessControlStore();
const { pagination } = usePagination(10);
const state = ref({
  search: "",
  entryDate: null as string | null,
  type: null as string | null,
  gate: null as string | null,
});
const logs = computed(() => store.accessLogs);
const hasActiveFilters = computed(() =>
  Boolean(
    state.value.search ||
    state.value.entryDate ||
    state.value.type ||
    state.value.gate,
  ),
);

function getGateLabel(gate: string, doorNumber?: number): string {
  const number = doorNumber ?? Number.parseInt(gate.replace(/\D/g, ""), 10);
  return (
    gateOptions.find((option) => Number(option.value) === number)?.label || gate
  );
}

async function fetchLogs(): Promise<void> {
  await store.fetchAccessLogs({
    page: pagination.value.page,
    limit: pagination.value.pageSize,
    q: state.value.search,
    entryDate: state.value.entryDate,
    type: state.value.type,
    gate: state.value.gate,
  });
}
function search(): void {
  pagination.value.page = 1;
  fetchLogs();
}
function clearFilters(): void {
  state.value = { search: "", entryDate: null, type: null, gate: null };
  search();
}
onMounted(fetchLogs);
</script>

<template>
  <div class="flex flex-col gap-6">
    <base-page-header>
      <template #title> Access Logs </template>
      <template #description> View access logs based on gate entries </template>
    </base-page-header>

    <div class="bg-card rounded-xl p-4 sm:p-6 flex flex-col gap-4">
      <div
        class="flex flex-col sm:flex-row gap-2 items-start sm:items-end flex-wrap"
      >
        <base-input
          v-model="state.search"
          name="search"
          placeholder="Search"
          :leading-icon="ICONS.SEARCH"
          class="w-full sm:w-auto md:w-64"
          @keyup.enter="search"
        />
        <base-date-picker
          v-model="state.entryDate"
          name="entryDate"
          placeholder="Filter by entry date"
          :no-of-months="1"
          class="w-full sm:w-auto md:w-64"
        />
        <base-select
          v-model="state.type"
          name="type"
          :options="typeOptions"
          placeholder="Select type"
          class="w-full sm:w-auto md:w-64"
        />
        <base-select
          v-model="state.gate"
          name="gate"
          :options="gateOptions"
          placeholder="Select gate"
          class="w-full sm:w-auto md:w-64"
        />
        <div class="flex gap-2 w-full sm:w-auto">
          <base-button
            variant="outline"
            :leading-icon="ICONS.SEARCH"
            class="flex-1 sm:flex-none"
            @click="search"
          >
            Search
          </base-button>
          <base-button
            v-if="hasActiveFilters"
            variant="outline"
            class="flex-1 sm:flex-none"
            @click="clearFilters"
          >
            Clear Filters
          </base-button>
        </div>
      </div>

      <base-table
        :data="logs.data"
        :columns="columns"
        :loading="store.loading"
        empty-title="No access logs found"
      >
        <template #client-cell="{ row }">
          <div class="flex items-center gap-2">
            <base-avatar :name="row.original.clientName" size="sm" />
            <div>
              <p class="text-sm font-medium text-secondary">
                {{ row.original.clientName }}
              </p>
              <p class="text-xs text-secondary-400">
                {{ row.original.phoneNumber || "N/A" }}
              </p>
            </div>
          </div>
        </template>
        <template #gate-cell="{ row }">
          {{ getGateLabel(row.original.gate, row.original.doorNumber) }}
        </template>
        <template #type-cell="{ row }">
          <base-badge :status="row.original.type" />
        </template>
        <template #accessResult-cell="{ row }">
          <div class="flex flex-col items-start gap-1">
            <base-badge :status="row.original.accessResult" />
            <span
              v-if="row.original.accessReason"
              class="text-xs text-secondary-500"
            >
              {{ row.original.accessReason }}
            </span>
          </div>
        </template>
        <template #eventName-cell="{ row }">
          <div>
            <p class="text-sm text-secondary">
              {{ row.original.eventName }}
            </p>
            <p class="text-xs text-secondary-400">
              {{ row.original.direction
              }}{{
                row.original.cardNumber ? ` · ${row.original.cardNumber}` : ""
              }}
            </p>
          </div>
        </template>
        <template #entryDateTime-cell="{ row }">
          <div>
            <p class="text-sm text-secondary">
              {{ formatNepalTime(row.original.entryDateTime) }}
            </p>
            <p class="text-xs text-secondary-500">
              {{ formatShortDate(row.original.entryDateTime) }}
            </p>
          </div>
        </template>
      </base-table>
      <base-pagination
        :page="pagination.page"
        :total="logs.meta.total"
        :items-per-page="pagination.pageSize"
        :disabled="store.loading"
        @update:page="
          (page) => {
            pagination.page = page;
            fetchLogs();
          }
        "
      />
    </div>
  </div>
</template>
