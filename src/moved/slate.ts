import { readLists } from '../today/data';
import { toDateKey } from '../today/derive';
import { offerFile } from './save-file';

// The same file Slate's own backup made, which Daymark can restore.
void readLists().then(({ state }) => {
  if (state?.tasks.some((task) => !task.deleted)) offerFile(`slate-backup-${toDateKey(new Date())}.json`, state);
});
