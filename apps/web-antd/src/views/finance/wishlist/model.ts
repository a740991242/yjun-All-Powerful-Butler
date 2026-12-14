export interface Target {
  code: string;
  price: number;
  rule: 'around' | 'atMost' | 'below';
  near: number;
  note: string;
}
export interface Quote {
  price: null | number;
  date: null | string;
}
export const catalog = [
  { code: '510210', name: '上证指数ETF富国', kind: 'etf', price: 0.67 },
  { code: '513130', name: '恒生科技ETF华泰柏瑞', kind: 'etf', price: 0.53 },
  { code: '510300', name: '沪深300ETF华泰柏瑞', kind: 'etf', price: 3.5 },
  { code: '513100', name: '纳指ETF国泰', kind: 'etf', price: 1.2 },
  { code: '601328', name: '交通银行', kind: 'stock', price: 6.4 },
  { code: '600050', name: '中国联通', kind: 'stock', price: 4 },
  { code: '600900', name: '长江电力', kind: 'stock', price: 20 },
  { code: '600036', name: '招商银行', kind: 'stock', price: 36 },
  { code: '000776', name: '广发证券', kind: 'stock', price: 20 },
  { code: '000651', name: '格力电器', kind: 'stock', price: 36.5 },
  { code: '002563', name: '森马服饰', kind: 'stock', price: 5 },
  { code: '600690', name: '海尔智家', kind: 'stock', price: 19.5 },
  { code: '601601', name: '中国太保', kind: 'stock', price: 28.5 },
  { code: '000001', name: '平安银行', kind: 'stock', price: 10.5 },
  { code: '601658', name: '邮储银行', kind: 'stock', price: 4.8 },
  { code: '000538', name: '云南白药', kind: 'stock', price: 47 },
  { code: '601229', name: '上海银行', kind: 'stock', price: 8 },
  { code: '002966', name: '苏州银行', kind: 'stock', price: 7 },
  { code: '601728', name: '中国电信', kind: 'stock', price: 5.2 },
  { code: '601169', name: '北京银行', kind: 'stock', price: 5 },
  { code: '600377', name: '宁沪高速', kind: 'stock', price: 11.7 },
  { code: '600009', name: '上海机场', kind: 'stock', price: 22.5 },
  { code: '601166', name: '兴业银行', kind: 'stock', price: 17.5 },
  { code: '600887', name: '伊利股份', kind: 'stock', price: 24.5 },
  { code: '601888', name: '中国中免', kind: 'stock', price: 50 },
  { code: '601868', name: '中国能建', kind: 'stock', price: 2 },
  { code: '601857', name: '中国石油', kind: 'stock', price: 8.6 },
  { code: '601899', name: '紫金矿业', kind: 'stock', price: 18 },
  { code: '603103', name: '横店影视', kind: 'stock', price: 13 },
  { code: '600977', name: '中国电影', kind: 'stock', price: 12 },
] as const;
export function defaults(): Target[] {
  return catalog.map((item) => {
    let rule: Target['rule'] = 'around';
    if (['000538', '600900'].includes(item.code)) rule = 'below';
    else if (
      [
        '000001',
        '000651',
        '002563',
        '002966',
        '600009',
        '600050',
        '600377',
        '600690',
        '600887',
        '600977',
        '601166',
        '601169',
        '601229',
        '601601',
        '601658',
        '601728',
        '601857',
        '601868',
        '601888',
        '601899',
      ].includes(item.code)
    )
      rule = 'atMost';
    return {
      code: item.code,
      price: item.price,
      near: 3,
      rule,
      note:
        item.code === '510210'
          ? '上证指数约 3750 点考虑买入（独立观察条件）'
          : '',
    };
  });
}
export function validateTargets(input: unknown): Target[] {
  if (!Array.isArray(input) || input.length > catalog.length)
    throw new Error('invalid');
  const seen = new Set<string>();
  return input.map((value: unknown) => {
    if (!value || typeof value !== 'object') throw new Error('invalid');
    const row = value as Record<string, unknown>;
    if (
      typeof row.code !== 'string' ||
      !catalog.some((s) => s.code === row.code) ||
      seen.has(row.code) ||
      typeof row.price !== 'number' ||
      !Number.isFinite(row.price) ||
      row.price <= 0 ||
      row.price > 1e6 ||
      typeof row.near !== 'number' ||
      !Number.isFinite(row.near) ||
      row.near < 0 ||
      row.near > 100 ||
      !['around', 'atMost', 'below'].includes(String(row.rule)) ||
      typeof row.note !== 'string' ||
      row.note.length > 500
    )
      throw new Error('invalid');
    seen.add(row.code);
    return {
      code: row.code,
      price: row.price,
      near: row.near,
      note: row.note,
      rule: row.rule as Target['rule'],
    };
  });
}
export function upgradeLegacyTargets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const additions = defaults().filter(
    (target) =>
      target.code === '002563' &&
      !saved.some((row) => row.code === target.code),
  );
  return [...saved, ...additions];
}
export function upgradeV2Targets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const additions = defaults().filter(
    (target) =>
      target.code === '600690' &&
      !saved.some((row) => row.code === target.code),
  );
  return [...saved, ...additions];
}
export function upgradeV3Targets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const additions = defaults().filter(
    (target) =>
      ['000001', '601601'].includes(target.code) &&
      !saved.some((row) => row.code === target.code),
  );
  return [...saved, ...additions];
}
// Correct the previously shipped insurance code before catalog validation.
export function upgradeV4Targets(input: unknown): Target[] {
  if (!Array.isArray(input)) return validateTargets(input);
  const hasBank = input.some((row) => row?.code === '000001');
  return validateTargets(
    input
      .filter((row) => !(hasBank && row?.code === '601318'))
      .map((row) =>
        row?.code === '601318' ? { ...row, code: '000001' } : row,
      ),
  );
}
export function evaluate(
  target: Target,
  quote: Quote | undefined,
  today: string,
) {
  const price = quote?.price;
  const date = quote?.date;
  if (
    typeof price !== 'number' ||
    !Number.isFinite(price) ||
    price <= 0 ||
    !date ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date
  )
    return { status: 'missing', gap: null, below: null } as const;
  const age = (Date.parse(today) - Date.parse(date)) / 86_400_000;
  if (age < 0 || age > 4)
    return { status: 'stale', gap: null, below: null } as const;
  const reached =
    target.rule === 'below' ? price < target.price : price <= target.price;
  const near = price <= target.price * (1 + target.near / 100);
  let status: 'near' | 'reached' | 'waiting' = 'waiting';
  if (reached) status = 'reached';
  else if (near) status = 'near';
  return {
    status,
    gap: Math.max(0, ((price - target.price) / price) * 100),
    below: Math.max(0, ((target.price - price) / target.price) * 100),
  } as const;
}
export const statusOrder = {
  reached: 0,
  near: 1,
  waiting: 2,
  stale: 3,
  missing: 4,
};

