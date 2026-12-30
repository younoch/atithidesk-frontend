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
import { addTankToBatch, transferBatch, updateAssignment } from '@/shared/api/batchesApi'
import { errorMessageKey, fieldErrorKey } from '@/shared/api/errorKey'
import { useToast } from '@/shared/composables/useToast'
import { localInputToIso, toLocalInputValue } from '@/shared/lib/datetime'
import type { BatchAssignment, BatchDetail } from '@/shared/schemas/batch.schema'
import {
  batchTankFormSchema,
  type BatchTankFormMode,
  type BatchTankFormValues,
} from '@/shared/schemas/batchForm.schema'
import { useAuthStore } from '@/shared/stores/authStore'
import { useBatchStore } from '@/shared/stores/batchStore'
import { useTankStore } from '@/shared/stores/tankStore'

// The tank forms of a batch: put a tank in (`add`), move the batch to another tank (`transfer`)
// and correct the times of an assignment (`edit`). Online only. A tank that another batch holds
// is not offered; the answer of the server (409 `tank_occupied`) is handled too, because the copy
// of the batch list can be a few minutes old.
const { t } = useI18n()
const auth = useAuthStore()
const toast = useToast()
const tankStore = useTankStore()
const batchStore = useBatchStore()

const props = defineProps<{
  batch: BatchDetail
  mode: BatchTankFormMode
  assignment?: BatchAssignment // `edit` only
}>()

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{
  saved: [detail: BatchDetail]
  // The batch or the assignment is not as the screen thought: the parent reads it again.
  stale: []
}>()

const saving = ref(false)
let initial: BatchTankFormValues = {
  tankId: '',
  fromTankId: '',
  toTankId: '',
  startedAt: '',
  endedAt: '',
}

function initialValues(): BatchTankFormValues {
  const assignment = props.mode === 'edit' ? props.assignment : undefined
  return {
    tankId: '',
    fromTankId: props.batch.openTankIds.length === 1 ? (props.batch.openTankIds[0] ?? '') : '',
    toTankId: '',
    startedAt: toLocalInputValue(assignment ? new Date(assignment.startedAt) : new Date()),
    endedAt: assignment?.endedAt ? toLocalInputValue(new Date(assignment.endedAt)) : '',
  }
}

const schema = computed(() =>
  toTypedSchema(
    batchTankFormSchema(
      props.mode,
      Date.parse(props.batch.startedAt),
      props.mode === 'edit' && props.assignment?.endedAt != null
    )
  )
)
const { errors, defineField, handleSubmit, resetForm, setFieldError } = useForm({
  validationSchema: schema,
  initialValues: initialValues(),
})

const config = { validateOnModelUpdate: false }
const [tankId] = defineField('tankId', config)
const [fromTankId] = defineField('fromTankId', config)
const [toTankId] = defineField('toTankId', config)
const [startedAt] = defineField('startedAt', config)
const [endedAt] = defineField('endedAt', config)

watch(open, isOpen => {
  if (!isOpen) return
  initial = initialValues()
  resetForm({ values: initial })
})

// Tanks that no batch holds now, and the tanks this batch holds now.
const freeOptions = computed(() =>
  tankStore.activeTanks
    .filter(tank => batchStore.holderOf(tank.id) === undefined)
    .map(tank => ({ label: tank.name, value: tank.id }))
)
const heldOptions = computed(() =>
  props.batch.openTankIds.map(id => ({
    label: tankStore.nameOf(id) ?? t('batch.tank.unknown'),
    value: id,
  }))
)

const title = computed(() => t(`batch.tank.${props.mode}Title`))
const timeLabel = computed(() =>
  props.mode === 'edit' ? t('batch.tank.startedAt') : t('batch.tank.at')
)

// The names the backend gives to the fields of these requests.
const FIELD_NAMES: Record<string, keyof BatchTankFormValues> = {
  tankId: 'tankId',
  tankIds: 'tankId',
  fromTankId: 'fromTankId',
  toTankId: 'toTankId',
  startedAt: 'startedAt',
  at: 'startedAt',
  endedAt: 'endedAt',
}

