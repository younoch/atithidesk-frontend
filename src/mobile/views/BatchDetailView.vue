<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'

import Button from '@/shared/components/ui/Button.vue'
import Tabs from '@/shared/components/ui/Tabs.vue'
import BatchCloseSheet from '@/shared/components/batch/BatchCloseSheet.vue'
import BatchEventsPanel from '@/shared/components/batch/BatchEventsPanel.vue'
import BatchTanksPanel from '@/shared/components/batch/BatchTanksPanel.vue'
import BatchWaterPanel from '@/shared/components/batch/BatchWaterPanel.vue'
import BatchStatusBadge from '@/shared/components/BatchStatusBadge.vue'
import Card from '@/shared/components/Card.vue'
import ConfirmSheet from '@/shared/components/ConfirmSheet.vue'
import Metric from '@/shared/components/Metric.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import PageBody from '@/shared/components/layout/PageBody.vue'
import StateMessage from '@/shared/components/layout/StateMessage.vue'
import { ApiError } from '@/shared/api/apiError'
import { fetchBatch, reopenBatch } from '@/shared/api/batchesApi'
import { errorMessageKey } from '@/shared/api/errorKey'
import { useToast } from '@/shared/composables/useToast'
import { batchDayNumber } from '@/shared/lib/batchDay'
import { formatCount } from '@/shared/lib/batchEvents'
import { formatReadingTime } from '@/shared/lib/datetime'
import { batchSchema, type BatchDetail } from '@/shared/schemas/batch.schema'
import { useAuthStore } from '@/shared/stores/authStore'
import { useBatchStore } from '@/shared/stores/batchStore'
import { useTankStore } from '@/shared/stores/tankStore'

// One batch (Step 40e to 40g): the summary, and three tabs: the timeline of events, the tanks
// over time and the water. The batch is read online; a change answered with the whole batch
// replaces it here and in the list copy at once.
const { t, locale } = useI18n()
const auth = useAuthStore()
const toast = useToast()
const route = useRoute()
const router = useRouter()
const batchStore = useBatchStore()
const tankStore = useTankStore()

const id = computed(() => String(route.params.id))
const canUse = computed(() => auth.canUseOrganization && auth.hasPermission('batch:read'))
const canWrite = computed(() => auth.hasPermission('batch:write'))

const detail = ref<BatchDetail | null>(null)
const loading = ref(false)
const errorKey = ref<string | null>(null) // shown instead of the page while there is no batch

const tab = ref<'events' | 'tanks' | 'water'>('events')
const tabItems = computed(() => [
  { label: t('batch.tabEvents'), value: 'events' },
  { label: t('batch.tabTanks'), value: 'tanks' },
  { label: t('batch.tabWater'), value: 'water' },
])

// The batch and its list copy change together.
async function applyDetail(next: BatchDetail): Promise<void> {
  detail.value = next
  await batchStore.save(batchSchema.parse(next))
}

// `silent`: a batch is on screen already, so a failure is a toast and nothing flashes.
async function load(silent = false): Promise<void> {
  if (!silent) {
    loading.value = true
    errorKey.value = null
  }
  try {
    if (!navigator.onLine) throw new ApiError('network')
    await applyDetail(await fetchBatch(id.value))
  } catch (error) {
    // Anything that is not an ApiError is a bug: let the global handler report it.
    if (!(error instanceof ApiError)) throw error
    if (error.kind === 'session_ended') {
      await auth.clearSession()
      return
    }
    const key = error.kind === 'network' ? 'manage.needsInternet' : errorMessageKey(error)
    if (silent && detail.value) toast.error(key)
    else errorKey.value = key
  } finally {
    loading.value = false
  }
}

// The day of a closed batch stops at its closing time.
const dayNumber = computed(() => {
  const batch = detail.value
  if (!batch) return 1
  return batchDayNumber(batch.startedAt, batch.closedAt ? new Date(batch.closedAt) : new Date())
})
const subtitle = computed(() => {
  const batch = detail.value
  if (!batch) return ''
  return [
    batch.source,
    t(`batch.stage.${batch.currentStage}`),
    t('batch.day', { day: dayNumber.value }),
  ].join(' · ')
})
const tankNames = computed(() => {
  const names = (detail.value?.openTankIds ?? [])
    .map(tankId => tankStore.nameOf(tankId))
    .filter((name): name is string => name !== undefined)
  return names.length > 0 ? names.join(', ') : t('batch.noTank')
})

const closeOpen = ref(false)
const reopenOpen = ref(false)
const reopening = ref(false)

