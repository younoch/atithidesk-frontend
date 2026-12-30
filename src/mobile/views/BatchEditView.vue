<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { toTypedSchema } from '@vee-validate/zod'
import { useForm } from 'vee-validate'

import Button from '@/shared/components/ui/Button.vue'
import BatchFormFields from '@/shared/components/batch/BatchFormFields.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import PageBody from '@/shared/components/layout/PageBody.vue'
import StateMessage from '@/shared/components/layout/StateMessage.vue'
import StickyActionBar from '@/shared/components/layout/StickyActionBar.vue'
import { ApiError } from '@/shared/api/apiError'
import { fetchBatch, updateBatch } from '@/shared/api/batchesApi'
import { errorMessageKey, fieldErrorKey } from '@/shared/api/errorKey'
import { useToast } from '@/shared/composables/useToast'
import { localInputToIso, toLocalInputValue } from '@/shared/lib/datetime'
import { batchSchema, type BatchDetail, type UpdateBatchInput } from '@/shared/schemas/batch.schema'
import { batchFormSchema, type BatchFormValues } from '@/shared/schemas/batchForm.schema'
import { useAuthStore } from '@/shared/stores/authStore'
import { useBatchStore } from '@/shared/stores/batchStore'

// Edits an active batch (Step 40e): code, source, start, starting count and stage. Online only.
// The batch is read fresh, and its `updatedAt` goes back as `expectedUpdatedAt`, so a change made
// elsewhere meanwhile answers 409 `stale_batch` instead of being overwritten. Only the fields
// that changed are sent.
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToast()
const batchStore = useBatchStore()

const id = computed(() => String(route.params.id))
const canUse = computed(() => auth.canUseOrganization && auth.hasPermission('batch:write'))

const batch = ref<BatchDetail | null>(null)
const loading = ref(false)
const errorKey = ref<string | null>(null)
const saving = ref(false)
let initialStartedAt = ''

const { errors, defineField, handleSubmit, resetForm, setFieldError } = useForm({
  validationSchema: toTypedSchema(batchFormSchema),
  initialValues: {
    code: '',
    source: '',
    startedAt: '',
    initialCount: '',
    initialStage: 'nauplius',
  },
})

const config = { validateOnModelUpdate: false }
const [code] = defineField('code', config)
const [source] = defineField('source', config)
const [startedAt] = defineField('startedAt', config)
const [initialCount] = defineField('initialCount', config)
const [initialStage] = defineField('initialStage', config)

function fillForm(next: BatchDetail): void {
  initialStartedAt = toLocalInputValue(new Date(next.startedAt))
  resetForm({
    values: {
      code: next.code,
      source: next.source,
      startedAt: initialStartedAt,
      initialCount: String(next.initialCount),
      initialStage: next.initialStage,
    },
  })
}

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
  loading.value = true
  errorKey.value = null
  try {
    if (!navigator.onLine) throw new ApiError('network')
    const next = await fetchBatch(id.value)
    batch.value = next
    fillForm(next)
  } catch (error) {
    errorKey.value = await failure(error)
  } finally {
    loading.value = false
  }
}

type FormField = keyof BatchFormValues

const FORM_FIELDS: ReadonlySet<string> = new Set<FormField>([
  'code',
  'source',
  'startedAt',
  'initialCount',
  'initialStage',
])

// Shows what the backend said next to the fields it named; otherwise a message.
function showError(error: ApiError): void {
  let shown = false
  for (const item of error.errors) {
    if (FORM_FIELDS.has(item.field)) {
      setFieldError(item.field as FormField, fieldErrorKey(item.field, item.code))
      shown = true
    }
  }
  if (error.code === 'code_taken') {
    setFieldError('code', 'api.errors.code_taken')
    shown = true
  }
  if (shown) return
  toast.error(errorMessageKey(error))
  // Somebody changed the batch meanwhile: read it again, so the next save has the right marker.
  if (error.code === 'stale_batch' || error.code === 'batch_closed') void load()
}

const onSubmit = handleSubmit(async values => {
  const current = batch.value
  if (!current) return
  const changes: Omit<UpdateBatchInput, 'expectedUpdatedAt'> = {
    ...(values.code && values.code !== current.code ? { code: values.code } : {}),
    ...(values.source !== current.source ? { source: values.source } : {}),
    ...(values.startedAt !== initialStartedAt
      ? { startedAt: localInputToIso(values.startedAt) }
      : {}),
    ...(Number(values.initialCount) !== current.initialCount
      ? { initialCount: Number(values.initialCount) }
      : {}),
    ...(values.initialStage !== current.initialStage
      ? { initialStage: batchSchema.shape.initialStage.parse(values.initialStage) }
      : {}),
  }
  if (Object.keys(changes).length === 0) {
    toast.info('batch.edit.noChanges')
    return
  }
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  saving.value = true
  try {
    const next = await updateBatch(current.id, { ...changes, expectedUpdatedAt: current.updatedAt })
    await batchStore.save(batchSchema.parse(next))
    toast.success('batch.edit.saved')
    void router.replace(`/m/batches/${current.id}`)
  } catch (error) {
    if (error instanceof ApiError && error.kind !== 'session_ended' && error.kind !== 'network') {
      showError(error)
    } else {
      const key = await failure(error)
      if (key) toast.error(key)
    }
  } finally {
    saving.value = false
  }
})

function cancel(): void {
  void router.replace(`/m/batches/${id.value}`)
}

onMounted(() => {
  if (canUse.value) void load()
})
</script>

<template>
  <StateMessage v-if="!canUse">{{ t('manage.noAccess') }}</StateMessage>
  <StateMessage v-else-if="errorKey">
    {{ t(errorKey) }}
    <template #action>
      <Button :disabled="loading" @click="load()">{{ t('manage.retry') }}</Button>
    </template>
  </StateMessage>
  <p v-else-if="!batch" class="text-center text-caption text-muted-foreground">
    {{ t('manage.loading') }}
  </p>
  <StateMessage v-else-if="batch.status !== 'active'">{{ t('batch.edit.closed') }}</StateMessage>
  <form v-else class="flex flex-1 flex-col justify-between" novalidate @submit.prevent="onSubmit">
    <PageBody>
      <FieldGrid :cols="1">
        <BatchFormFields
          v-model:code="code"
          v-model:source="source"
          v-model:started-at="startedAt"
          v-model:initial-count="initialCount"
          v-model:initial-stage="initialStage"
          :errors="errors"
          :code-hint="t('batch.edit.codeHint')"
        />
      </FieldGrid>
    </PageBody>
    <StickyActionBar>
      <Button type="submit" :disabled="saving">{{ t('common.save') }}</Button>
      <Button type="button" variant="red-outline" :disabled="saving" @click="cancel">
        {{ t('common.cancel') }}
      </Button>
    </StickyActionBar>
  </form>
</template>