const STALE_CODES = new Set([
  'stale_assignment',
  'stale_batch',
  'batch_closed',
  'assignment_not_found',
  'batch_not_found',
])

function showError(error: ApiError): void {
  let shown = false
  for (const item of error.errors) {
    const field = FIELD_NAMES[item.field]
    if (field) {
      setFieldError(field, fieldErrorKey(item.field, item.code))
      shown = true
    }
  }
  if (error.code === 'tank_occupied') {
    setFieldError(props.mode === 'transfer' ? 'toTankId' : 'tankId', 'api.errors.tank_occupied')
    // The copy of the list was old: read it again so the taken tanks leave the choice.
    void batchStore.load(true).catch(() => undefined)
    shown = true
  }
  if (shown) return
  toast.error(errorMessageKey(error))
  if (error.code !== undefined && STALE_CODES.has(error.code)) {
    open.value = false
    emit('stale')
  }
}

async function send(values: BatchTankFormValues): Promise<BatchDetail | null> {
  const id = props.batch.id
  if (props.mode === 'add') {
    return addTankToBatch(id, {
      tankId: values.tankId,
      startedAt: localInputToIso(values.startedAt),
    })
  }
  if (props.mode === 'transfer') {
    return transferBatch(id, {
      fromTankId: values.fromTankId,
      toTankId: values.toTankId,
      at: localInputToIso(values.startedAt),
    })
  }
  const assignment = props.assignment
  if (!assignment) return null
  const startChanged = values.startedAt !== initial.startedAt
  const endChanged = values.endedAt !== '' && values.endedAt !== initial.endedAt
  if (!startChanged && !endChanged) return null // nothing to send
  return updateAssignment(id, assignment.id, {
    ...(startChanged ? { startedAt: localInputToIso(values.startedAt) } : {}),
    ...(endChanged ? { endedAt: localInputToIso(values.endedAt) } : {}),
    expectedUpdatedAt: assignment.updatedAt,
  })
}

const onSubmit = handleSubmit(async values => {
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  saving.value = true
  try {
    const detail = await send(values)
    if (detail) emit('saved', detail)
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
    :description="t('batch.tank.sheetHint')"
    :submit-label="t('common.save')"
    :busy="saving"
    @submit="onSubmit"
  >
    <Field
      v-if="mode === 'transfer'"
      :label="t('batch.tank.from')"
      :error-key="errors.fromTankId"
      required
    >
      <template #default="{ id, errorId, hasError }">
        <Select
          :id="id"
          v-model="fromTankId"
          :options="heldOptions"
          :placeholder="t('batch.event.choose')"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field v-if="mode === 'add'" :label="t('batch.tank.tank')" :error-key="errors.tankId" required>
      <template #default="{ id, errorId, hasError }">
        <Select
          :id="id"
          v-model="tankId"
          :options="freeOptions"
          :placeholder="t('batch.event.choose')"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field v-if="mode === 'transfer'" :label="t('batch.tank.to')" :error-key="errors.toTankId" required>
      <template #default="{ id, errorId, hasError }">
        <Select
          :id="id"
          v-model="toTankId"
          :options="freeOptions"
          :placeholder="t('batch.event.choose')"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <p
      v-if="(mode === 'add' || mode === 'transfer') && freeOptions.length === 0"
      class="text-caption text-muted-foreground"
    >
      {{ t('batch.tank.noFree') }}
    </p>
    <Field :label="timeLabel" :error-key="errors.startedAt" required>
      <template #default="{ id, errorId, hasError }">
        <Input
          :id="id"
          v-model="startedAt"
          type="datetime-local"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
    <Field
      v-if="mode === 'edit'"
      :label="t('batch.tank.endedAt')"
      :hint="t('batch.tank.endedHint')"
      :error-key="errors.endedAt"
    >
      <template #default="{ id, errorId, hasError }">
        <Input
          :id="id"
          v-model="endedAt"
          type="datetime-local"
          :invalid="hasError"
          :error-id="errorId"
        />
      </template>
    </Field>
  </FormSheet>
</template>
