<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { cn } from '@/shared/lib/utils'
import type { BatchStatus } from '@/shared/schemas/batch.schema'

const { t } = useI18n()

const props = defineProps<{
  status: BatchStatus
  class?: string
}>()

// Full class strings, so Tailwind can see them.
const STYLES: Record<BatchStatus, string> = {
  active: 'bg-success-soft text-sync-synced',
  completed: 'bg-muted text-muted-foreground',
  discarded: 'bg-danger-soft text-sync-failed',
}
</script>

<template>
  <span
    :class="
      cn(
        'inline-flex h-small shrink-0 items-center rounded-full px-s-3 text-caption font-medium',
        STYLES[props.status],
        props.class
      )
    "
  >
    {{ t(`batch.status.${props.status}`) }}
  </span>
</template>