(function(){
  "use strict";

  var COLS = 76, ROWS = 30;
  var DENSITY = " .:-=+*#%@";
  var pre = document.getElementById("eyePre");
  var zone = document.getElementById("eyeZone");
  var logEl = document.getElementById("log");
  var badge = document.getElementById("stateBadge");
  var roX = document.getElementById("roX"), roY = document.getElementById("roY"),
      roYaw = document.getElementById("roYaw"), roPitch = document.getElementById("roPitch"),
      roPupil = document.getElementById("roPupil");

  // pointer state
  var mx = 0, my = 0;          // target, -1..1
  var rawX = 0, rawY = 0;      // px inside zone, for the log
  var sx = 0, sy = 0;          // smoothed gaze
  var speed = 0;               // raw pointer speed, normalised units per second
  var lastNX = 0, lastNY = 0, lastEvtT = 0;
  var overUntil = 0;           // OVERDRIVE holds until this time
  var lastMove = performance.now();
  var hasPointer = false;

  // eye state
  var state = "STALK";
  var pupil = 0.31;
  var blinkNext = performance.now() + 2600;
  var blinkStart = 0;

  function hashNoise(x, y){
    var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function fmt(n, d){
    var s = (n >= 0 ? "+" : "-") + Math.abs(n).toFixed(d);
    return s;
  }

  // Speed comes from the RAW pointer, before any gaze smoothing:
  // distance travelled per second, so a fast sweep registers as fast
  // no matter how often pointer events fire.
  function handlePointer(clientX, clientY, t){
    var r = zone.getBoundingClientRect();
    var px = clientX - r.left, py = clientY - r.top;
    rawX = Math.max(0, Math.min(Math.round(r.width), Math.round(px)));
    rawY = Math.max(0, Math.min(Math.round(r.height), Math.round(py)));
    var nx = Math.max(-1, Math.min(1, (px / r.width) * 2 - 1));
    var ny = Math.max(-1, Math.min(1, (py / r.height) * 2 - 1));
    if (lastEvtT){
      // dt is capped at 150ms: a single quick jump between two events
      // still counts as the fast sweep it is, instead of being averaged
      // away over the whole gap between events.
      var dt = Math.min(Math.max((t - lastEvtT) / 1000, 0.004), 0.15);
      var inst = Math.hypot(nx - lastNX, ny - lastNY) / dt;
      if (inst > speed) speed = inst;   // peaks count; decay happens per frame
    }
    lastNX = nx; lastNY = ny; lastEvtT = t;
    mx = nx; my = ny;
    hasPointer = true;
    lastMove = performance.now();
  }
  zone.addEventListener("pointermove", function(e){ handlePointer(e.clientX, e.clientY, e.timeStamp); });
  zone.addEventListener("pointerdown", function(e){ handlePointer(e.clientX, e.clientY, e.timeStamp); });
  window.addEventListener("pointermove", function(e){
    // keep tracking even outside the zone, so it never feels dead
    if (e.target !== zone && !zone.contains(e.target)) {
      handlePointer(e.clientX, e.clientY, e.timeStamp);
    }
  }, { passive:true });

  // idle drift when nobody is touching it: slow, uneasy wandering
  var driftT = 0;
  function idleDrift(now){
    if (hasPointer && now - lastMove < 2600) return;
    driftT += 0.008;
    mx = Math.sin(driftT * 0.9) * 0.55;
    my = Math.cos(driftT * 0.63) * 0.35;
    rawX = Math.round((mx + 1) / 2 * zone.clientWidth);
    rawY = Math.round((my + 1) / 2 * zone.clientHeight);
  }

  function baseLid(){
    if (state === "OVERDRIVE") return 0.48;  // half-closed, drooping most
    if (state === "STARE") return 0.9;       // slightly narrowed
    return 1.0;                              // STALK: wide open
  }
  function lidOpen(now){
    var base = baseLid();
    if (blinkStart){
      var p = (now - blinkStart) / 190;
      if (p >= 1){ blinkStart = 0; blinkNext = now + 2400 + Math.random() * 3000; return base; }
      return (0.07 + 0.93 * Math.abs(p * 2 - 1)) * base;
    }
    if (now > blinkNext){ blinkStart = now; return 0.5 * base; }
    return base;
  }

  function updateState(now){
    var idle = now - lastMove;
    var centred = Math.hypot(mx, my) < 0.28;
    var target, ease;
    if (speed > 2.6) overUntil = now + 700;  // a fast sweep trips OVERDRIVE…
    if (now < overUntil){
      state = "OVERDRIVE"; target = 0.13; ease = 0.3;   // …and it holds, pupil snapping small
    } else if (idle > 1800 && centred && hasPointer){
      state = "STARE"; target = 0.14; ease = 0.16;
    } else {
      state = "STALK"; target = 0.31; ease = 0.16;      // largest pupil, calm
    }
    pupil += (target - pupil) * ease;
    if (Math.abs(target - pupil) < 0.006) pupil = target;  // settle exactly on 0.13 / 0.14 / 0.31
    pupil = Math.max(0.13, Math.min(0.31, pupil));
  }

  function render(now){
    idleDrift(now);
    sx += (mx - sx) * 0.3;
    sy += (my - sy) * 0.3;
    speed *= 0.86;
    updateState(now);
    var lid = lidOpen(now);
    var over = state === "OVERDRIVE";

    var cx = COLS / 2, cy = ROWS / 2;
    var gx = cx + sx * COLS * 0.185;
    var gy = cy + sy * ROWS * 0.30;
    var irisR = COLS * 0.158;
    var pupilThresh = pupil * 1.45;
    var t = now * 0.001;

    var html = "", curCls = null, buf = "";
    function push(ch, cls){
      if (cls === curCls){ buf += ch; }
      else {
        if (buf) html += curCls ? '<span class="' + curCls + '">' + buf + "</span>" : buf;
        curCls = cls; buf = ch;
      }
    }

    for (var y = 0; y < ROWS; y++){
      for (var x = 0; x < COLS; x++){
        var nx = (x - cx) / (COLS * 0.465);
        var ny = (y - cy) / (ROWS * 0.485);
        var yLim = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(nx), 3.1)), 0.5);
        // top lid droops a little more than the bottom
        var lim = yLim * lid * (ny < 0 ? 0.94 : 1.0);
        var any = Math.abs(ny);

        if (Math.abs(nx) >= 1 || any >= lim){
          if (Math.abs(nx) < 1 && any < lim + 0.075 && any >= lim){
            push("~", "c-lid"); // eyelid edge
          } else {
            push(" ", null);
          }
          continue;
        }

        var ix = x - gx, iy = (y - gy) * 1.92;
        var d = Math.sqrt(ix * ix + iy * iy) / irisR;
        var n = hashNoise(x, y);

        if (d < pupilThresh){
          push(" ", null); // the pupil: a solid black disc at every size, in every state
        } else if (d < 1){
          // radial streaks in the iris
          var ang = Math.atan2(iy, ix);
          var streak = 0.5 + 0.5 * Math.sin(ang * 14 + n * 5 + (over ? t * 6 : 0));
          var idx = Math.max(4, Math.min(9, Math.floor((1 - d) * 7 + streak * 3)));
          var ch = DENSITY.charAt(idx);
          var cls;
          if (d > 0.82 && (over || state === "STARE") && n > 0.2) cls = "c-teal"; // teal tint on the iris edge
          else if (over && n > 0.86) cls = "c-teal";               // teal glitch flecks
          else if (d < 0.52) cls = "c-i1";
          else if (d < 0.82) cls = streak > 0.62 ? "c-i1" : "c-i2";
          else cls = "c-i3";
          push(ch, cls);
        } else {
          // sclera — pale, shaded, faintly veined
          if (n > 0.965 || (n > 0.9 && Math.abs(ny) < 0.25)) { push("~", "c-sv"); }
          else {
            var sh = 1 - Math.min(1, Math.abs(nx) * 0.7 + any * 0.35);
            var chs = DENSITY.charAt(1 + Math.floor(n * 2.4 + sh * 1.2));
            push(chs === " " ? "." : chs, sh > 0.45 ? "c-s2" : "c-s1");
          }
        }
      }
      push("\n", null);
    }
    if (buf) html += curCls ? '<span class="' + curCls + '">' + buf + "</span>" : buf;
    pre.innerHTML = html;

    zone.classList.toggle("overdrive", over);
    badge.textContent = "[" + state + "]";
    badge.className = "state-badge" + (over ? " over" : (state === "STARE" ? " stare" : ""));
    if (state !== lastLoggedState){ lastLoggedState = state; writeLog(); }  // log a state change the moment it happens
    roX.textContent = rawX;
    roY.textContent = rawY;
    roYaw.textContent = fmt(sx * 35, 1) + "°";
    roPitch.textContent = fmt(sy * 22, 1) + "°";
    roPupil.textContent = pupil.toFixed(2);
  }

  // ---------- terminal log ----------
  var logLines = [];
  var lastLoggedState = "";
  function padSp(n, l){ var s = String(n); while (s.length < l) s = " " + s; return s; }
  function writeLog(){
    // ONE line per update, pixel x/y, exactly like the video:
    // [MOUSE:IN] x= 776 y= 484 | yaw=+0.01 pitch=+0.04 | pupil=0.31 | [STALK]
    logLines.push('<span class="lg-in">[MOUSE:IN]</span> x=' + padSp(rawX, 4) + " y=" + padSp(rawY, 4) +
      " | yaw=" + fmt(sx, 2) + " pitch=" + fmt(sy, 2) +
      " | pupil=" + pupil.toFixed(2) +
      ' | <span class="lg-state">[' + state + "]</span>");
    if (logLines.length > 21) logLines.splice(0, logLines.length - 21);
    logEl.innerHTML = logLines.join("\n");
  }

  // ---------- controls ----------
  var toast = document.getElementById("toast"), toastTimer = null;
  function showToast(msg){
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ toast.classList.remove("show"); }, 2200);
  }
  // ---------- copy + download ----------
  function copyFrom(id, label){
    var text = document.getElementById(id).textContent;
    function done(){ showToast(label + " copied — ready to paste into GitHub."); }
    if (navigator.clipboard && navigator.clipboard.writeText){
      navigator.clipboard.writeText(text).then(done, function(){ fallback(); });
    } else fallback();
    function fallback(){
      var ta = document.createElement("textarea");
      ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); done(); } catch(e){ showToast("Copy failed — long-press the code to copy it."); }
      document.body.removeChild(ta);
    }
  }
  var copyBtns = document.querySelectorAll("[data-copy]");
  for (var i = 0; i < copyBtns.length; i++){
    copyBtns[i].addEventListener("click", function(){
      copyFrom(this.getAttribute("data-copy"), this.getAttribute("data-copy") === "pyCode" ? "eye_crimson.py" : "eye.css");
    });
  }
  document.getElementById("btnDl").addEventListener("click", function(){
    var text = document.getElementById("pyCode").textContent;
    var blob = new Blob([text], { type: "text/x-python" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "eye_crimson.py";
    document.body.appendChild(a); a.click();
    setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 400);
    showToast("eye_crimson.py downloaded.");
  });

  // ---------- main loops ----------
  var lastFrame = 0;
  function frame(now){
    if (now - lastFrame > 33){ render(now); lastFrame = now; }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  writeLog();
  setInterval(writeLog, 150);  // real time: every line prints the pointer as it is right now
})();
