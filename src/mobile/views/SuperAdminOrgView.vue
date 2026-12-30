<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import Button from '@/shared/components/ui/Button.vue'
import Tabs from '@/shared/components/ui/Tabs.vue'
import Card from '@/shared/components/Card.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import PageBody from '@/shared/components/layout/PageBody.vue'
import StateMessage from '@/shared/components/layout/StateMessage.vue'
import OrgLookupPanel from '@/shared/components/superAdmin/OrgLookupPanel.vue'
import OrgSizeMetrics from '@/shared/components/superAdmin/OrgSizeMetrics.vue'
import OrgUsersPanel from '@/shared/components/superAdmin/OrgUsersPanel.vue'
import { ApiError } from '@/shared/api/apiError'
import { errorMessageKey } from '@/shared/api/errorKey'
import { findOrganization } from '@/shared/api/organizationsApi'
import type { OrganizationListItem } from '@/shared/schemas/organization.schema'
import { useAuthStore } from '@/shared/stores/authStore'

// One organization for the super admin: its size, its users (with a password reset, adding a user
// and changing the admin) and its tanks, roles and batches to look at. Reached from the list of
// organizations, inside the hidden super admin area. Online only; nothing is kept on the phone.
const { t } = useI18n()
const auth = useAuthStore()
const route = useRoute()

const id = computed(() => String(route.params.id))
const canUse = computed(() => auth.user?.isSuperAdmin === true)

const organization = ref<OrganizationListItem | null>(null)
const loading = ref(false)
const errorKey = ref<string | null>(null)

const tab = ref<'users' | 'tanks' | 'roles' | 'batches'>('users')
const tabItems = computed(() => [
  { label: t('superAdmin.org.tabUsers'), value: 'users' },
  { label: t('superAdmin.org.tabTanks'), value: 'tanks' },
  { label: t('superAdmin.org.tabRoles'), value: 'roles' },
  { label: t('superAdmin.org.tabBatches'), value: 'batches' },
])

// `silent`: the organization is on screen, so a failure leaves the old numbers.
async function load(silent = false): Promise<void> {
  if (!silent) {
    loading.value = true
    errorKey.value = null
  }
  try {
    if (!navigator.onLine) throw new ApiError('network')
    const found = await findOrganization(id.value)
    if (found) organization.value = found
    else errorKey.value = 'superAdmin.org.notFound'
  } catch (error) {
    // Anything that is not an ApiError is a bug: let the global handler report it.
    if (!(error instanceof ApiError)) throw error
    if (error.kind === 'session_ended') {
      await auth.clearSession()
      return
    }
    if (!silent) {
      errorKey.value = error.kind === 'network' ? 'manage.needsInternet' : errorMessageKey(error)
    }
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  if (canUse.value) void load()
})
</script>

<template>
  <StateMessage v-if="!canUse">{{ t('manage.noAccess') }}</StateMessage>
  <StateMessage v-else-if="errorKey && !organization">
    {{ t(errorKey) }}
    <template #action>
      <Button :disabled="loading" @click="load()">{{ t('manage.retry') }}</Button>
    </template>
  </StateMessage>
  <p v-else-if="!organization" class="text-center text-caption text-muted-foreground">
    {{ t('manage.loading') }}
  </p>
  <PageBody v-else>
    <FieldGrid :cols="1">
      <Card>
        <FieldGrid :cols="1">
          <div>
            <p class="text-h2 font-semibold text-foreground [overflow-wrap:anywhere]">
              {{ organization.name }}
            </p>
            <p class="text-caption text-muted-foreground [overflow-wrap:anywhere]">
              {{ organization.id }}
            </p>
          </div>
          <OrgSizeMetrics :organization="organization" />
        </FieldGrid>
      </Card>
      <Tabs v-model="tab" :items="tabItems" class="gap-0" />
      <OrgUsersPanel v-if="tab === 'users'" :organization-id="organization.id" @changed="load(true)" />
      <OrgLookupPanel v-else :key="tab" :kind="tab" :organization-id="organization.id" />
    </FieldGrid>
  </PageBody>
</template>
