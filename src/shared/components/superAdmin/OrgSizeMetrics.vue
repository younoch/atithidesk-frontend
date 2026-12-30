<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import Metric from '@/shared/components/Metric.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import { formatCount } from '@/shared/lib/batchEvents'
import { formatReadingTime } from '@/shared/lib/datetime'
import type { OrganizationListItem } from '@/shared/schemas/organization.schema'

// How big an organization is, for the super admin: the row counts the backend gives (users of any
// state, tanks, batches, live readings) and the time of the latest reading.
const { t, locale } = useI18n()
const props = defineProps<{ organization: OrganizationListItem }>()

const batches = computed(
  () =>
    `${formatCount(props.organization.activeBatchCount)} / ${formatCount(props.organization.batchCount)}`
)
const lastReading = computed(() =>
  props.organization.lastReadingAt
    ? t('superAdmin.org.lastReading', {
        time: formatReadingTime(props.organization.lastReadingAt, locale.value),
      })
    : t('superAdmin.org.noReadings')
)
</script>

<template>
  <FieldGrid :cols="1">
    <FieldGrid :cols="2">
      <Metric :label="t('superAdmin.org.users')" :value="formatCount(organization.userCount)" />
      <Metric :label="t('superAdmin.org.tanks')" :value="formatCount(organization.tankCount)" />
      <Metric :label="t('superAdmin.org.batches')" :value="batches" />
      <Metric
        :label="t('superAdmin.org.readings')"
        :value="formatCount(organization.readingCount)"
      />
    </FieldGrid>
    <p class="text-caption text-muted-foreground">{{ lastReading }}</p>
  </FieldGrid>
</template>
