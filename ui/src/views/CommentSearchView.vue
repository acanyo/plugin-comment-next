<script lang="ts" setup>
import {
  Dialog,
  IconRefreshLine,
  IconSearch,
  Toast,
  VButton,
  VCard,
  VEmpty,
  VEntityContainer,
  VLoading,
  VModal,
  VPageHeader,
  VPagination,
  VSpace,
  VTabbar,
} from '@halo-dev/components';
import { utils } from '@halo-dev/ui-shared';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import {
  type CommentSearchItem,
  type CommentSearchReplyQueue,
  type CommentSearchStatus,
  type CommentSearchTarget,
  listCommentSearch,
  replaceCommentEmail,
  setCommentReplyDismissed,
} from '../api/comment-search';
import CommentSearchListItem from '../components/CommentSearchListItem.vue';
import CommentSearchReplyModal from '../components/CommentSearchReplyModal.vue';

const page = ref(1);
const pageSize = ref(20);
const total = ref(0);
const items = ref<CommentSearchItem[]>([]);
const loading = ref(false);
const fetching = ref(false);
const advancedVisible = ref(false);
const replyQueue = ref<CommentSearchReplyQueue>('all');
const postName = ref<string>();
const replyingTo = ref<CommentSearchItem>();
const updatingReplyQueue = ref<string>();

const target = ref<CommentSearchTarget>('all');
const status = ref<CommentSearchStatus>('all');
const keyword = ref('');
const email = ref('');
const ipAddress = ref('');
const author = ref('');
const content = ref('');
const subject = ref('');
const emailReplacementVisible = ref(false);
const replacingEmail = ref(false);
const oldEmail = ref('');
const newEmail = ref('');
const emailReplacementPermissions = [
  'plugin:comment-next:comment-search:manage',
];

const queueTabs = [
  { id: 'all', label: '全部评论' },
  { id: 'waiting', label: '待我回复' },
  { id: 'dismissed', label: '无需回复' },
];

const targetOptions: Array<{ label: string; value: CommentSearchTarget }> = [
  { label: '全部', value: 'all' },
  { label: '评论', value: 'comment' },
  { label: '回复', value: 'reply' },
];

const statusOptions: Array<{ label: string; value: CommentSearchStatus }> = [
  { label: '全部', value: 'all' },
  { label: '可见', value: 'visible' },
  { label: '待审核', value: 'pending' },
  { label: '私密', value: 'hidden' },
];

const advancedFilters = [email, ipAddress, author, content, subject];
const inReplyQueue = computed(() => replyQueue.value !== 'all');
const hasAdvancedFilters = computed(() =>
  advancedFilters.some((filter) => Boolean(filter.value.trim()))
);
const hasFilters = computed(
  () =>
    (inReplyQueue.value
      ? Boolean(postName.value)
      : target.value !== 'all' || status.value !== 'all') ||
    Boolean(keyword.value.trim()) ||
    hasAdvancedFilters.value
);
const canReplaceEmail = computed(() =>
  utils.permission.has(emailReplacementPermissions)
);
const canReply = computed(() =>
  utils.permission.has(['system:comments:manage'])
);
const canSelectPosts = computed(() =>
  utils.permission.has(['system:posts:view'])
);

onMounted(() => {
  loadItems({ initial: true });
});

watch([replyQueue, target, status, postName], ([queue], [previousQueue]) => {
  page.value = 1;
  loadItems({ initial: queue !== previousQueue });
});

let filterTimer: number | undefined;
let latestRequestId = 0;
onBeforeUnmount(() => {
  window.clearTimeout(filterTimer);
  latestRequestId += 1;
});

watch([keyword, ...advancedFilters], () => {
  window.clearTimeout(filterTimer);
  filterTimer = window.setTimeout(() => {
    page.value = 1;
    loadItems();
  }, 280);
});

async function loadItems(options: { initial?: boolean } = {}) {
  const requestId = ++latestRequestId;
  loading.value = Boolean(options.initial);
  fetching.value = true;

  try {
    const result = await listCommentSearch({
      page: page.value,
      size: pageSize.value,
      target: target.value,
      status: status.value,
      replyQueue: replyQueue.value,
      postName: inReplyQueue.value ? postName.value : undefined,
      keyword: keyword.value.trim(),
      email: email.value.trim(),
      ipAddress: ipAddress.value.trim(),
      author: author.value.trim(),
      content: content.value.trim(),
      subject: subject.value.trim(),
    });
    if (requestId === latestRequestId) {
      const lastPage = Math.max(1, result.totalPages);
      if (page.value > lastPage) {
        page.value = lastPage;
        await loadItems();
        return;
      }
      items.value = result.items ?? [];
      total.value = result.total ?? items.value.length;
    }
  } catch (error) {
    console.error('Failed to search comments', error);
    if (requestId === latestRequestId) Toast.error('评论查询失败');
  } finally {
    if (requestId === latestRequestId) {
      loading.value = false;
      fetching.value = false;
    }
  }
}

