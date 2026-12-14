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
        pickByClick: -1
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

      // Called before each game tick: decrements the dash buffer.
      st.beginTick = function () {
        if (st.dashBuf > 0) st.dashBuf = Math.max(0, st.dashBuf - TICK);
      };

      // Snapshot consumed by game.update(); one-shot edges survive exactly one tick.
      // ax/ay are the aim DELTA from the player (world coords), so callers pass the origin.
      st.snapshot = function (originX, originY) {
        return {
          up: !!st.keys.up, down: !!st.keys.down, left: !!st.keys.left, right: !!st.keys.right,
          ax: st.mouseX - (originX || 0), ay: st.mouseY - (originY || 0),
          fire: st.fireHeld,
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
