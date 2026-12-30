<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import Button from '@/shared/components/ui/Button.vue'
import Card from '@/shared/components/Card.vue'
import ConfirmSheet from '@/shared/components/ConfirmSheet.vue'
import CardList from '@/shared/components/layout/CardList.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import StateMessage from '@/shared/components/layout/StateMessage.vue'
import OrgAddUserSheet from '@/shared/components/superAdmin/OrgAddUserSheet.vue'
import OrgChangeAdminSheet from '@/shared/components/superAdmin/OrgChangeAdminSheet.vue'
import OrgPasswordSheet from '@/shared/components/superAdmin/OrgPasswordSheet.vue'
import { ApiError } from '@/shared/api/apiError'
import { errorMessageKey } from '@/shared/api/errorKey'
import { fetchOrganizationRoles } from '@/shared/api/organizationRolesApi'
import { fetchUsers, resetUserPassword } from '@/shared/api/usersApi'
import { useToast } from '@/shared/composables/useToast'
import { generateTemporaryPassword } from '@/shared/lib/tempPassword'
import type { OrganizationRole } from '@/shared/schemas/organizationRole.schema'
import type { ManagedUser } from '@/shared/schemas/user.schema'
import { useAuthStore } from '@/shared/stores/authStore'

// The users of one organization for the super admin: the list, a password reset for any user,
// adding a user and changing the admin. Read online; nothing is kept on the phone.
const { t } = useI18n()
const auth = useAuthStore()
const toast = useToast()

const props = defineProps<{ organizationId: string }>()
// The organization's numbers (users, ...) are read again after a change.
const emit = defineEmits<{ changed: [] }>()

const MAX_PAGES = 10

const users = ref<ManagedUser[]>([])
const roles = ref<OrganizationRole[]>([])
const loading = ref(false)
const ready = ref(false)
const errorKey = ref<string | null>(null)

// Handles an error of a request of this panel. Anything that is not an ApiError is a bug.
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
    const all: ManagedUser[] = []
    for (let page = 1; page <= MAX_PAGES; page++) {
      const result = await fetchUsers({ page, pageSize: 100, organizationId: props.organizationId })
      all.push(...result.items)
      if (!result.meta.hasNextPage) break
    }
    roles.value = await fetchOrganizationRoles({ organizationId: props.organizationId })
    users.value = all
  } catch (error) {
    const key = await failure(error)
    if (users.value.length > 0 && key) toast.error(key)
    else errorKey.value = key
  } finally {
    loading.value = false
    ready.value = true
  }
}

function roleName(user: ManagedUser): string {
  return user.role?.name ?? t('superAdmin.org.noRole')
}

function line(user: ManagedUser): string {
  return `${user.username} · ${roleName(user)}`
}

const isAdmin = (user: ManagedUser): boolean =>
  user.role !== null && user.role.id === roles.value.find(role => !role.editable)?.roleId

const canAdd = computed(() => roles.value.some(role => role.editable))

// A password that is shown once, after a new user or a reset.
const password = ref<{ title: string; hint: string; username: string; password: string } | null>(
  null
)
const passwordOpen = ref(false)
watch(passwordOpen, isOpen => {
  if (!isOpen) password.value = null
})

function showPassword(kind: 'created' | 'reset', username: string, value: string): void {
  password.value = {
    title: t(kind === 'created' ? 'manage.created' : 'manage.resetDone'),
    hint: t(kind === 'created' ? 'manage.createdHint' : 'manage.resetHint'),
    username,
    password: value,
  }
  passwordOpen.value = true
}

// The sheets.
const addOpen = ref(false)
const adminOpen = ref(false)

function onCreated(created: { username: string; password: string }): void {
  showPassword('created', created.username, created.password)
  void load()
  emit('changed')
}

function onAdminChanged(): void {
  void load()
  emit('changed')
}

// A reset asks first: it signs the user out everywhere.
const resetOpen = ref(false)
const resetting = ref<ManagedUser | undefined>(undefined)
const busy = ref(false)

function askReset(user: ManagedUser): void {
  resetting.value = user
  resetOpen.value = true
}

async function confirmReset(): Promise<void> {
  const user = resetting.value
  if (!user || busy.value) return
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  busy.value = true
  try {
    const temporary = generateTemporaryPassword()
    await resetUserPassword(user.id, temporary)
    resetOpen.value = false
    showPassword('reset', user.username, temporary)
  } catch (error) {
    const key = await failure(error)
    if (key) toast.error(key)
    resetOpen.value = false
  } finally {
    busy.value = false
  }
}

onMounted(() => void load())
</script>

<template>
  <StateMessage v-if="errorKey && users.length === 0">
    {{ t(errorKey) }}
    <template #action>
      <Button :disabled="loading" @click="load">{{ t('manage.retry') }}</Button>
    </template>
  </StateMessage>
  <p v-else-if="!ready" class="text-center text-caption text-muted-foreground">
    {{ t('manage.loading') }}
  </p>
  <FieldGrid v-else :cols="1">
    <FieldGrid :cols="2">
      <Button size="sm" variant="secondary" :disabled="!canAdd" @click="addOpen = true">
        {{ t('superAdmin.org.addUser') }}
      </Button>
      <Button size="sm" variant="secondary" @click="adminOpen = true">
        {{ t('superAdmin.org.changeAdmin') }}
      </Button>
    </FieldGrid>
    <CardList :empty="users.length === 0" empty-key="superAdmin.org.noUsers">
      <li v-for="user in users" :key="user.id">
        <Card>
          <FieldGrid :cols="1">
            <div>
              <p class="text-body font-semibold text-foreground [overflow-wrap:anywhere]">
                {{ user.name?.trim() || user.username }}
              </p>
              <p class="text-caption text-muted-foreground [overflow-wrap:anywhere]">
                {{ line(user) }}
              </p>
              <p v-if="isAdmin(user)" class="text-caption font-medium text-sync-synced">
                {{ t('superAdmin.org.adminMark') }}
              </p>
              <p v-if="!user.isActive" class="text-caption font-medium text-sync-failed">
                {{ t('superAdmin.org.inactive') }}
              </p>
              <p v-if="user.mustChangePassword" class="text-caption text-sync-pending">
                {{ t('superAdmin.org.mustChange') }}
              </p>
            </div>
            <Button size="sm" variant="secondary" @click="askReset(user)">
              {{ t('manage.resetButton') }}
            </Button>
          </FieldGrid>
        </Card>
      </li>
    </CardList>
  </FieldGrid>
  <OrgAddUserSheet
    v-model:open="addOpen"
    :organization-id="organizationId"
    :roles="roles"
    @created="onCreated"
  />
  <OrgChangeAdminSheet
    v-model:open="adminOpen"
    :organization-id="organizationId"
    :users="users"
    :roles="roles"
    @saved="onAdminChanged"
  />
  <ConfirmSheet
    v-model:open="resetOpen"
    :title="t('manage.resetTitle')"
    :message="t('manage.resetMessage')"
    :confirm-label="t('manage.resetConfirm')"
    :cancel-label="t('manage.resetCancel')"
    :busy="busy"
    @confirm="confirmReset"
  />
  <OrgPasswordSheet
    v-if="password"
    v-model:open="passwordOpen"
    :title="password.title"
    :hint="password.hint"
    :username="password.username"
    :password="password.password"
  />
</template>
