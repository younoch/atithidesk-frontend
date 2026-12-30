<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toTypedSchema } from '@vee-validate/zod'
import { useForm } from 'vee-validate'
import { z } from 'zod'

import Field from '@/shared/components/ui/Field.vue'
import Select from '@/shared/components/ui/Select.vue'
import FormSheet from '@/shared/components/FormSheet.vue'
import { ApiError } from '@/shared/api/apiError'
import { errorMessageKey } from '@/shared/api/errorKey'
import { transferAdmin } from '@/shared/api/organizationsApi'
import { useToast } from '@/shared/composables/useToast'
import type { OrganizationRole } from '@/shared/schemas/organizationRole.schema'
import type { ManagedUser } from '@/shared/schemas/user.schema'
import { useAuthStore } from '@/shared/stores/authStore'

// Makes another user the admin of an organization: the new admin is chosen among its active users,
// and the previous admin gets another role. Nobody is signed out: roles are read on every request.
const { t } = useI18n()
const auth = useAuthStore()
const toast = useToast()

const props = defineProps<{
  organizationId: string
  users: ManagedUser[]
  roles: OrganizationRole[]
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()

const saving = ref(false)

const formSchema = z.object({
  newAdminUserId: z.string().min(1, 'validation.required'),
  previousAdminRoleId: z.string().min(1, 'validation.required'),
})

const { errors, defineField, handleSubmit, resetForm } = useForm({
  validationSchema: toTypedSchema(formSchema),
  initialValues: { newAdminUserId: '', previousAdminRoleId: '' },
})

const config = { validateOnModelUpdate: false }
const [newAdminUserId] = defineField('newAdminUserId', config)
const [previousAdminRoleId] = defineField('previousAdminRoleId', config)

watch(open, isOpen => {
  if (isOpen) resetForm({ values: { newAdminUserId: '', previousAdminRoleId: '' } })
})

const adminRoleId = computed(() => props.roles.find(role => !role.editable)?.roleId)

// Active users who are not the admin already.
const candidateOptions = computed(() =>
  props.users
    .filter(user => user.isActive && user.role?.id !== adminRoleId.value)
    .map(user => ({ label: user.name?.trim() || user.username, value: user.id }))
)
const roleOptions = computed(() =>
  props.roles.filter(role => role.editable).map(role => ({ label: role.name, value: role.roleId }))
)

const onSubmit = handleSubmit(async values => {
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  saving.value = true
  try {
    await transferAdmin(props.organizationId, values)
    toast.success('superAdmin.org.adminChanged')
    emit('saved')
    open.value = false
  } catch (error) {
    // Anything that is not an ApiError is a bug: let the global handler report it.
    if (!(error instanceof ApiError)) throw error
    if (error.kind === 'session_ended') {
      await auth.clearSession()
      return
    }
    toast.error(error.kind === 'network' ? 'manage.needsInternet' : errorMessageKey(error))
  } finally {
    saving.value = false
  }
})
</script>

<template>
  <FormSheet
    v-model:open="open"
    :title="t('superAdmin.org.changeAdmin')"
    :description="t('superAdmin.org.changeAdminHint')"
    :submit-label="t('superAdmin.org.changeAdminSubmit')"
    :busy="saving"
    @submit="onSubmit"
  >
    <Field :label="t('superAdmin.org.newAdmin')" :error-key="errors.newAdminUserId" required>
      <template #default="{ id, errorId, hasError }">
        <Select
          :id="id"
          v-model="newAdminUserId"
          :options="candidateOptions"
          :placeholder="t('batch.event.choose')"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <p v-if="candidateOptions.length === 0" class="text-caption text-muted-foreground">
      {{ t('superAdmin.org.noCandidate') }}
    </p>
    <Field
      :label="t('superAdmin.org.previousRole')"
      :hint="t('superAdmin.org.previousRoleHint')"
      :error-key="errors.previousAdminRoleId"
      required
    >
      <template #default="{ id, errorId, hasError }">
        <Select
          :id="id"
          v-model="previousAdminRoleId"
          :options="roleOptions"
          :placeholder="t('manage.chooseRole')"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
  </FormSheet>
</template>
