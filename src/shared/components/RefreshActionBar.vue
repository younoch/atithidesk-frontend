<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'

import { RefreshCw } from '@lucide/vue'

import Button from '@/shared/components/ui/Button.vue'
import IconButton from '@/shared/components/ui/IconButton.vue'
import { useOnlineStatus } from '@/shared/composables/useOnlineStatus'
import { formatReadingTime } from '@/shared/lib/datetime'

// The line above a local copy of server data: when it was last made current, a refresh button
// (online only) and an offline note. Optionally shows an action button (e.g., "New batch").
// Used by the roles, users, dashboard and batches pages.
const props = defineProps<{
  checkedAt: string | null
  loading?: boolean
  // Icon button instead of the text button, for tight action rows.
  iconRefresh?: boolean
  // Optional action button to show alongside refresh (e.g., "New batch").
  action?: { label: string; icon: Component; onClick: () => void }
}>()

const emit = defineEmits<{ refresh: [] }>()

const { t, locale } = useI18n()
const { isOnline } = useOnlineStatus()

const text = computed(() => {
  const time = props.checkedAt ? formatReadingTime(props.checkedAt, locale.value) : null
  if (!isOnline.value) return time ? t('common.offlineCopy', { time }) : t('network.offline')
  if (props.loading) return t('common.updating')
  return time ? t('common.lastUpdated', { time }) : t('common.notUpdatedYet')
})
</script>

<template>
  <div class="flex items-center justify-between gap-s-2">
    <p class="min-w-[0] text-caption text-muted-foreground" role="status">{{ text }}</p>
    <div class="flex items-center gap-s-2">
      <IconButton v-if="action" variant="secondary" size="sm" :label="action.label" @click="action.onClick">
        <component :is="action.icon" :size="20" aria-hidden="true" />
      </IconButton>
      <IconButton v-if="iconRefresh" variant="secondary" size="sm" :label="t('common.refresh')"
        :disabled="loading || !isOnline" @click="emit('refresh')">
        <RefreshCw :size="20" aria-hidden="true" />
      </IconButton>
      <Button v-else variant="secondary" size="sm" :disabled="loading || !isOnline" @click="emit('refresh')">
        {{ t('common.refresh') }}
      </Button>
    </div>
  </div>
</template>