function clearFilters() {
  postName.value = undefined;
  target.value = 'all';
  status.value = 'all';
  keyword.value = '';
  email.value = '';
  ipAddress.value = '';
  author.value = '';
  content.value = '';
  subject.value = '';
  page.value = 1;
}

function handlePageChange() {
  loadItems();
}

async function markReplyStatus(item: CommentSearchItem) {
  if (!inReplyQueue.value || updatingReplyQueue.value) return;
  const dismissed = replyQueue.value === 'waiting';
  updatingReplyQueue.value = item.name;
  try {
    await setCommentReplyDismissed(item.name, dismissed);
    Toast.success(dismissed ? '已标记无需回复' : '已取消无需回复');
    await loadItems();
  } catch (error) {
    console.error('Failed to update reply queue', error);
    Toast.error('更新待回复状态失败');
  } finally {
    updatingReplyQueue.value = undefined;
  }
}

function handleReplied() {
  replyingTo.value = undefined;
  loadItems();
}

function openEmailReplacement() {
  oldEmail.value = email.value.trim();
  newEmail.value = '';
  emailReplacementVisible.value = true;
}

function closeEmailReplacement() {
  if (!replacingEmail.value) {
    emailReplacementVisible.value = false;
  }
}

function submitEmailReplacement() {
  const source = oldEmail.value.trim();
  const targetEmail = newEmail.value.trim();
  if (!source || !targetEmail) {
    Toast.error('请输入旧邮箱和新邮箱');
    return;
  }
  if (source.toLowerCase() === targetEmail.toLowerCase()) {
    Toast.error('新邮箱不能与旧邮箱相同');
    return;
  }

  Dialog.warning({
    title: '确认批量替换邮箱',
    description: `将所有历史评论和回复中的「${source}」替换为「${targetEmail}」，此操作不可撤销。`,
    confirmType: 'danger',
    confirmText: '确认替换',
    cancelText: '取消',
    onConfirm: async () => {
      replacingEmail.value = true;
      try {
        const result = await replaceCommentEmail(source, targetEmail);
        Toast.success(`已替换 ${result.replacedCount} 条评论或回复`);
        emailReplacementVisible.value = false;

        if (email.value.trim().toLowerCase() === source.toLowerCase()) {
          email.value = targetEmail;
          page.value = 1;
        } else {
          await loadItems();
        }
      } catch (error) {
        console.error('Failed to replace comment email', error);
        Toast.error('批量替换邮箱失败');
      } finally {
        replacingEmail.value = false;
      }
    },
  });
}
</script>

