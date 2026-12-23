<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import type { Booking } from "~/types/booking";

import { useChartColors } from "~/composables/use-chart-colors";
import { useNotification } from "~/composables/use-notification";
import { usePermission } from "~/composables/use-permission";
import { ICONS } from "~/config/icons";
import { PERMISSIONS_BOOKINGS, PERMISSIONS_MEMBERS, PERMISSIONS_SESSIONS } from "~/config/permissions";
import { useAnalyticsStore } from "~/stores/analytics";
import { useBookingStore } from "~/stores/booking";
import { useSessionsStore } from "~/stores/sessions";
import { bookingCreatedDateLabel, bookingTypeLabels } from "~/utils/booking-lines";
import { formatNumber, getNepalDateString } from "~/utils/common";
import { getApiErrorMessage } from "~/utils/error";

definePageMeta({
  auth: true,
  layout: "dashboard",
});

const bookingsStore = useBookingStore();
const analyticsStore = useAnalyticsStore();
const sessionStore = useSessionsStore();

const { can } = usePermission();
const canViewMemberContacts = can(PERMISSIONS_MEMBERS.VIEW);
const { error: showError } = useNotification();
const bookingsLoading = ref(false);
const analyticsLoading = ref(false);
const sessionsLoading = ref(false);
const bookingsBySessionsLoading = ref(false);
const revenueTrendLoading = ref(false);
const consistentMembersLoading = ref(false);

const nepalToday = getNepalDateString();
function daysBefore(date: string, days: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() - days);
  return value.toISOString().slice(0, 10);
}
const defaultPeriod = () => ({ start: daysBefore(nepalToday, 6), end: nepalToday });
const bookingsPeriod = ref(defaultPeriod());
const revenuePeriod = ref(defaultPeriod());
const analyticsData = computed(() => analyticsStore.analyticsStats);
const recentBookings = computed(() => bookingsStore.bookings.data as any[]);
const todaySessions = computed(() => sessionStore.sessions.data);
const bookingsBySessions = ref<any>(null);
const revenueTrend = ref<any>(null);
const consistentMembers = ref<any>(null);

async function getRecentBookings() {
  try {
    bookingsLoading.value = true;
    const params = {
      page: 1,
      limit: 5,
    };
    await bookingsStore.getRecentDashboardBookings(params);
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to load inquiries") });
  }
  finally {
    bookingsLoading.value = false;
  }
}

async function getAnalyticsData() {
  try {
    analyticsLoading.value = true;
    await analyticsStore.getAnalyticsStats();
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to load analytics") });
  }
  finally {
    analyticsLoading.value = false;
  }
}

async function getTodaySessions() {
  try {
    sessionsLoading.value = true;
    const params = {
      page: 1,
      limit: 5,
      startDate: getNepalDateString(),
      endDate: getNepalDateString(),
    };
    await sessionStore.getSessions(params);
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to load sessions") });
  }
  finally {
    sessionsLoading.value = false;
  }
}

async function getBookingsBySessions() {
  try {
    bookingsBySessionsLoading.value = true;
    const res = await analyticsStore.getBookingsBySessions({ from: bookingsPeriod.value.start || undefined, to: bookingsPeriod.value.end || undefined });
    bookingsBySessions.value = res;
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to load analytics") });
  }
  finally {
    bookingsBySessionsLoading.value = false;
  }
}

async function getRevenueTrend() {
  try {
    revenueTrendLoading.value = true;
    const res = await analyticsStore.getRevenueTrend({ from: revenuePeriod.value.start || undefined, to: revenuePeriod.value.end || undefined });
    revenueTrend.value = res;
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to load analytics") });
  }
  finally {
    revenueTrendLoading.value = false;
  }
}

async function getConsistentMembers() {
  try {
    consistentMembersLoading.value = true;
    const res = await analyticsStore.getConsistentMembers();
    consistentMembers.value = res.data;
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to load analytics") });
  }
  finally {
    consistentMembersLoading.value = false;
  }
}

const { revenueCategories: RevenueCategoriesMultple } = useChartColors();

