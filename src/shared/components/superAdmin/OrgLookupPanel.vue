<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import Button from '@/shared/components/ui/Button.vue'
import BatchStatusBadge from '@/shared/components/BatchStatusBadge.vue'
import Card from '@/shared/components/Card.vue'
import CardList from '@/shared/components/layout/CardList.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import StateMessage from '@/shared/components/layout/StateMessage.vue'
import { ApiError } from '@/shared/api/apiError'
import { fetchBatches } from '@/shared/api/batchesApi'
import { errorMessageKey } from '@/shared/api/errorKey'
import { fetchOrganizationRoles } from '@/shared/api/organizationRolesApi'
import { fetchTanks } from '@/shared/api/tanksApi'
import { formatCount } from '@/shared/lib/batchEvents'
import type { Batch } from '@/shared/schemas/batch.schema'
import type { OrganizationRole } from '@/shared/schemas/organizationRole.schema'
import type { ApiTank } from '@/shared/schemas/tank.schema'
import { useAuthStore } from '@/shared/stores/authStore'

// The tanks, the roles or the newest batches of one organization, read only, for the super admin.
const { t } = useI18n()
const auth = useAuthStore()

const props = defineProps<{ kind: 'tanks' | 'roles' | 'batches'; organizationId: string }>()

const BATCH_PAGE_SIZE = 50

const tanks = ref<ApiTank[]>([])
const roles = ref<OrganizationRole[]>([])
const batches = ref<Batch[]>([])
const batchTotal = ref(0)
const loading = ref(false)
const ready = ref(false)
const errorKey = ref<string | null>(null)

async function load(): Promise<void> {
  if (loading.value) return
  loading.value = true
  errorKey.value = null
  try {
    if (!navigator.onLine) throw new ApiError('network')
    const organizationId = props.organizationId
    if (props.kind === 'tanks') tanks.value = await fetchTanks({ organizationId })
    else if (props.kind === 'roles') roles.value = await fetchOrganizationRoles({ organizationId })
    else {
      const result = await fetchBatches({ organizationId, pageSize: BATCH_PAGE_SIZE })
      batches.value = result.items
      batchTotal.value = result.meta.total
    }
  } catch (error) {
    // Anything that is not an ApiError is a bug: let the global handler report it.
    if (!(error instanceof ApiError)) throw error
    if (error.kind === 'session_ended') {
      await auth.clearSession()
      return
    }
    errorKey.value = error.kind === 'network' ? 'manage.needsInternet' : errorMessageKey(error)
  } finally {
    loading.value = false
    ready.value = true
  }
}

function batchLine(batch: Batch): string {
  return [batch.source, t(`batch.stage.${batch.currentStage}`)].join(' · ')
}

onMounted(() => void load())
</script>

<template>
  <StateMessage v-if="errorKey">
    {{ t(errorKey) }}
    <template #action>
      <Button :disabled="loading" @click="load">{{ t('manage.retry') }}</Button>
    </template>
  </StateMessage>
  <p v-else-if="!ready" class="text-center text-caption text-muted-foreground">
    {{ t('manage.loading') }}
  </p>
  <CardList v-else-if="kind === 'tanks'" :empty="tanks.length === 0" empty-key="superAdmin.org.noTanks">
    <li v-for="tank in tanks" :key="tank.id">
      <Card>
        <p class="text-body font-semibold text-foreground [overflow-wrap:anywhere]">{{ tank.name }}</p>
        <p v-if="!tank.isActive" class="text-caption font-medium text-sync-failed">
          {{ t('superAdmin.org.inactive') }}
        </p>
      </Card>
    </li>
  </CardList>
  <CardList v-else-if="kind === 'roles'" :empty="roles.length === 0" empty-key="superAdmin.org.noRoles">
    <li v-for="role in roles" :key="role.id">
      <Card>
        <p class="text-body font-semibold text-foreground [overflow-wrap:anywhere]">{{ role.name }}</p>
        <p class="text-caption text-muted-foreground">
          {{ t('superAdmin.org.permissionCount', { count: role.permissions.length }) }}
        </p>
      </Card>
    </li>
  </CardList>
  <FieldGrid v-else :cols="1">
    <p v-if="batchTotal > batches.length" class="text-caption text-muted-foreground">
      {{ t('superAdmin.org.newestBatches', { shown: batches.length, total: batchTotal }) }}
    </p>
    <CardList :empty="batches.length === 0" empty-key="superAdmin.org.noBatches">
      <li v-for="batch in batches" :key="batch.id">
        <Card>
          <FieldGrid :cols="1">
            <div class="flex items-start justify-between gap-s-2">
              <p class="text-body font-semibold text-foreground [overflow-wrap:anywhere]">
                {{ batch.code }}
              </p>
              <BatchStatusBadge :status="batch.status" />
            </div>
            <p class="text-caption text-muted-foreground [overflow-wrap:anywhere]">
              {{ batchLine(batch) }}
            </p>
            <p class="text-caption text-muted-foreground">
              {{ t('superAdmin.org.batchCount', { count: formatCount(batch.currentCount) }) }}
            </p>
          </FieldGrid>
        </Card>
      </li>
    </CardList>
  </FieldGrid>
</template>