<template>
  <div data-comment-next-ui>
    <VPageHeader title="评论查询">
      <template #icon>
        <IconSearch class=":uno: h-6 w-6" />
      </template>
    </VPageHeader>

    <div class=":uno: m-0 md:m-4">
      <VCard :body-class="[':uno: !p-0']">
        <template #header>
          <div class=":uno: block w-full bg-surface-subtle px-4 py-3">
            <VTabbar v-model:active-id="replyQueue" :items="queueTabs" variant="outline" class=":uno: mb-3" />
            <div
              class=":uno: relative flex flex-col flex-wrap items-start gap-4 sm:flex-row sm:items-center"
            >
              <div class=":uno: flex w-full flex-1 items-center sm:w-auto">
                <SearchInput
                  v-model="keyword"
                  placeholder="搜索内容、评论者、邮箱、IP、来源"
                />
              </div>

              <VSpace spacing="lg" class=":uno: flex-wrap">
                <FilterCleanButton v-if="hasFilters" @click="clearFilters" />
                <FilterDropdown v-if="!inReplyQueue" v-model="target" label="类型" :items="targetOptions" />
                <FilterDropdown v-if="!inReplyQueue" v-model="status" label="状态" :items="statusOptions" />
                <VButton
                  size="sm"
                  color="secondary"
                  :class="{ ':uno: ring-1 ring-primary': hasAdvancedFilters }"
                  @click="advancedVisible = !advancedVisible"
                >
                  {{ advancedVisible ? '收起条件' : '更多条件' }}
                </VButton>
                <VButton
                  v-if="canReplaceEmail && !inReplyQueue"
                  size="sm"
                  color="secondary"
                  @click="openEmailReplacement"
                >
                  批量替换邮箱
                </VButton>
                <button
                  v-tooltip="'刷新'"
                  type="button"
                  class=":uno: group cursor-pointer rounded-base border-0 bg-transparent p-1 hover:bg-surface-hover"
                  @click="loadItems()"
                >
                  <IconRefreshLine
                    :class="{ ':uno: animate-spin text-foreground': fetching }"
                    class=":uno: h-4 w-4 text-foreground-secondary group-hover:text-foreground"
                  />
                </button>
              </VSpace>
            </div>

            <FormKit
              v-if="inReplyQueue && canSelectPosts"
              v-model="postName"
              type="postSelect"
              label="筛选文章"
              placeholder="全部文章"
              outer-class=":uno: mb-0 mt-3 max-w-sm"
            />

            <div
              v-if="advancedVisible"
              class=":uno: mt-4 grid grid-cols-1 gap-3 border-t border-solid border-border pt-4 sm:grid-cols-2 xl:grid-cols-5"
            >
              <label class=":uno: flex min-w-0 flex-col gap-1 text-xs text-foreground-secondary">
                邮箱
                <input
                  v-model="email"
                  type="search"
                  placeholder="例如 example.com"
                  class=":uno: h-9 rounded-base border border-solid border-input bg-surface px-3 text-sm text-foreground outline-none focus:border-primary"
                />
              </label>
              <label class=":uno: flex min-w-0 flex-col gap-1 text-xs text-foreground-secondary">
                IP 地址
                <input
                  v-model="ipAddress"
                  type="search"
                  placeholder="例如 192.168"
                  class=":uno: h-9 rounded-base border border-solid border-input bg-surface px-3 text-sm text-foreground outline-none focus:border-primary"
                />
              </label>
              <label class=":uno: flex min-w-0 flex-col gap-1 text-xs text-foreground-secondary">
                评论者
                <input
                  v-model="author"
                  type="search"
                  placeholder="昵称、用户名或邮箱"
                  class=":uno: h-9 rounded-base border border-solid border-input bg-surface px-3 text-sm text-foreground outline-none focus:border-primary"
                />
              </label>
              <label class=":uno: flex min-w-0 flex-col gap-1 text-xs text-foreground-secondary">
                评论内容
                <input
                  v-model="content"
                  type="search"
                  placeholder="正文关键词"
                  class=":uno: h-9 rounded-base border border-solid border-input bg-surface px-3 text-sm text-foreground outline-none focus:border-primary"
                />
              </label>
              <label class=":uno: flex min-w-0 flex-col gap-1 text-xs text-foreground-secondary">
                来源
                <input
                  v-model="subject"
                  type="search"
                  placeholder="文章或页面标识"
                  class=":uno: h-9 rounded-base border border-solid border-input bg-surface px-3 text-sm text-foreground outline-none focus:border-primary"
                />
              </label>
            </div>
          </div>
        </template>

        <VLoading v-if="loading" />

        <Transition v-else-if="!items.length" appear name="fade">
          <VEmpty
            :title="replyQueue === 'waiting' ? '没有待回复的评论' : replyQueue === 'dismissed' ? '没有标记为无需回复的评论' : '没有匹配的评论'"
            :message="inReplyQueue ? undefined : '可按邮箱、IP、评论者、内容和来源组合查询评论与回复。'"
          />
        </Transition>

        <Transition v-else appear name="fade">
          <VEntityContainer>
            <CommentSearchListItem
              v-for="item in items"
              :key="`${item.targetType}-${item.name}`"
              :item="item"
              :reply-queue="replyQueue"
              :can-reply="canReply"
              :updating="Boolean(updatingReplyQueue) || fetching"
              @reply="replyingTo = item"
              @mark="markReplyStatus(item)"
            />
          </VEntityContainer>
        </Transition>

        <template #footer>
          <VPagination
            v-model:page="page"
            v-model:size="pageSize"
            page-label="页"
            size-label="条 / 页"
            :total-label="`共 ${total} 项数据`"
            :total="total"
            :size-options="[20, 30, 50, 100]"
            @change="handlePageChange"
          />
        </template>
      </VCard>
    </div>

    <CommentSearchReplyModal
      v-if="replyingTo"
      :item="replyingTo"
      @close="replyingTo = undefined"
      @replied="handleReplied"
    />

    <VModal
      v-if="!inReplyQueue"
      v-model:visible="emailReplacementVisible"
      title="批量替换评论邮箱"
      :width="520"
      :show-close="!replacingEmail"
      :close-on-esc="!replacingEmail"
      @close="closeEmailReplacement"
    >
      <div data-comment-next-ui>
        <p class=":uno: mb-4 text-sm leading-6 text-foreground-secondary">
          只会替换匿名邮箱身份（包括评论和回复），不会修改 Halo 用户账号的邮箱。
          建议先在查询条件中确认旧邮箱，再执行替换。
        </p>
        <FormKit type="form" :actions="false" :config="{ validationVisibility: 'submit' }">
          <FormKit
            v-model="oldEmail"
            type="email"
            label="旧邮箱"
            name="oldEmail"
            placeholder="user@example.com"
            validation="required|email"
          />
          <FormKit
            v-model="newEmail"
            type="email"
            label="新邮箱"
            name="newEmail"
            placeholder="new@example.com"
            validation="required|email"
          />
        </FormKit>
      </div>

      <template #footer>
        <VSpace>
          <VButton
            color="secondary"
            :disabled="replacingEmail"
            @click="closeEmailReplacement"
          >
            取消
          </VButton>
          <VButton
            color="primary"
            :disabled="replacingEmail"
            @click="submitEmailReplacement"
          >
            {{ replacingEmail ? '替换中' : '确认替换' }}
          </VButton>
        </VSpace>
      </template>
    </VModal>
  </div>
</template>
