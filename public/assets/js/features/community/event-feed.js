import { setCountTarget } from './stats-counter.js?v=3';
import { getEventDateValue } from '../../shared/utils.js?v=1';
import { firebaseConfig } from '../../core/firebase-config.js';
import { adminSources, scheduleAdminListRender, updateAdminOverviewCounts, markInitialAdminDataReady } from '../admin/workspace.js';
import { onValue } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { eventsRef } from '../../core/firebase-client.js';
import state from '../../core/state.js';
import { adminListStatus } from '../admin/admin.js?v=30';
import { renderPublicEvents } from './events-render.js?v=2';

function watchEvents() {
    const homeEventCount = document.querySelector('#event-count[data-count-animate]');

    function getEventRecords(data) {
        return Object.entries(data || {})
            .filter(([, event]) => event && typeof event === 'object')
            .map(([id, event]) => ({ id, ...event }));
    }

    function updateEventCount(events) {
        if (homeEventCount) {
            setCountTarget('event-count', events.length);
            return;
        }

        const currentYear = new Date().getFullYear();
        const eventsThisYear = events.filter((event) => {
            // Admin event dates are calendar dates, not UTC instants that can shift to the previous year.
            const year = /^\d{4}-\d{2}-\d{2}$/.test(event?.date)
                ? new Date(event.date).getUTCFullYear()
                : getEventDateValue(event)?.getFullYear();
            return year === currentYear;
        }).length;
        setCountTarget('event-count', eventsThisYear);
    }

    let usingLiveEvents = false;
    // The realtime connection can stall without calling either subscription callback.
    let eventCountFallback = homeEventCount ? window.setTimeout(loadHomeEventCount, 2500) : null;

    async function loadHomeEventCount() {
        eventCountFallback = null;
        try {
            const response = await fetch(new URL('/events.json?shallow=true', firebaseConfig.databaseURL), {
                signal: AbortSignal.timeout(5000)
            });
            if (!response.ok) throw new Error(`Events request failed (HTTP ${response.status}).`);
            const data = await response.json();
            if (data !== null && typeof data !== 'object') throw new Error('Invalid events response.');
            if (!usingLiveEvents) setCountTarget('event-count', Object.keys(data || {}).length);
        } catch (error) {
            if (!usingLiveEvents && homeEventCount.querySelector('.home-metric-skeleton')) {
                console.warn('Failed to load the homepage event count:', error);
                homeEventCount.textContent = '—';
            }
        } finally {
            if (!usingLiveEvents) eventCountFallback = window.setTimeout(loadHomeEventCount, 30000);
        }
    }

    if (homeEventCount || adminSources.includes('events')) onValue(eventsRef, (snapshot) => {
        state.eventsList = getEventRecords(snapshot.val());
        updateEventCount(state.eventsList);
        usingLiveEvents = true;
        window.clearTimeout(eventCountFallback);
        eventCountFallback = null;
        adminListStatus.events = 'ready';
        scheduleAdminListRender('events');
        renderPublicEvents();
        updateAdminOverviewCounts({ events: state.eventsList.length });
        markInitialAdminDataReady('events');
    }, err => {
        console.error("Failed to load events:", err);
        if (eventCountFallback !== null) {
            window.clearTimeout(eventCountFallback);
            loadHomeEventCount();
        }
        adminListStatus.events = 'error';
        scheduleAdminListRender('events');
        markInitialAdminDataReady('events');
    });

}

export { watchEvents };
