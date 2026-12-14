import {
  createDemoFeaturedCommentPage,
  fetchFeaturedComments,
} from '../services/featured';
import type {
  CommentFeaturedItem,
  CommentFeaturedTarget,
} from '../types/featured';

interface FeaturedQuery {
  baseUrl: string;
  page: number;
  size: number;
  target: CommentFeaturedTarget;
  demoData: boolean;
}

export function createFeaturedState(query: () => FeaturedQuery) {
  let items = $state<CommentFeaturedItem[]>([]);
  let page = $state(1);
  let total = $state(0);
  let totalPages = $state(1);
  let hasNext = $state(false);
  let hasPrevious = $state(false);
  let loading = $state(true);
  let error = $state('');
  let reloadRevision = $state(0);

  $effect(() => {
    const { baseUrl, page: currentPage, size, target, demoData } = query();
    const revision = reloadRevision;
    void revision;

    if (demoData) {
      const demo = createDemoFeaturedCommentPage(currentPage, size, target);
      items = demo.items;
      page = demo.page;
      total = demo.total;
      totalPages = demo.totalPages;
      hasNext = demo.hasNext;
      hasPrevious = demo.hasPrevious;
      loading = false;
      error = '';
      return;
    }

    const controller = new AbortController();
    loading = true;
    error = '';

    void fetchFeaturedComments({
      baseUrl,
      page: currentPage,
      size,
      target,
      signal: controller.signal,
    })
      .then((result) => {
        if (controller.signal.aborted) return;
        items = result.items;
        page = result.page;
        total = result.total;
        totalPages = result.totalPages;
        hasNext = result.hasNext;
        hasPrevious = result.hasPrevious;
      })
      .catch((fetchError: unknown) => {
        if (controller.signal.aborted) return;
        error =
          fetchError instanceof Error ? fetchError.message : '精选评论加载失败';
        items = [];
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          loading = false;
        }
      });

    return () => controller.abort();
  });

  return {
    get items() {
      return items;
    },
    get page() {
      return page;
    },
    get total() {
      return total;
    },
    get totalPages() {
      return totalPages;
    },
    get hasNext() {
      return hasNext;
    },
    get hasPrevious() {
      return hasPrevious;
    },
    get loading() {
      return loading;
    },
    get error() {
      return error;
    },
    reload() {
      reloadRevision += 1;
    },
  };
}
