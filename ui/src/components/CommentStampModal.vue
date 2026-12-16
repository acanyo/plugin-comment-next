<script lang="ts" setup>
import { Toast, VButton, VLoading, VModal, VSpace } from '@halo-dev/components';
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  type CommentModerationState,
  type CommentModerationTarget,
  updateCommentModeration,
} from '../api/comment-moderation';
import {
  type CommentStampConfigItem,
  fetchCustomCommentStamps,
  mergeCommentStampOptions,
  normalizeStampLabel,
  playStampSound,
  readStampSoundEnabled,
  resolveCommentStampVisual,
  writeStampSoundEnabled,
} from '../api/comment-stamps';

const props = defineProps<{
  targetType: CommentModerationTarget;
  targetName: string;
  currentStamp?: string;
  targetLabel?: string;
}>();

const emit = defineEmits<{
  close: [];
  updated: [state: CommentModerationState];
}>();

const visible = ref(false);
const loadingConfig = ref(false);
const configWarning = ref('');
const saving = ref(false);
const revoking = ref(false);
const errorMessage = ref('');
const customStamps = ref<CommentStampConfigItem[]>([]);
const failedImages = ref<Record<string, boolean>>({});
const soundEnabled = ref(readStampSoundEnabled());
const previewAnimateKey = ref(0);
const previewShouldAnimate = ref(false);

const normalizedCurrent = computed(() =>
  normalizeStampLabel(props.currentStamp)
);
const options = computed(() => mergeCommentStampOptions(customStamps.value));
const selectedLabel = ref(normalizedCurrent.value || '朕已阅');

const previewStamp = computed(() =>
  resolveCommentStampVisual(selectedLabel.value, customStamps.value)
);
const showPreviewImage = computed(() =>
  Boolean(
    previewStamp.value?.image && !failedImages.value[previewStamp.value.image]
  )
);
const isBusy = computed(() => saving.value || revoking.value);
const canSubmit = computed(
  () =>
    !isBusy.value &&
    Boolean(selectedLabel.value) &&
    options.value.some((item) => item.label === selectedLabel.value) &&
    selectedLabel.value !== normalizedCurrent.value
);

let closeTimer: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  nextTick(() => {
    visible.value = true;
  });
  void loadCustomStamps();
});

onBeforeUnmount(() => {
  if (closeTimer) {
    clearTimeout(closeTimer);
  }
});

async function loadCustomStamps() {
  loadingConfig.value = true;
  configWarning.value = '';
  try {
    customStamps.value = await fetchCustomCommentStamps();
    const firstOption = options.value[0];
    if (
      !options.value.some((item) => item.label === selectedLabel.value) &&
      firstOption
    ) {
      selectedLabel.value = firstOption.label;
    }
  } catch (error) {
    console.error('Failed to load custom comment stamps', error);
    configWarning.value = '自定义印章配置加载失败，已显示默认印章。';
  } finally {
    loadingConfig.value = false;
  }
}

function selectOption(label: string) {
  if (isBusy.value) {
    return;
  }
  selectedLabel.value = label;
  errorMessage.value = '';
  previewShouldAnimate.value = true;
  previewAnimateKey.value += 1;
}

function toggleSound() {
  soundEnabled.value = !soundEnabled.value;
  writeStampSoundEnabled(soundEnabled.value);
}

function handleImageError(url: string) {
  failedImages.value = { ...failedImages.value, [url]: true };
}

async function submitStamp() {
  if (!canSubmit.value) {
    return;
  }
  saving.value = true;
  errorMessage.value = '';
  try {
    const state = await updateCommentModeration(
      props.targetType,
      props.targetName,
      { stamp: selectedLabel.value }
    );
    previewShouldAnimate.value = true;
    previewAnimateKey.value += 1;
    if (soundEnabled.value) {
      playStampSound();
    }
    emit('updated', state);
    Toast.success(`已盖章「${state.stamp || selectedLabel.value}」`);
    requestClose();
  } catch (error) {
    console.error(error);
    errorMessage.value = extractErrorMessage(
      error,
      '盖章失败，请检查权限或印章设置后重试。'
    );
    Toast.error(errorMessage.value);
  } finally {
    saving.value = false;
  }
}

async function revokeStamp() {
  if (isBusy.value || !normalizedCurrent.value) {
    return;
  }
  revoking.value = true;
  errorMessage.value = '';
  try {
    const state = await updateCommentModeration(
      props.targetType,
      props.targetName,
      { stamp: '' }
    );
    emit('updated', state);
    Toast.success('已撤回印章');
    requestClose();
  } catch (error) {
    console.error(error);
    errorMessage.value = extractErrorMessage(
      error,
      '撤回印章失败，请稍后重试。'
    );
    Toast.error(errorMessage.value);
  } finally {
    revoking.value = false;
  }
}

