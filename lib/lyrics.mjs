const LRC_TAG_RE = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

export function parseLrc(lrcText) {
    if (!lrcText || typeof lrcText !== "string") {
        return [];
    }
    const rawLines = lrcText.split(/\r?\n/);
    const entries = [];
    for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        const times = [];
        LRC_TAG_RE.lastIndex = 0;
        let match = LRC_TAG_RE.exec(line);
        while (match !== null) {
            const mins = parseInt(match[1], 10);
            const secs = parseInt(match[2], 10);
            const fracStr = match[3] || "0";
            const frac = fracStr.length === 3
                ? parseInt(fracStr, 10) / 1000
                : (fracStr.length === 2 ? parseInt(fracStr, 10) / 100 : parseInt(fracStr, 10) / 10);
            times.push(mins * 60 + secs + frac);
            match = LRC_TAG_RE.exec(line);
        }
        if (times.length === 0) {
            continue;
        }
        const text = line.replace(LRC_TAG_RE, "").trim();
        if (text.length === 0) {
            continue;
        }
        for (let t = 0; t < times.length; t++) {
            entries.push({ timeSec: times[t], text: text });
        }
    }
    entries.sort(function (a, b) {
        return a.timeSec - b.timeSec;
    });
    return entries;
}

export function parsePlainLyrics(plainText) {
    if (!plainText || typeof plainText !== "string") {
        return [];
    }
    const rawLines = plainText.split(/\r?\n/);
    const entries = [];
    for (let i = 0; i < rawLines.length; i++) {
        const text = rawLines[i].trim();
        if (text.length > 0) {
            entries.push({ timeSec: -1, text: text });
        }
    }
    return entries;
}

export function findActiveLyricIndex(lines, positionSec) {
    if (!lines || lines.length === 0 || !Number.isFinite(positionSec)) {
        return -1;
    }
    if (lines[0].timeSec < 0) {
        return -1;
    }
    const target = positionSec + 0.18;
    let active = -1;
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].timeSec <= target) {
            active = i;
        } else {
            break;
        }
    }
    return active;
}

export function buildLrclibGetUrl(artist, title, album, durationSec) {
    const parts = [];
    if (artist && artist.trim().length > 0) {
        parts.push("artist_name=" + encodeURIComponent(artist.trim()));
    }
    if (title && title.trim().length > 0) {
        parts.push("track_name=" + encodeURIComponent(title.trim()));
    }
    if (album && album.trim().length > 0) {
        parts.push("album_name=" + encodeURIComponent(album.trim()));
    }
    if (Number.isFinite(durationSec) && durationSec > 0) {
        parts.push("duration=" + Math.round(durationSec));
    }
    return "https://lrclib.net/api/get?" + parts.join("&");
}

export function buildLrclibSearchUrl(artist, title) {
    const query = ((artist || "") + " " + (title || "")).trim();
    return "https://lrclib.net/api/search?q=" + encodeURIComponent(query);
}

export function pickBestLyricResult(payload) {
    if (!payload) {
        return { synced: false, lines: [] };
    }
    const candidates = Array.isArray(payload) ? payload : [payload];
    for (let i = 0; i < candidates.length; i++) {
        const item = candidates[i];
        if (item && typeof item.syncedLyrics === "string" && item.syncedLyrics.trim().length > 0) {
            const parsed = parseLrc(item.syncedLyrics);
            if (parsed.length > 0) {
                return { synced: true, lines: parsed };
            }
        }
    }
    for (let i = 0; i < candidates.length; i++) {
        const item = candidates[i];
        if (item && typeof item.plainLyrics === "string" && item.plainLyrics.trim().length > 0) {
            const parsed = parsePlainLyrics(item.plainLyrics);
            if (parsed.length > 0) {
                return { synced: false, lines: parsed };
            }
        }
    }
    return { synced: false, lines: [] };
}

export function getLyricWindow(lines, activeIndex, synced, progress) {
    if (!lines || lines.length === 0) {
        return { prev: "", current: "", next: "" };
    }
    let idx = activeIndex;
    if (!synced) {
        const p = Number.isFinite(progress) ? Math.max(0, Math.min(0.9999, progress)) : 0;
        idx = Math.floor(p * lines.length);
    }
    if (idx < 0) {
        return {
            prev: "",
            current: "\u266A",
            next: lines[0].text
        };
    }
    if (idx >= lines.length) {
        idx = lines.length - 1;
    }
    return {
        prev: idx > 0 ? lines[idx - 1].text : "",
        current: lines[idx].text,
        next: idx + 1 < lines.length ? lines[idx + 1].text : ""
    };
}

