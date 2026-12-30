<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import Sheet from '@/shared/components/ui/Sheet.vue'
import TemporaryPasswordCard from '@/shared/components/TemporaryPasswordCard.vue'

// Shows a temporary password once (a new user or a reset), with a copy button. The parent holds
// the password only while this is open and drops it when it closes.
const { t } = useI18n()

defineProps<{ title: string; hint: string; username: string; password: string }>()
const open = defineModel<boolean>('open', { required: true })
</script>

<template>
  <Sheet
    v-model:open="open"
    :title="t('superAdmin.org.passwordSheetTitle')"
    :description="hint"
    content-class="h-auto max-h-[90%] overflow-y-auto"
  >
    <template #trigger>
      <span class="hidden" aria-hidden="true" />
    </template>
    <TemporaryPasswordCard
      :title="title"
      :hint="hint"
      :username="username"
      :password="password"
      @done="open = false"
    />
  </Sheet>
</template>
