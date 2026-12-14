<script lang="ts" setup>
import type { TableColumnsType } from 'ant-design-vue';

import type { Point, Stock } from '../model';
import type { OpportunityFilter } from '../opportunity';
import type { Quote, Target } from './model';
import type { QuoteOverrideMap } from './quote-overrides';

import {
  computed,
  onActivated,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
} from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';
import { IconifyIcon } from '@vben/icons';

import { useWindowSize } from '@vueuse/core';
import {
  Alert,
  Button,
  Empty,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Modal,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Tooltip,
  Upload,
} from 'ant-design-vue';

import { $t } from '#/locales';

import {
  readArchivedCodes,
  WISHLIST_ARCHIVE_KEY,
  writeArchivedCodes,
} from '../archive';
import { number, snapshot } from '../data';
import { compareOpportunity, matchesOpportunity } from '../opportunity';
import WishlistHeart from './heart.vue';
import {
  catalog,
  defaults,
  evaluate,
  statusOrder,
  validateTargets,
} from './model';
import {
  mergeQuotes,
  readQuoteOverrides,
  writeQuoteOverrides,
} from './quote-overrides';
import { readWishlist, WISHLIST_CHANGED, WISHLIST_KEY } from './storage';

defineOptions({ name: 'FinanceWishlist' });
const router = useRouter();
const { width } = useWindowSize();

