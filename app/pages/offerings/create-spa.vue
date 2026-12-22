<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import * as z from "zod";

import type { SpaCategory, SpaCategoryOption, SpaStepItem, SpaSubType } from "~/types/spa";

import { useNotification } from "~/composables/use-notification";
import { ICONS } from "~/config/icons";
import { getApiErrorMessage } from "~/utils/error";

definePageMeta({
  auth: true,
  layout: "dashboard",
  permission: "offerings.spa.create",
});

const spaStore = useSpaStore();
const { success, error: showError } = useNotification();
const route = useRoute();
const router = useRouter();

const currentStep = ref(0);
const loading = ref(false);
const initialLoading = ref(false);
const apiError = ref<string | null>(null);
const isAddCategoryModalOpen = ref(false);
const formRef = ref<InstanceType<typeof UForm> | null>(null);

const steps: SpaStepItem[] = [
  {
    title: "Spa Type Info",
    description: "spa-type name & description",
    detail: "Define the name and general description of this spa type",
  },
  {
    title: "Configuration & Pricing",
    description: "Costs & payment rules",
    detail: "Configure the payment requirements for this spa type",
  },
];

const form = reactive({
  categoryId: null as number | null,
  name: "",
  description: "",
  prices: [
    {
      id: 1,
      duration: "1",
      timeUnit: "hours" as const,
      price: "",
    },
  ],
});

const categoryOptions = computed<SpaCategoryOption[]>(() =>
  spaStore.spaCategories.map(category => ({
    label: category.name,
    value: category.id,
  })),
);

const timeUnitOptions = [
  { label: "Hours", value: "hours" },
  { label: "Minutes", value: "minutes" },
] as const;

const editId = computed(() => {
  const value = route.query.edit;
  const rawId = Array.isArray(value) ? value[0] : value;
  const parsedId = Number(rawId);

  return Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
});

const isEditMode = computed(() => editId.value !== null);

const priceRowSchema = z.object({
  id: z.number(),
  duration: z
    .string()
    .trim()
    .min(1, "Duration is required")
    .refine((value) => {
      const numeric = Number(value);
      return !Number.isNaN(numeric) && numeric > 0;
    }, "Duration must be greater than 0"),
  timeUnit: z.enum(["hours", "minutes"]),
  price: z
    .string()
    .trim()
    .min(1, "Price is required")
    .refine((value) => {
      const numeric = Number(value);
      return !Number.isNaN(numeric) && numeric >= 0;
    }, "Price must be a valid non-negative number"),
});

const stepOneSchema = z.object({
  categoryId: z.number().int().positive("Spa category is required").nullable().refine(
    value => value !== null,
    "Spa category is required",
  ),
  name: z.string().trim().min(1, "Spa type name is required"),
  description: z.string().trim().min(1, "Description is required"),
});

const stepTwoSchema = z.object({
  prices: z.array(priceRowSchema).min(1, "At least one price is required"),
});

const schema = z
  .object({
    categoryId: stepOneSchema.shape.categoryId,
    name: stepOneSchema.shape.name,
    description: stepOneSchema.shape.description,
    prices: stepTwoSchema.shape.prices,
  })
  .superRefine((_data, ctx) => {
    if (!apiError.value) {
      return;
    }

    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: currentStep.value === 0 ? ["name"] : ["prices", 0, "price"],
      message: apiError.value,
    });
  });

function goToStep(step: number) {
  currentStep.value = step;
}

function previousStep() {
  currentStep.value = Math.max(currentStep.value - 1, 0);
}

function addPricingRow() {
  form.prices.push({
    id: Date.now(),
    duration: "",
    timeUnit: "hours",
    price: "",
  });
}

function removePricingRow(id: number) {
  if (form.prices.length === 1) {
    return;
  }

  form.prices = form.prices.filter(row => row.id !== id);
}

function setApiError(error: string): void {
  apiError.value = error;
}

function fillFormFromSubType(subType: SpaSubType): void {
  form.categoryId = subType.categoryId ?? null;
  form.name = subType.name;
  form.description = subType.description ?? "";
  form.prices = subType.prices.length
    ? subType.prices.map(price => ({
        id: price.id,
        duration: String(price.duration),
        timeUnit: price.timeUnit,
        price: String(price.price),
      }))
    : [
        {
          id: Date.now(),
          duration: "1",
          timeUnit: "hours",
          price: "",
        },
      ];
}

