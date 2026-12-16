<script setup lang="ts">
/**
 * U11 · Conversazione (chat base, solo testo): intestazione con la persona, messaggi a bolle raggruppati per giorno
 * (i miei a destra), barra di scrittura. Invio per inviare, Maiusc+Invio per andare a capo.
 * I messaggi nuovi arrivano dal WebSocket (store `chat`); `role="log"` li fa leggere ai lettori di schermo.
 */
import Avatar from 'primevue/avatar';
import Button from 'primevue/button';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import Textarea from 'primevue/textarea';
import { computed, nextTick, onUnmounted, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import arrowIcon from '@/assets/icons/arrow-right.svg';
import sendIcon from '@/assets/icons/send.svg';
import { type ChatMessage, type Conversation, getConversation, getMessages, markConversationRead, MESSAGE_MAX_LENGTH, sendMessage } from '@/api/chat';
import { ApiError } from '@/api/client';
import AvailabilityDot from '@/components/AvailabilityDot.vue';
import MaskIcon from '@/components/layout/MaskIcon.vue';
import { useAuthStore } from '@/stores/auth';
import { useChatStore } from '@/stores/chat';
import { clockTime, groupByDay, messageText } from './format';

const props = defineProps<{ conversationId: string }>();
const emit = defineEmits<{ read: [] }>();
const { t, te } = useI18n();
const auth = useAuthStore();
const chat = useChatStore();
const id = useId();

const conversation = ref<Conversation | null>(null);
const messages = ref<ChatMessage[]>([]);
const nextCursor = ref<string | null>(null);
const loading = ref(true);
const loadingOlder = ref(false);
const error = ref<string | null>(null);
const draft = ref('');
const sending = ref(false);
const sendError = ref<string | null>(null);
const scroller = ref<HTMLElement | null>(null);

const other = computed(() => conversation.value?.other);
const name = computed(() => (other.value ? `${other.value.firstName} ${other.value.lastName}` : ''));
const initials = computed(() => (other.value ? `${other.value.firstName[0] ?? ''}${other.value.lastName[0] ?? ''}`.toUpperCase() : ''));
const groups = computed(() => groupByDay(messages.value, t));

function errorText(e: unknown, fallback: string) {
  const key = e instanceof ApiError && e.codes[0] ? `chat.errors.${e.codes[0]}` : '';
  return te(key) ? t(key) : t(fallback);
}

async function scrollToBottom() {
  await nextTick();
  if (scroller.value) scroller.value.scrollTop = scroller.value.scrollHeight;
}

function markRead() {
  markConversationRead(props.conversationId)
    .then(() => {
      emit('read');
      void chat.refreshCount();
    })
    .catch(() => {
      // Se non riesce, la chat resta "non letta": nessun danno.
    });
}

async function load() {
  loading.value = true;
  error.value = null;
  try {
    const [c, page] = await Promise.all([getConversation(props.conversationId), getMessages(props.conversationId)]);
    conversation.value = c;
    messages.value = page.items;
    nextCursor.value = page.nextCursor;
    markRead();
  } catch (e) {
    error.value = errorText(e, 'chat.errors.load');
  } finally {
    loading.value = false;
  }
  await scrollToBottom();
}

/** Messaggi precedenti, tenendo fermo quello che si sta leggendo. */
async function loadOlder() {
  if (!nextCursor.value) return;
  loadingOlder.value = true;
  try {
    const before = scroller.value?.scrollHeight ?? 0;
    const page = await getMessages(props.conversationId, nextCursor.value);
    messages.value = [...page.items, ...messages.value];
    nextCursor.value = page.nextCursor;
    await nextTick();
    if (scroller.value) scroller.value.scrollTop += scroller.value.scrollHeight - before;
  } catch (e) {
    error.value = errorText(e, 'chat.errors.load');
  } finally {
    loadingOlder.value = false;
  }
}

function add(message: ChatMessage) {
  if (messages.value.some((m) => m.id === message.id)) return false;
  messages.value = [...messages.value, message];
  void scrollToBottom();
  return true;
}

async function send() {
  const body = draft.value.trim();
  if (!body || sending.value) return;
  sending.value = true;
  sendError.value = null;
  try {
    add(await sendMessage(props.conversationId, body));
    draft.value = '';
  } catch (e) {
    sendError.value = errorText(e, 'chat.errors.send');
    if (e instanceof ApiError && e.codes[0] === 'CHAT_USER_NOT_ACTIVE' && conversation.value) {
      conversation.value = { ...conversation.value, canWrite: false };
    }
  } finally {
    sending.value = false;
  }
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    void send();
  }
}

const stopListening = chat.onMessage((message) => {
  if (message.conversationId !== props.conversationId) return;
  if (add(message) && message.senderId !== auth.user?.id) markRead();
});
onUnmounted(stopListening);

watch(() => props.conversationId, load, { immediate: true });
</script>

