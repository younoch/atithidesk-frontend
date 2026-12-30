<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pencil, Trash2 } from '@lucide/vue'

import Button from '@/shared/components/ui/Button.vue'
import IconButton from '@/shared/components/ui/IconButton.vue'
import BatchEventSheet from '@/shared/components/batch/BatchEventSheet.vue'
import Card from '@/shared/components/Card.vue'
import ConfirmSheet from '@/shared/components/ConfirmSheet.vue'
import CardList from '@/shared/components/layout/CardList.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import { ApiError } from '@/shared/api/apiError'
import { deleteBatchEvent, fetchBatchEvents } from '@/shared/api/batchesApi'
import { errorMessageKey } from '@/shared/api/errorKey'
import { useToast } from '@/shared/composables/useToast'
import {
  allowedEventTypes,
  canDeleteEvent,
  canEditEvent,
  eventPermission,
  formatCount,
  personName,
} from '@/shared/lib/batchEvents'
import { formatReadingTime } from '@/shared/lib/datetime'
import type { BatchDetail, BatchEvent, BatchEventType } from '@/shared/schemas/batch.schema'
import { useAuthStore } from '@/shared/stores/authStore'

// The timeline of a batch: the newest events come with the batch (`recentEvents`), older ones
// are fetched page by page. Writes are online only; after each one the parent reads the batch
// again (the counts are derived by the server) and the older pages are dropped.
const { t, locale } = useI18n()
const auth = useAuthStore()
const toast = useToast()

const props = defineProps<{ batch: BatchDetail }>()
const emit = defineEmits<{ changed: [] }>()

// A batch carries this many recent events: more than that may be waiting on the server.
const RECENT_COUNT = 20

const older = ref<BatchEvent[]>([])
const nextCursor = ref<string | null | undefined>(undefined) // undefined: no older page read yet
const loadingMore = ref(false)

const shown = computed(() => {
  const recentIds = new Set(props.batch.recentEvents.map(event => event.id))
  return [...props.batch.recentEvents, ...older.value.filter(event => !recentIds.has(event.id))]
})
const canLoadMore = computed(() =>
  nextCursor.value === undefined
    ? props.batch.recentEvents.length >= RECENT_COUNT
    : nextCursor.value !== null
)

const addTypes = computed(() =>
  allowedEventTypes(props.batch.status).filter(type => auth.hasPermission(eventPermission(type)))
)
const hasBatchWrite = computed(() => auth.hasPermission('batch:write'))

function summary(event: BatchEvent): string {
  switch (event.type) {
    case 'note':
      return event.payload.text
    case 'stage_change':
      return t('batch.event.stageText', { stage: t(`batch.stage.${event.payload.stage}`) })
    case 'count_update':
      return t('batch.event.countText', {
        count: formatCount(event.payload.count),
        method: t(`batch.method.${event.payload.method}`),
      })
    case 'sale': {
      const count = formatCount(event.payload.count)
      return event.payload.buyer
        ? t('batch.event.saleBuyerText', { count, buyer: event.payload.buyer })
        : t('batch.event.saleText', { count })
    }
  }
}

// Something changed on the server: the older pages are read again when asked for.
function changed(): void {
  older.value = []
  nextCursor.value = undefined
  emit('changed')
}

// Handles an error of a request of this panel. Anything that is not an ApiError is a bug.
async function handleError(error: unknown): Promise<void> {
  if (!(error instanceof ApiError)) throw error
  if (error.kind === 'session_ended') {
    await auth.clearSession()
    return
  }
  toast.error(error.kind === 'network' ? 'manage.needsInternet' : errorMessageKey(error))
}

async function loadMore(): Promise<void> {
  if (loadingMore.value) return
  loadingMore.value = true
  try {
    const cursor = nextCursor.value
    const page = await fetchBatchEvents(props.batch.id, cursor ? { cursor } : {})
    // The first page starts at the newest event, so it replaces; the next ones are appended.
    older.value = cursor ? [...older.value, ...page.items] : page.items
    nextCursor.value = page.nextCursor
  } catch (error) {
    await handleError(error)
  } finally {
    loadingMore.value = false
  }
}

