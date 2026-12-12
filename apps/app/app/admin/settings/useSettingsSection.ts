'use client';

import { useSyncExternalStore } from 'react';
import { settingsSections } from './settingsSections';

const sections = Object.values(settingsSections);

function readSection() {
    return (
        sections.find((section) => `#${section.id}` === window.location.hash) ??
        settingsSections.general
    );
}

function subscribe(onChange: () => void) {
    // Next links and breadcrumbs can change just the fragment via pushState.
    // Wait for the router to finish its commit before reading the new URL.
    const onEntryChange = () => queueMicrotask(onChange);
    window.navigation?.addEventListener('currententrychange', onEntryChange);
    window.addEventListener('hashchange', onChange);
    window.addEventListener('popstate', onChange);
    return () => {
        window.navigation?.removeEventListener(
            'currententrychange',
            onEntryChange,
        );
        window.removeEventListener('hashchange', onChange);
        window.removeEventListener('popstate', onChange);
    };
}

function generalSection() {
    return settingsSections.general;
}

function inactiveSubscription() {
    return () => {};
}

export function useSettingsSection(active = true) {
    return useSyncExternalStore(
        active ? subscribe : inactiveSubscription,
        active ? readSection : generalSection,
        generalSection,
    );
}

export function openSettingsSection(hash: string) {
    if (window.location.hash !== hash) {
        // Keep the App Router history entry when returning from another page.
        // pushState does not emit hashchange on its own.
        window.history.pushState(null, '', hash);
        if (!window.navigation) {
            window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
}
