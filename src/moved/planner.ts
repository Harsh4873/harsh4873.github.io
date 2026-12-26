import { toDateKey } from '../today/derive';
import { offerFile } from './save-file';

function readDays(): unknown[] {
  try {
    const days: unknown = JSON.parse(window.localStorage.getItem('planner:local-days') ?? '[]');
    return Array.isArray(days) ? days : [];
  } catch {
    return [];
  }
}

const days = readDays();
if (days.length) offerFile(`planner-backup-${toDateKey(new Date())}.json`, days);
