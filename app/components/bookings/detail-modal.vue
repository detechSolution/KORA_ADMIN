<script setup lang="ts">
import { computed, ref, watch } from "vue";

import type { Booking, BookingDetails } from "~/types/booking";

import { useNotification } from "~/composables/use-notification";
import { usePermission } from "~/composables/use-permission";
import { ICONS } from "~/config/icons";
import { PERMISSIONS_BOOKINGS } from "~/config/permissions";
import { useAuthStore } from "~/stores/auth";
import { useBookingStore } from "~/stores/booking";
import { useFinanceStore } from "~/stores/finance";
import { bookingDetailItems } from "~/utils/booking-lines";
import { formatNepalTime, formatNumber } from "~/utils/common";
import { getApiErrorMessage } from "~/utils/error";

import CancelModal from "./cancel-modal.vue";

type Props = {
  open: boolean;
  booking?: Booking | null;
  loading?: boolean;
};

const props = withDefaults(defineProps<Props>(), {
  booking: null,
  loading: false,
});

const emit = defineEmits<{
  (e: "close"): void;
  (e: "confirm"): void;
}>();

const { error: showError, success } = useNotification();
const bookingDetails = ref<BookingDetails | null>(null);
const loading = ref(props.loading);
const bookingStore = useBookingStore();
const authStore = useAuthStore();
const { can } = usePermission();
const financeStore = useFinanceStore();
const isCancelModalOpen = ref(false);
const selectedBookingItemId = ref<number | null>(null);
const isCancelling = ref(false);
const cancellationRequestId = ref("");
const displayItems = computed(() => bookingDetailItems(bookingDetails.value));
const selectedItem = computed(() => displayItems.value.find(item => item.id === selectedBookingItemId.value));
const isGiftBooking = computed(() => bookingDetails.value?.bookingType === "gift");
const canCancelBookings = computed(() =>
  authStore.user.role === "super_admin" || can(PERMISSIONS_BOOKINGS.CANCEL),
);

function openCancelModal(id: number) {
  selectedBookingItemId.value = id;
  cancellationRequestId.value = crypto.randomUUID();
  isCancelModalOpen.value = true;
}

async function handleCancelBooking(quantity: number) {
  const bookingId = props.booking?.id;
  const itemId = selectedBookingItemId.value;
  if (bookingId == null || itemId == null || isCancelling.value)
    return;
  if (!selectedItem.value) {
    showError({ message: "This booking needs line reconciliation before it can be cancelled." });
    return;
  }

  try {
    isCancelling.value = true;
    await bookingStore.cancelBookingLine(bookingId, itemId, { quantity, requestId: cancellationRequestId.value });
    success({ message: `${quantity} ${quantity === 1 ? "ticket" : "tickets"} cancelled successfully` });
    isCancelModalOpen.value = false;
    selectedBookingItemId.value = null;
    await fetchBookingDetails();
    emit("confirm");
    emit("close");
  }
  catch (error) {
    showError({
      message: getApiErrorMessage(error, "Failed to cancel booking"),
    });
  }
  finally {
    isCancelling.value = false;
  }
}

async function handleInvoiceClick(id: number | null | undefined): Promise<void> {
  if (id == null)
    return;
  try {
    const response = await financeStore.printInvoice(String(id));
    window.open(response?.printUrl, "_blank");
  }
  catch (error) {
    showError({
      message: getApiErrorMessage(error, "Failed to print invoice"),
    });
  }
}

async function fetchBookingDetails() {
  const id = props.booking?.id;
  if (!id)
    return;

  try {
    loading.value = true;
    bookingDetails.value = await bookingStore.fetchBookingById(id);
  }
  catch (error) {
    showError({
      message: getApiErrorMessage(error, "Failed to load booking details"),
    });
  }
  finally {
    loading.value = false;
  }
}

watch(
  () => props.open,
  async (newValue) => {
    if (newValue) {
      await fetchBookingDetails();
    }
  },
);
</script>

