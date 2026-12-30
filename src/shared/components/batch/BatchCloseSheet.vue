<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { toTypedSchema } from '@vee-validate/zod'
import { useForm } from 'vee-validate'

import Field from '@/shared/components/ui/Field.vue'
import Input from '@/shared/components/ui/Input.vue'
import Select from '@/shared/components/ui/Select.vue'
import FormSheet from '@/shared/components/FormSheet.vue'
import { ApiError } from '@/shared/api/apiError'
import { closeBatch } from '@/shared/api/batchesApi'
import { errorMessageKey, fieldErrorKey } from '@/shared/api/errorKey'
import { useToast } from '@/shared/composables/useToast'
import { localInputToIso, toLocalInputValue } from '@/shared/lib/datetime'
import type { BatchDetail } from '@/shared/schemas/batch.schema'
import { batchCloseFormSchema, type BatchCloseFormValues } from '@/shared/schemas/batchForm.schema'
import { useAuthStore } from '@/shared/stores/authStore'

// Closes an active batch as completed or discarded. It ends the open tank assignments at the
// closing time. Online only.
const { t } = useI18n()
const auth = useAuthStore()
const toast = useToast()

const props = defineProps<{ batch: BatchDetail }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  saved: [detail: BatchDetail]
  stale: []
}>()

const saving = ref(false)

// The closing time must be after the batch start and after every tank assignment start.
const minMs = computed(() =>
  Math.max(
    Date.parse(props.batch.startedAt),
    ...props.batch.assignments.map(assignment => Date.parse(assignment.startedAt))
  )
)

function initialValues(): BatchCloseFormValues {
  return { status: 'completed', closedAt: toLocalInputValue(), closeNote: '' }
}

const schema = computed(() => toTypedSchema(batchCloseFormSchema(minMs.value)))
const { errors, defineField, handleSubmit, resetForm, setFieldError } = useForm({
  validationSchema: schema,
  initialValues: initialValues(),
})

const config = { validateOnModelUpdate: false }
const [status] = defineField('status', config)
const [closedAt] = defineField('closedAt', config)
const [closeNote] = defineField('closeNote', config)

watch(open, isOpen => {
  if (isOpen) resetForm({ values: initialValues() })
})

const statusOptions = computed(() => [
  { label: t('batch.close.completed'), value: 'completed' },
  { label: t('batch.close.discarded'), value: 'discarded' },
])

const STALE_CODES = new Set(['stale_batch', 'batch_closed', 'batch_not_found', 'conflict'])

const onSubmit = handleSubmit(async values => {
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  saving.value = true
  try {
    const detail = await closeBatch(props.batch.id, {
      status: values.status,
      closedAt: localInputToIso(values.closedAt),
      ...(values.closeNote ? { closeNote: values.closeNote } : {}),
    })
    toast.success('batch.close.done')
    emit('saved', detail)
    open.value = false
  } catch (error) {
    // Anything that is not an ApiError is a bug: let the global handler report it.
    if (!(error instanceof ApiError)) throw error
    if (error.kind === 'session_ended') {
      await auth.clearSession()
      return
    }
    if (error.kind === 'network') {
      toast.error('manage.needsInternet')
      return
    }
    const field = error.errors.find(item => item.field === 'closedAt')
    if (field) {
      setFieldError('closedAt', fieldErrorKey(field.field, field.code))
      return
    }
    toast.error(errorMessageKey(error))
    if (error.code !== undefined && STALE_CODES.has(error.code)) {
      open.value = false
      emit('stale')
    }
  } finally {
    saving.value = false
  }
})
</script>

<template>
  <FormSheet
    v-model:open="open"
    :title="t('batch.close.title')"
    :description="t('batch.close.hint')"
    :submit-label="t('batch.close.submit')"
    :busy="saving"
    @submit="onSubmit"
  >
    <Field :label="t('batch.close.result')" :error-key="errors.status" required>
      <template #default="{ id, errorId, hasError }">
        <Select
          :id="id"
          v-model="status"
          :options="statusOptions"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field :label="t('batch.close.closedAt')" :error-key="errors.closedAt" required>
      <template #default="{ id, errorId, hasError }">
        <Input
          :id="id"
          v-model="closedAt"
          type="datetime-local"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field :label="t('batch.close.note')" :error-key="errors.closeNote">
      <template #default="{ id, errorId, hasError }">
        <Input
          :id="id"
          v-model="closeNote"
          autocomplete="off"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
  </FormSheet>
</template>
