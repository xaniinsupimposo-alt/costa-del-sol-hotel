/* Costa Del Sol Hotel — Scroll-Scrubbed Canvas Film + GSAP + Lenis */
(function () {
  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.innerWidth < 768;

  const DESKTOP_FRAMES = 197;
  const MOBILE_FRAMES = 141;
  const frameCount = isMobile ? MOBILE_FRAMES : DESKTOP_FRAMES;
  const frameDir = isMobile ? "frames/mobile" : "frames/desktop";

  const pad4 = (n) => String(n).padStart(4, "0");
  const frameUrl = (index) => frameDir + "/f_" + pad4(index + 1) + ".webp";

  const canvas = document.getElementById("cinema-canvas");
  const ctx = canvas.getContext("2d", { alpha: false });
  const posterEl = document.getElementById("cinema-poster");
  const stageEl = document.getElementById("cinema-stage");
  const headerEl = document.getElementById("site-header");
  const scrollCue = document.getElementById("scroll-cue");
  const slides = Array.from(document.querySelectorAll(".chapter-slide"));
  const railDots = Array.from(document.querySelectorAll(".rail-dot"));
  const sunDisc = document.getElementById("sun-disc");

  const frames = new Array(frameCount).fill(null);
  const loading = new Array(frameCount).fill(false);

  let targetFrame = 0;
  let renderedFrame = -1;
  let smoothFrame = 0;
  let activeChapter = 0;

  const chapterTints = ["#1a140f", "#171c15", "#1c1510", "#06243a"];

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderedFrame = -1;
    drawBestFrame(Math.round(smoothFrame));
  }

  function drawImageCover(img) {
    const cw = window.innerWidth;
    const ch = window.innerHeight;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    const scale = Math.max(cw / iw, ch / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    const dx = (cw - dw) * 0.5;
    const dy = (ch - dh) * 0.5;
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  function findNearestLoaded(idx) {
    if (frames[idx]) return idx;
    for (let offset = 1; offset < frameCount; offset++) {
      if (idx - offset >= 0 && frames[idx - offset]) return idx - offset;
      if (idx + offset < frameCount && frames[idx + offset]) return idx + offset;
    }
    return -1;
  }

  function drawBestFrame(idx) {
    const clamped = Math.max(0, Math.min(frameCount - 1, idx));
    const best = findNearestLoaded(clamped);
    if (best === -1) return;
    if (best === renderedFrame) return;
    drawImageCover(frames[best]);
    renderedFrame = best;
    if (posterEl && posterEl.style.opacity !== "0") {
      posterEl.style.opacity = "0";
    }
  }

  function loadFrame(idx) {
    if (idx < 0 || idx >= frameCount || frames[idx] || loading[idx]) return Promise.resolve();
    loading[idx] = true;
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        frames[idx] = img;
        if (Math.abs(idx - Math.round(smoothFrame)) <= 2) {
          renderedFrame = -1;
          drawBestFrame(Math.round(smoothFrame));
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = frameUrl(idx);
    });
  }

  // Smart progressive preload: first 16 frames + sparse keyframes across whole film, then fill all
  async function preloadSequence() {
    const priority = [];
    for (let i = 0; i < Math.min(16, frameCount); i++) priority.push(i);
    for (let i = 16; i < frameCount; i += 8) priority.push(i);
    await Promise.all(priority.slice(0, 8).map(loadFrame));
    drawBestFrame(0);

    const rest = [];
    for (let i = 8; i < priority.length; i++) rest.push(priority[i]);
    for (let i = 0; i < frameCount; i++) {
      if (!frames[i] && !loading[i]) rest.push(i);
    }

    const batchSize = isMobile ? 4 : 6;
    for (let i = 0; i < rest.length; i += batchSize) {
      await Promise.all(rest.slice(i, i + batchSize).map(loadFrame));
    }
  }

  function setChapter(idx) {
    if (idx === activeChapter) return;
    activeChapter = idx;
    slides.forEach((s, i) => {
      s.classList.toggle("is-active", i === idx);
      s.classList.toggle("is-past", i < idx);
    });
    railDots.forEach((d, i) => d.classList.toggle("is-active", i === idx));
    if (stageEl) stageEl.style.backgroundColor = chapterTints[idx] || "#06243a";
  }

  // Smooth RAF loop for silky scrub
  function tick() {
    const diff = targetFrame - smoothFrame;
    if (Math.abs(diff) > 0.04) {
      smoothFrame += diff * (prefersReduced ? 1 : 0.18);
      drawBestFrame(Math.round(smoothFrame));
    }
    requestAnimationFrame(tick);
  }

  // Header scroll state & Signature Sun Descent across whole document
  function updateGlobalScroll() {
    const y = window.scrollY;
    headerEl.classList.toggle("is-scrolled", y > 40);
    if (scrollCue) scrollCue.style.opacity = y > 90 ? "0" : "1";

    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.min(1, Math.max(0, y / maxScroll));

    if (sunDisc && !prefersReduced) {
      // Sun descends gently from top-right toward horizon and fades smoothly right as the finale sun lockup appears
      const translateY = pct * (window.innerHeight * 0.62);
      const scale = 1 - pct * 0.18;
      const opacity = pct > 0.86 ? Math.max(0, (1 - pct) / 0.14) : 0.9;
      sunDisc.style.transform = "translate3d(0, " + translateY.toFixed(1) + "px, 0) scale(" + scale.toFixed(3) + ")";
      sunDisc.style.opacity = opacity.toFixed(3);
    }
  }

  // Init GSAP + Lenis
  function initMotion() {
    if (typeof gsap === "undefined" || typeof ScrollTrigger === "undefined") {
      // Fallback native scroll
      window.addEventListener("scroll", () => {
        updateGlobalScroll();
        const rect = stageEl.getBoundingClientRect();
        const total = Math.max(1, stageEl.offsetHeight - window.innerHeight);
        const progress = Math.min(1, Math.max(0, -rect.top / total));
        targetFrame = progress * (frameCount - 1);
        setChapter(Math.min(3, Math.floor(progress * 4)));
      }, { passive: true });
      return;
    }

    gsap.registerPlugin(ScrollTrigger);

    // Lenis smooth scroll
    let lenis = null;
    if (typeof Lenis !== "undefined" && !prefersReduced) {
      lenis = new Lenis({
        duration: 1.15,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
        touchMultiplier: 1.4
      });
      lenis.on("scroll", () => {
        ScrollTrigger.update();
        updateGlobalScroll();
      });
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      window.addEventListener("scroll", updateGlobalScroll, { passive: true });
    }

    // Opening curtain timeline (quick, 0.95s)
    const curtain = document.getElementById("intro-curtain");
    if (curtain && !prefersReduced) {
      const tl = gsap.timeline({
        onComplete: () => { curtain.style.display = "none"; }
      });
      tl.fromTo(".intro-emblem", { scale: 0.72, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.42, ease: "power3.out" })
        .to(".intro-wordmark", { opacity: 1, duration: 0.32, ease: "power2.out" }, "-=0.18")
        .to(curtain, { opacity: 0, duration: 0.42, ease: "power2.inOut" }, "+=0.12");
    } else if (curtain) {
      curtain.style.display = "none";
    }

    // Cinema ScrollTrigger
    ScrollTrigger.create({
      trigger: stageEl,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        const p = self.progress;
        targetFrame = p * (frameCount - 1);
        const chapterIdx = p < 0.24 ? 0 : p < 0.50 ? 1 : p < 0.75 ? 2 : 3;
        setChapter(chapterIdx);
        // Proactively prioritize nearby frames
        const center = Math.round(targetFrame);
        for (let k = -3; k <= 5; k++) loadFrame(center + k);
      }
    });

    // Rail dot click jumps smoothly to chapter
    railDots.forEach((dot, idx) => {
      dot.addEventListener("click", () => {
        const total = stageEl.offsetHeight - window.innerHeight;
        const targetY = stageEl.offsetTop + total * (idx * 0.255 + 0.02);
        if (lenis) lenis.scrollTo(targetY, { duration: 1.1 });
        else window.scrollTo({ top: targetY, behavior: "smooth" });
      });
    });

    // Smooth anchor links
    document.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener("click", (e) => {
        const id = link.getAttribute("href");
        if (!id || id === "#") return;
        const target = document.querySelector(id);
        if (!target) return;
        e.preventDefault();
        if (lenis) lenis.scrollTo(target, { duration: 1.1 });
        else target.scrollIntoView({ behavior: "smooth" });
      });
    });

    // Editorial reveals
    if (!prefersReduced) {
      gsap.utils.toArray(".reveal").forEach((el) => {
        gsap.to(el, {
          opacity: 1,
          y: 0,
          duration: 0.85,
          ease: "power3.out",
          scrollTrigger: {
            trigger: el,
            start: "top 86%",
            once: true
          }
        });
      });

      // Parallax on chalets collage cards
      gsap.to(".photo-card--stack", {
        y: -32,
        ease: "none",
        scrollTrigger: {
          trigger: ".chalets-collage",
          start: "top bottom",
          end: "bottom top",
          scrub: true
        }
      });

      // Finale: Sun descends smoothly onto the blue wave
      gsap.to(".finale-sun", {
        y: 6,
        ease: "power2.out",
        scrollTrigger: {
          trigger: ".section-reserva",
          start: "top 80%",
          end: "center center",
          scrub: true
        }
      });
    }
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  preloadSequence();
  updateGlobalScroll();
  initMotion();
  requestAnimationFrame(tick);
})();