onMounted(async () => {
  const calls = [getAnalyticsData(), getRevenueTrend(), getBookingsBySessions()];

  if (can(PERMISSIONS_SESSIONS.VIEW)) {
    calls.push(getTodaySessions());
  }

  if (can(PERMISSIONS_BOOKINGS.VIEW)) {
    calls.push(getRecentBookings());
  }

  if (can(PERMISSIONS_MEMBERS.VIEW)) {
    calls.push(getConsistentMembers());
  }

  await Promise.all(calls);
});

const recentBookingsColumns = [
  { accessorKey: "bookingCode", header: "Booking ID" },
  { accessorKey: "client", header: "Client" },
  {
    accessorKey: "itemType",
    header: "Booking Type",
    accessorFn: (row: Booking) => bookingTypeLabels(row).join(", ") || "N/A",
  },
  {
    accessorKey: "bookedDate",
    header: "Booked Date",
    accessorFn: (row: Booking) => bookingCreatedDateLabel(row),
  },
  {
    accessorKey: "amount",
    header: "Total (NPR)",
  },
  { accessorKey: "status", header: "Status" },
];

const consistentMembersColumns = [
  { accessorKey: "member", header: "Member" },
  { header: "Phone", accessorKey: "phoneNumber", accessorFn: (row: any) => row.phoneNumber || "N/A" },
  { accessorKey: "bookingCount", header: "Bookings Count" },
  { accessorKey: "attendedBookings", header: "Attended Bookings" },
];

// Computed KPI data from store
const todayDate = getNepalDateString();
const kpiData = computed(() => [
  {
    title: "Today's Appointments",
    icon: ICONS.INQUIRIES,
    value: analyticsData.value.todayBookings,
    link: { path: "/bookings/bookings-list", query: { date: todayDate } },
  },
  {
    title: "Today's Sessions",
    icon: ICONS.CALENDAR,
    value: analyticsData.value.todaySessions,
    link: { path: "/offerings/session", query: { date: todayDate } },
  },
  {
    title: "Total Members",
    icon: ICONS.USERS,
    value: analyticsData.value.totalMembers,
    link: { path: "/members/members-list", query: { type: "member" } },
  },
  {
    title: "Today's Net Revenue",
    icon: ICONS.CHART_LINE,
    value: formatNumber(analyticsData.value.todayRevenue ?? 0, "en-US", 0, 2),
    link: { path: "/financial/payments", query: { date: todayDate } },
  },
]);
</script>

