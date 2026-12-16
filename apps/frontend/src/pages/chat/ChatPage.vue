<script setup lang="ts">
/**
 * U10/U11 · Chat (extra, versione base: solo testo tra due persone).
 * Desktop: lista a sinistra e conversazione a destra. Mobile: /chat è la lista, /chat/:id la conversazione.
 * La lista si aggiorna quando arriva un messaggio (WebSocket) e quando una chat viene letta.
 */
import Message from 'primevue/message';
import { computed, onUnmounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { type Conversation, listConversations } from '@/api/chat';
import ConversationList from '@/components/chat/ConversationList.vue';
import ConversationThread from '@/components/chat/ConversationThread.vue';
import { useChatStore } from '@/stores/chat';

const { t } = useI18n();
const route = useRoute();
const chat = useChatStore();

const conversations = ref<Conversation[]>([]);
const loaded = ref(false);
const error = ref(false);
const activeId = computed(() => (route.name === 'chat-thread' ? (route.params.id as string) : undefined));

async function load() {
  try {
    conversations.value = await listConversations();
    error.value = false;
  } catch {
    error.value = true;
  } finally {
    loaded.value = true;
  }
}

void load();
onUnmounted(chat.onMessage(() => void load()));
</script>

<template>
  <div class="chat" :class="{ 'has-thread': !!activeId }">
    <aside class="list-pane">
      <h1>{{ t('chat.title') }}</h1>
      <Message v-if="error" severity="error" :closable="false">{{ t('chat.errors.load') }}</Message>
      <ConversationList v-else-if="loaded" :conversations="conversations" :active-id="activeId" />
    </aside>
    <div class="thread-pane">
      <ConversationThread v-if="activeId" :key="activeId" :conversation-id="activeId" @read="load" />
      <p v-else class="choose">{{ t('chat.choose') }}</p>
    </div>
  </div>
</template>

<style scoped>
.chat {
  padding: 16px;
}
h1 {
  margin: 4px 4px 12px;
  font-size: var(--nido-fs-xl);
}
.has-thread {
  padding: 0;
}
.has-thread .list-pane,
.chat:not(.has-thread) .thread-pane {
  display: none;
}
/* Mobile, conversazione aperta: occupa lo schermo sotto la barra in alto, il campo resta in fondo. */
.has-thread .thread-pane {
  height: calc(100dvh - var(--nido-topbar-height, 61px));
}
@media (min-width: 48rem) {
  .chat,
  .has-thread {
    display: grid;
    grid-template-columns: 360px 1fr;
    gap: 20px;
    max-width: 75rem;
    height: calc(100dvh - var(--nido-topbar-height, 69px));
    margin: 0 auto;
    padding: 24px 32px;
  }
  .has-thread .list-pane,
  .chat:not(.has-thread) .thread-pane {
    display: flex;
  }
  .list-pane,
  .thread-pane {
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
    border: 1px solid var(--nido-border);
    border-radius: var(--nido-radius-card);
    background: var(--nido-surface);
  }
  .list-pane {
    padding: 16px 12px;
    overflow-y: auto;
  }
  .has-thread .thread-pane {
    height: auto;
  }
  .choose {
    margin: auto;
    max-width: 22rem;
    color: var(--nido-text-muted);
    text-align: center;
  }
}
</style>
