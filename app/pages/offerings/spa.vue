<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import type { Day, SpaSubType } from "~/types/spa";

import { useNotification } from "~/composables/use-notification";
import { ICONS } from "~/config/icons";
import { PERMISSIONS_SPA } from "~/config/permissions";
import { useSpaStore } from "~/stores/spa";
import { getApiErrorMessage } from "~/utils/error";

definePageMeta({
  auth: true,
  layout: "dashboard",
  permission: "offerings.spa.view",
});

const state = ref({
  status: "",
  referenceNumber: "",
  referenceDateRange: { start: null, end: null },
  dueDateRange: { start: null, end: null },
});

const spaStore = useSpaStore();
const { success, error: showError } = useNotification();
const loading = ref(false);
const deleting = ref(false);
const isEditDrawerOpen = ref(false);
const isSettingsDrawerOpen = ref(false);
const isDeleteModalOpen = ref(false);
const isDeleteCategoryModalOpen = ref(false);
const isEditCategoryModalOpen = ref(false);
const selectedServiceId = ref<number | null>(null);
const selectedCategoryId = ref<number | null>(null);
const appliedSearchQuery = ref("");
const categoriesWithServices = computed(() => spaStore.spaCategories.map(category => ({
  ...category,
  services: spaStore.spaData.find(item => item.id === category.id)?.services ?? [],
})));
const spadata = computed(() => appliedSearchQuery.value
  ? categoriesWithServices.value.filter(category => category.services.length > 0)
  : categoriesWithServices.value);
const selectedCategory = computed(() => spadata.value.find(category => category.id === selectedCategoryId.value) ?? null);
const selectedService = ref<SpaSubType | null>(null);
const router = useRouter();
const { can } = usePermission();
const dayLabels: Record<Day, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun",
};

async function fetchSpaData(): Promise<void> {
  try {
    loading.value = true;
    const query = state.value.referenceNumber.trim();
    await Promise.all([
      spaStore.getSpaData(query),
      spaStore.getSpaCategories(),
    ]);
    appliedSearchQuery.value = query;
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to load spa services") });
  }
  finally {
    loading.value = false;
  }
}

onMounted(async () => {
  await fetchSpaData();
});

const spaInfo = computed(() => spaStore.spaInfo);

const orderedDayChips = computed(() => {
  return Object.entries(dayLabels).map(([value, label]) => ({
    value: value as Day,
    label,
    active: spaInfo.value?.availableDays?.includes(value as Day) ?? false,
  }));
});

const formattedOpeningHours = computed(() => {
  if (!spaInfo.value?.availableFromTime || !spaInfo.value?.availableToTime) {
    return "Not set";
  }

  return `${formatTime(spaInfo.value.availableFromTime)} - ${formatTime(spaInfo.value.availableToTime)}`;
});

function openEditDrawer(id: number): void {
  selectedServiceId.value = id;
  isEditDrawerOpen.value = true;
}

function openSettingsDrawer(): void {
  isSettingsDrawerOpen.value = true;
}

function handleCreateSpa(): void {
  if (spaInfo.value?.createdAt === null) {
    showError({ message: "Please configure spa first" });
  }
  else {
    router.push("/offerings/create-spa");
  }
}

function closeEditDrawer(): void {
  isEditDrawerOpen.value = false;
  selectedServiceId.value = null;
}

function closeSettingsDrawer(): void {
  isSettingsDrawerOpen.value = false;
}

function openDeleteModal(service: SpaSubType): void {
  selectedService.value = service;
  isDeleteModalOpen.value = true;
}

function openDeleteCategoryModal(categoryId: number): void {
  selectedCategoryId.value = categoryId;
  isDeleteCategoryModalOpen.value = true;
}

function openEditCategoryModal(categoryId: number): void {
  selectedCategoryId.value = categoryId;
  isEditCategoryModalOpen.value = true;
}

function closeEditCategoryModal(): void {
  isEditCategoryModalOpen.value = false;
  selectedCategoryId.value = null;
}

function closeDeleteModal(): void {
  selectedService.value = null;
  isDeleteModalOpen.value = false;
}

function closeDeleteCategoryModal(): void {
  selectedCategoryId.value = null;
  isDeleteCategoryModalOpen.value = false;
}