function extractErrorMessage(error: unknown, fallback: string): string {
  const maybeAxios = error as {
    response?: { data?: { detail?: string; title?: string; message?: string } };
    message?: string;
  };
  return (
    maybeAxios?.response?.data?.detail ||
    maybeAxios?.response?.data?.title ||
    maybeAxios?.response?.data?.message ||
    fallback
  );
}

function requestClose() {
  if (!visible.value) {
    return;
  }
  visible.value = false;
  closeTimer = setTimeout(() => emit('close'), 220);
}

function handleModalClosed() {
  if (closeTimer) {
    clearTimeout(closeTimer);
    closeTimer = undefined;
  }
  emit('close');
}
</script>

<template>
  <VModal
    v-model:visible="visible"
    title="博主翻牌印章"
    :width="560"
    @close="handleModalClosed"
  >
    <div class=":uno: flex flex-col gap-4">
      <div
        class=":uno: flex flex-wrap items-center justify-between gap-2 rounded border border-solid border-gray-200 bg-gray-50 px-3 py-2 text-xs leading-5 text-gray-600"
      >
        <span>
          {{
            targetLabel ||
              (targetType === 'reply' ? '为当前回复盖上博主翻牌印章' : '为当前评论盖上博主翻牌印章')
          }}
        </span>
        <span
          v-if="normalizedCurrent"
          class=":uno: inline-flex items-center rounded bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700"
        >
          当前：{{ normalizedCurrent }}
        </span>
      </div>

      <div class="comment-next-stamp-preview-stage">
        <div class="comment-next-stamp-preview-meta">
          <span class=":uno: text-xs font-medium text-gray-500">盖章效果预览</span>
          <button
            type="button"
            class="comment-next-stamp-sound-toggle"
            :aria-pressed="soundEnabled"
            @click="toggleSound"
          >
            <span>{{ soundEnabled ? '盖章音效：开' : '盖章音效：关' }}</span>
          </button>
        </div>

        <div class="comment-next-stamp-preview-canvas">
          <div
            v-if="previewStamp"
            :key="previewAnimateKey"
            class="comment-next-console-stamp"
            :class="{
              'comment-next-console-stamp-animate': previewShouldAnimate,
              'comment-next-console-stamp-image-mode': showPreviewImage,
            }"
            role="img"
            :aria-label="`印章预览：${previewStamp.label}`"
          >
            <img
              v-if="showPreviewImage && previewStamp.image"
              class="comment-next-console-stamp-image"
              :src="previewStamp.image"
              :alt="previewStamp.label"
              loading="lazy"
              decoding="async"
              referrerpolicy="no-referrer"
              @error="handleImageError(previewStamp.image)"
            />
            <span v-else class="comment-next-console-stamp-seal">
              {{ previewStamp.label }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="loadingConfig" class=":uno: py-2">
        <VLoading />
      </div>

      <div
        v-if="configWarning"
        class=":uno: rounded border border-solid border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
        role="status"
      >
        {{ configWarning }}
      </div>

      <div class=":uno: flex flex-col gap-2">
        <div class=":uno: flex items-center justify-between text-xs text-gray-500">
          <span>选择印章（可在插件设置「互动与徽章」添加自定义印章或图片，限 12 字）</span>
        </div>

        <div
          class=":uno: grid grid-cols-2 gap-2.5 sm:grid-cols-3"
          role="radiogroup"
          aria-label="翻牌印章列表"
        >
          <button
            v-for="option in options"
            :key="option.label"
            type="button"
            role="radio"
            :aria-checked="selectedLabel === option.label"
            :disabled="isBusy"
            class="comment-next-stamp-option-card"
            :class="{
              'comment-next-stamp-option-card-active': selectedLabel === option.label,
            }"
            @click="selectOption(option.label)"
          >
            <span class="comment-next-stamp-option-visual">
              <img
                v-if="option.image && !failedImages[option.image]"
                class="comment-next-stamp-option-img"
                :src="option.image"
                :alt="option.label"
                loading="lazy"
                decoding="async"
                referrerpolicy="no-referrer"
                @error="handleImageError(option.image)"
              />
              <span v-else class="comment-next-stamp-option-mini-seal">
                {{ option.label }}
              </span>
            </span>
            <span class="comment-next-stamp-option-footer">
              <span class="comment-next-stamp-option-label">{{ option.label }}</span>
              <span v-if="!option.preset" class="comment-next-stamp-option-tag">自定义</span>
            </span>
          </button>
        </div>
      </div>

      <div
        v-if="errorMessage"
        class=":uno: rounded border border-solid border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        role="alert"
      >
        {{ errorMessage }}
      </div>
    </div>

    <template #footer>
      <div class=":uno: flex w-full flex-wrap items-center justify-between gap-2">
        <div>
          <VButton
            v-if="normalizedCurrent"
            type="danger"
            :loading="revoking"
            :disabled="saving"
            @click="revokeStamp"
          >
            撤回印章
          </VButton>
        </div>
        <VSpace>
          <VButton type="secondary" :disabled="isBusy" @click="requestClose">
            取消
          </VButton>
          <VButton
            type="primary"
            :disabled="!canSubmit"
            :loading="saving"
            @click="submitStamp"
          >
            {{ normalizedCurrent ? '更换印章' : '确认盖章' }}
          </VButton>
        </VSpace>
      </div>
    </template>
  </VModal>
