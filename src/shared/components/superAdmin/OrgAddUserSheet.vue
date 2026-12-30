<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toTypedSchema } from '@vee-validate/zod'
import { useForm } from 'vee-validate'

import Button from '@/shared/components/ui/Button.vue'
import Field from '@/shared/components/ui/Field.vue'
import Input from '@/shared/components/ui/Input.vue'
import Select from '@/shared/components/ui/Select.vue'
import FormSheet from '@/shared/components/FormSheet.vue'
import { ApiError } from '@/shared/api/apiError'
import { errorMessageKey, fieldErrorKey } from '@/shared/api/errorKey'
import { createUser } from '@/shared/api/usersApi'
import { useToast } from '@/shared/composables/useToast'
import { generateTemporaryPassword } from '@/shared/lib/tempPassword'
import type { OrganizationRole } from '@/shared/schemas/organizationRole.schema'
import { createUserFormSchema, type CreateUserFormValues } from '@/shared/schemas/createUser.schema'
import { useAuthStore } from '@/shared/stores/authStore'

// The super admin adds a user to an organization (the backend takes the `admin` role from nobody:
// the user gets a normal role and can be made the admin afterwards). The name and the password
// are set here; the user adds the rest of the profile himself. Online only.
const { t } = useI18n()
const auth = useAuthStore()
const toast = useToast()

const props = defineProps<{ organizationId: string; roles: OrganizationRole[] }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ created: [user: { username: string; password: string }] }>()

const saving = ref(false)

function initialValues(): CreateUserFormValues {
  return {
    username: '',
    email: '',
    name: '',
    phone: '',
    address: '',
    roleId: '',
    temporaryPassword: generateTemporaryPassword(),
  }
}

const { errors, defineField, handleSubmit, resetForm, setFieldError, setFieldValue } = useForm({
  validationSchema: toTypedSchema(createUserFormSchema),
  initialValues: initialValues(),
})

const config = { validateOnModelUpdate: false }
const [username] = defineField('username', config)
const [name] = defineField('name', config)
const [roleId] = defineField('roleId', config)
const [temporaryPassword] = defineField('temporaryPassword', config)

watch(open, isOpen => {
  if (isOpen) resetForm({ values: initialValues() })
})

// The admin role is not offered.
const roleOptions = computed(() =>
  props.roles.filter(role => role.editable).map(role => ({ label: role.name, value: role.roleId }))
)

function newPassword(): void {
  setFieldValue('temporaryPassword', generateTemporaryPassword(), false)
}

const FIELDS = ['username', 'email', 'name', 'phone', 'address', 'roleId', 'temporaryPassword']

function showError(error: ApiError): void {
  let shown = false
  for (const item of error.errors) {
    if (FIELDS.includes(item.field)) {
      setFieldError(item.field as keyof CreateUserFormValues, fieldErrorKey(item.field, item.code))
      shown = true
    }
  }
  if (error.code === 'username_taken') {
    setFieldError('username', fieldErrorKey('username', 'username_taken'))
    shown = true
  }
  if (!shown) toast.error(errorMessageKey(error))
}

const onSubmit = handleSubmit(async values => {
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  saving.value = true
  try {
    await createUser({
      organizationId: props.organizationId,
      username: values.username,
      ...(values.name ? { name: values.name } : {}),
      roleId: values.roleId,
      temporaryPassword: values.temporaryPassword,
    })
    emit('created', { username: values.username, password: values.temporaryPassword })
    open.value = false
  } catch (error) {
    // Anything that is not an ApiError is a bug: let the global handler report it.
    if (!(error instanceof ApiError)) throw error
    if (error.kind === 'session_ended') {
      await auth.clearSession()
      return
    }
    if (error.kind === 'network') toast.error('manage.needsInternet')
    else showError(error)
  } finally {
    saving.value = false
  }
})
</script>

<template>
  <FormSheet
    v-model:open="open"
    :title="t('superAdmin.org.addUser')"
    :description="t('superAdmin.org.addUserHint')"
    :submit-label="t('common.save')"
    :busy="saving"
    @submit="onSubmit"
  >
    <Field :label="t('manage.username')" :error-key="errors.username" required>
      <template #default="{ id, errorId, hasError }">
        <Input :id="id" v-model="username" autocomplete="off" :invalid="hasError" :error-id="errorId" />
      </template>
    </Field>
    <Field :label="t('manage.name')" :error-key="errors.name">
      <template #default="{ id, errorId, hasError }">
        <Input
          :id="id"
          v-model="name"
          autocomplete="off"
          maxlength="100"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field :label="t('manage.role')" :error-key="errors.roleId" required>
      <template #default="{ id, errorId, hasError }">
        <Select
          :id="id"
          v-model="roleId"
          :options="roleOptions"
          :placeholder="t('manage.chooseRole')"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field
      :label="t('manage.temporaryPassword')"
      :hint="t('manage.temporaryPasswordHint')"
      :error-key="errors.temporaryPassword"
      required
    >
      <template #default="{ id, errorId, hasError }">
        <Input
          :id="id"
          v-model="temporaryPassword"
          autocomplete="off"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Button type="button" variant="secondary" size="sm" @click="newPassword">
      {{ t('manage.newPassword') }}
    </Button>
  </FormSheet>
</template>
