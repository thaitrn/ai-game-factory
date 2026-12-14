// 10_input.js — keyboard/mouse → input snapshot, with dash buffering and one-shot edges.
'use strict';
(function (G) {
  var NR = G.NR = G.NR || {};
  var TICK = NR.TICK;

  NR.Input = {
    attach: function (canvas) {
      var st = {
        keys: {},
        mouseX: 480, mouseY: 300,
        fireHeld: false,
        dashBuf: 0,            // seconds remaining on the dash input buffer
        pauseEdge: false,
        pickEdge: -1,
        rerollEdge: false,
        pickByClick: -1,
        autoFire: false,       // touch devices: fire continuously, aim = stick or nearest
        nearest: null,         // set by the main loop for touch auto-aim
        moveTouch: null, aimTouch: null
      };

      function keyToMove(k) {
        switch (k) {
          case 'w': case 'arrowup': return 'up';
          case 's': case 'arrowdown': return 'down';
          case 'a': case 'arrowleft': return 'left';
          case 'd': case 'arrowright': return 'right';
        }
        return null;
      }

      window.addEventListener('keydown', function (ev) {
        var k = (ev.key || '').toLowerCase();
        if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(k) >= 0) ev.preventDefault();
        if (k === ' ') { st.dashBuf = 0.12; return; }
        if (k === 'p' || k === 'escape') { st.pauseEdge = true; return; }
        if (k === 'e') { st.rerollEdge = true; return; }
        if (k === '1' || k === '2' || k === '3') { st.pickEdge = Number(k) - 1; return; }
        if (keyToMove(k)) { st.keys[keyToMove(k)] = true; }
      });
      window.addEventListener('keyup', function (ev) {
        var k = (ev.key || '').toLowerCase();
        if (keyToMove(k)) st.keys[keyToMove(k)] = false;
      });
      window.addEventListener('mousemove', function (ev) {
        var r = canvas.getBoundingClientRect();
        st.mouseX = (ev.clientX - r.left) * (NR.WIDTH / r.width);
        st.mouseY = (ev.clientY - r.top) * (NR.HEIGHT / r.height);
      });
      canvas.addEventListener('mousedown', function (ev) {
        if (ev.button === 0) st.fireHeld = true;
      });
      window.addEventListener('mouseup', function (ev) {
        if (ev.button === 0) st.fireHeld = false;
      });
      canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
      // Focus lost mid-keypress must not leave movement stuck after resume.
      window.addEventListener('blur', function () {
        st.keys = {};
        st.fireHeld = false;
        st.dashBuf = 0;
      });

      // ---- touch (iOS standard: left half = move stick, right half = aim stick) ----
      function toWorld(ev) {
        var r = canvas.getBoundingClientRect();
        return { x: (ev.clientX - r.left) * (NR.WIDTH / r.width), y: (ev.clientY - r.top) * (NR.HEIGHT / r.height) };
      }
      function clearMoveKeys() { st.keys.up = st.keys.down = st.keys.left = st.keys.right = false; }
      function applyMoveStick(x, y) {
        var dx = x - st.moveTouch.ox, dy = y - st.moveTouch.oy;
        clearMoveKeys();
        if (Math.hypot(dx, dy) < 14) return; // deadzone
        var oct = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)); // -4..4, screen y-down
        if (oct === 0) st.keys.right = true;
        else if (oct === 4 || oct === -4) st.keys.left = true;
        else if (oct > 0) { st.keys.down = true; if (oct === 1) st.keys.right = true; if (oct === 3) st.keys.left = true; }
        else { st.keys.up = true; if (oct === -1) st.keys.right = true; if (oct === -3) st.keys.left = true; }
      }
      canvas.addEventListener('pointerdown', function (ev) {
        st.autoFire = true; // any touch → touch device: auto-fire engages
        ev.preventDefault();
        var w = toWorld(ev);
        var r = canvas.getBoundingClientRect();
        var leftHalf = (ev.clientX - r.left) < r.width / 2;
        if (leftHalf && !st.moveTouch) {
          st.moveTouch = { id: ev.pointerId, ox: w.x, oy: w.y };
        } else if (!leftHalf && !st.aimTouch) {
          st.aimTouch = { id: ev.pointerId };
          st.mouseX = w.x; st.mouseY = w.y;
        }
      });
      window.addEventListener('pointermove', function (ev) {
        if (!st.moveTouch && !st.aimTouch) return;
        var w = toWorld(ev);
        if (st.moveTouch && ev.pointerId === st.moveTouch.id) applyMoveStick(w.x, w.y);
        else if (st.aimTouch && ev.pointerId === st.aimTouch.id) { st.mouseX = w.x; st.mouseY = w.y; }
      });
      function endTouch(ev) {
        if (st.moveTouch && ev.pointerId === st.moveTouch.id) { st.moveTouch = null; clearMoveKeys(); }
        if (st.aimTouch && ev.pointerId === st.aimTouch.id) st.aimTouch = null;
      }
      window.addEventListener('pointerup', endTouch);
      window.addEventListener('pointercancel', endTouch);
      canvas.addEventListener('touchstart', function (ev) { ev.preventDefault(); }, { passive: false });
      canvas.addEventListener('touchmove', function (ev) { ev.preventDefault(); }, { passive: false });
      // on-screen buttons (wired by the HUD)
      NR.Input.pressDash = function () { st.dashBuf = 0.12; };
      NR.Input.pressPause = function () { st.pauseEdge = true; };
      NR.Input.setNearest = function (x, y) { st.nearest = (x !== null) ? { x: x, y: y } : null; };

      // Called before each game tick: decrements the dash buffer.
      st.beginTick = function () {
        if (st.dashBuf > 0) st.dashBuf = Math.max(0, st.dashBuf - TICK);
      };

      // Snapshot consumed by game.update(); one-shot edges survive exactly one tick.
      // ax/ay are the aim DELTA from the player (world coords), so callers pass the origin.
      st.snapshot = function (originX, originY) {
        var fire = st.fireHeld, ax = st.mouseX - (originX || 0), ay = st.mouseY - (originY || 0);
        if (st.autoFire) {
          fire = true; // mobile standard: continuous fire
          if (!st.aimTouch && st.nearest) { ax = st.nearest.x - (originX || 0); ay = st.nearest.y - (originY || 0); }
        }
        return {
          up: !!st.keys.up, down: !!st.keys.down, left: !!st.keys.left, right: !!st.keys.right,
          ax: ax, ay: ay,
          fire: fire,
          dash: st.dashBuf > 0,
          pause: st.pauseEdge,
          pickUpgrade: st.pickEdge >= 0 ? st.pickEdge : st.pickByClick,
          reroll: st.rerollEdge
        };
      };

      // Called after all ticks this frame: clears one-shot edges.
      st.endTick = function () {
        st.pauseEdge = false;
        st.pickEdge = -1;
        st.pickByClick = -1;
        st.rerollEdge = false;
      };
      return st;
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
