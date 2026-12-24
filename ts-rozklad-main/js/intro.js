(function() {
  var intro = document.getElementById('tsd-intro');
  var canvas = document.getElementById('tsd-intro-canvas');
  var splash = document.getElementById('splash');
  var sbar = document.querySelector('#splash .sp-bar i');
  var st = document.getElementById('splash-st');
  var hi = document.getElementById('splash-hi');
  if (!intro || !canvas) return;
  var ctx = canvas.getContext('2d');
  var rafId = null;
  var splashTimer = null;

  function resizeCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  function easeOutExpo(t) { return t === 1 ? 1 : 1 - Math.pow(2, -10 * t); }
  function easeInOutCubic(t) { return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2; }
  function snapTension(t) { return 1 - Math.pow(1 - t, 5); }

  function drawArc(x0, y0, cx, cy, x1, y1, col, lw) {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 12;
    ctx.lineWidth = lw || 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
    ctx.restore();
  }

  function drawSharpBlade(x0, y0, tipX, tipY, x1, y1, col, lw) {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 18;
    ctx.lineWidth = lw || 3;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.restore();
  }

  function playClassicSplash() {
    if (!splash) return;
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    intro.style.display = 'none';
    clearTimeout(splashTimer);

    var hr = new Date().getHours();
    if (hi) hi.textContent = (hr < 5 ? 'Доброї ночі' : hr < 12 ? 'Доброго ранку' : hr < 18 ? 'Доброго дня' : 'Доброго вечора') + ', ' + ((typeof cfg!=='undefined'&&cfg.name)||localStorage.getItem('ts_nickname')||'Студенте');
    if (st) st.textContent = 'Синхронізація розкладу…';

    splash.classList.remove('out', 'gone');
    splash.style.display = 'flex';
    if (sbar) {
      var nb = sbar.cloneNode(false);
      sbar.parentNode.replaceChild(nb, sbar);
      sbar = nb;
    }

    setTimeout(function() { if (st) st.textContent = 'Готово'; }, 650);
    splashTimer = setTimeout(function() {
      splash.classList.add('out');
      setTimeout(function() {
        splash.classList.add('gone');
        splash.style.display = '';
      }, 520);
    }, 1150);
  }

  function playLoginReveal() {
    var mode = (typeof cfg!=='undefined'&&cfg.splashAnim)||'classic';
    if (mode === 'classic') {
      playClassicSplash();
      return;
    }

    if (splash) splash.classList.add('gone');
    if (rafId) cancelAnimationFrame(rafId);
    resizeCanvas();
    var w = window.innerWidth;
    var h = window.innerHeight;
    var cs = getComputedStyle(document.body);
    var bgCol = (cs.getPropertyValue('--bg') || '#0e1015').trim() || '#0e1015';
    var lineCol = (cs.getPropertyValue('--accent') || '#5b8cff').trim() || '#5b8cff';

    intro.style.display = 'block';
    intro.style.opacity = '1';
    var start = performance.now();

    function step(now) {
      var t = now - start;
      document.documentElement.classList.remove('intro-cv');
      ctx.clearRect(0, 0, w, h);

      /* 1. Хвиля / Струна */
      if (mode === 'wave') {
        var dur = 1100;
        var p = Math.min(1, t / dur);

        if (p < 0.25) {
          var k = snapTension(p / 0.25);
          ctx.fillStyle = bgCol;
          ctx.fillRect(0, 0, w, h);
          var half = (w * 0.5) * k;
          drawArc(w * 0.5 - half, h * 0.5, w * 0.5, h * 0.5, w * 0.5 + half, h * 0.5, lineCol, 2.4);
        } else if (p < 0.52) {
          var k = easeInOutCubic((p - 0.25) / 0.27);
          ctx.fillStyle = bgCol;
          ctx.fillRect(0, 0, w, h);
          var sag = h * 0.5 + k * Math.min(85, h * 0.11);
          drawArc(0, h * 0.5, w * 0.5, sag, w, h * 0.5, lineCol, 2.4);
        } else {
          var k = easeOutExpo((p - 0.52) / 0.48);
          var curtainTop = h * (1 - k);
          var edgeY = (h * 0.5) * (1 - k);
          var ctrlY = (h * 0.5 + Math.min(85, h * 0.11)) * (1 - k);

          ctx.fillStyle = bgCol;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(w, 0);
          ctx.lineTo(w, edgeY);
          ctx.quadraticCurveTo(w * 0.5, ctrlY, 0, edgeY);
          ctx.closePath();
          ctx.fill();

          if (curtainTop > 2) {
            drawArc(0, edgeY, w * 0.5, ctrlY, w, edgeY, lineCol, 2.4);
          }
        }

        if (p < 1) rafId = requestAnimationFrame(step);
        else intro.style.display = 'none';
        return;
      }

      /* 2. Струна / Катана */
      if (mode === 'katana') {
        var dur = 820;
        var p = Math.min(1, t / dur);
        ctx.fillStyle = bgCol;

        if (p < 0.36) {
          var k = snapTension(p / 0.36);
          ctx.fillRect(0, 0, w, h);
          var endX = w * k;
          var endY = h * (0.28 + 0.44 * k);
          drawSharpBlade(0, h * 0.28, endX, endY, endX, endY, lineCol, 3.2);
        } else {
          var k = snapTension((p - 0.36) / 0.64);
          var yL = (h * 0.28) * (1 - k);
          var yR = (h * 0.72) * (1 - k);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(w, 0);
          ctx.lineTo(w, yR);
          ctx.lineTo(0, yL);
          ctx.closePath();
          ctx.fill();
          if (yL > 1 || yR > 1) {
            drawSharpBlade(0, yL, w, yR, w, yR, lineCol, 3.2);
          }
        }

        if (p < 1) rafId = requestAnimationFrame(step);
        else intro.style.display = 'none';
        return;
      }

      /* 3. Розкриття ока / Щілини */
      if (mode === 'eye') {
        var dur = 1000;
        var p = Math.min(1, t / dur);
        var openAmt = p < 0.2 ? 0 : easeInOutCubic((p - 0.2) / 0.8);
        var gap = openAmt * (h * 0.55);
        var arch = openAmt * Math.min(150, h * 0.2);
        var topY = h * 0.5 - gap;
        var botY = h * 0.5 + gap;

        ctx.fillStyle = bgCol;
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, topY);
        ctx.quadraticCurveTo(w * 0.5, topY - arch, 0, topY);
        ctx.closePath(); ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, botY);
        ctx.quadraticCurveTo(w * 0.5, botY + arch, w, botY);
        ctx.lineTo(w, h); ctx.lineTo(0, h);
        ctx.closePath(); ctx.fill();

        if (openAmt < 0.99) {
          drawArc(0, topY, w * 0.5, topY - arch, w, topY, lineCol, 2.5);
          drawArc(0, botY, w * 0.5, botY + arch, w, botY, lineCol, 2.5);
        }
        if (p < 1) rafId = requestAnimationFrame(step);
        else intro.style.display = 'none';
        return;
      }

      /* 4. Прогрес-бар з ударом */
      var dur = 1120;
      var p = Math.min(1, t / dur);
      var barX = w * 0.16;
      var barW = w * 0.68;
      var barY = h * 0.52;

      if (p < 0.52) {
        var prog = easeInOutCubic(p / 0.52);
        ctx.fillStyle = bgCol;
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(barX, barY - 2, barW, 4);

        ctx.save();
        ctx.fillStyle = lineCol;
        ctx.shadowColor = lineCol;
        ctx.shadowBlur = 14;
        ctx.fillRect(barX, barY - 3, barW * prog, 6);
        ctx.restore();
      } else if (p < 0.72) {
        var hit = snapTension((p - 0.52) / 0.2);
        var kickX = hit * 18;
        var dropY = hit * Math.min(140, h * 0.18);
        ctx.fillStyle = bgCol;
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.fillStyle = lineCol;
        ctx.shadowColor = lineCol;
        ctx.shadowBlur = 20;
        ctx.fillRect(barX + kickX, barY + dropY - 3, barW, 6);
        ctx.restore();
      } else {
        var away = easeOutExpo((p - 0.72) / 0.28);
        var curtainH = h * (1 - away);
        var curBarY = (barY + Math.min(140, h * 0.18)) * (1 - away);
        ctx.fillStyle = bgCol;
        ctx.fillRect(0, 0, w, curtainH);
        if (curtainH > 4) {
          ctx.fillStyle = lineCol;
          ctx.fillRect(barX + 18, curBarY - 3, barW, 6);
        }
      }

      if (p < 1) rafId = requestAnimationFrame(step);
      else intro.style.display = 'none';
    }

    rafId = requestAnimationFrame(step);
  }

  window.playIntro = function () {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches) { playClassicSplash(); return; }
    playLoginReveal();
  };
})();

/* ---- v1.4 glue ---- */
(function(){
const $=id=>document.getElementById(id);
function fillFoot(){const n=(cfg.name||localStorage.getItem('ts_nickname')||'Студенте').trim()||'Студенте';if($('sf-who-name'))$('sf-who-name').textContent=n;if($('sf-av'))$('sf-av').textContent=n[0].toUpperCase()}
fillFoot();const _ac=window.applyCfg;if(typeof _ac==='function')window.applyCfg=function(){const r=_ac.apply(this,arguments);fillFoot();return r};
window.fillFoot=fillFoot;
if(document.documentElement.classList.contains('intro-cv'))playIntro();
})();
