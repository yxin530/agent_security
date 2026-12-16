import { parentPort, workerData } from 'node:worker_threads';
import { inspectRuntimeEventInline, RuntimeEvent } from './index';

try {
  const { rulesDir, event, ruleIds, showRedacted } = workerData as { rulesDir: string; event: RuntimeEvent; ruleIds?: string[]; showRedacted?: boolean };
  const findings = inspectRuntimeEventInline(rulesDir, event, ruleIds, { showRedacted });
  parentPort?.postMessage({ findings });
} catch (error) {
  parentPort?.postMessage({ error: (error as Error).message || 'runtime event scan failed' });
}