export function upgradeV5Targets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const additions = defaults().filter(
    (target) =>
      target.code === '000538' &&
      !saved.some((row) => row.code === target.code),
  );
  return [...saved, ...additions];
}

export function upgradeV6Targets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const requestedCodes = new Set([
    '000001',
    '000651',
    '600690',
    '601601',
    '601658',
  ]);
  const requestedByCode = new Map(
    defaults()
      .filter((target) => requestedCodes.has(target.code))
      .map((target) => [target.code, target]),
  );
  const updated = saved.map((target) => {
    const requested = requestedByCode.get(target.code);
    return requested
      ? { ...target, price: requested.price, rule: requested.rule }
      : target;
  });
  const additions = [...requestedByCode.values()].filter(
    (target) => !updated.some((row) => row.code === target.code),
  );
  return [...updated, ...additions];
}

export function upgradeV7Targets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const requestedCodes = new Set(['002966', '601229']);
  const requestedByCode = new Map(
    defaults()
      .filter((target) => requestedCodes.has(target.code))
      .map((target) => [target.code, target]),
  );
  const updated = saved.map((target) => {
    const requested = requestedByCode.get(target.code);
    return requested
      ? { ...target, price: requested.price, rule: requested.rule }
      : target;
  });
  const additions = [...requestedByCode.values()].filter(
    (target) => !updated.some((row) => row.code === target.code),
  );
  return [...updated, ...additions];
}