function clearApiError(): void {
  apiError.value = null;
}

function handleCategoryCreated(category: SpaCategory): void {
  form.categoryId = category.id;
}

async function loadSpaCategories(): Promise<void> {
  try {
    await spaStore.getSpaCategories();
  }
  catch (error: unknown) {
    showError({ message: getApiErrorMessage(error, "Failed to load spa categories.") });
  }
}

async function handleNext(): Promise<void> {
  const stepResult = stepOneSchema.safeParse({
    categoryId: form.categoryId,
    name: form.name,
    description: form.description,
  });

  if (!stepResult.success) {
    await formRef.value?.validate();
    return;
  }

  currentStep.value = Math.min(currentStep.value + 1, steps.length - 1);
}

async function handleSubmit(): Promise<void> {
  try {
    await formRef.value?.validate();
  }
  catch {
    return;
  }

  try {
    loading.value = true;
    clearApiError();

    const payload = {
      categoryId: form.categoryId!,
      name: form.name.trim(),
      description: form.description.trim(),
      prices: form.prices.map(price => ({
        duration: Number(price.duration),
        timeUnit: price.timeUnit,
        price: Number(price.price),
      })),
    };

    if (isEditMode.value && editId.value) {
      await spaStore.updateSpaSubType(editId.value, payload);
      success({ message: "Spa sub-type updated successfully" });
    }
    else {
      await spaStore.createSpaSubType(payload);
      success({ message: "Spa sub-type created successfully" });
    }

    await router.push("/offerings/spa");
  }
  catch (error: unknown) {
    const message = getApiErrorMessage(
      error,
      isEditMode.value
        ? "Failed to update spa sub-type. Please try again."
        : "Failed to create spa sub-type. Please try again.",
    );
    setApiError(message);
    await nextTick();
    await formRef.value?.validate();
    showError({ message });
  }
  finally {
    loading.value = false;
  }
}

async function loadSpaSubTypeForEdit(): Promise<void> {
  if (!editId.value) {
    return;
  }

  try {
    initialLoading.value = true;
    const subType = await spaStore.getSpaSubTypeById(editId.value);
    fillFormFromSubType(subType);
  }
  catch (error: unknown) {
    showError({
      message: getApiErrorMessage(error, "Failed to load spa sub-type."),
    });
    await router.push("/offerings/spa");
  }
  finally {
    initialLoading.value = false;
  }
}

onMounted(async () => {
  await Promise.all([
    loadSpaCategories(),
    loadSpaSubTypeForEdit(),
  ]);
  if (!isEditMode.value) {
    const categoryId = Number(route.query.categoryId);
    if (Number.isInteger(categoryId) && categoryId > 0 && categoryOptions.value.some(category => category.value === categoryId)) {
      form.categoryId = categoryId;
    }
  }
});
</script>

