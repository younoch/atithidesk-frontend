<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import Field from '@/shared/components/ui/Field.vue'
import Input from '@/shared/components/ui/Input.vue'
import Select from '@/shared/components/ui/Select.vue'
import { BATCH_STAGES } from '@/shared/schemas/batch.schema'

// The fields of a batch that the new-batch and the edit-batch forms share. The form owns the
// values and the errors; this component only shows them.
const { t } = useI18n()

defineProps<{
  errors: Partial<Record<string, string | undefined>>
  codeHint: string
}>()

const code = defineModel<string | undefined>('code', { default: '' })
const source = defineModel<string | undefined>('source', { default: '' })
const startedAt = defineModel<string | undefined>('startedAt', { default: '' })
const initialCount = defineModel<string | undefined>('initialCount', { default: '' })
const initialStage = defineModel<string | undefined>('initialStage', { default: '' })

const stageOptions = computed(() =>
  BATCH_STAGES.map(stage => ({ label: t(`batch.stage.${stage}`), value: stage }))
)
</script>

<template>
  <Field :label="t('batch.code')" :hint="codeHint" :error-key="errors.code">
    <template #default="{ id, errorId, hasError }">
      <Input
        :id="id"
        v-model="code"
        autocomplete="off"
        :invalid="hasError"
        :error-id="errorId"
      />
    </template>
  </Field>
  <Field
    :label="t('batch.source')"
    :hint="t('batch.sourceHint')"
    :error-key="errors.source"
    required
  >
    <template #default="{ id, errorId, hasError }">
      <Input
        :id="id"
        v-model="source"
        autocomplete="off"
        :invalid="hasError"
        :error-id="errorId"
      />
    </template>
  </Field>
  <Field :label="t('batch.startedAt')" :error-key="errors.startedAt" required>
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
  <Field :label="t('batch.initialCount')" :error-key="errors.initialCount" required>
    <template #default="{ id, errorId, hasError }">
      <Input
        :id="id"
        v-model="initialCount"
        inputmode="numeric"
        autocomplete="off"
        :invalid="hasError"
        :error-id="errorId"
      />
    </template>
  </Field>
  <Field :label="t('batch.initialStage')" :error-key="errors.initialStage" required>
    <template #default="{ id, errorId, hasError }">
      <Select
        :id="id"
        v-model="initialStage"
        :options="stageOptions"
        :invalid="hasError"
        :error-id="errorId"
      />
    </template>
  </Field>
</template>
