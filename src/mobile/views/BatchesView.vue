<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRouter } from 'vue-router'

import Button from '@/shared/components/ui/Button.vue'
import Tabs from '@/shared/components/ui/Tabs.vue'
import { Plus } from '@lucide/vue'
import BatchStatusBadge from '@/shared/components/BatchStatusBadge.vue'
import Card from '@/shared/components/Card.vue'
import RefreshActionBar from '@/shared/components/RefreshActionBar.vue'
import Metric from '@/shared/components/Metric.vue'
import CardList from '@/shared/components/layout/CardList.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import PageBody from '@/shared/components/layout/PageBody.vue'
import StateMessage from '@/shared/components/layout/StateMessage.vue'
import { ApiError } from '@/shared/api/apiError'
import { errorMessageKey } from '@/shared/api/errorKey'
import { useToast } from '@/shared/composables/useToast'
import { batchDayNumber } from '@/shared/lib/batchDay'
import { formatCount } from '@/shared/lib/batchEvents'
import type { Batch } from '@/shared/schemas/batch.schema'
import { useAuthStore } from '@/shared/stores/authStore'
import { useBatchStore } from '@/shared/stores/batchStore'
import { useTankStore } from '@/shared/stores/tankStore'

// The batch list (Step 40c): the local copy shows at once; online, it is made current. With
// batches on screen an error is a toast; without any it is the page message.
const { t } = useI18n()
const auth = useAuthStore()
const toast = useToast()
const router = useRouter()
const batchStore = useBatchStore()
const tankStore = useTankStore()
const { items, checkedAt, loading } = storeToRefs(batchStore)

const canUse = computed(() => auth.canUseOrganization && auth.hasPermission('batch:read'))
const canCreate = computed(() => auth.hasPermission('batch:write'))

const filter = ref<'active' | 'closed' | 'all'>('active')
const filterItems = computed(() => [
  { label: t('batch.filterActive'), value: 'active' },
  { label: t('batch.filterClosed'), value: 'closed' },
  { label: t('batch.filterAll'), value: 'all' },
])
const shown = computed(() =>
  items.value.filter(batch =>
    filter.value === 'all'
      ? true
      : filter.value === 'active'
        ? batch.status === 'active'
        : batch.status !== 'active'
  )
)

// False until the first load has read the local copy, so an empty list does not flash.
const ready = ref(false)
const errorKey = ref<string | null>(null) // shown instead of the list while it is empty

async function load(force = false): Promise<void> {
  errorKey.value = null
  try {
    await batchStore.load(force)
    if (items.value.length === 0 && checkedAt.value === null && !navigator.onLine) {
      errorKey.value = 'manage.needsInternet'
    }
  } catch (error) {
    // Anything that is not an ApiError is a bug: let the global handler report it.
    if (!(error instanceof ApiError)) throw error
    if (error.kind === 'session_ended') {
      await auth.clearSession()
      return
    }
    const key = error.kind === 'network' ? 'manage.needsInternet' : errorMessageKey(error)
    if (items.value.length > 0) toast.error(key)
    else errorKey.value = key
  } finally {
    ready.value = true
  }
}

// The day of a closed batch stops at its closing time.
function dayOf(batch: Batch): number {
  return batchDayNumber(batch.startedAt, batch.closedAt ? new Date(batch.closedAt) : new Date())
}

function subtitle(batch: Batch): string {
  return [
    batch.source,
    t(`batch.stage.${batch.currentStage}`),
    t('batch.day', { day: dayOf(batch) }),
  ].join(' · ')
}

// A closed batch holds no tank, so it shows none.
function tankNames(batch: Batch): string | null {
  if (batch.status !== 'active') return null
  const names = batch.openTankIds
    .map(id => tankStore.tanks.find(tank => tank.id === id)?.name)
    .filter((name): name is string => name !== undefined)
  return names.length > 0 ? names.join(', ') : t('batch.noTank')
}

onMounted(() => {
  if (canUse.value) void load()
})
</script>

<template>
  <StateMessage v-if="!canUse">{{ t('manage.noAccess') }}</StateMessage>
  <StateMessage v-else-if="errorKey && items.length === 0">
    {{ t(errorKey) }}
    <template #action>
      <Button :disabled="loading" @click="load(true)">{{ t('manage.retry') }}</Button>
    </template>
  </StateMessage>
  <PageBody v-else>
    <FieldGrid :cols="1">
      <RefreshActionBar
        :checked-at="checkedAt"
        :loading="loading"
        icon-refresh
        :action="canCreate ? { label: t('batch.new'), icon: Plus, onClick: () => router.push('/m/batches/new') } : undefined"
        @refresh="load(true)"
      />
      <Tabs v-model="filter" :items="filterItems" class="gap-0" />
      <p
        v-if="items.length === 0 && (!ready || loading)"
        class="text-center text-caption text-muted-foreground"
      >
        {{ t('manage.loading') }}
      </p>
      <CardList v-else :empty="shown.length === 0" empty-key="batch.empty">
        <li v-for="batch in shown" :key="batch.id">
          <RouterLink :to="`/m/batches/${batch.id}`" class="block rounded-card">
          <Card>
            <FieldGrid class="gap-s-2" :cols="1">
              <div class="flex items-start justify-between gap-s-2">
                <p class="text-body font-semibold text-foreground [overflow-wrap:anywhere]">
                  {{ batch.code }}
                </p>
                <BatchStatusBadge :status="batch.status" />
              </div>
              <p class="text-caption text-muted-foreground [overflow-wrap:anywhere]">
                {{ subtitle(batch) }}
              </p>
              <FieldGrid :cols="3">
                <Metric :label="t('batch.count')" :value="formatCount(batch.currentCount)" />
                <Metric
                  :label="t('batch.survival')"
                  :value="batch.survivalPercent.toFixed(1)"
                  unit="%"
                />
                <Metric :label="t('batch.sold')" :value="formatCount(batch.soldCount)" />
              </FieldGrid>
              <p
                v-if="tankNames(batch)"
                class="text-caption text-muted-foreground [overflow-wrap:anywhere]"
              >
                {{ tankNames(batch) }}
              </p>
            </FieldGrid>
          </Card>
          </RouterLink>
        </li>
      </CardList>
    </FieldGrid>
  </PageBody>
</template>