export function upgradeV8Targets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const requestedCodes = new Set(['601169', '601728']);
  const requestedByCode = new Map(
    defaults()
      .filter((target) => requestedCodes.has(target.code))
      .map((target) => [target.code, target]),
  );
  const updated = saved.map((target) => {
    const requested = requestedByCode.get(target.code);
    return requested
      ? { ...target, price: requested.price, rule: requested.rule }
      : target;
  });
  const additions = [...requestedByCode.values()].filter(
    (target) => !updated.some((row) => row.code === target.code),
  );
  return [...updated, ...additions];
}

export function upgradeV9Targets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const requestedCodes = new Set(['600009', '600377']);
  const requestedByCode = new Map(
    defaults()
      .filter((target) => requestedCodes.has(target.code))
      .map((target) => [target.code, target]),
  );
  const updated = saved.map((target) => {
    const requested = requestedByCode.get(target.code);
    return requested
      ? { ...target, price: requested.price, rule: requested.rule }
      : target;
  });
  const additions = [...requestedByCode.values()].filter(
    (target) => !updated.some((row) => row.code === target.code),
  );
  return [...updated, ...additions];
}

export function upgradeV10Targets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const requestedCodes = new Set(['600887', '601166']);
  const requestedByCode = new Map(
    defaults()
      .filter((target) => requestedCodes.has(target.code))
      .map((target) => [target.code, target]),
  );
  const updated = saved.map((target) => {
    const requested = requestedByCode.get(target.code);
    return requested
      ? { ...target, price: requested.price, rule: requested.rule }
      : target;
  });
  const additions = [...requestedByCode.values()].filter(
    (target) => !updated.some((row) => row.code === target.code),
  );
  return [...updated, ...additions];
}

export function upgradeV12Targets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const requestedCodes = new Set(['601868', '601888']);
  const requestedByCode = new Map(
    defaults()
      .filter((target) => requestedCodes.has(target.code))
      .map((target) => [target.code, target]),
  );
  const updated = saved.map((target) => {
    const requested = requestedByCode.get(target.code);
    return requested
      ? { ...target, price: requested.price, rule: requested.rule }
      : target;
  });
  const additions = [...requestedByCode.values()].filter(
    (target) => !updated.some((row) => row.code === target.code),
  );
  return upgradeV13Targets([...updated, ...additions]);
}

export function upgradeV13Targets(input: unknown): Target[] {
  const removed = new Set(['600219', '601818']);
  if (!Array.isArray(input)) return validateTargets(input);
  return validateTargets(
    input.filter(
      (target) =>
        !target ||
        typeof target !== 'object' ||
        !removed.has(String((target as Record<string, unknown>).code)),
    ),
  );
}

export function upgradeV14Targets(input: unknown): Target[] {
  const saved = validateTargets(input);
  const requested = defaults().filter((target) =>
    ['601857', '601899'].includes(target.code),
  );
  const updated = saved.map((target) => {
    const preset = requested.find((row) => row.code === target.code);
    return preset
      ? { ...target, price: preset.price, rule: preset.rule }
      : target;
  });
  return [
    ...updated,
    ...requested.filter(
      (target) => !saved.some((row) => row.code === target.code),
    ),
  ];
}
