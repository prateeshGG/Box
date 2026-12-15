import AsyncStorageImport from '@react-native-async-storage/async-storage';
import type { KeyValueStorage } from './progressStore.js';

// Under NodeNext typing the default import is the namespace; at runtime (Metro/Babel) it is the storage object.
const mod = AsyncStorageImport as unknown as KeyValueStorage & { default?: KeyValueStorage };

export const asyncStorage: KeyValueStorage = mod.default ?? mod;
