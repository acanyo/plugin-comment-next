<script lang="ts" setup>
import { VButton } from '@halo-dev/components';
import { events, utils } from '@halo-dev/ui-shared';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import {
  getIpLocationBackfillStatus,
  type IpLocationBackfillState,
  type IpLocationBackfillStatus,
  startIpLocationBackfill,
} from '../api/ip-location-backfill';

const canBackfill = utils.permission.has(['*']);
const status = ref<IpLocationBackfillStatus>();
const starting = ref(false);
const statusUnavailable = ref(false);
const running = computed(() => status.value?.progress.state === 'RUNNING');
const canStart = computed(
  () => status.value?.lookupEnabled && !running.value && !starting.value
);

const stateLabels: Record<IpLocationBackfillState, string> = {
  IDLE: '',
  RUNNING: '正在后台补查…',
  COMPLETED: '补查完成',
  STOPPED: '属地查询已关闭，补查已停止',
  FAILED: '补查中断，可重新运行以处理剩余记录',
};

const counts = computed(() => {
  const progress = status.value?.progress;
  if (!progress || progress.state === 'IDLE') return [];
  const { saved, skipped, unresolved, failed } = progress;
  return [
    { label: '已检查', value: saved + skipped + unresolved + failed },
    { label: '已补齐', value: saved },
    { label: '已跳过', value: skipped },
    { label: '未查到', value: unresolved },
    { label: '处理失败', value: failed },
  ];
});

let pollTimer: number | undefined;
let latestRequest = 0;

function handleConfigSaved({
  group,
  pluginName,
}: {
  group: string;
  pluginName: string;
}) {
  if (
    group === 'avatar' &&
    pluginName === 'PluginCommentNext' &&
    !starting.value
  ) {
    // The server's plugin setting cache updates after Halo saves the form.
    void syncStatus(false, 4);
  }
}

onMounted(() => {
  if (!canBackfill) return;
  events.on('core:plugin:configMap:updated', handleConfigSaved);
  void syncStatus();
});

onBeforeUnmount(() => {
  events.off('core:plugin:configMap:updated', handleConfigSaved);
  window.clearTimeout(pollTimer);
  latestRequest += 1;
});

async function syncStatus(start = false, checksAfterSave = 0) {
  if (start && !canStart.value) return;
  const request = ++latestRequest;
  window.clearTimeout(pollTimer);
  if (start) starting.value = true;

  try {
    const result = await (start
      ? startIpLocationBackfill()
      : getIpLocationBackfillStatus());
    if (request !== latestRequest) return;
    const lookupChanged = result.lookupEnabled !== status.value?.lookupEnabled;
    status.value = result;
    statusUnavailable.value = false;
    if (checksAfterSave > 0 && !lookupChanged) {
      pollTimer = window.setTimeout(
        () => void syncStatus(false, checksAfterSave - 1),
        750
      );
    } else if (result.progress.state === 'RUNNING') {
      pollTimer = window.setTimeout(() => void syncStatus(), 2500);
    }
  } catch {
    if (request !== latestRequest) return;
    if (start) void syncStatus();
    else statusUnavailable.value = true;
  } finally {
    if (start) starting.value = false;
  }
}
</script>

<template>
  <section
    v-if="canBackfill"
    data-comment-next-ui
    aria-label="历史评论属地补查"
    class=":uno: mb-4 rounded-base border border-solid border-border bg-surface-subtle p-4"
  >
    <div class=":uno: flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div class=":uno: min-w-0 flex-1 basis-64">
        <div class=":uno: text-sm text-foreground font-medium">历史评论属地</div>
        <p class=":uno: mt-1 text-xs text-foreground-secondary leading-5">
          使用已配置的属地服务补齐历史记录。离线查询只读取本地数据库，在线查询会将公网 IP 发给所选接口。
        </p>
      </div>
      <VButton
        v-if="statusUnavailable"
        size="sm"
        color="secondary"
        @click="syncStatus()"
      >
        重新读取进度
      </VButton>
      <VButton
        v-else
        size="sm"
        color="secondary"
        :disabled="!canStart"
        :loading="starting || running"
        @click="syncStatus(true)"
      >
        {{ running ? '补查中…' : '补查历史 IP 属地' }}
      </VButton>
    </div>
    <p v-if="statusUnavailable" class=":uno: mt-2 text-xs text-foreground-secondary" role="status">
      暂时无法读取补查进度。
    </p>
    <p v-else-if="status && !status.lookupEnabled && !running" class=":uno: mt-2 text-xs text-foreground-secondary">
      请开启「显示评论 IP 属地」，选择离线或在线查询后保存设置。
    </p>
    <div
      v-if="status && counts.length"
      class=":uno: mt-3 border-t border-solid border-border pt-3"
      role="status"
    >
      <p class=":uno: text-xs text-foreground font-medium">{{ stateLabels[status.progress.state] }}</p>
      <dl class=":uno: mt-2 flex flex-wrap gap-x-5 gap-y-2 text-xs">
        <div v-for="count in counts" :key="count.label" class=":uno: flex items-baseline gap-1.5">
          <dt class=":uno: text-foreground-muted">{{ count.label }}</dt>
          <dd class=":uno: m-0 text-foreground font-medium tabular-nums">{{ count.value }}</dd>
        </div>
      </dl>
    </div>
  </section>
</template>
