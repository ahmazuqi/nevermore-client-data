/**
 * PRESTIGE ROLEPLAY — Radial Interaction Menu
 * app.js
 *
 * Responsibilities:
 *  - Manage open / close state and animations.
 *  - Handle mouse hover and click interactions.
 *  - Send action events to Pawn via Aurora CEF JS bridge.
 *  - Listen for server-side open/close commands.
 *
 * Communication:
 *  Pawn → JS : cef.on("radial:open",  () => { ... })
 *  Pawn → JS : cef.on("radial:close", () => { ... })
 *  JS  → Pawn: cef.emit("radial:action", actionName)
 */

(function () {
    'use strict';

    // ── STATE ────────────────────────────────────────────────────────────────
    const state = {
        isOpen:     false,
        isAnimating: false,
    };

    // ── DOM REFERENCES ───────────────────────────────────────────────────────
    const container = document.getElementById('radial-container');
    const overlay   = document.getElementById('overlay');
    const items     = Array.from(document.querySelectorAll('.menu-item'));

    // ── HELPERS ──────────────────────────────────────────────────────────────

    /**
     * Send an action to Pawn via Aurora omp-cef JS bridge.
     * Aurora exposes `cef.emit(eventName, ...args)`.
     * Falls back gracefully when running outside the game (e.g. browser test).
     *
     * @param {string} action - One of: phone | inventory | identity | appearance
     */
    function emitToPawn(action) {
        try {
            if (typeof cef !== 'undefined' && typeof cef.emit === 'function') {
                cef.emit('radial:action', action);
            } else {
                // Dev-mode fallback: log the action
                console.log('[Prestige Radial] Action emitted (dev):', action);
            }
        } catch (err) {
            console.warn('[Prestige Radial] cef.emit error:', err);
        }
    }

    // ── OPEN / CLOSE ─────────────────────────────────────────────────────────

    function openRadialMenu() {
        if (state.isOpen || state.isAnimating) return;

        state.isOpen     = true;
        state.isAnimating = true;

        // Remove closing class if present
        container.classList.remove('closing');
        overlay.classList.remove('visible');

        // Force reflow to restart transition
        void container.offsetWidth;

        container.classList.add('visible');
        overlay.classList.add('visible');

        // Clear animating flag after transition ends
        const onEnd = () => {
            state.isAnimating = false;
            container.removeEventListener('transitionend', onEnd);
        };
        container.addEventListener('transitionend', onEnd);
    }

    function closeRadialMenu() {
        if (!state.isOpen || state.isAnimating) return;

        state.isOpen      = false;
        state.isAnimating = true;

        resetMenuState();

        container.classList.remove('visible');
        container.classList.add('closing');
        overlay.classList.remove('visible');

        const onEnd = () => {
            container.classList.remove('closing');
            state.isAnimating = false;
            container.removeEventListener('transitionend', onEnd);
        };
        container.addEventListener('transitionend', onEnd);
    }

    // ── ITEM INTERACTION ─────────────────────────────────────────────────────

    function setSelectedItem(itemEl) {
        items.forEach(i => i.classList.remove('hovered'));
        if (itemEl) itemEl.classList.add('hovered');
    }

    function resetMenuState() {
        items.forEach(i => {
            i.classList.remove('hovered', 'active');
        });
    }

    /**
     * Execute the action for the given item and close the menu.
     * @param {HTMLElement} itemEl
     */
    function selectMenuItem(itemEl) {
        if (!state.isOpen) return;

        const action = itemEl.getAttribute('data-action');
        if (!action) return;

        // Validate action is in whitelist — prevents arbitrary Pawn calls
        const whitelist = ['phone', 'inventory', 'identity', 'appearance'];
        if (!whitelist.includes(action)) {
            console.warn('[Prestige Radial] Unknown action blocked:', action);
            return;
        }

        // Visual active feedback
        items.forEach(i => i.classList.remove('active', 'hovered'));
        itemEl.classList.add('active');

        // Slight delay so player sees the active state before close
        setTimeout(() => {
            handleMenuAction(action);
        }, 90);
    }

    /**
     * Send the action to Pawn and close the menu.
     * @param {string} action
     */
    function handleMenuAction(action) {
        emitToPawn(action);
        closeRadialMenu();
    }

    // ── EVENT LISTENERS ──────────────────────────────────────────────────────

    items.forEach(function (item) {
        // Hover
        item.addEventListener('mouseenter', function () {
            if (!state.isOpen) return;
            setSelectedItem(item);
        });

        item.addEventListener('mouseleave', function () {
            if (!state.isOpen) return;
            item.classList.remove('hovered');
        });

        // Click
        item.addEventListener('click', function (e) {
            e.stopPropagation();
            if (!state.isOpen) return;
            selectMenuItem(item);
        });
    });

    // Clicking the overlay or center closes the menu
    overlay.addEventListener('click', function () {
        if (state.isOpen) {
            emitToPawn('close');
            closeRadialMenu();
        }
    });

    // ── AURORA CEF BRIDGE ────────────────────────────────────────────────────
    /*
     * Aurora omp-cef makes a global `cef` object available in the browser context.
     * Server-side Pawn uses CEF_EmitEvent() to fire these events.
     *
     * Pawn fires:  CEF_EmitEvent(playerid, browserid, "radial:open",  ...);
     *              CEF_EmitEvent(playerid, browserid, "radial:close", ...);
     */

    function registerCefListeners() {
        if (typeof cef === 'undefined' || typeof cef.on !== 'function') {
            // Not running inside the game yet — retry once after a short delay
            setTimeout(registerCefListeners, 300);
            return;
        }

        cef.on('radial:open', function () {
            openRadialMenu();
        });

        cef.on('radial:close', function () {
            closeRadialMenu();
        });
    }

    // ── INIT ─────────────────────────────────────────────────────────────────

    document.addEventListener('DOMContentLoaded', function () {
        registerCefListeners();
    });

    // Guard: also run if DOMContentLoaded already fired
    if (document.readyState === 'interactive' || document.readyState === 'complete') {
        registerCefListeners();
    }

}());
