<script setup lang="ts">
import { ref, watch } from "vue";

type Props = {
  open: boolean;
  sessionName?: string;
  loading?: boolean;
};

const props = withDefaults(defineProps<Props>(), {
  sessionName: "",
  loading: false,
});

const emit = defineEmits<{
  (e: "close"): void;
  (e: "confirm", reason: string): void;
}>();

const reason = ref("");

watch(() => props.open, (open) => {
  if (open)
    reason.value = "";
});
</script>

<template>
  <base-modal
    :open="open"
    title="Cancel this session?"
    description=""
    :modal-width="420"
    dismissible
    @close="emit('close')"
  >
    <div class="flex flex-col gap-5 p-6">
      <p class="text-sm text-secondary-500">
        KORA will cancel this session and notify everyone with a booking or on
        the waitlist. Paid bookings will be submitted for a refund.
      </p>

      <UFormField label="Reason (shown to members)" name="reason">
        <UTextarea
          v-model="reason"
          placeholder="Optional reason for cancelling"
          :rows="3"
          :maxlength="500"
          class="w-full"
          :disabled="loading"
        />
      </UFormField>

      <div class="flex justify-end gap-2">
        <base-button
          variant="outline"
          @click="emit('close')"
        >
          Cancel
        </base-button>

        <UButton
          color="error"
          variant="solid"
          :loading="loading"
          :disabled="loading"
          class="cursor-pointer font-semibold"
          @click="emit('confirm', reason.trim())"
        >
          Cancel session
        </UButton>
      </div>
    </div>
  </base-modal>
</template>