const targets = ref<Target[]>(defaults());
const marketQuotes = ref<Record<string, Quote>>({});
const quoteOverrides = ref<QuoteOverrideMap>({});
const quotes = computed(() =>
  mergeQuotes(marketQuotes.value, quoteOverrides.value),
);
const query = ref('');
const kind = ref('all');
const state = ref('all');
const opportunity = ref<OpportunityFilter>('all');
function setOpportunity(value: string) {
  if (['all', 'reached', 'wishlist', 'within2', 'within5'].includes(value))
    opportunity.value = value as OpportunityFilter;
}
const sortByGap = ref('status');
const loading = ref(false);
const failed = ref(false);
const readFailed = ref(false);
const quoteReadFailed = ref(false);
const today = ref('');
const editing = ref(false);
const adding = ref(false);
const error = ref(false);
const quoteEditing = ref(false);
const quoteError = ref(false);
const archiveView = ref<'active' | 'archived'>('active');
const archivedCodes = ref<string[]>([]);
let lastLoadedAt = 0;
let refreshTimer: number | undefined;
const form = reactive<Target>({
  code: '',
  price: 1,
  rule: 'around',
  near: 3,
  note: '',
});
const quoteForm = reactive({
  code: '',
  date: '',
  price: 1,
});
const quoteSecurity = computed(() =>
  catalog.find((security) => security.code === quoteForm.code),
);
const quotePrecision = computed(() =>
  quoteSecurity.value?.kind === 'etf' ? 3 : 2,
);
function updateToday() {
  today.value = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Shanghai',
  }).format(new Date());
}
const allRows = computed(() =>
  targets.value
    .map((target) => {
      const security = catalog.find((s) => s.code === target.code);
      if (!security) throw new Error('Unknown target code');
      return {
        ...target,
        name: security.name,
        kind: security.kind,
        quote: quotes.value[target.code],
        ...evaluate(target, quotes.value[target.code], today.value),
      };
    })
    .toSorted(
      (a, b) =>
        (sortByGap.value === 'gap'
          ? compareOpportunity(a, b)
          : statusOrder[a.status] - statusOrder[b.status]) ||
        (a.gap ?? Infinity) - (b.gap ?? Infinity),
    ),
);
const archivedSet = computed(() => new Set(archivedCodes.value));
const activeRows = computed(() =>
  allRows.value.filter((row) => !archivedSet.value.has(row.code)),
);
const rows = computed(() =>
  allRows.value.filter(
    (row) =>
      (archiveView.value === 'archived'
        ? archivedSet.value.has(row.code)
        : !archivedSet.value.has(row.code)) &&
      (kind.value === 'all' || row.kind === kind.value) &&
      (state.value === 'all' || row.status === state.value) &&
      matchesOpportunity(row, opportunity.value) &&
      (row.name + row.code).includes(query.value.trim()),
  ),
);
const available = computed(() =>
  catalog.filter((s) => !targets.value.some((t) => t.code === s.code)),
);
const columns = computed<TableColumnsType<(typeof allRows.value)[number]>>(
  () => [
    { title: $t('wishlist.security'), key: 'name', width: 230, fixed: 'left' },
    { title: $t('wishlist.close'), key: 'close', width: 175, align: 'right' },
    { title: $t('wishlist.target'), key: 'target', width: 175, align: 'right' },
    { title: $t('wishlist.gap'), key: 'gap', width: 155, align: 'right' },
    { title: $t('wishlist.status'), key: 'status', width: 140 },
    { title: $t('wishlist.date'), key: 'date', width: 125 },
    { title: $t('wishlist.note'), dataIndex: 'note', width: 280 },
    {
      title: $t('wishlist.actions'),
      key: 'actions',
      width: 110,
      fixed: 'right',
    },
  ],
);
async function load(force = false) {
  if (loading.value) return;
  if (!force && Date.now() - lastLoadedAt < 60_000) return;
  loading.value = true;
  failed.value = false;
  updateToday();
  try {
    quoteOverrides.value = readQuoteOverrides(localStorage);
    quoteReadFailed.value = false;
  } catch {
    quoteOverrides.value = {};
    quoteReadFailed.value = true;
  }
  const next: Record<string, Quote> = {};
  const results = await Promise.allSettled([
    snapshot<{
      stocks: Stock[];
      wishlistQuotes?: Pick<Stock, 'code' | 'price' | 'priceDate'>[];
    }>('stocks').then((data) => {
      for (const stock of [...data.stocks, ...(data.wishlistQuotes ?? [])])
        if (catalog.some((s) => s.code === stock.code && s.kind === 'stock'))
          next[stock.code] = { price: stock.price, date: stock.priceDate };
    }),
    ...catalog
      .filter((s) => s.kind === 'etf')
      .map(async (fund) => {
        const history = await snapshot<Point[]>(fund.code);
        const latest = history
          .toSorted((a, b) => a.date.localeCompare(b.date))
          .at(-1);
        next[fund.code] = {
          price: latest?.close ?? null,
          date: latest?.date ?? null,
        };
      }),
  ]);
  failed.value = results.some((result) => result.status === 'rejected');
  marketQuotes.value = next;
  loading.value = false;
  lastLoadedAt = Date.now();
}
function persist(next: Target[]) {
  try {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(validateTargets(next)));
    window.dispatchEvent(new Event(WISHLIST_CHANGED));
    targets.value = next;
    archivedCodes.value = writeArchivedCodes(
      localStorage,
      WISHLIST_ARCHIVE_KEY,
      archivedCodes.value,
      next.map((target) => target.code),
    );
    readFailed.value = false;
    return true;
  } catch {
    message.error($t('wishlist.storageError'));
    return false;
  }
}
function setArchived(code: string, archived: boolean) {
  const next = archived
    ? [...new Set([...archivedCodes.value, code])]
    : archivedCodes.value.filter((item) => item !== code);
  try {
    archivedCodes.value = writeArchivedCodes(
      localStorage,
      WISHLIST_ARCHIVE_KEY,
      next,
      targets.value.map((target) => target.code),
    );
    message.success($t(archived ? 'wishlist.archived' : 'wishlist.restored'));
  } catch {
    message.error($t('wishlist.archiveSaveError'));
  }
}
function edit(target?: Target) {
  adding.value = !target;
  Object.assign(
    form,
    target ?? defaults().find((t) => t.code === available.value[0]?.code),
  );
  error.value = false;
  editing.value = true;
}
function changeCode(code: unknown) {
  Object.assign(
    form,
    defaults().find((t) => t.code === String(code)),
  );
}
function save() {
  try {
    const [target] = validateTargets([{ ...form }]);
    if (
      target &&
      persist([...targets.value.filter((t) => t.code !== target.code), target])
    ) {
      editing.value = false;
      message.success($t('wishlist.saved'));
    }
  } catch {
    error.value = true;
  }
}
function editQuote(record: Record<string, unknown>) {
  const code = String(record.code ?? '');
  const quote = record.quote as Quote | undefined;
  Object.assign(quoteForm, {
    code,
    date: quote?.date ?? today.value,
    price: quote?.price ?? 1,
  });
  quoteError.value = false;
  quoteEditing.value = true;
}
function saveQuote() {
  try {
    quoteOverrides.value = writeQuoteOverrides(localStorage, {
      ...quoteOverrides.value,
      [quoteForm.code]: {
        date: quoteForm.date,
        price: quoteForm.price,
      },
    });
    quoteEditing.value = false;
    quoteError.value = false;
    quoteReadFailed.value = false;
    message.success($t('wishlist.quoteSaved'));
  } catch {
    quoteError.value = true;
  }
}
function resetQuote(code?: string) {
  const targetCode = code ?? quoteForm.code;
  const next = targetCode ? { ...quoteOverrides.value } : {};
  if (targetCode) Reflect.deleteProperty(next, targetCode);
  try {
    quoteOverrides.value = writeQuoteOverrides(localStorage, next);
    quoteEditing.value = false;
    quoteError.value = false;
    quoteReadFailed.value = false;
    message.success($t('wishlist.quoteReset'));
  } catch {
    message.error($t('wishlist.storageError'));
  }
}
function refreshCurrentData() {
  updateToday();
  void load();
}
function onVisibilityChange() {
  if (document.visibilityState === 'visible') refreshCurrentData();
}
async function importFile(file: File) {
  try {
    if (file.size > 2_000_000) throw new Error('size');
    const imported = validateTargets(JSON.parse(await file.text()));
    const codes = new Set(imported.map((t) => t.code));
    if (
      persist([...targets.value.filter((t) => !codes.has(t.code)), ...imported])
    )
      message.success($t('wishlist.imported'));
  } catch {
    message.error($t('wishlist.invalid'));
  }
  return false;
}
function exportFile() {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(targets.value, null, 2)], {
      type: 'application/json',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'wishlist.json';
  link.click();
  URL.revokeObjectURL(url);
}
onMounted(() => {
  try {
    const saved = readWishlist(localStorage);
    targets.value = saved.targets;
    try {
      archivedCodes.value = readArchivedCodes(
        localStorage,
        WISHLIST_ARCHIVE_KEY,
        targets.value.map((target) => target.code),
      );
    } catch {
      archivedCodes.value = [];
      message.warning($t('wishlist.archiveReadError'));
    }
    if (saved.needsSave) persist(saved.targets);
  } catch {
    readFailed.value = true;
  }
  void load(true);
  window.addEventListener('focus', refreshCurrentData);
  document.addEventListener('visibilitychange', onVisibilityChange);
  refreshTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible') refreshCurrentData();
  }, 5 * 60_000);
});
onActivated(refreshCurrentData);
onBeforeUnmount(() => {
  window.removeEventListener('focus', refreshCurrentData);
  document.removeEventListener('visibilitychange', onVisibilityChange);
  if (refreshTimer !== undefined) window.clearInterval(refreshTimer);
});
</script>

