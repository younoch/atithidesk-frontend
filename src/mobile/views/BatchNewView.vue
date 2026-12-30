<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { toTypedSchema } from '@vee-validate/zod'
import { useForm } from 'vee-validate'

import Button from '@/shared/components/ui/Button.vue'
import Switch from '@/shared/components/ui/Switch.vue'
import BatchFormFields from '@/shared/components/batch/BatchFormFields.vue'
import FieldGrid from '@/shared/components/layout/FieldGrid.vue'
import PageBody from '@/shared/components/layout/PageBody.vue'
import StateMessage from '@/shared/components/layout/StateMessage.vue'
import StickyActionBar from '@/shared/components/layout/StickyActionBar.vue'
import { ApiError } from '@/shared/api/apiError'
import { createBatch } from '@/shared/api/batchesApi'
import { errorMessageKey, fieldErrorKey } from '@/shared/api/errorKey'
import { useToast } from '@/shared/composables/useToast'
import { localInputToIso, toLocalInputValue } from '@/shared/lib/datetime'
import { batchSchema } from '@/shared/schemas/batch.schema'
import { batchFormSchema, type BatchFormValues } from '@/shared/schemas/batchForm.schema'
import { useAuthStore } from '@/shared/stores/authStore'
import { useBatchStore } from '@/shared/stores/batchStore'
import { useTankStore } from '@/shared/stores/tankStore'

// A new batch (Step 40d). Online only. A tank that another batch holds is shown but cannot be
// chosen; the answer of the server (409 `tank_occupied`) is handled too, because the copy of the
// list can be a few minutes old.
const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const toast = useToast()
const batchStore = useBatchStore()
const tankStore = useTankStore()

const canUse = computed(() => auth.canUseOrganization && auth.hasPermission('batch:write'))
const saving = ref(false)
const selectedTankIds = ref<string[]>([])
const tanksErrorKey = ref<string | null>(null)

const { errors, defineField, handleSubmit, setFieldError } = useForm({
  validationSchema: toTypedSchema(batchFormSchema),
  initialValues: {
    code: '',
    source: '',
    startedAt: toLocalInputValue(),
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

function holderCode(tankId: string): string | undefined {
  return batchStore.holderOf(tankId)?.code
}

function tankLabel(tankId: string, name: string): string {
  const holder = holderCode(tankId)
  return holder ? t('batch.tankTaken', { name, code: holder }) : name
}

function isSelected(tankId: string): boolean {
  return selectedTankIds.value.includes(tankId)
}

function toggle(tankId: string, on: boolean): void {
  tanksErrorKey.value = null
  selectedTankIds.value = on
    ? [...selectedTankIds.value, tankId]
    : selectedTankIds.value.filter(id => id !== tankId)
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
    if (item.field === 'tankIds') {
      tanksErrorKey.value = fieldErrorKey('tankIds', item.code)
      shown = true
    } else if (FORM_FIELDS.has(item.field)) {
      setFieldError(item.field as FormField, fieldErrorKey(item.field, item.code))
      shown = true
    }
  }
  if (error.code === 'code_taken') {
    setFieldError('code', 'api.errors.code_taken')
    shown = true
  } else if (error.code === 'tank_occupied') {
    tanksErrorKey.value = 'api.errors.tank_occupied'
    // The copy of the list was old: read it again so the taken tank shows who holds it.
    void batchStore.load(true).catch(() => undefined)
    shown = true
  }
  if (!shown) toast.error(errorMessageKey(error))
}

const onSubmit = handleSubmit(async values => {
  tanksErrorKey.value = null
  if (selectedTankIds.value.length === 0) {
    tanksErrorKey.value = 'batch.tanksRequired'
    return
  }
  if (!navigator.onLine) {
    toast.error('manage.needsInternet')
    return
  }
  saving.value = true
  try {
    const detail = await createBatch({
      ...(values.code ? { code: values.code } : {}),
      source: values.source,
      startedAt: localInputToIso(values.startedAt),
      initialCount: Number(values.initialCount),
      initialStage: values.initialStage,
      tankIds: selectedTankIds.value,
    })
    await batchStore.save(batchSchema.parse(detail))
    toast.success('batch.created')
    void router.replace('/m/batches')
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

function cancel(): void {
  void router.replace('/m/batches')
}

// The list copy tells which tanks are taken; a failure here only means the copy is old.
onMounted(() => {
  void batchStore.load().catch(() => undefined)
})
</script>

<template>
  <StateMessage v-if="!canUse">{{ t('manage.noAccess') }}</StateMessage>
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
          :code-hint="t('batch.codeHint')"
        />
        <div>
          <p class="text-label font-medium text-foreground">{{ t('batch.tanks') }}</p>
          <p class="text-caption text-muted-foreground">{{ t('batch.tanksHint') }}</p>
        </div>
        <p
          v-if="tankStore.activeTanks.length === 0"
          class="text-caption text-muted-foreground"
        >
          {{ t('batch.tanksNone') }}
        </p>
        <Switch
          v-for="tank in tankStore.activeTanks"
          :key="tank.id"
          :model-value="isSelected(tank.id)"
          :label="tankLabel(tank.id, tank.name)"
          :disabled="holderCode(tank.id) !== undefined"
          @update:model-value="toggle(tank.id, $event)"
        />
        <p v-if="tanksErrorKey" role="alert" class="text-caption text-danger">
          {{ t(tanksErrorKey) }}
        </p>
      </FieldGrid>
    </PageBody>
    <StickyActionBar>
      <Button type="submit" :disabled="saving">{{ t('manage.create') }}</Button>
      <Button type="button" variant="secondary" :disabled="saving" @click="cancel">
        {{ t('common.cancel') }}
      </Button>
    </StickyActionBar>
  </form>
</template>