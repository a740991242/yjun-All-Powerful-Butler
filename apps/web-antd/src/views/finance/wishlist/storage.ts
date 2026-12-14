import {
  defaults,
  upgradeLegacyTargets,
  upgradeV2Targets,
  upgradeV3Targets,
  upgradeV4Targets,
  upgradeV5Targets,
  upgradeV6Targets,
  upgradeV7Targets,
  upgradeV8Targets,
  upgradeV9Targets,
  upgradeV10Targets,
  upgradeV12Targets,
  upgradeV13Targets,
  upgradeV14Targets,
  validateTargets,
} from './model';

const V14_KEY = 'all-in-one-butler:finance:wishlist:v14';
export const WISHLIST_KEY = 'all-in-one-butler:finance:wishlist:v15';
const V13_KEY = 'all-in-one-butler:finance:wishlist:v13';
export const WISHLIST_CHANGED = 'finance:wishlist-changed';
const V12_KEY = 'all-in-one-butler:finance:wishlist:v12';
const V11_KEY = 'all-in-one-butler:finance:wishlist:v11';
const V10_KEY = 'all-in-one-butler:finance:wishlist:v10';
const V9_KEY = 'all-in-one-butler:finance:wishlist:v9';
const V8_KEY = 'all-in-one-butler:finance:wishlist:v8';
const V7_KEY = 'all-in-one-butler:finance:wishlist:v7';
const V6_KEY = 'all-in-one-butler:finance:wishlist:v6';
const V5_KEY = 'all-in-one-butler:finance:wishlist:v5';
const V4_KEY = 'all-in-one-butler:finance:wishlist:v4';
const V3_KEY = 'all-in-one-butler:finance:wishlist:v3';
const PREVIOUS_KEY = 'all-in-one-butler:finance:wishlist:v2';
const LEGACY_KEY = 'all-in-one-butler:finance:wishlist:v1';

function readPreviousWishlist(storage: Pick<Storage, 'getItem'>) {
  const current = storage.getItem(V13_KEY);
  if (current !== null)
    return { targets: validateTargets(JSON.parse(current)), needsSave: false };
  const v12 = storage.getItem(V12_KEY);
  if (v12 !== null)
    return { targets: upgradeV13Targets(JSON.parse(v12)), needsSave: true };
  const v11 = storage.getItem(V11_KEY);
  if (v11 !== null)
    return { targets: upgradeV12Targets(JSON.parse(v11)), needsSave: true };
  const v10 = storage.getItem(V10_KEY);
  if (v10 !== null)
    return {
      targets: upgradeV12Targets(upgradeV10Targets(JSON.parse(v10))),
      needsSave: true,
    };
  const v9 = storage.getItem(V9_KEY);
  if (v9 !== null)
    return {
      targets: upgradeV12Targets(
        upgradeV10Targets(upgradeV9Targets(JSON.parse(v9))),
      ),
      needsSave: true,
    };
  const v8 = storage.getItem(V8_KEY);
  if (v8 !== null)
    return {
      targets: upgradeV12Targets(
        upgradeV10Targets(upgradeV9Targets(upgradeV8Targets(JSON.parse(v8)))),
      ),
      needsSave: true,
    };
  const v7 = storage.getItem(V7_KEY);
  if (v7 !== null)
    return {
      targets: upgradeV12Targets(
        upgradeV10Targets(
          upgradeV9Targets(upgradeV8Targets(upgradeV7Targets(JSON.parse(v7)))),
        ),
      ),
      needsSave: true,
    };
  const v6 = storage.getItem(V6_KEY);
  if (v6 !== null)
    return {
      targets: upgradeV12Targets(
        upgradeV10Targets(
          upgradeV9Targets(
            upgradeV8Targets(
              upgradeV7Targets(upgradeV6Targets(JSON.parse(v6))),
            ),
          ),
        ),
      ),
      needsSave: true,
    };
  const v5 = storage.getItem(V5_KEY);
  if (v5 !== null)
    return {
      targets: upgradeV12Targets(
        upgradeV10Targets(
          upgradeV9Targets(
            upgradeV8Targets(
              upgradeV7Targets(
                upgradeV6Targets(upgradeV5Targets(JSON.parse(v5))),
              ),
            ),
          ),
        ),
      ),
      needsSave: true,
    };
  const v4 = storage.getItem(V4_KEY);
  if (v4 !== null)
    return {
      targets: upgradeV12Targets(
        upgradeV10Targets(
          upgradeV9Targets(
            upgradeV8Targets(
              upgradeV7Targets(
                upgradeV6Targets(
                  upgradeV5Targets(upgradeV4Targets(JSON.parse(v4))),
                ),
              ),
            ),
          ),
        ),
      ),
      needsSave: true,
    };
  const v3 = storage.getItem(V3_KEY);
  if (v3 !== null)
    return {
      targets: upgradeV12Targets(
        upgradeV10Targets(
          upgradeV9Targets(
            upgradeV8Targets(
              upgradeV7Targets(
                upgradeV6Targets(
                  upgradeV5Targets(upgradeV3Targets(JSON.parse(v3))),
                ),
              ),
            ),
          ),
        ),
      ),
      needsSave: true,
    };
  const previous = storage.getItem(PREVIOUS_KEY);
  if (previous !== null)
    return {
      targets: upgradeV12Targets(
        upgradeV10Targets(
          upgradeV9Targets(
            upgradeV8Targets(
              upgradeV7Targets(
                upgradeV6Targets(
                  upgradeV5Targets(
                    upgradeV3Targets(upgradeV2Targets(JSON.parse(previous))),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
      needsSave: true,
    };
  const legacy = storage.getItem(LEGACY_KEY);
  return {
    targets:
      legacy === null
        ? defaults()
        : upgradeV12Targets(
            upgradeV10Targets(
              upgradeV9Targets(
                upgradeV8Targets(
                  upgradeV7Targets(
                    upgradeV6Targets(
                      upgradeV5Targets(
                        upgradeV3Targets(
                          upgradeV2Targets(
                            upgradeLegacyTargets(JSON.parse(legacy)),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
    needsSave: true,
  };
}

export function heartTier(gap: null | number): null | number {
  if (gap === null || !Number.isFinite(gap) || gap < 0) return null;
  const tier = [2, 5, 10, 15, 20, 30].findIndex((limit) => gap <= limit);
  return tier === -1 ? 6 : tier;
}

export function readWishlist(storage: Pick<Storage, 'getItem'>) {
  const current = storage.getItem(WISHLIST_KEY);
  if (current !== null)
    return { targets: validateTargets(JSON.parse(current)), needsSave: false };
  const v14 = storage.getItem(V14_KEY);
  const saved =
    v14 === null
      ? upgradeV14Targets(readPreviousWishlist(storage).targets)
      : validateTargets(JSON.parse(v14));
  const additions = defaults().filter(
    (target) =>
      ['600977', '603103'].includes(target.code) &&
      !saved.some((row) => row.code === target.code),
  );
  return { targets: [...saved, ...additions], needsSave: true };
}
