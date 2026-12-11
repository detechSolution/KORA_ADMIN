<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { ICONS } from "~/config/icons";
import { PERMISSIONS_SESSIONS } from "~/config/permissions";
import { formatShortDate, formatTime, getNepalTimestamp } from "~/utils/common";

const props = defineProps<{
  open: boolean;
  session: any;
}>();

const emit = defineEmits(["close", "edit"]);
const isPreviewOpen = ref(false);
const previewType = ref<"image" | "video">("image");
const previewUrl = ref("");
const bannerImageFailed = ref(false);
const previewImageFailed = ref(false);
const fallbackImage = "/logo/kora_black_logo.svg";
const { can } = usePermission();

watch(() => props.session?.bannerUrl, () => {
  bannerImageFailed.value = false;
  previewImageFailed.value = false;
});

const isSessionCompleted = computed(() => {
  if (!props.session?.sessionDate || !props.session?.endTime)
    return false;

  const endTime = getNepalTimestamp(props.session.sessionDate, props.session.endTime);
  return !Number.isNaN(endTime) && endTime <= Date.now();
});

function openPreview(type: "image" | "video", url: string) {
  if (!url)
    return;
  previewType.value = type;
  previewUrl.value = url;
  previewImageFailed.value = type === "image" && (!props.session?.bannerUrl || bannerImageFailed.value);
  isPreviewOpen.value = true;
}

function handleBannerImageError() {
  bannerImageFailed.value = true;
}

function handlePreviewImageError() {
  previewImageFailed.value = true;
}
</script>