async function handleServiceUpdated(): Promise<void> {
  closeEditDrawer();
  await fetchSpaData();
}

async function handleSpaUpdated(): Promise<void> {
  closeSettingsDrawer();
  await fetchSpaData();
}

async function handleCategoryUpdated(): Promise<void> {
  closeEditCategoryModal();
  await fetchSpaData();
}

async function handleDeleteSubtype(): Promise<void> {
  if (!selectedService.value) {
    return;
  }

  try {
    deleting.value = true;
    await spaStore.deleteSpaSubType(selectedService.value.id);
    success({ message: "Spa sub-type deleted successfully" });
    closeDeleteModal();
    await fetchSpaData();
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to delete spa sub-type") });
  }
  finally {
    deleting.value = false;
  }
}

function formatTime(time: string): string {
  const [hours = "00", minutes = "00"] = time.split(":");
  const parsedHour = Number(hours);

  if (Number.isNaN(parsedHour)) {
    return time;
  }

  const displayHour = parsedHour % 12 || 12;
  return `${String(displayHour).padStart(2, "0")}:${minutes}`;
}

async function handleCategoryDelete(categoryId: number): Promise<void> {
  try {
    deleting.value = true;
    await spaStore.deleteSpaCategory(categoryId);
    success({ message: "Spa category deleted successfully" });
    await fetchSpaData();
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to delete spa category") });
  }
  finally {
    deleting.value = false;
  }
}

