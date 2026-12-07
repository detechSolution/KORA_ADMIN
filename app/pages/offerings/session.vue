<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";

import { getHttp } from "~/composables/use-api";
import { useNotification } from "~/composables/use-notification";
import { usePagination } from "~/composables/use-pagination";
import { SESSION_TYPE } from "~/config/constants";
import { ICONS } from "~/config/icons";
import { PERMISSIONS_SESSIONS } from "~/config/permissions";
import { useSessionsStore } from "~/stores/sessions";
import { buildQueryString } from "~/utils/common";
import { getApiErrorMessage } from "~/utils/error";
import { downloadCsv } from "~/utils/report-csv";

definePageMeta({
  auth: true,
  layout: "dashboard",
  permission: "offerings.sessions.view",
});

const router = useRouter();
const route = useRoute();
const { can } = usePermission();
const { success, error: showError } = useNotification();
const loading = ref(false);
const exporting = ref("");
const appliedFilters = ref<Record<string, string | number | boolean | null | undefined>>({ status: "active" });
async function exportSessions(kind: "sessions" | "attendance") {
  exporting.value = kind;
  try {
    const file = await getHttp().get<{ filename: string; csv: string }>(`/api/v1/analytics/reports/${kind}/export?${buildQueryString(appliedFilters.value)}`);
    downloadCsv(file);
  }
  catch (error: unknown) { showError({ message: getApiErrorMessage(error, "Failed to export sessions") }); }
  finally { exporting.value = ""; }
}
const sessionsStore = useSessionsStore();
const sessions = computed(() => sessionsStore.sessions);
const { pagination } = usePagination(8);
const isSessionEditDrawerOpen = ref(false);
const isSessionOverviewModalOpen = ref(false);
const isAttendanceModalOpen = ref(false);
const isAddMemberModalOpen = ref(false);
const isDeleteModalOpen = ref(false);
const deleteLoading = ref(false);
const selectedSession = ref(null);
const sessionToDelete = ref<{ id: number; name: string } | null>(null);

const state = ref({
  search: "",
  status: "active",
  referenceNumber: "",
  selectedSessionType: "",
  selectedKoraArea: "",
  referenceDateRange: { start: null as string | null, end: null as string | null },
});

const sessionTypeOptions = [
  { label: "Class", value: SESSION_TYPE.CLASS },
  { label: "Event", value: SESSION_TYPE.EVENT },
  { label: "Workshop", value: SESSION_TYPE.WORKSHOP },
];

const koraAreaOptions = [
  { label: "Movement space", value: "Movement space" },
  { label: "Flow space", value: "Flow space" },
  { label: "Strength space", value: "Strength space" },
  { label: "Recovery space", value: "Recovery space" },
  { label: "Courtyard", value: "Courtyard" },
  { label: "External", value: "External" },
];

const sessionStatusOption = [
  { label: "All sessions", value: "all" },
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
];

async function loadSessions(): Promise<void> {
  try {
    loading.value = true;
    const params = {
      page: pagination.value.page,
      limit: pagination.value.pageSize,
      q: state.value.search || undefined,
      status: state.value.status || "active",
      startDate: state.value.referenceDateRange.start || undefined,
      endDate: state.value.referenceDateRange.end || undefined,
      type: state.value.selectedSessionType || undefined,
      koraArea: state.value.selectedKoraArea || undefined,
    };
    await sessionsStore.getSessions(params);
    appliedFilters.value = params;
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to load sessions") });
  }
  finally {
    loading.value = false;
  }
}

function handleSearch() {
  pagination.value.page = 1;
  loadSessions();
}

function handleOpenEditSessionDrawer(id: number) {
  if (!can(PERMISSIONS_SESSIONS.UPDATE))
    return;
  isSessionEditDrawerOpen.value = true;
  const session = sessions.value.data.find((s: any) => s.id === id);
  selectedSession.value = session;
}

function handleOpenOverviewModal(id: number) {
  const session = sessions.value.data.find((s: any) => s.id === id);
  selectedSession.value = session;
  isSessionOverviewModalOpen.value = true;
}

