<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import Button from '@/shared/components/ui/Button.vue'
import Field from '@/shared/components/ui/Field.vue'
import Select from '@/shared/components/ui/Select.vue'
import Card from '@/shared/components/Card.vue'
import RefreshActionBar from '@/shared/components/RefreshActionBar.vue'
import LineChart from '@/shared/components/LineChart.vue'
import CardList from '@/shared/components/layout/CardList.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import StateMessage from '@/shared/components/layout/StateMessage.vue'
import { ApiError } from '@/shared/api/apiError'
import { errorMessageKey } from '@/shared/api/errorKey'
import { loadBatchReadings } from '@/shared/lib/chart/batchChartData'
import { buildTankChartData, type TankChartData } from '@/shared/lib/chart/chartData'
import { METRIC_INFO } from '@/shared/lib/chart/metricInfo'
import { authorName } from '@/shared/lib/chart/orgChartData'
import type { BatchDetail } from '@/shared/schemas/batch.schema'
import { useAuthStore } from '@/shared/stores/authStore'
import { useTankStore } from '@/shared/stores/tankStore'

// The water of a batch: the readings of one of its tanks during the time the batch held it, from
// the start of the batch to its end (or now). Fetched online when the tab opens (`batch:read` is
// enough); nothing is kept on the phone.
const { t } = useI18n()
const auth = useAuthStore()
const tankStore = useTankStore()

const props = defineProps<{ batch: BatchDetail }>()

// The tanks the batch ever held, the newest assignment first.
const tankIds = computed(() => {
  const ids: string[] = []
  const sorted = [...props.batch.assignments].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
  for (const assignment of sorted) if (!ids.includes(assignment.tankId)) ids.push(assignment.tankId)
  return ids
})
const tankOptions = computed(() =>
  tankIds.value.map(id => ({ label: tankStore.nameOf(id) ?? t('batch.tank.unknown'), value: id }))
)

const tankId = ref('')
const data = ref<TankChartData | null>(null)
const loading = ref(false)
const checkedAt = ref<string | null>(null)
const errorKey = ref<string | null>(null)
let loadToken = 0 // a newer load (another tank) makes an older one stop

const hasData = computed(() => data.value?.series.some(item => item.points.length > 0) ?? false)

async function load(): Promise<void> {
  if (tankId.value === '') return
  if (!navigator.onLine) {
    errorKey.value = 'manage.needsInternet'
    return
  }
  const token = ++loadToken
  loading.value = true
  errorKey.value = null
  const from = new Date(props.batch.startedAt)
  const to = props.batch.closedAt
    ? new Date(props.batch.closedAt)
    : new Date(Date.now() + 10 * 60_000)
  try {
    const readings = await loadBatchReadings(props.batch.id, tankId.value, from, to)
    if (token !== loadToken) return
    data.value = buildTankChartData(
      readings.map(reading => ({ ...reading, author: authorName(reading) })),
      tankId.value,
      from,
      to
    )
    checkedAt.value = new Date().toISOString()
  } catch (error) {
    // Anything that is not an ApiError is a bug: let the global handler report it.
    if (!(error instanceof ApiError)) throw error
    if (error.kind === 'session_ended') {
      await auth.clearSession()
      return
    }
    if (token === loadToken) {
      errorKey.value = error.kind === 'network' ? 'manage.needsInternet' : errorMessageKey(error)
    }
  } finally {
    if (token === loadToken) loading.value = false
  }
}

watch(tankId, () => {
  data.value = null
  void load()
})

onMounted(() => {
  // The tank the batch holds now, else the last one it held.
  tankId.value = props.batch.openTankIds[0] ?? tankIds.value[0] ?? ''
})
</script>

<template>
  <StateMessage v-if="tankIds.length === 0">{{ t('batch.water.noTank') }}</StateMessage>
  <FieldGrid v-else :cols="1">
    <Field :label="t('batch.water.tank')">
      <template #default="{ id }">
        <Select :id="id" v-model="tankId" :options="tankOptions" />
      </template>
    </Field>
    <RefreshActionBar :checked-at="checkedAt" :loading="loading" @refresh="load" />
    <StateMessage v-if="errorKey && !data">
      {{ t(errorKey) }}
      <template #action>
        <Button :disabled="loading" @click="load">{{ t('manage.retry') }}</Button>
      </template>
    </StateMessage>
    <p
      v-else-if="loading && !data"
      class="text-center text-caption text-muted-foreground"
    >
      {{ t('manage.loading') }}
    </p>
    <p v-else-if="data && !hasData" class="text-center text-caption text-muted-foreground">
      {{ t('batch.water.empty') }}
    </p>
    <CardList v-else-if="data" :empty="false">
      <li v-for="info in METRIC_INFO" :key="info.name">
        <Card>
          <LineChart
            :points="data.series.find(item => item.metric === info.name)?.points ?? []"
            :from="data.from"
            :to="data.to"
            :label="t(info.labelKey)"
            :unit="info.unit"
            :digits="info.digits"
            :color="info.color"
            :animate-key="`${tankId}:${info.name}`"
          />
        </Card>
      </li>
    </CardList>
  </FieldGrid>
</template>
