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
import { createBatchEvent, updateBatchEvent } from '@/shared/api/batchesApi'
import { errorMessageKey, fieldErrorKey } from '@/shared/api/errorKey'
import { useToast } from '@/shared/composables/useToast'
import { localInputToIso, toLocalInputValue } from '@/shared/lib/datetime'
import {
  BATCH_STAGES,
  batchStageSchema,
  COUNT_METHODS,
  type BatchEvent,
  type BatchEventPayload,
  type BatchEventType,
} from '@/shared/schemas/batch.schema'
import { batchEventFormSchema, type BatchEventFormValues } from '@/shared/schemas/batchForm.schema'
import { useAuthStore } from '@/shared/stores/authStore'

// Adds an event to a batch, or corrects one (`event` given). Online only. The event id is made
// when the sheet opens and stays the same for a retry, so a lost answer never makes two events.
const { t } = useI18n()
const auth = useAuthStore()
const toast = useToast()

const props = defineProps<{
  batchId: string
  startedAt: string // the batch start: an event cannot be earlier
  currentCount: number // for the warning of a sale that is larger than what is left
  type: BatchEventType
  event?: BatchEvent
}>()

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  saved: [event: BatchEvent]
  // The batch or the event is not as the screen thought: the parent reads it again.
  stale: []
}>()

const saving = ref(false)
let newEventId = crypto.randomUUID()
let initialOccurredAt = ''

function initialValues(): BatchEventFormValues {
  const event = props.event
  const base: BatchEventFormValues = {
    occurredAt: toLocalInputValue(event ? new Date(event.occurredAt) : new Date()),
    text: '',
    stage: '',
    count: '',
    method: '',
    buyer: '',
  }
  if (!event) return base
  switch (event.type) {
    case 'note':
      return { ...base, text: event.payload.text }
    case 'stage_change':
      return { ...base, stage: event.payload.stage }
    case 'count_update':
      return { ...base, count: String(event.payload.count), method: event.payload.method }
    case 'sale':
      return { ...base, count: String(event.payload.count), buyer: event.payload.buyer ?? '' }
  }
}

const schema = computed(() => toTypedSchema(batchEventFormSchema(props.type, props.startedAt)))
const { errors, defineField, handleSubmit, resetForm, setFieldError } = useForm({
  validationSchema: schema,
  initialValues: initialValues(),
})

const config = { validateOnModelUpdate: false }
const [occurredAt] = defineField('occurredAt', config)
const [text] = defineField('text', config)
const [stage] = defineField('stage', config)
const [count] = defineField('count', config)
const [method] = defineField('method', config)
const [buyer] = defineField('buyer', config)

// Each opening starts from the event (or from now) with a new id.
watch(open, isOpen => {
  if (!isOpen) return
  const values = initialValues()
  initialOccurredAt = values.occurredAt
  resetForm({ values })
  newEventId = crypto.randomUUID()
})

const stageOptions = computed(() =>
  BATCH_STAGES.map(item => ({ label: t(`batch.stage.${item}`), value: item }))
)
const methodOptions = computed(() =>
  COUNT_METHODS.map(item => ({ label: t(`batch.method.${item}`), value: item }))
)

const title = computed(() =>
  props.event ? t(`batch.event.edit.${props.type}`) : t(`batch.event.add.${props.type}`)
)

// A sale larger than what is left is accepted by the server: the form warns, it does not block.
// While a sale is corrected, its own count is still part of what was left.
const tooMany = computed(() => {
  if (props.type !== 'sale' || !/^\d+$/.test((count.value ?? '').trim())) return false
  const own = props.event?.type === 'sale' ? props.event.payload.count : 0
  return Number(count.value) > props.currentCount + own
})

function buildPayload(values: BatchEventFormValues): BatchEventPayload {
  switch (props.type) {
    case 'note':
      return { text: values.text.trim() }
    case 'stage_change':
      return { stage: batchStageSchema.parse(values.stage) }
    case 'count_update':
      return {
        count: Number(values.count.trim()),
        method: COUNT_METHODS.find(item => item === values.method) ?? 'estimate',
      }
    case 'sale': {
      const name = values.buyer.trim()
      return { count: Number(values.count.trim()), ...(name ? { buyer: name } : {}) }
    }
  }
}