<template>
  <section class="thread" :aria-busy="loading">
    <header v-if="other" class="head">
      <RouterLink :to="{ name: 'chat' }" class="back" :aria-label="t('chat.back')">
        <MaskIcon :src="arrowIcon" :size="20" class="back-icon" />
      </RouterLink>
      <RouterLink :to="{ name: 'user-profile', params: { id: other.id } }" class="who nido-name-link">
        <span class="avatar">
          <Avatar v-if="other.avatarUrl" :image="other.avatarUrl" shape="circle" aria-hidden="true" />
          <Avatar v-else :label="initials" shape="circle" aria-hidden="true" />
          <AvailabilityDot class="dot" :value="other.availability" />
        </span>
        <span>
          <h2>
            {{ name }}
            <span v-if="other.role === 'DOCENTE'" class="teacher">{{ t('userChip.teacher') }}</span>
          </h2>
          <span class="status">{{ t(`availability.${other.availability}`) }}</span>
        </span>
      </RouterLink>
    </header>

    <div ref="scroller" class="scroller">
      <ProgressSpinner v-if="loading" class="spinner" stroke-width="4" :aria-label="t('chat.loading')" />
      <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
      <template v-else>
        <Button
          v-if="nextCursor"
          :label="t('chat.older')"
          severity="secondary"
          text
          size="small"
          class="older"
          :loading="loadingOlder"
          @click="loadOlder"
        />
        <div role="log" aria-live="polite" :aria-label="t('chat.messagesLabel', { name })" class="log">
          <section v-for="group in groups" :key="group.key" class="day">
            <p class="day-label">{{ group.label }}</p>
            <ul>
              <li
                v-for="m in group.messages"
                :key="m.id"
                class="bubble"
                :class="{ mine: m.senderId === auth.user?.id, muted: m.status !== 'VISIBILE' }"
              >
                <p class="body">{{ messageText(m, t) }}</p>
                <time class="time" :datetime="m.createdAt">{{ clockTime(m.createdAt) }}</time>
              </li>
            </ul>
          </section>
        </div>
      </template>
    </div>

    <footer v-if="conversation" class="compose">
      <Message v-if="!conversation.canWrite" severity="warn" :closable="false" class="blocked">{{ t('chat.cannotWrite') }}</Message>
      <form v-else class="form" @submit.prevent="send">
        <label :for="`${id}-field`" class="sr-only">{{ t('chat.fieldLabel', { name }) }}</label>
        <Textarea
          :id="`${id}-field`"
          v-model="draft"
          :placeholder="t('chat.placeholder')"
          :maxlength="MESSAGE_MAX_LENGTH"
          :aria-describedby="`${id}-hint`"
          rows="1"
          auto-resize
          class="field"
          @keydown="onKeydown"
        />
        <span :id="`${id}-hint`" class="sr-only">{{ t('chat.hint') }}</span>
        <button type="submit" class="send" :disabled="sending || !draft.trim()" :aria-label="t('chat.send')">
          <MaskIcon :src="sendIcon" :size="20" />
        </button>
      </form>
      <small v-if="sendError" class="error" role="alert">{{ sendError }}</small>
    </footer>
  </section>
</template>

<style scoped>
.thread {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--nido-border);
}
.back {
  display: inline-flex;
  padding: 10px;
  border-radius: var(--nido-radius-field);
  color: var(--nido-text);
}
.back-icon {
  transform: rotate(180deg);
}
.who {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}
.avatar {
  position: relative;
  flex: none;
}
.dot {
  position: absolute;
  right: -2px;
  bottom: -2px;
}
h2 {
  margin: 0;
  font-size: var(--nido-fs-lg);
  font-weight: 700;
}
.teacher {
  margin-left: 6px;
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--nido-violet-soft);
  color: var(--nido-violet-text);
  font-size: var(--nido-fs-2xs);
  font-weight: 600;
  vertical-align: middle;
}
.status {
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-sm);
  font-weight: 400;
}
.scroller {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 16px;
}
.spinner {
  display: block;
  width: 40px;
  height: 40px;
  margin: 32px auto;
}
.older {
  display: flex;
  margin: 0 auto 8px;
}
.day-label {
  width: fit-content;
  margin: 12px auto;
  padding: 2px 10px;
  border-radius: var(--nido-radius-pill);
  background: var(--nido-surface-raised);
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-xs);
}
ul {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.bubble {
  align-self: flex-start;
  max-width: min(75%, 36rem);
  padding: 10px 12px 6px;
  border: 1px solid var(--nido-border-strong);
  border-radius: 16px;
  border-bottom-left-radius: 4px;
  background: var(--nido-surface-raised);
}
.bubble.mine {
  align-self: flex-end;
  border-color: transparent;
  border-radius: 16px;
  border-bottom-right-radius: 4px;
  background: var(--nido-accent);
  color: var(--nido-on-accent);
}
.body {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.bubble.muted .body {
  color: var(--nido-text-subtle);
  font-style: italic;
}
.time {
  display: block;
  margin-top: 4px;
  color: var(--nido-text-subtle);
  font-size: var(--nido-fs-2xs);
}
.mine .time {
  color: var(--nido-on-accent);
  opacity: 0.8;
}
.compose {
  padding: 12px 16px;
  border-top: 1px solid var(--nido-border);
}
.form {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.field {
  flex: 1;
  max-height: 8.5rem;
  border-radius: 20px;
  resize: none;
}
.send {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 50%;
  background: var(--nido-accent);
  color: var(--nido-on-accent);
  cursor: pointer;
}
.send:hover:not(:disabled) {
  background: var(--nido-accent-hover);
}
.send:disabled {
  opacity: 0.5;
  cursor: default;
}
.send:focus-visible {
  outline: none;
  box-shadow: var(--nido-focus-ring);
}
.error {
  display: block;
  margin-top: 6px;
  color: var(--nido-danger-text);
  font-size: var(--nido-fs-sm);
}
@media (min-width: 48rem) {
  .back {
    display: none;
  }
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
