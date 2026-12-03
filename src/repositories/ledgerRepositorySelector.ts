import { Capacitor } from '@capacitor/core';
import { dexieLedgerRepository } from './dexieLedgerRepository';
import type { LedgerRepository } from './ledgerRepository';
import { sqliteLedgerRepository } from './sqliteLedgerRepository';

export const ledgerRepository: LedgerRepository = Capacitor.isNativePlatform()
  ? sqliteLedgerRepository
  : dexieLedgerRepository;
