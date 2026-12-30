<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import Button from '@/shared/components/ui/Button.vue'
import Sheet from '@/shared/components/ui/Sheet.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'

// A bottom sheet with a form: the fields go in the default slot, the sheet adds a Save button and
// a red Cancel button of the same size. The sheet content is created when the sheet opens, so a
// form inside starts fresh each time; `submit` is emitted, the parent validates and sends.
const { t } = useI18n()

defineProps<{
  title: string
  description: string
  submitLabel: string
  busy?: boolean
}>()

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ submit: [] }>()
</script>

<template>
  <Sheet
    v-model:open="open"
    :title="title"
    :description="description"
    content-class="h-auto max-h-[90%] overflow-y-auto"
  >
    <template #trigger>
      <span class="hidden" aria-hidden="true" />
    </template>
    <form class="flex flex-col gap-s-3" novalidate @submit.prevent="emit('submit')">
      <FieldGrid :cols="1">
        <slot />
      </FieldGrid>
      <FieldGrid :cols="2">
        <Button type="submit" :disabled="busy">{{ submitLabel }}</Button>
        <Button type="button" variant="red-outline" :disabled="busy" @click="open = false">
          {{ t('common.cancel') }}
        </Button>
      </FieldGrid>
    </form>
  </Sheet>
</template>