// The names the backend gives to the fields of an event.
const FIELD_NAMES: Record<string, keyof BatchEventFormValues> = {
  occurredAt: 'occurredAt',
  'payload.text': 'text',
  'payload.stage': 'stage',
  'payload.count': 'count',
  'payload.method': 'method',
  'payload.buyer': 'buyer',
}

// Answers that mean the screen is out of date.
const STALE_CODES = new Set([
  'stale_event',
  'batch_closed',
  'event_not_found',
  'batch_not_found',
  'edit_window_closed',
  'not_author',
])

// Shows what the backend said next to the fields it named; otherwise a message.
function showError(error: ApiError): void {
  let shown = false
  for (const item of error.errors) {
    const field = FIELD_NAMES[item.field]
    if (field) {
      setFieldError(field, fieldErrorKey(item.field, item.code))
      shown = true
    }
  }
  if (shown) return
  toast.error(errorMessageKey(error))
  if (error.code !== undefined && STALE_CODES.has(error.code)) {
    open.value = false
    emit('stale')
  }
}

const onSubmit = handleSubmit(async values => {
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  saving.value = true
  try {
    const payload = buildPayload(values)
    let saved: BatchEvent
    if (props.event) {
      saved = await updateBatchEvent(props.batchId, props.event.id, {
        ...(values.occurredAt !== initialOccurredAt
          ? { occurredAt: localInputToIso(values.occurredAt) }
          : {}),
        payload,
        expectedUpdatedAt: props.event.updatedAt,
      })
    } else {
      const result = await createBatchEvent(props.batchId, {
        id: newEventId,
        type: props.type,
        occurredAt: localInputToIso(values.occurredAt),
        payload,
      })
      saved = result.event
    }
    emit('saved', saved)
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
    :title="title"
    :description="t('batch.event.sheetHint')"
    :submit-label="t('common.save')"
    :busy="saving"
    @submit="onSubmit"
  >
    <Field :label="t('batch.event.when')" :error-key="errors.occurredAt" required>
      <template #default="{ id, errorId, hasError }">
        <Input
          :id="id"
          v-model="occurredAt"
          type="datetime-local"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field
      v-if="type === 'note'"
      :label="t('batch.event.text')"
      :hint="t('batch.event.textHint')"
      :error-key="errors.text"
      required
    >
      <template #default="{ id, errorId, hasError }">
        <Input
          :id="id"
          v-model="text"
          autocomplete="off"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field
      v-if="type === 'stage_change'"
      :label="t('batch.event.stage')"
      :error-key="errors.stage"
      required
    >
      <template #default="{ id, errorId, hasError }">
        <Select
          :id="id"
          v-model="stage"
          :options="stageOptions"
          :placeholder="t('batch.event.choose')"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field
      v-if="type === 'count_update' || type === 'sale'"
      :label="type === 'sale' ? t('batch.event.soldCount') : t('batch.event.countNow')"
      :error-key="errors.count"
      required
    >
      <template #default="{ id, errorId, hasError }">
        <Input
          :id="id"
          v-model="count"
          inputmode="numeric"
          autocomplete="off"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <p v-if="tooMany" role="status" class="text-caption text-sync-pending">
      {{ t('batch.event.saleTooMany', { count: currentCount }) }}
    </p>
    <Field
      v-if="type === 'count_update'"
      :label="t('batch.event.method')"
      :error-key="errors.method"
      required
    >
      <template #default="{ id, errorId, hasError }">
        <Select
          :id="id"
          v-model="method"
          :options="methodOptions"
          :placeholder="t('batch.event.choose')"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field v-if="type === 'sale'" :label="t('batch.event.buyer')" :error-key="errors.buyer">
      <template #default="{ id, errorId, hasError }">
        <Input
          :id="id"
          v-model="buyer"
          autocomplete="off"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
  </FormSheet>
</template>