function clearFilters(): void {
  state.value.referenceNumber = "";
  fetchSpaData();
}
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <div class="flex flex-col gap-5">
      <div class="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div>
          <h1 class="text-2xl font-semibold leading-none text-secondary">
            Spa
          </h1>
          <p class="mt-2 text-sm text-secondary-400">
            Manage spa and its available days, time slots, duration & sub-types
          </p>
        </div>

        <base-button
          v-if="can(PERMISSIONS_SPA.CREATE)"
          variant="solid"
          size="lg"
          :leading-icon="ICONS.PLUS"
          @click="handleCreateSpa"
        >
          Create Sub-Type
        </base-button>
      </div>

      <div class="flex flex-col gap-4 sm:flex-row sm:items-end">
        <base-input
          v-model="state.referenceNumber"
          :leading-icon="ICONS.SEARCH"
          name="referenceNumber"
          placeholder="Search spa services"
          class="w-full sm:w-auto sm:flex-1 sm:max-w-xs"
          @keyup.enter="fetchSpaData"
        />
        <div class="flex gap-2 w-full sm:w-auto">
          <base-button
            variant="outline"
            size="md"
            :leading-icon="ICONS.SEARCH"
            :loading="loading"
            @click="fetchSpaData"
          >
            Search
          </base-button>
          <base-button
            v-if="state.referenceNumber !== ''"
            variant="outline"
            class="flex-1 sm:flex-none"
            @click="clearFilters"
          >
            Clear Filters
          </base-button>
        </div>
      </div>

      <div
        v-if="spaInfo"
        class="rounded-[6px] border border-stone-200 bg-white p-4 shadow-[0px_0px_5px_0px_#0000000D]"
      >
        <div class="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div class="grid flex-1 gap-5 md:grid-cols-3">
            <div class="flex items-center gap-3">
              <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-700 text-white">
                <UIcon :name="ICONS.CAPACITY" class="h-5 w-5" />
              </div>
              <div>
                <p class="text-sm text-secondary-400">
                  Rooms Count
                </p>
                <p class="text-lg font-semibold text-secondary">
                  Private: {{ spaInfo.privateRoomCount ?? 0 }} | Shared: {{ spaInfo.sharedRoomCount ?? 0 }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-3 border-stone-200 md:border-x md:px-6">
              <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-700 text-white">
                <UIcon :name="ICONS.CLOCK" class="h-5 w-5" />
              </div>
              <div>
                <p class="text-sm text-secondary-400">
                  Opening Hours
                </p>
                <p class="text-lg font-semibold text-secondary">
                  {{ formattedOpeningHours }}
                </p>
              </div>
            </div>

            <div class="flex items-center gap-3">
              <div class="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-700 text-white">
                <UIcon :name="ICONS.CALENDAR" class="h-5 w-5" />
              </div>
              <div class="min-w-0">
                <p class="text-sm text-secondary-400">
                  Available Days
                </p>
                <div class="mt-2 flex flex-wrap gap-1.5">
                  <span
                    v-for="day in orderedDayChips"
                    :key="day.value"
                    class="rounded px-2 py-1 text-[11px] font-medium"
                    :class="day.active
                      ? 'bg-secondary text-white'
                      : 'bg-stone-100 text-secondary-300'"
                  >
                    {{ day.label }}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <base-button
            v-if="can(PERMISSIONS_SPA.UPDATE)"
            variant="outline"
            size="md"
            :leading-icon="ICONS.PEN_LINE"
            @click="openSettingsDrawer"
          >
            Configure
          </base-button>
        </div>
      </div>
    </div>

    <base-empty
      v-if="!loading && spadata.length === 0"
      title="No spa sub-types found"
    />

    <div
      v-else
      class="flex flex-col gap-4"
    >
      <div
        v-for="spaType in spadata"
        :key="spaType.id"
        class="flex flex-col gap-4"
      >
        <div class="bg-[#F9F6F2] p-3 border  border-stone-200 rounded-xl w-full flex justify-between items-center">
          <p class="text-base text-secondary font-semibold">
            Category: {{ spaType.name }}
          </p>

          <div class="flex items-center gap-4">
            <button
              v-if="can(PERMISSIONS_SPA.UPDATE)"
              type="button"
              class="w-fit h-fit cursor-pointer text-secondary-500 flex items-center gap-1 text-xs"
              @click="openEditCategoryModal(spaType.id)"
            >
              Edit Category <UIcon :name="ICONS.PEN_LINE" class="h-3 w-3" />
            </button>
            <button
              v-if="can(PERMISSIONS_SPA.DELETE)"
              type="button"
              class="w-fit h-fit cursor-pointer text-red-500 flex items-center gap-1 text-xs"
              @click="openDeleteCategoryModal(spaType.id)"
            >
              Delete Category <UIcon :name="ICONS.TRASH_2" class="h-3 w-3" />
            </button>
          </div>
        </div>

        <div
          class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4"
        >
          <service-card
            v-for="service in spaType.services"
            :id="service.id"
            :key="service.id"
            :name="service.name"
            :description="service.description ?? ''"
            :prices="service.prices.sort((a, b) => a.duration - b.duration)"
            @edit="openEditDrawer"
            @delete="openDeleteModal(service)"
          />
          <div
            v-if="spaType.services.length === 0"
            class="flex min-h-36 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-stone-300 bg-white p-5 text-center"
          >
            <p class="text-sm text-secondary-400">
              No services yet
            </p>
            <base-button
              v-if="can(PERMISSIONS_SPA.CREATE)"
              variant="outline"
              size="sm"
              :leading-icon="ICONS.PLUS"
              @click="router.push({ path: '/offerings/create-spa', query: { categoryId: spaType.id } })"
            >
              Add service
            </base-button>
          </div>
        </div>
      </div>
    </div>

    <OfferingsSpaSubtypeEditDrawer
      :open="isEditDrawerOpen"
      :service-id="selectedServiceId"
      @close="closeEditDrawer"
      @updated="handleServiceUpdated"
    />

    <OfferingsSpaSettingsDrawer
      :open="isSettingsDrawerOpen"
      :spa="spaInfo"
      @close="closeSettingsDrawer"
      @updated="handleSpaUpdated"
    />

    <OfferingsSpaSubtypeDeleteModal
      :open="isDeleteModalOpen"
      :service-name="selectedService?.name"
      :loading="deleting"
      @close="closeDeleteModal"
      @confirm="handleDeleteSubtype"
    />

    <OfferingsSpaCategoryDeleteModal
      :open="isDeleteCategoryModalOpen"
      :loading="deleting"
      @close="closeDeleteCategoryModal"
      @confirm="handleCategoryDelete(selectedCategoryId)"
    />

    <OfferingsSpaCategoryEditModal
      :open="isEditCategoryModalOpen"
      :category="selectedCategory"
      @close="closeEditCategoryModal"
      @updated="handleCategoryUpdated"
    />
  </div>
</template>