function handleEditFromOverview(id: number) {
  if (!can(PERMISSIONS_SESSIONS.UPDATE))
    return;
  isSessionOverviewModalOpen.value = false;
  handleOpenEditSessionDrawer(id);
}

function handleCopySession(id: number) {
  const session = sessions.value.data.find((s: any) => s.id === id);
  sessionsStore.sessionToCopy = session;
  router.push("/offerings/create-sessions");
}

function handleOpenAttendanceModal(id: number) {
  const session = sessions.value.data.find((s: any) => s.id === id);
  selectedSession.value = session;
  isAttendanceModalOpen.value = true;
}

function handleOpenAddMemberModal(id: number) {
  const session = sessions.value.data.find((s: any) => s.id === id);
  selectedSession.value = session;
  isAddMemberModalOpen.value = true;
}

function handleDeleteSession(id: number): void {
  const session = sessions.value.data.find((s: any) => s.id === id);
  sessionToDelete.value = { id, name: session?.name ?? "" };
  isDeleteModalOpen.value = true;
}

async function confirmDeleteSession(): Promise<void> {
  if (!sessionToDelete.value)
    return;

  try {
    deleteLoading.value = true;
    await sessionsStore.deleteSession(sessionToDelete.value.id);
    success({ message: "Session deleted successfully" });
    isDeleteModalOpen.value = false;
    sessionToDelete.value = null;
    await loadSessions();
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to delete session.") });
  }
  finally {
    deleteLoading.value = false;
  }
}

function clearFilters(): void {
  state.value.search = "";
  state.value.status = "active";
  state.value.referenceDateRange = { start: null, end: null };
  state.value.selectedSessionType = "";
  state.value.selectedKoraArea = "";
  pagination.value.page = 1;
  loadSessions();
}

function hasActiveFilters(): boolean {
  return !!(state.value.search || state.value.status !== "active" || state.value.referenceDateRange.start || state.value.referenceDateRange.end || state.value.selectedSessionType || state.value.selectedKoraArea);
}

function isSessionDeletable(sessionDate: string): boolean {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(sessionDate) >= today;
}

onMounted(() => {
  const date = typeof route.query.date === "string" ? route.query.date : null;
  state.value.referenceDateRange = { start: date, end: date };
  loadSessions();
  if (date)
    router.replace({ query: {} });
});
</script>

