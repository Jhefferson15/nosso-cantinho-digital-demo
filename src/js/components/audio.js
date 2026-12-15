import { createEventScope } from '../core/lifecycle.js';
import { createSvgIcon } from './icons.js';

/**
 * Formata duracao em segundos como MM:SS.
 *
 * @param {number} seconds
 * @returns {string}
 */
export function formatAudioTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) {
        return '0:00';
    }
    const minutes = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
}

export function initCustomAudioPlayers({ signal } = {}) {
    const scope = createEventScope(signal);
    const players = Array.from(document.querySelectorAll('.custom-audio-player'));
    const playerControls = [];

    players.forEach((player) => {
        const audio = player.querySelector('.audio-element');
        const playPauseBtn = player.querySelector('.play-pause-btn');
        const progressBar = player.querySelector('.progress-bar');
        const progressContainer = player.querySelector('.progress-container');
        const timeDisplay = player.querySelector('.time-display');
        const titleEl = player.querySelector('.audio-title');
        const trackName = titleEl ? titleEl.textContent.trim() : 'faixa';

        if (!audio || !playPauseBtn || !progressContainer || !timeDisplay) {
            return;
        }

        const isRangeInput = progressContainer.tagName === 'INPUT' && progressContainer.type === 'range';

        const updateProgressUI = () => {
            if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
            const rawPercent = Math.max(0, Math.min(100, (audio.currentTime / audio.duration) * 100));
            const progressPercent = Math.round(rawPercent);

            if (progressBar) {
                progressBar.style.width = `${rawPercent}%`;
            }
            if (isRangeInput) {
                progressContainer.value = String(progressPercent);
            }
            if (progressContainer.style && typeof progressContainer.style.setProperty === 'function') {
                progressContainer.style.setProperty('--seek-pct', `${rawPercent}%`);
            }
            progressContainer.setAttribute('aria-valuenow', String(progressPercent));
            progressContainer.setAttribute(
                'aria-valuetext',
                `${formatAudioTime(audio.currentTime)} de ${formatAudioTime(audio.duration)}`
            );
            timeDisplay.textContent = `${formatAudioTime(audio.currentTime)} / ${formatAudioTime(audio.duration)}`;
        };

        const setActivePlayer = (targetPlayer) => {
            players.forEach((otherPlayer) => {
                otherPlayer.classList?.toggle('is-active', otherPlayer === targetPlayer);
            });
        };

        const setPlayingState = (playing) => {
            const nextIconName = playing ? 'pause' : 'play';
            const doc = playPauseBtn.ownerDocument || globalThis.document;
            if (doc && typeof doc.createElementNS === 'function') {
                const nextIcon = createSvgIcon(nextIconName, { className: 'icon--20', doc });
                playPauseBtn.replaceChildren(nextIcon);
            } else {
                const currentIcon = playPauseBtn.querySelector('.app-icon, svg, i');
                if (currentIcon) {
                    currentIcon.className = `app-icon app-icon--${nextIconName}`;
                    if (currentIcon.dataset) {
                        currentIcon.dataset.icon = nextIconName;
                    }
                }
            }
            if (playing) {
                setActivePlayer(player);
            }
            player.classList?.toggle('is-playing', playing);
            playPauseBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
            playPauseBtn.setAttribute('aria-label', `${playing ? 'Pausar' : 'Reproduzir'} ${trackName}`);
        };

        playerControls.push({ audio, setPlayingState });

        scope.onDispose(() => {
            audio.pause();
        });

        scope.on(audio, 'loadedmetadata', updateProgressUI);

        scope.on(playPauseBtn, 'click', () => {
            if (audio.paused) {
                for (const other of playerControls) {
                    if (other.audio !== audio && !other.audio.paused) {
                        other.audio.pause();
                        other.setPlayingState(false);
                    }
                }
                Promise.resolve(audio.play()).then(
                    () => setPlayingState(true),
                    () => setPlayingState(false)
                );
            } else {
                audio.pause();
                setPlayingState(false);
            }
        });

        scope.on(audio, 'timeupdate', updateProgressUI);

        if (isRangeInput) {
            scope.on(progressContainer, 'input', () => {
                if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
                const pct = Math.max(0, Math.min(100, Number(progressContainer.value) || 0));
                audio.currentTime = (pct / 100) * audio.duration;
                updateProgressUI();
            });
        } else {
            scope.on(progressContainer, 'click', (e) => {
                if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
                const width = progressContainer.clientWidth;
                if (width <= 0) return;
                const clickX = e.offsetX;
                audio.currentTime = Math.max(0, Math.min(audio.duration, (clickX / width) * audio.duration));
                updateProgressUI();
            });
        }

        scope.on(progressContainer, 'keydown', (e) => {
            if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
            const step = audio.duration <= 5 ? Math.max(0.5, audio.duration * 0.25) : 5;
            if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                e.preventDefault();
                audio.currentTime = Math.min(audio.duration, audio.currentTime + step);
                updateProgressUI();
            } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                e.preventDefault();
                audio.currentTime = Math.max(0, audio.currentTime - step);
                updateProgressUI();
            } else if (e.key === 'Home') {
                e.preventDefault();
                audio.currentTime = 0;
                updateProgressUI();
            } else if (e.key === 'End') {
                e.preventDefault();
                audio.currentTime = audio.duration;
                updateProgressUI();
            }
        });

        scope.on(audio, 'ended', () => {
            setPlayingState(false);
            player.classList?.remove('is-active');
            if (progressBar) {
                progressBar.style.width = '0%';
            }
            if (isRangeInput) {
                progressContainer.value = '0';
            }
            if (progressContainer.style && typeof progressContainer.style.setProperty === 'function') {
                progressContainer.style.setProperty('--seek-pct', '0%');
            }
            progressContainer.setAttribute('aria-valuenow', '0');
            updateProgressUI();
        });
    });

    return scope.dispose;
}