<template>
  <div class="w-full gap-6 flex flex-col">
    <base-page-header>
      <template #title>
        Dashboard
      </template>
      <template #description>
        Overview of today's activity and recent bookings
      </template>
    </base-page-header>

    <div class=" bg-card  rounded-xl shadow-sm p-6 space-y-6">
      <div class="grid bg-stone-50 rounded border border-border py-6 grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-4 gap-y-6 md:gap-y-8 gap-x-0">
        <dashboard-kpi-card
          v-for="(kpi, index) in kpiData"
          :key="index"
          class="px-6 border-border cursor-pointer"
          :class="[
            index % 2 === 0 ? 'md:border-r' : 'md:border-r-0',
            index !== 3 ? 'xl:border-r' : 'xl:border-r-0',
          ]"
          :title="kpi.title"
          :value="kpi.value"
          :icon="kpi.icon"
          @click="navigateTo(kpi.link)"
        />
      </div>

      <!-- Recent Bookings -->
      <div v-if="can(PERMISSIONS_BOOKINGS.VIEW)">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
          <div>
            <h3 class="text-base font-semibold text-secondary flex items-center gap-2">
              <UIcon :name="ICONS.INQUIRIES" class="h-4 w-4 text-primary-700" />
              Recent Bookings
            </h3>
            <p class="text-xs font-normal text-secondary-300 mt-0.5">
              Latest bookings from today.
            </p>
          </div>
          <NuxtLink to="/bookings/bookings-list" class="shrink-0">
            <base-button
              variant="outline"
              size="sm"
              :trailing-icon="ICONS.ARROW_RIGHT"
            >
              View all
            </base-button>
          </NuxtLink>
        </div>
        <base-table
          :data="recentBookings"
          :columns="recentBookingsColumns"
          :loading="bookingsLoading"
          :skeleton-rows="5"
          empty-title="No bookings yet"
        >
          <template #bookingCode-cell="{ row }">
            <base-badge uppercase>
              {{ row.original.bookingCode }}
            </base-badge>
          </template>

          <template #client-cell="{ row }">
            <div class="flex items-center gap-2">
              <base-avatar
                :src="row.original.participants?.[0]?.name || ''"
                :alt="row.original.participants?.[0]?.name || 'Unknown'"
                size="sm"
              />
              <div class="flex flex-col gap-1">
                <div class="flex flex-row gap-2 items-center">
                  <span class="text-sm font-medium text-secondary">
                    {{ row.original.participants?.[0]?.name || "-" }}
                  </span>

                  <UTooltip
                    v-if="row.original.participants?.length > 1"
                    :delay-duration="0"
                    arrow
                    :text="`${row.original.participants?.length - 1} Guests`"
                  >
                    <span
                      class="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-red-300 bg-red-50 px-1.5 text-[10px] font-medium leading-none text-red-500"
                    >
                      +{{ row.original.participants?.length - 1 }}
                    </span>
                  </UTooltip>
                </div>
                <span v-if="canViewMemberContacts" class="text-xs text-secondary-400">
                  {{ row.original.participants?.[0]?.email || "N/A" }}
                </span>
              </div>
            </div>
          </template>

          <template #itemType-cell="{ row }">
            <div class="flex flex-wrap gap-1.5">
              <base-badge
                v-for="type in bookingTypeLabels(row.original)"
                :key="type"
                :status="type.toLowerCase() === 'pass' ? 'passes' : type.toLowerCase()"
              >
                {{ type }}
              </base-badge>
              <span v-if="!row.original.lines?.length" class="text-sm text-secondary-400">N/A</span>
            </div>
          </template>

          <template #bookedDate-cell="{ row }">
            <span class="text-sm">{{ bookingCreatedDateLabel(row.original) }}</span>
          </template>

          <template #status-cell="{ row }">
            <base-badge :status="row.original.status" :show-icon="false">
              {{ row.original.status }}
            </base-badge>
          </template>
        </base-table>
      </div>

      <!-- Consistent Members -->
      <div v-if="can(PERMISSIONS_MEMBERS.VIEW)">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
          <div>
            <h3 class="text-base font-semibold text-secondary flex items-center gap-2">
              <UIcon :name="ICONS.USERS" class="h-4 w-4 text-primary-700" />
              Consistent Members
            </h3>
            <p class="text-xs font-normal text-secondary-300 mt-0.5">
              Top consistent members
            </p>
          </div>
        </div>

        <base-table
          :data="consistentMembers"
          :columns="consistentMembersColumns"
          :loading="consistentMembersLoading"
          :skeleton-rows="5"
          empty-title="No consistent members yet"
        >
          <template #member-cell="{ row }">
            <div class="flex items-center gap-2">
              <base-avatar
                :src="row.original.avatar || undefined"
                :alt="row.original.fullName || 'User'"
                size="sm"
              />
              <div class="flex flex-col gap-1">
                <span class="text-sm font-medium text-secondary">
                  {{ row.original.fullName || "-" }}
                </span>
                <span class="text-xs text-secondary-400">
                  {{ row.original.email || "-" }}
                </span>
              </div>
            </div>
          </template>

          <template #totalBookings-cell="{ row }">
            <base-badge uppercase>
              {{ row.original.bookingCount }}
            </base-badge>
          </template>

          <template #attendedBookings-cell="{ row }">
            {{ row.original.attendedBookings }}
          </template>
        </base-table>
      </div>
    </div>

    <div v-if="can(PERMISSIONS_SESSIONS.VIEW)" class="bg-card  rounded-xl shadow-sm p-6 space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
        <div>
          <h3 class="text-base font-semibold text-secondary flex items-center gap-2">
            <UIcon :name="ICONS.CALENDAR" class="h-4 w-4 text-primary-700" />
            Today's Sessions
          </h3>
          <p class="text-xs font-normal text-secondary-300 mt-0.5">
            Active sessions scheduled for today
          </p>
        </div>
        <NuxtLink to="/offerings/session" class="shrink-0">
          <base-button
            variant="outline"
            size="sm"
            :trailing-icon="ICONS.ARROW_RIGHT"
          >
            View all
          </base-button>
        </NuxtLink>
      </div>

      <div class="border-t h-fit border-border py-4 flex overflow-x-auto  gap-2">
        <div
          v-if="todaySessions.length === 0"
          class="flex justify-center items-center w-full"
        >
          <base-empty
            title="No sessions scheduled for today"
          />
        </div>

        <dashboard-session-card
          v-for="(session, index) in todaySessions"
          v-else
          :key="index"
          :title="session.name"
          :capacity="session.capacity"
          :start-date="session.sessionDate"
          :start-time="session.startTime"
          :occupied="session.occupied"
        />
      </div>
    </div>

    <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <!-- sessions chart -->
      <div class="bg-white rounded-xl shadow-sm flex-1 min-w-0">
        <div class="flex flex-col gap-1 p-6">
          <div class="flex items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <UIcon :name="ICONS.CALENDAR" class="h-4 w-4 text-primary-700" />
                <h2 class="text-secondary font-semibold">
                  Bookings by Sessions
                </h2>
              </div>
              <p class="text-xs font-normal text-secondary-300 mt-0.5">
                Booking volume split by sessions
              </p>
            </div>
            <base-date-picker
              v-model="bookingsPeriod"
              name="bookingsPeriod"
              placeholder="Choose bookings date range"
              range
              icon-only
              :no-of-months="2"
              @update:model-value="getBookingsBySessions"
            />
          </div>
        </div>
        <USeparator />
        <div
          v-if="bookingsBySessionsLoading"
          role="status"
          class="h-72 flex items-center justify-center text-sm text-secondary-500"
        >
          Loading bookings...
        </div>
        <dashboard-bar-chart v-else :data="bookingsBySessions" />
        <USeparator />
        <div v-if="!bookingsBySessionsLoading && bookingsBySessions?.series?.length" class="flex flex-wrap gap-4 items-center justify-between p-6">
          <div class="flex items-center gap-4">
            <div
              v-for="(cat, key) in RevenueCategoriesMultple"
              :key="key"
              class="flex items-center gap-1.5"
            >
              <span
                class="h-2.5 w-2.5 rounded-full"
                :style="{ backgroundColor: cat?.color }"
              />
              <span class="text-xs text-muted-foreground">{{ cat?.name }}</span>
            </div>
          </div>
          <div class="text-right">
            <p class="text-xs text-muted-foreground">
              Period total
            </p>
            <p class="text-lg font-semibold text-secondary">
              {{ bookingsBySessions?.totalBookings }} Bookings
            </p>
          </div>
        </div>
      </div>

      <!-- Revenue Trend -->
      <div class="bg-white rounded-xl shadow-sm flex-1 min-w-0">
        <div class="flex flex-col gap-1 p-6">
          <div class="flex items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-2">
                <UIcon :name="ICONS.CALENDAR" class="h-4 w-4 text-primary-700" />
                <h2 class="text-secondary font-semibold">
                  Revenue Trend
                </h2>
              </div>
              <p class="text-xs font-normal text-secondary-300 mt-0.5">
                Track peak earning days at a glance
              </p>
            </div>
            <base-date-picker
              v-model="revenuePeriod"
              name="revenuePeriod"
              placeholder="Choose revenue date range"
              range
              icon-only
              :no-of-months="2"
              @update:model-value="getRevenueTrend"
            />
          </div>
        </div>
        <USeparator />
        <div
          v-if="revenueTrendLoading"
          role="status"
          class="h-72 flex items-center justify-center text-sm text-secondary-500"
        >
          Loading revenue...
        </div>
        <dashboard-area-chart
          v-else
          :data="revenueTrend"
          show-title
        />
        <USeparator />

        <div v-if="!revenueTrendLoading && revenueTrend" class="flex flex-wrap gap-4 text-sm items-center justify-between p-6">
          <div class="text-right">
            <p class="text-xs text-muted-foreground">
              Period total
            </p>
            <p class=" font-semibold text-secondary">
              {{ formatNumber(revenueTrend.totalRevenue ?? 0, "en-US", 0, 2) }}
            </p>
          </div>
          <div class="text-right">
            <p class="text-xs text-muted-foreground">
              Peak Day
            </p>
            <p class=" font-semibold text-secondary">
              {{ revenueTrend.peakDay?.label }} : {{ formatNumber(revenueTrend.peakDay?.amount ?? 0, "en-US", 0, 2) }}
            </p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