<template>
  <base-modal
    :open="open"
    :title="`Booking ${booking?.bookingCode}`"
    description=""
    :modal-width="800"
    dismissible
    @close="emit('close')"
  >
    <div class="flex flex-col gap-10 p-6 overflow-y-auto max-h-[80vh] text-sm">
      <div class="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <!-- Customer Section -->

        <div class="flex min-w-0 flex-col gap-1 sm:col-start-1 sm:row-start-1">
          <span class="text-xs text-secondary-400 mb-1">Booking ID</span>
          <span class="font-medium text-secondary-900">{{
            booking?.bookingCode
          }}</span>
        </div>
        <div v-if="bookingDetails?.tiggInvoiceId" class="flex min-w-0 flex-col gap-1 sm:col-start-2 sm:row-start-1">
          <span class="text-xs text-secondary-400 mb-1">Invoice Number</span>
          <div class="font-medium text-secondary-900 flex flex-col gap-1">
            <span
              class="flex items-center gap-2 text-blue-600 cursor-pointer hover:underline"
              @click="handleInvoiceClick(bookingDetails?.paymentId)"
            >
              {{ booking?.tiggInvoiceCode }} <UIcon :name="ICONS.EXTERNAL_LINK" /></span>
          </div>
        </div>
        <div
          v-else-if="bookingDetails?.paymentStatus === 'paid' && Number(booking?.amount) > 0"
          class="flex min-w-0 flex-col gap-1 sm:col-start-2 sm:row-start-1"
        >
          <span class="text-xs text-secondary-400 mb-1">Invoice Number</span>
          <UTooltip :text="bookingDetails?.tiggLastError || 'TIGG has not returned an invoice yet.'">
            <span class="cursor-help font-medium text-red-600">Invoice not created</span>
          </UTooltip>
        </div>

        <div class="flex min-w-0 flex-col gap-1 sm:col-start-1 sm:row-start-2">
          <span class="text-xs text-secondary-400 mb-1">{{ isGiftBooking ? "Bought by" : "Booked By" }}</span>
          <div class="font-medium text-secondary-900 flex flex-col gap-1">
            <span class="capitalize">{{ isGiftBooking ? bookingDetails?.boughtBy?.fullName : bookingDetails?.booker?.fullName }}</span>
            <div class="flex flex-wrap gap-x-2 gap-y-1 text-secondary-500 font-normal text-xs">
              <div class="flex gap-2 items-center">
                <UIcon :name="ICONS.PHONE" />
                <span>{{ isGiftBooking ? bookingDetails?.boughtBy?.phoneNumber : bookingDetails?.booker?.phoneNumber }}</span>
              </div>
              |
              <div class="flex gap-2 items-center">
                <UIcon :name="ICONS.MAIL" />
                <span>{{ isGiftBooking ? bookingDetails?.boughtBy?.email : bookingDetails?.booker?.email }}</span>
              </div>
            </div>
          </div>
        </div>

        <div
          v-if="isGiftBooking"
          class="flex min-w-0 flex-col gap-1 sm:col-start-1 sm:row-start-3"
        >
          <span class="text-xs text-secondary-400 mb-1">Gift for</span>
          <div class="font-medium text-secondary-900 flex flex-col gap-1">
            <span class="capitalize">{{ bookingDetails?.giftFor?.fullName }}</span>
            <div class="flex flex-wrap gap-x-2 gap-y-1 text-secondary-500 font-normal text-xs">
              <div class="flex gap-2 items-center">
                <UIcon :name="ICONS.PHONE" />
                <span>{{ bookingDetails?.giftFor?.phoneNumber }}</span>
              </div>
              |
              <div class="flex gap-2 items-center">
                <UIcon :name="ICONS.MAIL" />
                <span>{{ bookingDetails?.giftFor?.email }}</span>
              </div>
            </div>
          </div>
        </div>

        <div class="flex min-w-0 flex-col gap-1 sm:col-start-2 sm:row-start-2">
          <div class="grid grid-cols-2 gap-4">
            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-xs text-secondary-400 mb-1">Booked Date</span>
              <div class="font-medium text-secondary-900 flex flex-col gap-1">
                <span>{{ formatDate(booking?.bookedDate) }}</span>
                <span>{{ formatNepalTime(booking?.bookedDate) }}</span>
              </div>
            </div>
            <div class="flex min-w-0 flex-col gap-1">
              <span class="text-xs text-secondary-400 mb-1">Total</span>
              <span class="font-medium text-secondary-900">{{ formatNumber(booking?.amount ?? 0) }}</span>
            </div>
          </div>
        </div>
        <div
          v-if="bookingDetails?.createdByStaff"
          class="flex min-w-0 flex-col gap-1 sm:row-start-3"
          :class="isGiftBooking ? 'sm:col-start-2' : 'sm:col-start-1'"
        >
          <span class="text-xs text-secondary-400 mb-1">Created By</span>
          <div class="font-medium text-secondary-900 flex flex-col gap-1">
            <span>{{ bookingDetails.createdByStaff.fullName }}</span>
            <span class="text-xs font-normal text-secondary-500">{{ bookingDetails.createdByStaff.email }}</span>
          </div>
        </div>
      </div>

      <div v-if="displayItems.length" class="flex flex-col gap-4">
        <h3 class="font-medium">BOOKINGS</h3>
        <div v-for="item in displayItems" :key="item.id">
          <div
            class="border border-border rounded-xl gap-2 md:gap-0 grid md:grid-cols-[2fr_2fr_1fr_auto] grid-cols-1 p-3"
          >
            <div
              class="flex flex-col border-b md:border-b-0 md:border-r border-border p-2"
            >
              <span class="text-xs text-secondary-400 mb-1">Name</span>
              <h2 class="text-sm font-semibold">
                {{ item?.title }}
              </h2>
              <p v-if="item.roomLabel" class="mt-1 text-xs text-secondary-500">
                Room: <span class="font-semibold text-secondary-900">{{ item.roomLabel === "Shared" ? "Shared (2 people)" : item.roomLabel }}</span>
              </p>
              <div class="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-secondary-500">
                <span>{{ item.quantity }} ticket{{ item.quantity > 1 ? 's' : '' }}</span>
                <span aria-hidden="true">·</span>
                <span>{{ item.quantityCancelled ?? 0 }} cancelled</span>
                <span aria-hidden="true">·</span>
                <span>{{ item.remainingQuantity }} remaining</span>
              </div>
            </div>
            <div
              class="flex text-xs flex-col border-b md:border-r border-border md:border-b-0 p-2 col-span-1"
            >
              <span class="text-xs text-secondary-400 mb-1">
                {{
                  `Date ${!['pass', 'passes'].includes(item.itemType) ? " & Time" : ""}`
                }}</span>
              <div class="text-xs font-semibold">
                <div class="flex items-center gap-2">
                  <UIcon :name="ICONS.CALENDAR" />
                  <h2>{{ formatDate(item?.scheduledAt) || "N/A" }}</h2>
                </div>
                <div
                  v-if="!['pass', 'passes'].includes(item.itemType)"
                  class="flex items-center gap-2"
                >
                  <UIcon :name="ICONS.CLOCK" />
                  <h2>{{ formatNepalTime(item?.scheduledAt) || "N/A" }}</h2>
                </div>
              </div>
            </div>
            <div class="flex flex-col p-2">
              <span class="text-xs text-secondary-400 mb-1">Price</span>

              <p class="flex self-start text-sm font-semibold">
                {{ item?.currency }} {{ item?.unitAmount }}
              </p>
            </div>
            <div class="flex gap-2 items-start justify-end p-2">
              <div class="flex items-center gap-2 mt-1">
                <base-badge :status="item?.status">
                  {{ item?.status }}
                </base-badge>
              </div>
              <UDropdownMenu
                v-if="canCancelBookings"
                :items="[
                  [
                    {
                      label: 'Cancel Tickets',
                      class: 'cursor-pointer text-red-500',
                      disabled: item.remainingQuantity < 1 || ['expired', 'pending_payment'].includes(item.status),
                      onSelect: () => openCancelModal(item.id),
                    },
                  ],
                ]"
              >
                <UButton
                  icon="i-lucide-ellipsis-vertical"
                  color="neutral"
                  variant="outline"
                  @click.stop
                />
              </UDropdownMenu>
            </div>
          </div>
        </div>
      </div>
      <p
        v-else-if="!loading && bookingDetails?.status === 'expired'"
        class="text-sm text-secondary-500"
      >
        Nothing was booked. The payment wasn't completed.
      </p>
      <p
        v-else-if="!loading && bookingDetails?.status === 'pending_payment'"
        class="text-sm text-secondary-500"
      >
        Waiting for payment. Nothing is booked yet.
      </p>
    </div>
  </base-modal>

  <Teleport to="body">
    <CancelModal
      :open="isCancelModalOpen"
      :loading="isCancelling"
      :max-quantity="selectedItem?.remainingQuantity ?? 1"
      :service-title="selectedItem?.title"
      @close="
        isCancelModalOpen = false;
        selectedBookingItemId = null;
      "
      @confirm="handleCancelBooking"
    />
  </Teleport>
</template>

<style scoped></style>