<template>
  <base-modal
    :open="open"
    title="Session Overview"
    :modal-width="800"
    dismissible
    @close="emit('close')"
  >
    <div v-if="session" class="flex flex-col gap-6 p-6">
      <!-- Header Info -->
      <div class="flex items-start justify-between">
        <div class="flex flex-col gap-1">
          <h2 class="text-xl font-semibold text-secondary-900">
            {{ session.name }}
          </h2>
          <div class="flex items-center gap-1.5 text-sm text-secondary-500">
            <UIcon :name="ICONS.USER" class="w-4 h-4" />
            <span>{{ session.instructor || "N/A" }}</span>
          </div>
        </div>
        <base-badge
          :status="session.type"
          variant="subtle"
          size="md"
        >
          {{ session.type }}
        </base-badge>
      </div>

      <!-- Banner & Video -->
      <div class="flex flex-col gap-3">
        <h3 class="text-sm font-semibold text-secondary-900">
          Session Banner & Video
        </h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Banner Image -->
          <div
            class="aspect-4/3 rounded-2xl overflow-hidden bg-stone-100 border border-stone-200 cursor-zoom-in"
            @click="openPreview('image', session.bannerUrl || 'fallback')"
          >
            <img
              v-if="session.bannerUrl && !bannerImageFailed"
              :src="session.bannerUrl || fallbackImage"
              alt="Session Banner"
              class="w-full h-full object-cover transition-transform hover:scale-105"
              @error="handleBannerImageError"
            >
            <div v-else class="flex h-full w-full flex-col items-center justify-center gap-4 bg-gradient-to-br from-stone-100 via-[#eee9df] to-[#d8d0c1] px-5 text-center">
              <div class="flex h-20 w-20 items-center justify-center rounded-full bg-white/80 shadow-sm">
                <img src="/logo/black_icon_logo.svg" alt="KORA" class="h-12 w-12 object-contain">
              </div>
              <div class="flex max-w-full flex-col items-center gap-2">
                <span class="max-w-full truncate font-serif text-lg text-stone-800">{{ session.name }}</span>
                <img :src="fallbackImage" alt="KORA" class="h-auto w-24 object-contain opacity-80">
                <span class="text-[9px] tracking-[0.3em] text-stone-600">KORA SESSION</span>
              </div>
            </div>
          </div>

          <!-- Video Thumbnail -->
          <div
            v-if="session.videoUrl"
            class="relative aspect-4/3 rounded-2xl overflow-hidden bg-stone-100 border border-stone-200 group cursor-pointer"
            @click="openPreview('video', session.videoUrl)"
          >
            <img
              v-if="session.bannerUrl && !bannerImageFailed"
              :src="session.bannerUrl"
              alt="Session Video"
              class="w-full h-full object-cover brightness-90 group-hover:brightness-75 transition-all"
              @error="handleBannerImageError"
            >
            <div v-else class="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-stone-100 via-[#eee9df] to-[#d8d0c1] px-5 text-center">
              <div class="flex h-16 w-16 items-center justify-center rounded-full bg-white/80 shadow-sm">
                <img src="/logo/black_icon_logo.svg" alt="KORA" class="h-10 w-10 object-contain">
              </div>
              <span class="max-w-full truncate font-serif text-base text-stone-800">{{ session.name }}</span>
            </div>
            <!-- Play Button Overlay -->
            <div class="absolute inset-0 flex items-center justify-center">
              <div class="w-12 h-12 bg-black/50 backdrop-blur-sm rounded-full flex items-center justify-center text-white group-hover:scale-110 transition-transform">
                <UIcon :name="ICONS.PLAY" class="w-6 h-6 ml-1" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Quick Details -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div class="flex flex-col gap-2 text-sm text-secondary-600">
          <div class="flex items-center gap-2">
            <UIcon :name="ICONS.CALENDAR" class="w-4 h-4 text-primary" />
            <span>{{ formatShortDate(session.sessionDate) }}</span>
          </div>
          <div class="flex items-center gap-2">
            <UIcon :name="ICONS.LOCATION" class="w-4 h-4 text-primary" />
            <span>
              {{ session.venueType === "at_kora" ? `At KORA · ${session.venue}` : session.venue?.trim().toLowerCase() === "kora" ? "At KORA" : session.venue }}
            </span>
          </div>
          <div class="flex items-center gap-2">
            <UIcon :name="ICONS.CLOCK" class="w-4 h-4 text-primary" />
            <span>{{ formatTime(session.startTime) }} - {{ formatTime(session.endTime) }}</span>
          </div>
        </div>
        <base-badge
          status="Paid"
          variant="subtle"
        >
          Rs. {{ session.price }}
        </base-badge>
      </div>

      <!-- Capacity -->
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between text-xs text-secondary-500">
          <span>Capacity</span>
          <span class="font-medium text-secondary-900">{{ session.occupied ?? 0 }}/{{ session.capacity }}</span>
        </div>
        <base-progress
          :value="session.occupied ?? 0"
          :max="session.capacity"
          size="md"
          :color="session.occupied >= session.capacity ? 'error' : 'success'"
        />
      </div>

      <!-- About -->
      <div class="flex flex-col gap-2">
        <h3 class="text-sm font-semibold text-secondary-900">
          About This Session
        </h3>
        <p
          class="text-sm text-secondary-600 leading-relaxed"
          v-html="session.description"
        />
      </div>

      <!-- Metadata -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="p-3 rounded-xl border border-stone-100 bg-stone-50/50 flex flex-col gap-1">
          <div class="flex items-center gap-1.5 text-[10px] text-secondary-400 font-medium">
            <UIcon :name="ICONS.USER" class="w-3 h-3" />
            <span>Created By</span>
          </div>
          <div class="flex items-center gap-2">
            <base-avatar
              :name="session.createdBy.fullName"
              :src="session.createdBy.fullName"
            />
            <span class="text-xs font-semibold text-secondary-700">{{ session.createdBy.fullName }}</span>
          </div>
        </div>
        <div class="p-3 rounded-xl border border-stone-100 bg-stone-50/50 flex flex-col gap-1">
          <div class="flex items-center gap-1.5 text-[10px] text-secondary-400 font-medium">
            <UIcon :name="ICONS.USER" class="w-3 h-3" />
            <span>Last Edited By</span>
          </div>
          <div class="flex items-center gap-2">
            <base-avatar
              :name="session.updatedBy.fullName"
              :src="session.updatedBy.fullName"
            />
            <span class="text-xs font-semibold text-secondary-700">{{ session.updatedBy.fullName }}</span>
          </div>
        </div>
        <div class="p-3 rounded-xl border border-stone-100 bg-stone-50/50 flex flex-col gap-1">
          <div class="flex items-center gap-1.5 text-[10px] text-secondary-400 font-medium">
            <UIcon :name="ICONS.CALENDAR" class="w-3 h-3" />
            <span>Last Edited Date</span>
          </div>
          <div class="flex items-center gap-2 h-5">
            <span class="text-xs font-semibold text-secondary-700">{{ formatDate(session.lastEditedAt) }}</span>
          </div>
        </div>
      </div>

      <!-- Footer Action -->
      <div
        v-if="can(PERMISSIONS_SESSIONS.UPDATE)"
        class="flex justify-end pt-2"
      >
        <base-button
          v-if="!isSessionCompleted"
          variant="solid"
          size="md"
          class="bg-stone-900 hover:bg-stone-800"
          @click="emit('edit', session.id)"
        >
          Edit Session
        </base-button>
      </div>
    </div>
  </base-modal>

  <!-- Preview Modal -->
  <base-modal
    :open="isPreviewOpen"
    :title="previewType === 'image' ? 'Image Preview' : 'Video Preview'"
    :modal-width="previewType === 'image' ? 900 : 1000"
    dismissible
    @close="isPreviewOpen = false"
  >
    <div class="flex items-center justify-center bg-black/95 min-h-100 rounded-lg overflow-hidden">
      <img
        v-if="previewType === 'image' && !previewImageFailed"
        :src="previewUrl"
        class="max-w-full max-h-[80vh] object-contain"
        alt="Fullscreen Preview"
        @error="handlePreviewImageError"
      >
      <div v-else-if="previewType === 'image'" class="flex min-h-100 w-full flex-col items-center justify-center gap-6 bg-gradient-to-br from-stone-100 via-[#eee9df] to-[#d8d0c1] px-6 py-10 text-center">
        <div class="flex h-28 w-28 items-center justify-center rounded-full bg-white/80 shadow-sm">
          <img src="/logo/black_icon_logo.svg" alt="KORA" class="h-16 w-16 object-contain">
        </div>
        <div class="flex flex-col items-center gap-3">
          <span class="max-w-full truncate font-serif text-2xl text-stone-800">{{ session?.name }}</span>
          <img :src="fallbackImage" alt="KORA" class="h-auto w-40 object-contain opacity-80">
          <span class="text-xs tracking-[0.35em] text-stone-600">KORA SESSION</span>
        </div>
      </div>
      <video
        v-else-if="previewType === 'video'"
        :src="previewUrl"
        controls
        autoplay
        class="max-w-full max-h-[80vh]"
      />
    </div>
  </base-modal>
</template>
