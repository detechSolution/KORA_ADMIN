<script setup lang="ts">
import { computed } from "vue";

import { ICONS } from "~/config/icons";

type DropdownItem = {
  label?: string;
  icon?: string;
  disabled?: boolean;
  tooltip?: string;
  onSelect?: (event: Event) => void;
  [key: string]: any;
};

type Props = {
  items: DropdownItem[];
  icon?: string;
  disabled?: boolean;
  content?: Record<string, any>;
  menuUi?: Record<string, any>;
  buttonClass?: string;
};

const props = withDefaults(defineProps<Props>(), {
  icon: ICONS.ELLIPSIS_VERTICAL,
  disabled: false,
  content: () => ({ align: "end" }),
  menuUi: () => ({
    content: "min-w-[180px]",
    itemLeadingIcon: "hidden",
    itemLabel: "!text-inherit",
  }),
  buttonClass: "ml-auto",
});

const menuItems = computed(() => props.items);
</script>

<template>
  <UDropdownMenu
    :items="menuItems"
    :content="props.content"
    :ui="props.menuUi"
    :disabled="props.disabled"
  >
    <template #item-label="{ item }">
      <UTooltip
        v-if="item.tooltip"
        :delay-duration="0"
        :text="item.tooltip"
        arrow
      >
        <span>{{ item.label }}</span>
      </UTooltip>
      <template v-else>{{ item.label }}</template>
    </template>
    <slot>
      <UButton
        :icon="props.icon"
        color="neutral"
        variant="ghost"
        :disabled="props.disabled"
        :class="props.buttonClass"
      />
    </slot>
  </UDropdownMenu>
</template>
