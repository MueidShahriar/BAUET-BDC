import { fetchWithLocalFallback } from './blood-request-api.js?v=2';

const REFRESH_MS = 30000;

export function watchPublicRecords(dataset, onRecords, onError) {
    let lastResponse;
    let refreshing = false;
    let reportedError = false;

    async function refresh() {
        if (refreshing || document.hidden) return;
        refreshing = true;
        try {
            const response = await fetchWithLocalFallback(`/api/public/${dataset}`, {
                signal: AbortSignal.timeout?.(10000)
            }, true);
            if (!response.ok) throw new Error(`Public ${dataset} request failed (HTTP ${response.status}).`);
            const data = await response.text();
            if (lastResponse === data) return;
            const records = JSON.parse(data);
            if (!Array.isArray(records)) throw new Error(`Invalid public ${dataset} response.`);
            onRecords(records);
            lastResponse = data;
        } catch (error) {
            if (lastResponse === undefined && !reportedError) {
                reportedError = true;
                onError(error);
            }
        } finally {
            refreshing = false;
        }
    }

    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    window.setInterval(refresh, REFRESH_MS);
    refresh();
}