<template>
  <Page :title="$t('wishlist.title')">
    <div class="flex min-w-0 flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3">
          <Tag color="blue">{{ $t('wishlist.localTag') }}</Tag>
          <span>{{
            $t('wishlist.scope', {
              total: activeRows.length,
              reached: activeRows.filter((r) => r.status === 'reached').length,
              near: activeRows.filter((r) => r.status === 'near').length,
            })
          }}</span>
        </div>
        <Space wrap>
          <Tooltip :title="$t('wishlist.retry')">
            <Button
              :aria-label="$t('wishlist.retry')"
              :loading="loading"
              @click="load(true)"
            >
              <IconifyIcon icon="lucide:refresh-cw" />
            </Button>
          </Tooltip>
          <Upload
            accept=".json"
            :show-upload-list="false"
            :before-upload="importFile"
          >
            <Tooltip :title="$t('wishlist.import')">
              <Button :aria-label="$t('wishlist.import')">
                <IconifyIcon icon="lucide:upload" />
              </Button>
            </Tooltip>
          </Upload>
          <Tooltip :title="$t('wishlist.export')">
            <Button :aria-label="$t('wishlist.export')" @click="exportFile">
              <IconifyIcon icon="lucide:download" />
            </Button>
          </Tooltip>
          <Button type="primary" :disabled="!available.length" @click="edit()">
            {{ $t('wishlist.add') }}
          </Button>
        </Space>
      </div>
      <Alert
        v-if="readFailed"
        type="warning"
        show-icon
        :message="$t('wishlist.readError')"
      />
      <Alert
        v-if="quoteReadFailed"
        type="warning"
        show-icon
        :message="$t('wishlist.quoteReadError')"
      >
        <template #action>
          <Button @click="resetQuote()">
            {{ $t('wishlist.clearQuotes') }}
          </Button>
        </template>
      </Alert>
      <Alert
        v-if="failed"
        type="warning"
        show-icon
        :message="$t('wishlist.loadError')"
      />
      <Space wrap>
        <Segmented
          v-model:value="archiveView"
          :options="[
            {
              value: 'active',
              label: $t('wishlist.archiveActive'),
            },
            {
              value: 'archived',
              label: $t('wishlist.archiveBin', {
                count: archivedCodes.length,
              }),
            },
          ]"
        />
        <Space wrap :aria-label="$t('opportunities.filter')">
          <Button
            v-for="option in ['all', 'reached', 'within2', 'within5']"
            :key="option"
            :type="opportunity === option ? 'primary' : 'default'"
            @click="setOpportunity(option)"
          >
            {{ $t(`opportunities.${option}`) }}
          </Button>
        </Space>
        <Select
          v-model:value="sortByGap"
          :aria-label="$t('opportunities.order')"
          :options="[
            { value: 'status', label: $t('opportunities.statusOrder') },
            { value: 'gap', label: $t('opportunities.sort') },
          ]"
          style="min-width: 200px"
        />
      </Space>
      <div class="wishlist-filters">
        <Input
          v-model:value="query"
          allow-clear
          :placeholder="$t('wishlist.search')"
          :aria-label="$t('wishlist.search')"
        />
        <Segmented
          v-model:value="kind"
          :options="
            ['all', 'stock', 'etf'].map((value) => ({
              value,
              label: $t(`wishlist.${value}`),
            }))
          "
        />
        <Select
          v-model:value="state"
          :aria-label="$t('wishlist.status')"
          :options="
            ['all', 'reached', 'near', 'waiting', 'stale', 'missing'].map(
              (value) => ({ value, label: $t(`wishlist.${value}`) }),
            )
          "
        />
      </div>
      <Spin :spinning="loading">
        <Table
          v-if="width >= 768"
          :columns="columns"
          :data-source="rows"
          row-key="code"
          :pagination="false"
          :scroll="{ x: 1490 }"
        >
          <template #emptyText>
            <Empty
              :description="
                $t(
                  archiveView === 'archived'
                    ? 'wishlist.archiveEmpty'
                    : 'wishlist.empty',
                )
              "
            />
          </template>
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'name'">
              <div class="flex items-center gap-1 font-medium">
                {{ record.name
                }}<WishlistHeart
                  :target="{
                    code: record.code,
                    price: record.price,
                    rule: record.rule,
                    near: record.near,
                    note: record.note,
                  }"
                  :quote="record.quote ?? { price: null, date: null }"
                  :today="today"
                />
              </div>
              <div class="text-xs text-muted-foreground">
                {{ record.code }} · {{ $t(`wishlist.${record.kind}`) }}
              </div>
            </template>
            <template v-else-if="column.key === 'close'">
              <div class="flex items-center justify-end gap-1">
                <Tooltip :title="$t('wishlist.editClose')">
                  <Button
                    type="text"
                    size="small"
                    class="!h-auto !px-1"
                    :aria-label="`${$t('wishlist.editClose')} ${record.name}`"
                    @click="editQuote(record)"
                  >
                    ¥
                    {{
                      number(record.quote?.price, record.kind === 'etf' ? 3 : 2)
                    }}
                    <IconifyIcon icon="lucide:pencil-line" />
                  </Button>
                </Tooltip>
                <Tag v-if="quoteOverrides[record.code]" class="!m-0">
                  {{ $t('wishlist.manual') }}
                </Tag>
              </div>
            </template>
            <template v-else-if="column.key === 'target'">
              {{
                record.rule === 'around'
                  ? '≈'
                  : record.rule === 'below'
                    ? '&lt;'
                    : '≤'
              }}
              ¥
              {{ number(record.price, record.kind === 'etf' ? 3 : 2) }}
            </template>
            <template v-else-if="column.key === 'gap'">
              <span v-if="record.below > 0">{{
                $t('wishlist.below', { value: number(record.below) })
              }}</span>
              <span v-else>{{
                record.gap === null ? '—' : `${number(record.gap)}%`
              }}</span>
            </template>
            <template v-else-if="column.key === 'status'">
              <Tag
                :color="
                  record.status === 'reached'
                    ? 'green'
                    : record.status === 'near'
                      ? 'gold'
                      : undefined
                "
              >
                {{ $t(`wishlist.${record.status}`) }}
              </Tag>
            </template>
            <template v-else-if="column.key === 'date'">
              {{ record.quote?.date ?? '—' }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <Space :size="0">
                <Tooltip
                  v-if="archiveView === 'active'"
                  :title="$t('wishlist.edit')"
                >
                  <Button
                    type="text"
                    :aria-label="`${$t('wishlist.edit')} ${record.name}`"
                    @click="
                      edit(
                        targets.find((target) => target.code === record.code),
                      )
                    "
                  >
                    <IconifyIcon icon="lucide:pencil" />
                  </Button>
                </Tooltip>
                <Tooltip
                  :title="
                    archiveView === 'active'
                      ? $t('wishlist.archiveAction')
                      : $t('wishlist.restoreAction')
                  "
                >
                  <Button
                    type="text"
                    :aria-label="
                      archiveView === 'active'
                        ? $t('wishlist.archiveAction')
                        : $t('wishlist.restoreAction')
                    "
                    @click="setArchived(record.code, archiveView === 'active')"
                  >
                    <IconifyIcon
                      :icon="
                        archiveView === 'active'
                          ? 'lucide:archive'
                          : 'lucide:archive-restore'
                      "
                    />
                  </Button>
                </Tooltip>
                <Tooltip :title="$t('wishlist.detail')">
                  <Button
                    type="text"
                    :aria-label="`${$t('wishlist.detail')} ${record.name}`"
                    @click="
                      router.push({
                        path:
                          record.kind === 'etf'
                            ? '/finance/etf-comparison'
                            : '/finance/portfolio',
                        query: { code: record.code },
                      })
                    "
                  >
                    <IconifyIcon icon="lucide:arrow-up-right" />
                  </Button>
                </Tooltip>
              </Space>
            </template>
          </template>
        </Table>
        <div v-else class="min-w-0">
          <Empty
            v-if="!rows.length"
            :description="
              $t(
                archiveView === 'archived'
                  ? 'wishlist.archiveEmpty'
                  : 'wishlist.empty',
              )
            "
          />
          <article
            v-for="record in rows"
            :key="record.code"
            class="border-border border-b py-4"
          >
            <div class="flex flex-col items-start gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1 break-words font-medium">
                  {{ record.name
                  }}<WishlistHeart
                    :target="{
                      code: record.code,
                      price: record.price,
                      rule: record.rule,
                      near: record.near,
                      note: record.note,
                    }"
                    :quote="record.quote ?? { price: null, date: null }"
                    :today="today"
                  />
                </div>
                <div class="mt-1 text-xs text-muted-foreground">
                  {{ record.code }} · {{ $t(`wishlist.${record.kind}`) }}
                </div>
              </div>
              <Tag
                class="!m-0 shrink-0"
                :color="
                  record.status === 'reached'
                    ? 'green'
                    : record.status === 'near'
                      ? 'gold'
                      : undefined
                "
              >
                {{ $t(`wishlist.${record.status}`) }}
              </Tag>
            </div>
            <dl class="my-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt class="text-muted-foreground">
                  {{ $t('wishlist.close') }}
                </dt>
                <dd class="mt-1 font-medium">
                  <div class="flex flex-wrap items-center gap-1">
                    <Tooltip :title="$t('wishlist.editClose')">
                      <Button
                        type="text"
                        size="small"
                        class="!h-auto !px-0"
                        :aria-label="`${$t('wishlist.editClose')} ${record.name}`"
                        @click="editQuote(record)"
                      >
                        ¥
                        {{
                          number(
                            record.quote?.price,
                            record.kind === 'etf' ? 3 : 2,
                          )
                        }}
                        <IconifyIcon icon="lucide:pencil-line" />
                      </Button>
                    </Tooltip>
                    <Tag v-if="quoteOverrides[record.code]" class="!m-0">
                      {{ $t('wishlist.manual') }}
                    </Tag>
                  </div>
                </dd>
              </div>
              <div>
                <dt class="text-muted-foreground">
                  {{ $t('wishlist.target') }}
                </dt>
                <dd class="mt-1 font-medium">
                  {{
                    record.rule === 'around'
                      ? '≈'
                      : record.rule === 'below'
                        ? '&lt;'
                        : '≤'
                  }}
                  ¥ {{ number(record.price, record.kind === 'etf' ? 3 : 2) }}
                </dd>
              </div>
              <div>
                <dt class="text-muted-foreground">{{ $t('wishlist.gap') }}</dt>
                <dd class="mt-1">
                  {{
                    record.below !== null && record.below > 0
                      ? $t('wishlist.below', { value: number(record.below) })
                      : record.gap === null
                        ? '—'
                        : `${number(record.gap)}%`
                  }}
                </dd>
              </div>
              <div>
                <dt class="text-muted-foreground">{{ $t('wishlist.date') }}</dt>
                <dd class="mt-1">{{ record.quote?.date ?? '—' }}</dd>
              </div>
            </dl>
            <p
              v-if="record.note"
              class="mb-2 break-words text-sm text-muted-foreground"
            >
              {{ record.note }}
            </p>
            <div class="flex justify-end gap-2">
              <Tooltip
                v-if="archiveView === 'active'"
                :title="$t('wishlist.edit')"
              >
                <Button
                  :aria-label="`${$t('wishlist.edit')} ${record.name}`"
                  @click="edit(record)"
                >
                  <IconifyIcon icon="lucide:pencil" />
                </Button>
              </Tooltip>
              <Tooltip
                :title="
                  archiveView === 'active'
                    ? $t('wishlist.archiveAction')
                    : $t('wishlist.restoreAction')
                "
              >
                <Button
                  :aria-label="
                    archiveView === 'active'
                      ? $t('wishlist.archiveAction')
                      : $t('wishlist.restoreAction')
                  "
                  @click="setArchived(record.code, archiveView === 'active')"
                >
                  <IconifyIcon
                    :icon="
                      archiveView === 'active'
                        ? 'lucide:archive'
                        : 'lucide:archive-restore'
                    "
                  />
                </Button>
              </Tooltip>
              <Tooltip :title="$t('wishlist.detail')">
                <Button
                  :aria-label="`${$t('wishlist.detail')} ${record.name}`"
                  @click="
                    router.push({
                      path:
                        record.kind === 'etf'
                          ? '/finance/etf-comparison'
                          : '/finance/portfolio',
                      query: { code: record.code },
                    })
                  "
                >
                  <IconifyIcon icon="lucide:arrow-up-right" />
                </Button>
              </Tooltip>
            </div>
          </article>
        </div>
      </Spin>
      <div class="text-sm leading-6 text-muted-foreground">
        <p>{{ $t('wishlist.source') }}</p>
        <p>{{ $t('wishlist.precision') }} {{ $t('wishlist.local') }}</p>
      </div>
    </div>
    <Modal
      v-model:open="editing"
      :title="$t(adding ? 'wishlist.add' : 'wishlist.edit')"
      :ok-text="$t('wishlist.save')"
      :cancel-text="$t('wishlist.cancel')"
      @ok="save"
    >
      <Form layout="vertical">
        <FormItem :label="$t('wishlist.current')">
          <Select
            :value="form.code"
            :disabled="!adding"
            :options="
              (adding ? available : catalog).map((s) => ({
                value: s.code,
                label: `${s.name} · ${s.code}`,
              }))
            "
            @change="changeCode"
          />
        </FormItem>
        <FormItem :label="$t('wishlist.target')">
          <InputNumber
            v-model:value="form.price"
            class="!w-full"
            :min="0.001"
            :max="1000000"
            :precision="3"
            :aria-label="$t('wishlist.target')"
          />
        </FormItem>
        <FormItem :label="$t('wishlist.rule')">
          <Select
            v-model:value="form.rule"
            :options="[
              { value: 'around', label: $t('wishlist.around') },
              { value: 'atMost', label: $t('wishlist.atMost') },
              { value: 'below', label: $t('wishlist.belowRule') },
            ]"
          />
        </FormItem>
        <FormItem :label="$t('wishlist.nearLabel')">
          <InputNumber
            v-model:value="form.near"
            class="!w-full"
            :min="0"
            :max="100"
            :precision="2"
            :aria-label="$t('wishlist.nearLabel')"
          />
        </FormItem>
        <FormItem :label="$t('wishlist.note')">
          <Input.TextArea
            v-model:value="form.note"
            :maxlength="500"
            :rows="3"
            :aria-label="$t('wishlist.note')"
          />
        </FormItem>
      </Form>
      <p class="mb-3 text-sm text-muted-foreground">
        {{ $t('wishlist.ruleHint') }}
      </p>
      <Alert v-if="error" type="error" :message="$t('wishlist.invalid')" />
      <Popconfirm
        v-if="!adding"
        :title="$t('wishlist.confirm')"
        @confirm="
          () => {
            if (persist(targets.filter((t) => t.code !== form.code)))
              editing = false;
          }
        "
      >
        <Button danger>{{ $t('wishlist.remove') }}</Button>
      </Popconfirm>
    </Modal>
    <Modal
      v-model:open="quoteEditing"
      :title="$t('wishlist.editClose')"
      :ok-text="$t('wishlist.save')"
      :cancel-text="$t('wishlist.cancel')"
      @ok="saveQuote"
    >
      <Form layout="vertical">
        <FormItem :label="$t('wishlist.current')">
          <Input
            :value="
              quoteSecurity
                ? `${quoteSecurity.name} · ${quoteSecurity.code}`
                : quoteForm.code
            "
            disabled
          />
        </FormItem>
        <FormItem :label="$t('wishlist.close')">
          <InputNumber
            v-model:value="quoteForm.price"
            class="!w-full"
            :min="0.001"
            :max="1000000"
            :precision="quotePrecision"
            :aria-label="$t('wishlist.close')"
          />
        </FormItem>
        <FormItem :label="$t('wishlist.date')">
          <Input
            v-model:value="quoteForm.date"
            placeholder="YYYY-MM-DD"
            :maxlength="10"
            :aria-label="$t('wishlist.date')"
          />
        </FormItem>
      </Form>
      <p class="mb-3 text-sm text-muted-foreground">
        {{ $t('wishlist.quoteHint') }}
      </p>
      <Alert
        v-if="quoteError"
        type="error"
        :message="$t('wishlist.quoteInvalid')"
      />
      <Button
        v-if="quoteOverrides[quoteForm.code]"
        danger
        @click="resetQuote()"
      >
        {{ $t('wishlist.restoreQuote') }}
      </Button>
    </Modal>
  </Page>
</template>
<style scoped>
.wishlist-filters {
  display: grid;
  grid-template-columns: minmax(160px, 320px) max-content 180px;
  gap: 12px;
  align-items: center;
}

@media (max-width: 640px) {
  .wishlist-filters {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