// The sheet for adding and correcting.
const sheetOpen = ref(false)
const sheetType = ref<BatchEventType>('note')
const editing = ref<BatchEvent | undefined>(undefined)

function openAdd(type: BatchEventType): void {
  editing.value = undefined
  sheetType.value = type
  sheetOpen.value = true
}

function openEdit(event: BatchEvent): void {
  editing.value = event
  sheetType.value = event.type
  sheetOpen.value = true
}

function onSaved(): void {
  toast.success('batch.event.saved')
  changed()
}

// Deleting asks first.
const confirmOpen = ref(false)
const deleting = ref<BatchEvent | undefined>(undefined)
const busy = ref(false)

function askDelete(event: BatchEvent): void {
  deleting.value = event
  confirmOpen.value = true
}

async function confirmDelete(): Promise<void> {
  const event = deleting.value
  if (!event || busy.value) return
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  busy.value = true
  try {
    await deleteBatchEvent(props.batch.id, event.id)
    toast.success('batch.event.deleted')
    changed()
  } catch (error) {
    // An event that is already gone needs no message of its own: the list is read again.
    if (error instanceof ApiError && error.code === 'event_not_found') changed()
    else await handleError(error)
  } finally {
    busy.value = false
    confirmOpen.value = false
  }
}
</script>

<template>
  <FieldGrid :cols="1">
    <FieldGrid v-if="addTypes.length > 0" :cols="2">
      <Button
        v-for="type in addTypes"
        :key="type"
        size="sm"
        variant="secondary"
        @click="openAdd(type)"
      >
        {{ t(`batch.event.add.${type}`) }}
      </Button>
    </FieldGrid>
    <CardList :empty="shown.length === 0" empty-key="batch.event.empty">
      <li v-for="event in shown" :key="event.id">
        <Card>
          <FieldGrid :cols="1">
            <div class="flex items-start justify-between gap-s-2">
              <div class="min-w-[0]">
                <p class="text-body font-semibold text-foreground">
                  {{ t(`batch.event.type.${event.type}`) }}
                </p>
                <p class="text-caption text-muted-foreground">
                  {{ formatReadingTime(event.occurredAt, locale) }}
                </p>
              </div>
              <div class="flex shrink-0 items-center gap-s-2">
                <IconButton
                  v-if="canEditEvent(event, batch.status)"
                  variant="secondary"
                  size="sm"
                  :label="t('batch.event.editLabel')"
                  @click="openEdit(event)"
                >
                  <Pencil :size="18" aria-hidden="true" />
                </IconButton>
                <IconButton
                  v-if="canDeleteEvent(event, batch.status, hasBatchWrite)"
                  variant="red-outline"
                  size="sm"
                  :label="t('batch.event.deleteLabel')"
                  @click="askDelete(event)"
                >
                  <Trash2 :size="18" aria-hidden="true" />
                </IconButton>
              </div>
            </div>
            <p class="text-body text-foreground [overflow-wrap:anywhere]">{{ summary(event) }}</p>
            <p class="text-caption text-muted-foreground [overflow-wrap:anywhere]">
              {{ personName(event.createdBy) }}
            </p>
          </FieldGrid>
        </Card>
      </li>
    </CardList>
    <Button v-if="canLoadMore" variant="secondary" :disabled="loadingMore" @click="loadMore">
      {{ t('batch.event.older') }}
    </Button>
  </FieldGrid>
  <BatchEventSheet
    v-model:open="sheetOpen"
    :batch-id="batch.id"
    :started-at="batch.startedAt"
    :current-count="batch.currentCount"
    :type="sheetType"
    :event="editing"
    @saved="onSaved"
    @stale="changed"
  />
  <ConfirmSheet
    v-model:open="confirmOpen"
    :title="t('batch.event.deleteTitle')"
    :message="t('batch.event.deleteMessage')"
    :confirm-label="t('batch.event.deleteConfirm')"
    :cancel-label="t('common.cancel')"
    :busy="busy"
    @confirm="confirmDelete"
  />
</template>