export function createLyricsController(adapters) {
    const io = adapters || {};
    const fetchJson = typeof io.fetchJson === "function" ? io.fetchJson : function () {};
    const onStateChange = typeof io.onStateChange === "function" ? io.onStateChange : function () {};
    const scheduleReveal = typeof io.scheduleReveal === "function" ? io.scheduleReveal : function () {};
    const cancelReveal = typeof io.cancelReveal === "function" ? io.cancelReveal : function () {};
    const scheduleReflip = typeof io.scheduleReflip === "function" ? io.scheduleReflip : function () {};
    const cancelReflip = typeof io.cancelReflip === "function" ? io.cancelReflip : function () {};

    let state = {
        trackKey: "",
        status: "idle",
        synced: false,
        lines: [],
        revealed: false,
        flipped: false
    };
    let lastTrackKey = "";
    let currentTrack = null;
    let reflipPending = false;
    let fetchGeneration = 0;
    const cache = {};

    function snapshot() {
        return {
            trackKey: state.trackKey,
            status: state.status,
            synced: state.synced,
            lines: state.lines,
            revealed: state.revealed,
            flipped: state.flipped
        };
    }

    function emit() {
        onStateChange(snapshot());
    }

    function clearLyrics(nextStatus) {
        fetchGeneration += 1;
        state.trackKey = "";
        state.status = nextStatus;
        state.synced = false;
        state.lines = [];
    }

    function fetchForTrack(track) {
        const key = track && track.key ? track.key : "";
        if (!track || key.length === 0) {
            clearLyrics("empty");
            emit();
            return;
        }
        if (key === state.trackKey && (state.status === "ready" || state.status === "loading")) {
            return;
        }
        if (cache[key]) {
            fetchGeneration += 1;
            state.trackKey = key;
            state.synced = cache[key].synced;
            state.lines = cache[key].lines;
            state.status = "ready";
            emit();
            return;
        }

        fetchGeneration += 1;
        const gen = fetchGeneration;
        state.trackKey = key;
        state.status = "loading";
        state.synced = false;
        state.lines = [];
        emit();

        const artist = track.artist || "";
        const title = track.title || "";
        const album = track.album || "";
        const duration = track.duration;

        function applyResult(payload, onEmpty) {
            if (gen !== fetchGeneration) {
                return;
            }
            const picked = pickBestLyricResult(payload);
            if (picked.lines.length > 0) {
                cache[key] = { synced: picked.synced, lines: picked.lines };
                state.synced = picked.synced;
                state.lines = picked.lines;
                state.status = "ready";
                emit();
                return;
            }
            onEmpty();
        }

        function runSearchFallback() {
            if (gen !== fetchGeneration) {
                return;
            }
            const searchUrl = buildLrclibSearchUrl(artist, title);
            fetchJson(
                searchUrl,
                function (searchPayload) {
                    applyResult(searchPayload, function () {
                        state.status = "empty";
                        emit();
                    });
                },
                function () {
                    if (gen !== fetchGeneration) {
                        return;
                    }
                    state.status = "empty";
                    emit();
                }
            );
        }

        const getUrl = buildLrclibGetUrl(artist, title, album, duration);
        fetchJson(
            getUrl,
            function (payload) {
                applyResult(payload, runSearchFallback);
            },
            runSearchFallback
        );
    }

    return {
        getState: snapshot,

        setFlipped: function (flipped, track) {
            if (track !== undefined) {
                currentTrack = track;
            }
            const nextFlipped = Boolean(flipped);
            state.flipped = nextFlipped;
            state.revealed = false;
            if (nextFlipped) {
                reflipPending = false;
                cancelReflip();
                emit();
                fetchForTrack(currentTrack);
                scheduleReveal();
            } else {
                cancelReveal();
                emit();
            }
        },

        onTrackChanged: function (track) {
            currentTrack = track;
            const key = track && track.key ? track.key : "";
            const prev = lastTrackKey;
            lastTrackKey = key;
            const trackSwitched = prev.length > 0 && key.length > 0 && prev !== key;

            if (trackSwitched && (state.flipped || reflipPending)) {
                state.flipped = false;
                state.revealed = false;
                reflipPending = true;
                cancelReveal();
                emit();
                fetchForTrack(track);
                scheduleReflip();
                return;
            }
            if (key !== state.trackKey) {
                clearLyrics("idle");
                emit();
            }
        },

        onRevealTimer: function () {
            if (state.flipped && !state.revealed) {
                state.revealed = true;
                emit();
            }
        },

        onReflipTimer: function () {
            if (!reflipPending) {
                return;
            }
            reflipPending = false;
            this.setFlipped(true, currentTrack);
        },

        getWindow: function (positionSec, progress) {
            const activeIndex = state.synced
                ? findActiveLyricIndex(state.lines, positionSec)
                : -1;
            return getLyricWindow(state.lines, activeIndex, state.synced, progress);
        }
    };
}
