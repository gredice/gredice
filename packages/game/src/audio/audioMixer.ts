import { useCallback, useEffect, useId, useMemo, useRef } from 'react';
import {
    type GameAudioChannelName,
    type GameAudioConfig,
    setAudioConfig,
} from '../utils/audioConfig';

type LoopAudioOptions = {
    loop?: boolean;
    volume?: number;
    silentFailure?: boolean;
};

type SoundEffectOptions = {
    volume?: number;
    queueWhenLocked?: boolean;
    signal?: AbortSignal;
    maxDelayMs?: number;
    silentFailure?: boolean;
};

type QueuedEffect = {
    channel: GameAudioChannelName;
    src: string;
    volume: number;
};

type LoopRequest = {
    id: string;
    channel: GameAudioChannelName;
    src: string;
    loop: boolean;
    volume: number;
    isRequested: boolean;
    source: AudioBufferSourceNode | null;
    gain: GainNode | null;
    fadeSeconds: number;
    stopTimer: ReturnType<typeof setTimeout> | null;
    failedToLoad: boolean;
    silentFailure: boolean;
    /** Bumped when src/channel/loop change so in-flight loads for the old asset go stale. */
    generation: number;
};

type ChannelState = {
    volume: number;
    isMuted: boolean;
};

export type GameAudioState = {
    isSuspended: boolean;
    isBackgrounded: boolean;
    master: ChannelState;
    ambient: ChannelState;
    effects: ChannelState;
    music: ChannelState;
};

const channels: GameAudioChannelName[] = ['ambient', 'effects', 'music'];
const unlockEvents = ['pointerdown', 'mousedown', 'touchstart', 'keydown'];
const maxQueuedEffects = 16;