<template>
  <div class="flex w-full flex-col gap-6">
    <base-page-header>
      <template #title>
        {{ isEditMode ? "Edit Spa Sub-types" : "Create Spa Sub-types" }}
      </template>

      <template #description>
        {{
          isEditMode
            ? "Update spa sub-types with their durations and pricing."
            : "Create spa sub-types with their durations and pricing."
        }}
      </template>

      <template #actions>
        <NuxtLink to="/offerings/spa">
          <base-button
            variant="outline"
            size="md"
            :leading-icon="ICONS.ARROW_LEFT"
          >
            Back to list
          </base-button>
        </NuxtLink>
      </template>
    </base-page-header>

    <div class=" bg-white  rounded-xl p-4 sm:p-6 page-content-height">
      <div class="flex flex-col lg:flex-row gap-6">
        <FormStepper
          :steps="steps"
          :current-step="currentStep"
          aria-label="Session creation progress"
          @select="goToStep"
        />

        <div class="flex-1 min-w-0 lg:pl-0 space-y-6">
          <form-header-card
            :label="steps[currentStep]?.title ?? ''"
            :description="steps[currentStep]?.detail ?? ''"
            :icon="currentStep === 0 ? ICONS.INFO : currentStep === 1 ? ICONS.CALENDAR : ICONS.CREDIT_CARD"
          />

          <UForm
            ref="formRef"
            :state="form"
            :schema="schema"
            :validate-on="['blur']"
            class="flex flex-col gap-6 min-h-80"
          >
            <Transition
              name="step-fade"
              mode="out-in"
            >
              <section
                v-if="currentStep === 0"
                key="step-1"
                class="space-y-6"
              >
                <div class="rounded-xl border border-border bg-muted/20 p-5 sm:p-6 shadow-sm">
                  <div class="grid grid-cols-1 gap-4">
                    <base-select-menu
                      v-model="form.categoryId"
                      name="categoryId"
                      label="Spa Category"
                      placeholder="Search Category"
                      search-placeholder="Search Category"
                      :options="categoryOptions"
                      show-add-action
                      add-action-label="Add Category"
                      :empty-icon="ICONS.FILE"
                      empty-message="No categories yet. Add a new category."
                      @add="isAddCategoryModalOpen = true"
                    />

                    <base-input
                      v-model="form.name"
                      name="name"
                      label="Spa Type Name"
                      placeholder="e.g. Oil massage, stone healing"
                      @update:model-value="clearApiError"
                    />

                    <base-input
                      v-model="form.description"
                      name="description"
                      label="About This Service Type"
                      type="textarea"
                      placeholder="Describe this service type"
                      @update:model-value="clearApiError"
                    />
                  </div>
                </div>
              </section>

              <section
                v-else-if="currentStep === 1"
                key="step-2"
                class="space-y-6"
              >
                <div class="rounded-xl border border-border bg-muted/20 p-5 sm:p-6 shadow-sm space-y-6">
                  <div class="grid grid-cols-1 gap-4">
                    <div class="grid gap-5">
                      <div class="rounded-2xl bg-white p-4 sm:p-5">
                        <div class="flex flex-col gap-4">
                          <div
                            v-for="(row, index) in form.prices"
                            :key="row.id"
                            class="rounded-[6px] border border-stone-200 bg-stone-50 p-4"
                          >
                            <div
                              class="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
                            >
                              <base-input
                                v-model="row.duration"
                                :name="`prices.${index}.duration`"
                                label="Duration"
                                placeholder="Enter duration"
                                @update:model-value="clearApiError"
                              />

                              <base-select
                                v-model="row.timeUnit"
                                :name="`prices.${index}.timeUnit`"
                                label="Time Unit"
                                :options="[...timeUnitOptions]"
                              />

                              <base-input
                                v-model="row.price"
                                :name="`prices.${index}.price`"
                                label="Price (Rs)"
                                placeholder="Enter Price"
                                @update:model-value="clearApiError"
                              />

                              <base-button
                                v-if="form.prices.length > 1"
                                variant="ghost"
                                size="md"
                                class="flex self-end"
                                @click="removePricingRow(row.id)"
                              >
                                <UIcon
                                  :name="ICONS.TRASH"
                                  class="h-4 w-4 text-red-500"
                                />
                              </base-button>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          class="mt-4 inline-flex items-center gap-2 text-sm font-medium text-primary-700 transition hover:text-primary-800"
                          @click="addPricingRow"
                        >
                          <UIcon :name="ICONS.PLUS" class="h-4 w-4" />
                          Add Duration
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </Transition>

            <div
              v-if="currentStep < 1"
              class="flex items-center"
              :class="currentStep > 0 ? 'justify-between' : 'justify-end'"
            >
              <base-button
                v-if="currentStep > 0"
                variant="outline"
                @click="previousStep"
              >
                Back
              </base-button>
              <base-button @click="handleNext">
                Next
              </base-button>
            </div>
            <div v-else class="flex items-center justify-between">
              <base-button variant="outline" @click="previousStep">
                Back
              </base-button>
              <base-button :loading="loading" @click="handleSubmit">
                {{ isEditMode ? "Save Changes" : "Create Sub-type" }}
              </base-button>
            </div>
            <!-- <div class="rounded-3xl border border-stone-200 bg-white shadow-sm">
              <div class="bg-stone-50/40 p-4 sm:p-6 lg:p-8">
                <div class="mx-auto flex max-w-full flex-col gap-6">
                  <OfferingsSpaFormSection
                    :title="steps[currentStep - 1]?.title"
                    :description="
                      currentStep === 0
                        ? 'Define the name and general description of this spa type'
                        : 'Configure the payment requirements for this spa type'
                    "
                    class="shadow-sm border border-stone-200 bg-stone-50"
                  >
                    <template #icon>
                      <span
                        class="flex h-7 w-7 items-center justify-center rounded-full text-primary"
                      >
                        <UIcon
                          :name="currentStep === 0 ? ICONS.INFO : ICONS.CREDIT_CARD"
                          class="h-4 w-4"
                        />
                      </span>
                    </template>
                  </OfferingsSpaFormSection>

                  <OfferingsSpaFormSection
                    v-if="currentStep === 0"
                    class="shadow-[0px_2px_4px_-1px_#0000000F,0px_0px_6px_-1px_#0000001A] p-5"
                  >
                    <div class="grid gap-5">
                      <base-input
                        v-model="form.name"
                        name="name"
                        label="Spa Type Name"
                        placeholder="e.g. Oil massage, stone healing"
                        required
                        @update:model-value="clearApiError"
                      />

                      <base-input
                        v-model="form.description"
                        name="description"
                        label="About This Service Type"
                        type="textarea"
                        placeholder="Describe this service type"
                        required
                        @update:model-value="clearApiError"
                      />
                    </div>
                  </OfferingsSpaFormSection>

                  <OfferingsSpaFormSection
                    v-else
                    class="shadow-[0px_2px_4px_-1px_#0000000F,0px_0px_6px_-1px_#0000001A]"
                  >
                    <div class="grid gap-5">
                      <div class="rounded-2xl bg-white p-4 sm:p-5">
                        <div class="flex flex-col gap-4">
                          <div
                            v-for="(row, index) in form.prices"
                            :key="row.id"
                            class="rounded-[6px] border border-stone-200 bg-stone-50 p-4"
                          >
                            <div
                              class="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end"
                            >
                              <base-input
                                v-model="row.duration"
                                :name="`prices.${index}.duration`"
                                label="Duration"
                                placeholder="Enter duration"
                                required
                                @update:model-value="clearApiError"
                              />

                              <base-select
                                v-model="row.timeUnit"
                                :name="`prices.${index}.timeUnit`"
                                label="Time Unit"
                                :options="[...timeUnitOptions]"
                                required
                              />

                              <base-input
                                v-model="row.price"
                                :name="`prices.${index}.price`"
                                label="Price (Rs)"
                                placeholder="Enter Price"
                                required
                                @update:model-value="clearApiError"
                              />

                              <base-button
                                v-if="form.prices.length > 1"
                                variant="ghost"
                                size="md"
                                class="md:mb-1"
                                @click="removePricingRow(row.id)"
                              >
                                Remove
                              </base-button>
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          class="mt-4 inline-flex items-center gap-2 text-sm font-medium text-primary-700 transition hover:text-primary-800"
                          @click="addPricingRow"
                        >
                          <UIcon :name="ICONS.PLUS" class="h-4 w-4" />
                          Add Duration
                        </button>
                      </div>
                    </div>
                  </OfferingsSpaFormSection>

                  <div class="flex items-center justify-between gap-3 pt-2">
                    <base-button
                      v-if="currentStep > 0"
                      variant="outline"
                      size="md"
                      @click="previousStep"
                    >
                      Previous
                    </base-button>
                    <div v-else />

                    <base-button
                      variant="solid"
                      size="md"
                      :loading="loading"
                      @click="
                        currentStep === steps.length - 1 ? handleSubmit() : handleNext()
                      "
                    >
                      {{
                        currentStep === steps.length
                          ? isEditMode
                            ? "Update Service"
                            : "Create Service"
                          : "Next"
                      }}
                    </base-button>
                  </div>
                </div>
              </div>
            </div> -->
          </UForm>
        </div>
      </div>
    </div>
    <offerings-spa-add-category-modal
      :open="isAddCategoryModalOpen"
      @close="isAddCategoryModalOpen = false"
      @created="handleCategoryCreated"
    />
  </div>
</template>