async function onSaved(next: BatchDetail): Promise<void> {
  await applyDetail(next)
}

async function confirmReopen(): Promise<void> {
  if (reopening.value) return
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  reopening.value = true
  try {
    await applyDetail(await reopenBatch(id.value))
    toast.success('batch.reopened')
  } catch (error) {
    // Anything that is not an ApiError is a bug: let the global handler report it.
    if (!(error instanceof ApiError)) throw error
    if (error.kind === 'session_ended') {
      await auth.clearSession()
      return
    }
    toast.error(error.kind === 'network' ? 'manage.needsInternet' : errorMessageKey(error))
    if (error.kind !== 'network') void load(true)
  } finally {
    reopening.value = false
    reopenOpen.value = false
  }
}

onMounted(() => {
  if (canUse.value) void load()
})
</script>

<template>
  <StateMessage v-if="!canUse">{{ t('manage.noAccess') }}</StateMessage>
  <StateMessage v-else-if="errorKey && !detail">
    {{ t(errorKey) }}
    <template #action>
      <Button :disabled="loading" @click="load()">{{ t('manage.retry') }}</Button>
    </template>
  </StateMessage>
  <p v-else-if="!detail" class="text-center text-caption text-muted-foreground">
    {{ t('manage.loading') }}
  </p>
  <PageBody v-else>
    <FieldGrid :cols="1">
      <Card>
        <FieldGrid :cols="1">
          <div class="flex items-start justify-between gap-s-2">
            <p class="text-h2 font-semibold text-foreground [overflow-wrap:anywhere]">
              {{ detail.code }}
            </p>
            <BatchStatusBadge :status="detail.status" />
          </div>
          <p class="text-caption text-muted-foreground [overflow-wrap:anywhere]">{{ subtitle }}</p>
          <FieldGrid :cols="2">
            <Metric :label="t('batch.count')" :value="formatCount(detail.currentCount)" />
            <Metric
              :label="t('batch.survival')"
              :value="detail.survivalPercent.toFixed(1)"
              unit="%"
            />
            <Metric :label="t('batch.sold')" :value="formatCount(detail.soldCount)" />
            <Metric :label="t('batch.initialCount')" :value="formatCount(detail.initialCount)" />
          </FieldGrid>
          <p class="text-caption text-muted-foreground [overflow-wrap:anywhere]">
            {{ tankNames }}
          </p>
          <p class="text-caption text-muted-foreground">
            {{ t('batch.startedOn', { time: formatReadingTime(detail.startedAt, locale) }) }}
          </p>
          <p v-if="detail.closedAt" class="text-caption text-muted-foreground">
            {{ t('batch.closedOn', { time: formatReadingTime(detail.closedAt, locale) }) }}
          </p>
          <p
            v-if="detail.closeNote"
            class="text-caption text-muted-foreground [overflow-wrap:anywhere]"
          >
            {{ detail.closeNote }}
          </p>
          <FieldGrid v-if="canWrite" :cols="2">
            <template v-if="detail.status === 'active'">
              <Button size="sm" variant="secondary" @click="router.push(`/m/batches/${detail.id}/edit`)">
                {{ t('batch.edit.action') }}
              </Button>
              <Button size="sm" variant="secondary" @click="closeOpen = true">
                {{ t('batch.close.action') }}
              </Button>
            </template>
            <Button v-else size="sm" variant="secondary" @click="reopenOpen = true">
              {{ t('batch.reopenAction') }}
            </Button>
          </FieldGrid>
        </FieldGrid>
      </Card>
      <Tabs v-model="tab" :items="tabItems" class="gap-0" />
      <BatchEventsPanel v-if="tab === 'events'" :batch="detail" @changed="load(true)" />
      <BatchTanksPanel
        v-else-if="tab === 'tanks'"
        :batch="detail"
        @updated="onSaved"
        @stale="load(true)"
      />
      <BatchWaterPanel v-else :batch="detail" />
    </FieldGrid>
  </PageBody>
  <BatchCloseSheet
    v-if="detail"
    v-model:open="closeOpen"
    :batch="detail"
    @saved="onSaved"
    @stale="load(true)"
  />
  <ConfirmSheet
    v-model:open="reopenOpen"
    :title="t('batch.reopenTitle')"
    :message="t('batch.reopenMessage')"
    :confirm-label="t('batch.reopenConfirm')"
    :cancel-label="t('common.cancel')"
    :busy="reopening"
    @confirm="confirmReopen"
  />
</template>