function clampVolume(value: number) {
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

function isPageVisible() {
    return typeof document === 'undefined' ? true : !document.hidden;
}

function getContextState(context: AudioContext | null) {
    return context?.state ?? 'suspended';
}

function createChannelController(
    manager: GameAudioManager,
    channel: GameAudioChannelName,
) {
    return {
        getState: () => manager.getChannelState(channel),
        setMuted: (muted: boolean) => manager.setChannelMuted(channel, muted),
        setVolume: (volume: number) =>
            manager.setChannelVolume(channel, volume),
        useMusic: (src: string, options?: LoopAudioOptions) =>
            useLoopingAudio(manager, channel, src, options),
        useSoundEffect: (src: string, options?: SoundEffectOptions) =>
            useSoundEffect(manager, channel, src, options),
    };
}

function useSoundEffect(
    manager: GameAudioManager,
    channel: GameAudioChannelName,
    src: string,
    options?: SoundEffectOptions,
) {
    const srcRef = useRef(src);
    const volume = options?.volume ?? 1;
    const queueWhenLocked = options?.queueWhenLocked ?? true;
    const signal = options?.signal;
    const maxDelayMs = options?.maxDelayMs;
    const silentFailure = options?.silentFailure;

    useEffect(() => {
        srcRef.current = src;
    }, [src]);

    const play = useCallback(
        () =>
            manager.playOneShot(channel, srcRef.current, {
                volume,
                queueWhenLocked,
                signal,
                maxDelayMs,
                silentFailure,
            }),
        [
            channel,
            manager,
            queueWhenLocked,
            volume,
            signal,
            maxDelayMs,
            silentFailure,
        ],
    );

    return useMemo(() => ({ play }), [play]);
}

function useLoopingAudio(
    manager: GameAudioManager,
    channel: GameAudioChannelName,
    src: string,
    options?: LoopAudioOptions,
) {
    const id = useId();
    const loop = options?.loop ?? true;
    const volume = options?.volume ?? 1;
    const silentFailure = options?.silentFailure ?? false;

    useEffect(() => {
        manager.registerLoop({
            id,
            channel,
            src,
            loop,
            volume,
            silentFailure,
        });

        return () => {
            manager.unregisterLoop(id);
        };
    }, [channel, id, loop, manager, src, volume, silentFailure]);

    const play = useCallback(() => manager.playLoop(id), [id, manager]);
    const stop = useCallback(() => manager.stopLoop(id), [id, manager]);
    const setTargetVolume = useCallback(
        (target: number, fadeSeconds = 0.3) =>
            manager.setLoopTargetVolume(id, target, fadeSeconds),
        [id, manager],
    );

    return useMemo(
        () => ({ play, stop, setTargetVolume }),
        [play, stop, setTargetVolume],
    );
}

class GameAudioManager {
    private context: AudioContext | null = null;
    private masterGain: GainNode | null = null;
    private channelGains = new Map<GameAudioChannelName, GainNode>();
    private readonly bufferCache = new Map<string, Promise<AudioBuffer>>();
    private readonly loops = new Map<string, LoopRequest>();
    private readonly startingLoops = new Set<string>();
    private readonly queuedEffects: QueuedEffect[] = [];
    private readonly subscribers = new Set<() => void>();
    private readonly activeOneShots = new Set<() => void>();
    private readonly failedSilentEffects = new Set<string>();
    private resumePromise: Promise<void> | null = null;
    private hasUnlockedAudio = false;
    private connected = false;
    private config: GameAudioConfig;
    private enabled = true;
    private stateSnapshot: GameAudioState;

    private persistConfig = true;

    constructor(config: GameAudioConfig) {
        this.config = config;
        this.stateSnapshot = this.createStateSnapshot();
        this.attachBrowserListeners();
    }

    setEnabled = (enabled: boolean) => {
        if (this.enabled === enabled) return;
        this.enabled = enabled;
        this.applyGains();
        if (!enabled) {
            this.queuedEffects.length = 0;
        } else if (this.hasUnlockedAudio) {
            void this.resume();
        }
    };

    disableConfigPersistence() {
        this.persistConfig = false;
    }

    ambient = createChannelController(this, 'ambient');
    effects = createChannelController(this, 'effects');
    music = createChannelController(this, 'music');

    subscribe = (listener: () => void) => {
        this.subscribers.add(listener);
        return () => {
            this.subscribers.delete(listener);
        };
    };

    private createStateSnapshot(): GameAudioState {
        return {
            isSuspended: getContextState(this.context) !== 'running',
            isBackgrounded: !isPageVisible(),
            master: {
                volume: this.config.masterVolume,
                isMuted: this.config.masterIsMuted,
            },
            ambient: {
                volume: this.config.ambientVolume,
                isMuted: this.config.ambientIsMuted,
            },
            effects: {
                volume: this.config.effectsVolume,
                isMuted: this.config.effectsIsMuted,
            },
            music: {
                volume: this.config.musicVolume,
                isMuted: this.config.musicIsMuted,
            },
        };
    }

    getState = (): GameAudioState => this.stateSnapshot;

    getChannelState = (channel: GameAudioChannelName): ChannelState => {
        switch (channel) {
            case 'ambient':
                return {
                    volume: this.config.ambientVolume,
                    isMuted: this.config.ambientIsMuted,
                };
            case 'effects':
                return {
                    volume: this.config.effectsVolume,
                    isMuted: this.config.effectsIsMuted,
                };
            case 'music':
                return {
                    volume: this.config.musicVolume,
                    isMuted: this.config.musicIsMuted,
                };
        }
    };

    setMasterVolume = (volume: number) => {
        this.updateConfig({ masterVolume: clampVolume(volume) });
        void this.resume();
    };

    setMasterMuted = (isMuted: boolean) => {
        this.updateConfig({ masterIsMuted: isMuted });
        if (!isMuted) {
            void this.resume();
        }
    };

    setChannelVolume = (channel: GameAudioChannelName, volume: number) => {
        const nextVolume = clampVolume(volume);
        switch (channel) {
            case 'ambient':
                this.updateConfig({ ambientVolume: nextVolume });
                break;
            case 'effects':
                this.updateConfig({ effectsVolume: nextVolume });
                break;
            case 'music':
                this.updateConfig({ musicVolume: nextVolume });
                break;
        }
        void this.resume();
    };

    setChannelMuted = (channel: GameAudioChannelName, isMuted: boolean) => {
        switch (channel) {
            case 'ambient':
                this.updateConfig({ ambientIsMuted: isMuted });
                break;
            case 'effects':
                this.updateConfig({ effectsIsMuted: isMuted });
                break;
            case 'music':
                this.updateConfig({ musicIsMuted: isMuted });
                break;
        }
        if (!isMuted) {
            void this.resume();
        }
    };

    resume = async (options?: { userActivation?: boolean }) => {
        if (!this.hasAudibleChannel()) return;
        if (!isPageVisible()) {
            this.emit();
            return;
        }

        const context = this.ensureContext();
        if (!context || context.state === 'closed') {
            this.emit();
            return;
        }

        if (options?.userActivation) {
            this.hasUnlockedAudio = true;
        }

        if (this.resumePromise) {
            // Browsers keep a request from before the first tap waiting. Only
            // a new one during a tap starts the sound, and answers both.
            if (context.state !== 'running') {
                void context.resume().catch(() => {});
            }
            await this.resumePromise;
            return;
        }

        this.resumePromise = this.resumeContext(context);
        try {
            await this.resumePromise;
        } finally {
            this.resumePromise = null;
        }
    };

    playOneShot = async (
        channel: GameAudioChannelName,
        src: string,
        options?: SoundEffectOptions,
    ) => {
        const requestedAt = performance.now();
        const expired = () =>
            options?.signal?.aborted ||
            (options?.maxDelayMs !== undefined &&
                performance.now() - requestedAt > options.maxDelayMs);
        if (
            !this.hasAudibleChannel(channel) ||
            !isPageVisible() ||
            expired() ||
            this.failedSilentEffects.has(src)
        ) {
            return;
        }

        const context = this.ensureContext();
        if (!context || context.state === 'closed') {
            return;
        }

        if (context.state !== 'running') {
            await this.resume();
        }

        if (context.state !== 'running') {
            if (
                !options?.signal &&
                this.hasAudibleChannel(channel) &&
                !expired() &&
                (options?.queueWhenLocked ?? true)
            ) {
                this.queueEffect({
                    channel,
                    src,
                    volume: clampVolume(options?.volume ?? 1),
                });
            }
            return;
        }

        try {
            const buffer = await this.loadBuffer(src);
            if (
                !this.hasAudibleChannel(channel) ||
                context.state !== 'running' ||
                !isPageVisible() ||
                expired()
            ) {
                return;
            }

            const source = context.createBufferSource();
            const gain = context.createGain();
            source.buffer = buffer;
            gain.gain.value = clampVolume(options?.volume ?? 1);
            source.connect(gain);
            gain.connect(this.getChannelGain(channel));
            const stop = () => source.stop();
            source.addEventListener('ended', () => {
                this.activeOneShots.delete(stop);
                options?.signal?.removeEventListener('abort', stop);
                source.disconnect();
                gain.disconnect();
            });
            this.activeOneShots.add(stop);
            options?.signal?.addEventListener('abort', stop, { once: true });
            source.start();
        } catch (error) {
            if (options?.silentFailure) this.failedSilentEffects.add(src);
            else console.warn('Failed to play sound effect', src, error);
        }
    };

    registerLoop = ({
        id,
        channel,
        src,
        loop,
        volume,
        silentFailure = false,
    }: {
        id: string;
        channel: GameAudioChannelName;
        src: string;
        loop: boolean;
        volume: number;
        silentFailure?: boolean;
    }) => {
        const existing = this.loops.get(id);
        if (existing) {
            const needsRestart =
                existing.src !== src ||
                existing.channel !== channel ||
                existing.loop !== loop;

            existing.src = src;
            existing.channel = channel;
            existing.loop = loop;
            existing.volume = clampVolume(volume);
            existing.silentFailure = silentFailure;
            if (needsRestart) {
                existing.failedToLoad = false;
                existing.generation++;
            }

            if (needsRestart && existing.isRequested) {
                this.stopLoopSource(existing);
                void this.startLoop(id);
            } else if (existing.gain) {
                existing.gain.gain.value = existing.volume;
            }
            return;
        }

        this.loops.set(id, {
            id,
            channel,
            src,
            loop,
            volume: clampVolume(volume),
            isRequested: false,
            source: null,
            gain: null,
            fadeSeconds: 0,
            stopTimer: null,
            failedToLoad: false,
            silentFailure,
            generation: 0,
        });
    };

    /** Update an ambient layer without replacing its registered loop or source. */
    setLoopTargetVolume = (id: string, volume: number, fadeSeconds = 0.3) => {
        const loop = this.loops.get(id);
        if (!loop) return;
        const clamped = clampVolume(volume);
        const target = clamped < 0.001 ? 0 : clamped;
        const requested = target > 0;
        if (
            Math.abs(target - loop.volume) < 0.001 &&
            loop.isRequested === requested
        )
            return;
        if (loop.stopTimer) clearTimeout(loop.stopTimer);
        loop.stopTimer = null;
        loop.volume = target;
        loop.fadeSeconds = Number.isFinite(fadeSeconds)
            ? Math.min(2, Math.max(0, fadeSeconds))
            : 0.3;
        loop.isRequested = requested;
        this.applyLoopTarget(loop);
        if (target > 0) {
            void this.startLoop(id);
        } else if (loop.source && loop.fadeSeconds > 0) {
            loop.stopTimer = setTimeout(() => {
                loop.stopTimer = null;
                if (!loop.isRequested) this.stopLoopSource(loop);
            }, loop.fadeSeconds * 5000);
        } else {
            this.stopLoopSource(loop);
        }
    };

    private applyLoopTarget(loop: LoopRequest) {
        const parameter = loop.gain?.gain;
        if (!parameter) return;
        const time = this.context?.currentTime ?? 0;
        if (typeof parameter.cancelAndHoldAtTime === 'function') {
            parameter.cancelAndHoldAtTime(time);
        } else {
            parameter.cancelScheduledValues(time);
            parameter.setValueAtTime(parameter.value, time);
        }
        if (loop.fadeSeconds > 0)
            parameter.setTargetAtTime(loop.volume, time, loop.fadeSeconds);
        else parameter.setValueAtTime(loop.volume, time);
    }

    unregisterLoop = (id: string) => {
        const loop = this.loops.get(id);
        if (loop) {
            loop.isRequested = false;
            this.stopLoopSource(loop);
        }
        this.loops.delete(id);
        this.startingLoops.delete(id);
    };

    playLoop = async (id: string) => {
        const loop = this.loops.get(id);
        if (!loop) {
            return;
        }

        loop.isRequested = true;
        await this.startLoop(id);
    };

    stopLoop = (id: string) => {
        const loop = this.loops.get(id);
        if (!loop) {
            return;
        }

        loop.isRequested = false;
        this.stopLoopSource(loop);
    };

    /** Follows taps, focus and tab changes again after `dispose`. */
    connect = () => {
        if (this.connected) return;
        this.attachBrowserListeners();
        this.emit();
    };

    dispose = () => {
        for (const stop of this.activeOneShots) stop();
        this.activeOneShots.clear();
        this.failedSilentEffects.clear();
        for (const loop of this.loops.values()) {
            this.stopLoopSource(loop);
        }
        this.loops.clear();
        this.bufferCache.clear();
        this.detachBrowserListeners();
        if (this.context && this.context.state !== 'closed') {
            void this.context.close();
        }
        this.context = null;
        this.masterGain = null;
        this.channelGains.clear();
        this.emit();
    };

    private async resumeContext(context: AudioContext) {
        try {
            if (context.state !== 'running') {
                await context.resume();
            }
        } catch {
            this.emit();
            return;
        }

        if (context.state === 'running') {
            this.hasUnlockedAudio = true;
            this.applyGains();
            this.drainQueuedEffects();
            this.startRequestedLoops();
        }
        this.emit();
    }

    private ensureContext() {
        if (this.context) {
            return this.context;
        }

        if (
            typeof window === 'undefined' ||
            typeof AudioContext === 'undefined'
        ) {
            return null;
        }

        const context = new AudioContext();
        this.context = context;
        this.masterGain = context.createGain();
        this.masterGain.connect(context.destination);

        for (const channel of channels) {
            const gain = context.createGain();
            gain.connect(this.masterGain);
            this.channelGains.set(channel, gain);
        }

        context.addEventListener('statechange', this.handleContextStateChange);
        this.applyGains();
        this.emit();
        return context;
    }

    private getChannelGain(channel: GameAudioChannelName) {
        const gain = this.channelGains.get(channel);
        if (gain) {
            return gain;
        }

        const context = this.ensureContext();
        if (!context || !this.masterGain) {
            throw new Error('Audio context is not available.');
        }

        const channelGain = context.createGain();
        channelGain.connect(this.masterGain);
        this.channelGains.set(channel, channelGain);
        this.applyGains();
        return channelGain;
    }

    private async loadBuffer(src: string) {
        const cached = this.bufferCache.get(src);
        if (cached) {
            return cached;
        }

        const context = this.ensureContext();
        if (!context) {
            throw new Error('Audio context is not available.');
        }

        const promise = fetch(src)
            .then((response) => {
                if (!response.ok) {
                    throw new Error(
                        `Audio request failed with ${response.status}`,
                    );
                }
                return response.arrayBuffer();
            })
            .then((buffer) => context.decodeAudioData(buffer))
            .catch((error) => {
                this.bufferCache.delete(src);
                throw error;
            });

        this.bufferCache.set(src, promise);
        return promise;
    }

    private updateConfig(config: Partial<GameAudioConfig>) {
        this.config = {
            ...this.config,
            ...config,
            version: 2,
        };
        if (this.persistConfig) setAudioConfig(this.config);
        this.applyGains();
        this.emit();
    }

    private applyGains() {
        if (this.masterGain) {
            this.masterGain.gain.value =
                !this.enabled || this.config.masterIsMuted
                    ? 0
                    : this.config.masterVolume;
        }

        for (const channel of channels) {
            const gain = this.channelGains.get(channel);
            if (!gain) {
                continue;
            }

            const state = this.getChannelState(channel);
            gain.gain.value = state.isMuted ? 0 : state.volume;
        }
    }

    private hasAudibleChannel(channel?: GameAudioChannelName) {
        if (
            !this.enabled ||
            this.config.masterIsMuted ||
            this.config.masterVolume <= 0
        ) {
            return false;
        }

        const isAudible = (name: GameAudioChannelName) => {
            const state = this.getChannelState(name);
            return !state.isMuted && state.volume > 0;
        };
        return channel ? isAudible(channel) : channels.some(isAudible);
    }

    private async startLoop(id: string) {
        const loop = this.loops.get(id);
        if (
            !loop?.isRequested ||
            loop.source ||
            loop.failedToLoad ||
            !this.hasAudibleChannel(loop.channel) ||
            !isPageVisible()
        ) {
            return;
        }

        const context = this.ensureContext();
        if (!context || context.state === 'closed') {
            return;
        }

        if (context.state !== 'running') {
            await this.resume();
        }

        if (
            context.state !== 'running' ||
            !loop.isRequested ||
            this.startingLoops.has(id)
        ) {
            return;
        }

        this.startingLoops.add(id);
        const generation = loop.generation;
        let isStale = false;
        try {
            const buffer = await this.loadBuffer(loop.src);
            isStale = loop.generation !== generation;
            if (
                isStale ||
                context.state !== 'running' ||
                !this.hasAudibleChannel(loop.channel) ||
                !isPageVisible() ||
                !loop.isRequested ||
                loop.source ||
                this.loops.get(id) !== loop
            ) {
                return;
            }

            const source = context.createBufferSource();
            const gain = context.createGain();
            source.buffer = buffer;
            source.loop = loop.loop;
            gain.gain.value = loop.fadeSeconds > 0 ? 0 : loop.volume;
            source.connect(gain);
            gain.connect(this.getChannelGain(loop.channel));
            source.addEventListener('ended', () => {
                if (loop.source === source) {
                    source.disconnect();
                    gain.disconnect();
                    loop.source = null;
                    loop.gain = null;
                }
            });
            loop.source = source;
            loop.gain = gain;
            if (loop.fadeSeconds > 0) this.applyLoopTarget(loop);
            source.start();
        } catch (error) {
            isStale = loop.generation !== generation;
            if (isStale) return;
            // Opt-in silent layers do not retry a missing asset on every weather update.
            loop.failedToLoad = loop.silentFailure;
            if (!loop.silentFailure)
                console.warn('Failed to play looping audio', loop.src, error);
        } finally {
            this.startingLoops.delete(id);
            // A replacement registered mid-load was skipped while this attempt held the slot.
            if (isStale) void this.startLoop(id);
        }
    }

    private stopLoopSource(loop: LoopRequest) {
        if (loop.stopTimer) clearTimeout(loop.stopTimer);
        loop.stopTimer = null;
        const source = loop.source;
        const gain = loop.gain;
        loop.source = null;
        loop.gain = null;
        if (source) {
            try {
                source.stop();
            } catch {
                // Already stopped sources can throw in Web Audio.
            }
            source.disconnect();
        }
        gain?.disconnect();
    }

    private startRequestedLoops() {
        for (const loop of this.loops.values()) {
            if (loop.isRequested) {
                void this.startLoop(loop.id);
            }
        }
    }

    private queueEffect(effect: QueuedEffect) {
        this.queuedEffects.push(effect);
        while (this.queuedEffects.length > maxQueuedEffects) {
            this.queuedEffects.shift();
        }
    }

    private drainQueuedEffects() {
        if (!this.queuedEffects.length) {
            return;
        }

        const queued = this.queuedEffects.splice(0);
        for (const effect of queued) {
            void this.playOneShot(effect.channel, effect.src, {
                volume: effect.volume,
                queueWhenLocked: false,
            });
        }
    }

    private handleContextStateChange = () => {
        if (this.context?.state === 'running') {
            this.drainQueuedEffects();
            this.startRequestedLoops();
        }
        this.emit();
    };

    private handleUserActivation = () => {
        void this.resume({ userActivation: true });
    };

    private handlePageVisibility = () => {
        if (!isPageVisible()) {
            this.pauseForBackground();
            return;
        }

        if (this.hasUnlockedAudio) {
            void this.resume();
        } else {
            this.emit();
        }
    };

    private handlePageHide = () => {
        this.pauseForBackground();
    };

    private pauseForBackground() {
        for (const stop of this.activeOneShots) stop();
        this.activeOneShots.clear();
        for (const loop of this.loops.values()) {
            this.stopLoopSource(loop);
        }

        if (this.context?.state === 'running') {
            void this.context.suspend().finally(() => this.emit());
        } else {
            this.emit();
        }
    }

    private attachBrowserListeners() {
        if (typeof window === 'undefined' || typeof document === 'undefined') {
            return;
        }

        this.connected = true;
        for (const eventName of unlockEvents) {
            window.addEventListener(eventName, this.handleUserActivation, {
                passive: true,
            });
        }
        window.addEventListener('focus', this.handlePageVisibility);
        window.addEventListener('blur', this.handlePageVisibility);
        window.addEventListener('pageshow', this.handlePageVisibility);
        window.addEventListener('pagehide', this.handlePageHide);
        document.addEventListener(
            'visibilitychange',
            this.handlePageVisibility,
        );
    }

    private detachBrowserListeners() {
        if (typeof window === 'undefined' || typeof document === 'undefined') {
            return;
        }

        this.connected = false;
        for (const eventName of unlockEvents) {
            window.removeEventListener(eventName, this.handleUserActivation);
        }
        window.removeEventListener('focus', this.handlePageVisibility);
        window.removeEventListener('blur', this.handlePageVisibility);
        window.removeEventListener('pageshow', this.handlePageVisibility);
        window.removeEventListener('pagehide', this.handlePageHide);
        document.removeEventListener(
            'visibilitychange',
            this.handlePageVisibility,
        );

        this.context?.removeEventListener(
            'statechange',
            this.handleContextStateChange,
        );
    }

    private emit() {
        this.stateSnapshot = this.createStateSnapshot();
        for (const subscriber of this.subscribers) {
            subscriber();
        }
    }
}

export function createGameAudio(config: GameAudioConfig) {
    return new GameAudioManager(config);
}

export type GameAudio = ReturnType<typeof createGameAudio>;
