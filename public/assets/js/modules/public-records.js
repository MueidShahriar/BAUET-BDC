const REFRESH_MS = 30000;

export function watchPublicRecords(dataset, onRecords, onError) {
    let lastResponse;
    let refreshing = false;
    let reportedError = false;

    async function refresh() {
        if (refreshing || document.hidden) return;
        refreshing = true;
        try {
            const response = await fetch(`/api/public/${dataset}`, { signal: AbortSignal.timeout?.(10000) });
            if (!response.ok) throw new Error('Public data could not be loaded right now.');
            const data = await response.text();
            if (lastResponse === data) return;
            onRecords(JSON.parse(data));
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
    window.setInterval(refresh, REFRESH_MS);
    refresh();
}
