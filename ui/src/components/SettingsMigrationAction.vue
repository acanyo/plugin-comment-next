<script lang="ts" setup>
import {
  Dialog,
  IconRefreshLine,
  Toast,
  VAlert,
  VButton,
} from '@halo-dev/components';
import { utils } from '@halo-dev/ui-shared';
import { computed, onMounted, ref } from 'vue';
import {
  getSettingsMigrationStatus,
  runSettingsMigration,
  type SettingsMigrationStatus,
} from '../api/settings-migration';

const canMigrate = utils.permission.has(['*']);
const status = ref<SettingsMigrationStatus>();
const migrating = ref(false);

const pending = computed(() => Boolean(status.value?.pending));
const legacySummary = computed(() => {
  const groups = status.value?.legacyGroups ?? [];
  if (!groups.length) return '';
  return groups.map((item) => item.label).join('、');
});

async function loadStatus() {
  if (!canMigrate) return;
  try {
    status.value = await getSettingsMigrationStatus();
  } catch {
    status.value = undefined;
  }
}

function confirmMigrate() {
  if (migrating.value || !pending.value) return;
  const count = status.value?.legacyGroups.length ?? 0;
  Dialog.warning({
    title: '一键迁移旧版配置',
    description: `将把旧版本中的 ${count} 项独立分组配置（${legacySummary.value}）迁入精简后的对应分组并清理旧键，完成后自动刷新页面载入新配置。`,
    showCancel: true,
    confirmText: '立即迁移',
    cancelText: '取消',
    onConfirm: executeMigrate,
  });
}

async function executeMigrate() {
  if (migrating.value) return;
  migrating.value = true;
  try {
    const result = await runSettingsMigration();
    status.value = {
      pending: result.pending,
      legacyGroups: result.legacyGroups,
    };
    if (result.migrated) {
      Toast.success(`已成功迁移 ${result.migratedCount} 项旧版配置，正在刷新…`);
      window.setTimeout(() => {
        window.location.reload();
      }, 600);
    } else {
      Toast.info('当前没有需要迁移的旧版配置');
    }
  } catch {
    Toast.error('迁移配置失败，请检查权限或稍后重试');
  } finally {
    migrating.value = false;
  }
}

onMounted(() => {
  void loadStatus();
});
</script>

<template>
  <div v-if="canMigrate && pending" data-comment-next-ui class=":uno: mb-4">
    <VAlert
      color="warning"
      title="检测到旧版本设置配置"
      :description="`设置菜单已精简为 7 个分组，检测到 ${status?.legacyGroups.length ?? 0} 项旧配置（${legacySummary}）。点击右侧按钮可一键迁移到新分组。`"
    >
      <template #actions>
        <VButton
          size="sm"
          color="secondary"
          :loading="migrating"
          @click="confirmMigrate"
        >
          <template #icon>
            <IconRefreshLine />
          </template>
          一键迁移旧版配置
        </VButton>
      </template>
    </VAlert>
  </div>
</template>
