<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import Button from '@/shared/components/ui/Button.vue'
import Card from '@/shared/components/Card.vue'
import ConfirmSheet from '@/shared/components/ConfirmSheet.vue'
import CardList from '@/shared/components/layout/CardList.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import PageBody from '@/shared/components/layout/PageBody.vue'
import StateMessage from '@/shared/components/layout/StateMessage.vue'
import { ApiError } from '@/shared/api/apiError'
import { errorMessageKey } from '@/shared/api/errorKey'
import { endSession, fetchSessions, type DeviceSession } from '@/shared/api/sessionsApi'
import { useToast } from '@/shared/composables/useToast'
import { formatReadingTime } from '@/shared/lib/datetime'
import { useAuthStore } from '@/shared/stores/authStore'

// The devices the account is signed in on (up to 3), with a button to sign another one out. The
// device in use is marked and has no button: it signs out from the More sheet. Online only.
const { t, locale } = useI18n()
const auth = useAuthStore()
const toast = useToast()

const sessions = ref<DeviceSession[]>([])
const loading = ref(false)
const ready = ref(false)
const errorKey = ref<string | null>(null)

// Handles an error of a request of this page. Anything that is not an ApiError is a bug.
async function failure(error: unknown): Promise<string | null> {
  if (!(error instanceof ApiError)) throw error
  if (error.kind === 'session_ended') {
    await auth.clearSession()
    return null
  }
  return error.kind === 'network' ? 'manage.needsInternet' : errorMessageKey(error)
}

async function load(): Promise<void> {
  if (loading.value) return
  loading.value = true
  errorKey.value = null
  try {
    if (!navigator.onLine) throw new ApiError('network')
    // The device in use first, then the others, the longest unused first.
    sessions.value = [...(await fetchSessions())].sort((a, b) =>
      a.current === b.current ? a.lastUsedAt.localeCompare(b.lastUsedAt) : a.current ? -1 : 1
    )
  } catch (error) {
    const key = await failure(error)
    if (sessions.value.length > 0 && key) toast.error(key)
    else errorKey.value = key
  } finally {
    loading.value = false
    ready.value = true
  }
}

const confirmOpen = ref(false)
const target = ref<DeviceSession | undefined>(undefined)
const busy = ref(false)

function askEnd(session: DeviceSession): void {
  target.value = session
  confirmOpen.value = true
}

async function confirmEnd(): Promise<void> {
  const session = target.value
  if (!session || busy.value) return
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  busy.value = true
  try {
    await endSession(session.id)
    toast.success('profile.deviceEnded')
    confirmOpen.value = false
    await load()
  } catch (error) {
    const key = await failure(error)
    if (key) toast.error(key)
    confirmOpen.value = false
    // The device may be gone already: read the list again.
    void load()
  } finally {
    busy.value = false
  }
}

onMounted(() => void load())
</script>

<template>
  <StateMessage v-if="errorKey && sessions.length === 0">
    {{ t(errorKey) }}
    <template #action>
      <Button :disabled="loading" @click="load">{{ t('manage.retry') }}</Button>
    </template>
  </StateMessage>
  <p v-else-if="!ready" class="text-center text-caption text-muted-foreground">
    {{ t('manage.loading') }}
  </p>
  <PageBody v-else>
    <FieldGrid :cols="1">
      <p class="text-caption text-muted-foreground">{{ t('profile.devicesNote') }}</p>
      <CardList :empty="sessions.length === 0" empty-key="profile.noDevices">
        <li v-for="session in sessions" :key="session.id">
          <Card>
            <FieldGrid :cols="1">
              <div>
                <p class="text-body font-semibold text-foreground [overflow-wrap:anywhere]">
                  {{ session.deviceName }}
                </p>
                <p v-if="session.current" class="text-caption font-medium text-sync-synced">
                  {{ t('profile.thisDevice') }}
                </p>
                <p class="text-caption text-muted-foreground">
                  {{ t('profile.deviceLastUsed', { time: formatReadingTime(session.lastUsedAt, locale) }) }}
                </p>
                <p class="text-caption text-muted-foreground">
                  {{ t('profile.deviceStarted', { time: formatReadingTime(session.startedAt, locale) }) }}
                </p>
              </div>
              <Button v-if="!session.current" size="sm" variant="red-outline" @click="askEnd(session)">
                {{ t('profile.endDevice') }}
              </Button>
            </FieldGrid>
          </Card>
        </li>
      </CardList>
    </FieldGrid>
  </PageBody>
  <ConfirmSheet
    v-model:open="confirmOpen"
    :title="t('profile.endTitle')"
    :message="t('profile.endMessage', { name: target?.deviceName ?? '' })"
    :confirm-label="t('profile.endConfirm')"
    :cancel-label="t('common.cancel')"
    :busy="busy"
    @confirm="confirmEnd"
  />
</template>