</template>

<style scoped>
.comment-next-stamp-preview-stage {
  border: 1px solid #e5e7eb;
  border-radius: 0.5rem;
  background: linear-gradient(180deg, #fafafa 0%, #f5f5f4 100%);
  padding: 0.75rem 0.875rem;
}

.comment-next-stamp-preview-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}

.comment-next-stamp-sound-toggle {
  border: 1px solid #d1d5db;
  border-radius: 0.375rem;
  background: #ffffff;
  color: #4b5563;
  padding: 0.1875rem 0.5rem;
  font-size: 0.75rem;
  line-height: 1.4;
  cursor: pointer;
  transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
}

.comment-next-stamp-sound-toggle:hover {
  border-color: #9ca3af;
  color: #111827;
}

.comment-next-stamp-sound-toggle:focus-visible,
.comment-next-stamp-option-card:focus-visible {
  outline: 2px solid #dc2626;
  outline-offset: 2px;
}

.comment-next-stamp-preview-canvas {
  display: flex;
  min-height: 4.5rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.375rem;
  background: radial-gradient(circle at center, rgb(184 50 44 / 0.05), transparent 70%);
}

.comment-next-console-stamp {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transform: rotate(-2.5deg);
  user-select: none;
}

.comment-next-console-stamp-seal {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: 15rem;
  padding: 0.25rem 0.75rem;
  border: 2px solid rgb(184 50 44 / 0.65);
  border-radius: 0.375rem;
  background: rgb(184 50 44 / 0.06);
  color: #b8322c;
  box-shadow: inset 0 0 0 1px rgb(184 50 44 / 0.24);
  font-size: 0.9375rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  line-height: 1.3;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.comment-next-console-stamp-image {
  display: block;
  width: auto;
  max-width: 8rem;
  height: 2.5rem;
  object-fit: contain;
}

.comment-next-console-stamp-animate {
  animation: comment-next-console-stamp-press 360ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.comment-next-stamp-option-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  min-height: 4.75rem;
  padding: 0.625rem 0.5rem;
  border: 1px solid #e5e7eb;
  border-radius: 0.5rem;
  background: #ffffff;
  color: #1f2937;
  cursor: pointer;
  text-align: center;
  transition: border-color 140ms ease, background-color 140ms ease, box-shadow 140ms ease;
}

.comment-next-stamp-option-card:hover:not(:disabled) {
  border-color: rgb(184 50 44 / 0.45);
  background: rgb(184 50 44 / 0.03);
}

.comment-next-stamp-option-card-active {
  border-color: #b8322c;
  background: rgb(184 50 44 / 0.05);
  box-shadow: 0 0 0 1px rgb(184 50 44 / 0.35);
}

.comment-next-stamp-option-card:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.comment-next-stamp-option-visual {
  display: flex;
  min-height: 2rem;
  align-items: center;
  justify-content: center;
}

.comment-next-stamp-option-img {
  display: block;
  width: auto;
  max-width: 5.5rem;
  height: 1.75rem;
  object-fit: contain;
}

.comment-next-stamp-option-mini-seal {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  padding: 0.125rem 0.4375rem;
  border: 1.25px solid rgb(184 50 44 / 0.5);
  border-radius: 0.25rem;
  background: rgb(184 50 44 / 0.055);
  color: #b8322c;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  transform: rotate(-2deg);
}

.comment-next-stamp-option-footer {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
}

.comment-next-stamp-option-label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.75rem;
  color: #4b5563;
}

.comment-next-stamp-option-tag {
  flex: none;
  border-radius: 0.25rem;
  background: #f3f4f6;
  color: #6b7280;
  padding: 0 0.25rem;
  font-size: 0.625rem;
  line-height: 1.4;
}

@keyframes comment-next-console-stamp-press {
  0% {
    opacity: 0;
    transform: scale(1.58) rotate(-12deg) translateY(-0.3rem);
  }
  60% {
    opacity: 1;
    transform: scale(0.95) rotate(-1.5deg) translateY(0.04rem);
  }
  100% {
    opacity: 1;
    transform: scale(1) rotate(-2.5deg) translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .comment-next-console-stamp-animate {
    animation: none;
  }

  .comment-next-stamp-sound-toggle,
  .comment-next-stamp-option-card {
    transition: none;
  }
}
</style>
