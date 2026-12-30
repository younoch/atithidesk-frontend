<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import Button from '@/shared/components/ui/Button.vue'
import Sheet from '@/shared/components/ui/Sheet.vue'
import { formatReadingTime } from '@/shared/lib/datetime'
import type { SessionLimit } from '@/shared/lib/sessionLimit'

// Shown at login when the account is signed in on as many devices as it may be: the user picks
// the device to sign out. The parent repeats the login with the chosen session.
const { t, locale } = useI18n()

defineProps<{ limit: SessionLimit; busy?: boolean }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ choose: [sessionId: string] }>()
</script>

<template>
  <Sheet
    v-model:open="open"
    :title="t('auth.login.limit.title')"
    :description="t('auth.login.limit.message', { limit: limit.limit ?? 3 })"
    content-class="h-auto max-h-[90%] overflow-y-auto"
  >
    <template #trigger>
      <span class="hidden" aria-hidden="true" />
    </template>
    <p class="text-caption text-muted-foreground">{{ t('auth.login.limit.note') }}</p>
    <ul class="flex flex-col gap-s-2">
      <li v-for="session in limit.sessions" :key="session.id">
        <Button
          type="button"
          variant="secondary"
          class="w-full"
          :disabled="busy"
          @click="emit('choose', session.id)"
        >
          <span class="flex flex-col items-start text-left">
            <span class="text-body font-medium [overflow-wrap:anywhere]">
              {{ session.deviceName || t('auth.login.limit.unknownDevice') }}
            </span>
            <span v-if="session.lastUsedAt" class="text-caption text-muted-foreground">
              {{ t('auth.login.limit.lastUsed', { time: formatReadingTime(session.lastUsedAt, locale) }) }}
            </span>
          </span>
        </Button>
      </li>
    </ul>
    <Button type="button" variant="red-outline" class="w-full" :disabled="busy" @click="open = false">
      {{ t('common.cancel') }}
    </Button>
  </Sheet>
</template>