<template>
  <div class="w-full gap-6 flex flex-col">
    <base-page-header>
      <template #title>
        Sessions
      </template>
      <template #description>
        Manage classes, events and workshops
      </template>
      <template #actions>
        <NuxtLink
          v-if="can(PERMISSIONS_SESSIONS.CREATE)"
          to="/offerings/create-sessions"
        >
          <base-button
            variant="solid"
            size="lg"
            :leading-icon="ICONS.PLUS"
          >
            Create Session
          </base-button>
        </NuxtLink>
      </template>
    </base-page-header>

    <div class=" rounded-b-xl flex flex-col gap-4 ">
      <div class="flex flex-col sm:flex-row gap-4 sm:gap-2 items-start sm:items-end flex-wrap">
        <base-input
          v-model="state.search"
          :leading-icon="ICONS.SEARCH"
          name="search"
          placeholder="Search by session"
          class="w-full sm:w-auto sm:flex-1 sm:max-w-xs"
          @keyup.enter="handleSearch"
        />
        <base-date-picker
          v-model="state.referenceDateRange"
          name="referenceDateRange"
          placeholder="Filter by date"
          range
          :no-of-months="2"
          class="w-full sm:w-auto sm:flex-1 sm:max-w-xs"
        />
        <base-select
          v-model="state.selectedSessionType"
          name="selectedSessionType"
          placeholder="Select session type"
          class="w-full sm:w-auto sm:flex-1 sm:max-w-xs"
          :options="sessionTypeOptions"
        />
        <base-select
          v-model="state.selectedKoraArea"
          name="selectedKoraArea"
          placeholder="KORA training area"
          class="w-full sm:w-auto sm:flex-1 sm:max-w-xs"
          :options="koraAreaOptions"
        />
        <base-select
          v-model="state.status"
          name="status"
          placeholder="Select session status"
          class="w-full sm:w-auto sm:flex-1 sm:max-w-xs"
          :options="sessionStatusOption"
        />

        <div class="flex flex-wrap gap-2 w-full sm:w-auto">
          <base-button
            variant="outline"
            :loading="loading"
            class="flex-1 sm:flex-none"
            :leading-icon="ICONS.SEARCH"
            @click="handleSearch"
          >
            Search
          </base-button>
          <base-button
            v-if="hasActiveFilters()"
            variant="outline"
            class="flex-1 sm:flex-none"
            @click="clearFilters"
          >
            Clear Filters
          </base-button>
          <base-button
            variant="outline"
            :loading="exporting === 'sessions'"
            :disabled="loading || !!exporting"
            @click="exportSessions('sessions')"
          >
            <UIcon :name="ICONS.DOWNLOAD" class="w-5 h-5 mr-2" />
            Export Bookings
          </base-button>
          <!-- <base-button
            variant="outline"
            :loading="exporting === 'attendance'"
            :disabled="loading || !!exporting"
            @click="exportSessions('attendance')"
          >
            Export attendance CSV
          </base-button> -->
        </div>
      </div>
    </div>

    <div
      v-if="loading"
      class="rounded-b-xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
    >
      <session-card-skeleton :count="pagination.pageSize" />
    </div>

    <base-empty
      v-else-if="sessions.data.length === 0"
      title="No sessions found"
      class="h-full"
    />

    <div
      v-else
      class="rounded-b-xl grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
    >
      <session-card
        v-for="(session, index) in sessions.data"
        :id="session.id"
        :key="index"
        :title="session.name"
        :type="`${session.type[0].toUpperCase()}${session.type.slice(1)}`"
        :trainer="session.instructor"
        :date="session.sessionDate"
        :time="`${session.startTime} - ${session.endTime}`"
        :location="session.venueType === 'at_kora' ? `At KORA · ${session.venue}` : session.venue?.trim().toLowerCase() === 'kora' ? 'At KORA' : session.venue"
        :price="`Rs. ${session.price}`"
        :capacity="session.capacity"
        :occupied="session.occupied"
        :starts-at="session.startTime"
        :ends-at="session.endTime"
        :session-start-time="session.startTime"
        :session-end-time="session.endTime"
        :is-bookable="session.isBookable"
        :is-active="isSessionDeletable(session.sessionDate)"
        @open-edit-session-drawer="handleOpenEditSessionDrawer"
        @open-overview-modal="handleOpenOverviewModal"
        @copy-session="handleCopySession"
        @open-attendance-modal="handleOpenAttendanceModal"
        @open-add-member-modal="handleOpenAddMemberModal"
        @delete-session="handleDeleteSession"
      />
    </div>
    <base-pagination
      :page="pagination.page"
      :total="sessions.meta.total"
      :items-per-page="pagination.pageSize"
      :disabled="sessionsStore.loading"
      @update:page="(v) => { pagination.page = v; loadSessions(); }"
    />

    <OfferingsSessionsEdit
      v-if="isSessionEditDrawerOpen && can(PERMISSIONS_SESSIONS.UPDATE)"
      :open="isSessionEditDrawerOpen"
      :session="selectedSession"
      @close-session-drawer="isSessionEditDrawerOpen = false"
      @update-session-list="loadSessions()"
    />

    <SessionOverviewModal
      :open="isSessionOverviewModalOpen"
      :session="selectedSession"
      @close="isSessionOverviewModalOpen = false"
      @edit="handleEditFromOverview"
    />

    <SessionAttendanceModal
      :open="isAttendanceModalOpen"
      :session="selectedSession"
      @close="isAttendanceModalOpen = false"
    />

    <SessionAddMemberModal
      :open="isAddMemberModalOpen"
      :session="selectedSession"
      @close="isAddMemberModalOpen = false"
    />

    <OfferingsSessionsDeleteModal
      :open="isDeleteModalOpen"
      :session-name="sessionToDelete?.name"
      :loading="deleteLoading"
      @close="isDeleteModalOpen = false; sessionToDelete = null"
      @confirm="confirmDeleteSession"
    />
  </div>
</template>
