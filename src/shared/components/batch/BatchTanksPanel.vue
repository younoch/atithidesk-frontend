<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pencil, Trash2 } from '@lucide/vue'

import Button from '@/shared/components/ui/Button.vue'
import IconButton from '@/shared/components/ui/IconButton.vue'
import BatchTankSheet from '@/shared/components/batch/BatchTankSheet.vue'
import Card from '@/shared/components/Card.vue'
import ConfirmSheet from '@/shared/components/ConfirmSheet.vue'
import CardList from '@/shared/components/layout/CardList.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import { ApiError } from '@/shared/api/apiError'
import { deleteAssignment, fetchBatch } from '@/shared/api/batchesApi'
import { errorMessageKey } from '@/shared/api/errorKey'
import { useToast } from '@/shared/composables/useToast'
import { formatReadingTime } from '@/shared/lib/datetime'
import type { BatchAssignment, BatchDetail } from '@/shared/schemas/batch.schema'
import type { BatchTankFormMode } from '@/shared/schemas/batchForm.schema'
import { useAuthStore } from '@/shared/stores/authStore'
import { useTankStore } from '@/shared/stores/tankStore'

// The tanks of a batch over time: its assignments, newest first. Putting a tank in, moving the
// batch and correcting or deleting an assignment need `batch:write` and an active batch.
const { t, locale } = useI18n()
const auth = useAuthStore()
const toast = useToast()
const tankStore = useTankStore()

const props = defineProps<{ batch: BatchDetail }>()
const emit = defineEmits<{
  // A change that the server answered with the whole batch.
  updated: [detail: BatchDetail]
  // The screen was out of date: the parent reads the batch again.
  stale: []
}>()

const canManage = computed(() => auth.hasPermission('batch:write') && props.batch.status === 'active')
const assignments = computed(() =>
  [...props.batch.assignments].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
)

function tankName(assignment: BatchAssignment): string {
  return tankStore.nameOf(assignment.tankId) ?? t('batch.tank.unknown')
}

function period(assignment: BatchAssignment): string {
  return t('batch.tank.period', {
    from: formatReadingTime(assignment.startedAt, locale.value),
    to: assignment.endedAt
      ? formatReadingTime(assignment.endedAt, locale.value)
      : t('batch.tank.now'),
  })
}

// The sheet for the three forms.
const sheetOpen = ref(false)
const sheetMode = ref<BatchTankFormMode>('add')
const editing = ref<BatchAssignment | undefined>(undefined)

function openSheet(mode: BatchTankFormMode, assignment?: BatchAssignment): void {
  sheetMode.value = mode
  editing.value = assignment
  sheetOpen.value = true
}

function onSaved(detail: BatchDetail): void {
  toast.success('batch.tank.saved')
  emit('updated', detail)
}

// Deleting asks first, then reads the batch again (the server answers a message only).
const confirmOpen = ref(false)
const deleting = ref<BatchAssignment | undefined>(undefined)
const busy = ref(false)

function askDelete(assignment: BatchAssignment): void {
  deleting.value = assignment
  confirmOpen.value = true
}

async function confirmDelete(): Promise<void> {
  const assignment = deleting.value
  if (!assignment || busy.value) return
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  busy.value = true
  try {
    await deleteAssignment(props.batch.id, assignment.id)
    emit('updated', await fetchBatch(props.batch.id))
    toast.success('batch.tank.deleted')
  } catch (error) {
    // Anything that is not an ApiError is a bug: let the global handler report it.
    if (!(error instanceof ApiError)) throw error
    if (error.kind === 'session_ended') {
      await auth.clearSession()
    } else if (error.kind === 'network') {
      toast.error('manage.needsInternet')
    } else {
      toast.error(errorMessageKey(error))
      emit('stale')
    }
  } finally {
    busy.value = false
    confirmOpen.value = false
  }
}
</script>

<template>
  <FieldGrid :cols="1">
    <FieldGrid v-if="canManage" :cols="2">
      <Button size="sm" variant="secondary" @click="openSheet('add')">
        {{ t('batch.tank.addTitle') }}
      </Button>
      <Button
        size="sm"
        variant="secondary"
        :disabled="batch.openTankIds.length === 0"
        @click="openSheet('transfer')"
      >
        {{ t('batch.tank.transferTitle') }}
      </Button>
    </FieldGrid>
    <CardList :empty="assignments.length === 0" empty-key="batch.tank.empty">
      <li v-for="assignment in assignments" :key="assignment.id">
        <Card>
          <div class="flex items-start justify-between gap-s-2">
            <div class="min-w-[0]">
              <p class="text-body font-semibold text-foreground [overflow-wrap:anywhere]">
                {{ tankName(assignment) }}
              </p>
              <p class="text-caption text-muted-foreground">{{ period(assignment) }}</p>
              <p v-if="!assignment.endedAt" class="text-caption font-medium text-sync-synced">
                {{ t('batch.tank.open') }}
              </p>
            </div>
            <div v-if="canManage" class="flex shrink-0 items-center gap-s-2">
              <IconButton
                variant="secondary"
                size="sm"
                :label="t('batch.tank.editLabel')"
                @click="openSheet('edit', assignment)"
              >
                <Pencil :size="18" aria-hidden="true" />
              </IconButton>
              <IconButton
                variant="red-outline"
                size="sm"
                :label="t('batch.tank.deleteLabel')"
                @click="askDelete(assignment)"
              >
                <Trash2 :size="18" aria-hidden="true" />
              </IconButton>
            </div>
          </div>
        </Card>
      </li>
    </CardList>
  </FieldGrid>
  <BatchTankSheet
    v-model:open="sheetOpen"
    :batch="batch"
    :mode="sheetMode"
    :assignment="editing"
    @saved="onSaved"
    @stale="emit('stale')"
  />
  <ConfirmSheet
    v-model:open="confirmOpen"
    :title="t('batch.tank.deleteTitle')"
    :message="t('batch.tank.deleteMessage')"
    :confirm-label="t('batch.tank.deleteConfirm')"
    :cancel-label="t('common.cancel')"
    :busy="busy"
    @confirm="confirmDelete"
  />
</template>
