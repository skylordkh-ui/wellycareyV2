import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Sparkles,
  Droplets,
  ShoppingBag,
  Zap,
  Layers,
  ChevronLeft,
  ChevronRight,
  ShoppingCart,
  Eye,
} from 'lucide-react';
import { formatRiel } from '../utils.js';

const TOTAL_FRAMES = 120;
const FRAME_PATH = (index) => `./frames/frame_${String(index).padStart(3, '0')}.webp`;

/**
 * Computes smooth opacity and Y-translation for a story beat
 * within a [start, end] scroll progress window (0.0 to 1.0).
 */
function getBeatStyle(progress, start, end) {
  const fadeMargin = 0.05;
  let opacity = 0;
  let translateY = 20;

  if (progress >= start && progress <= end) {
    if (progress < start + fadeMargin) {
      const t = (progress - start) / fadeMargin;
      opacity = t;
      translateY = (1 - t) * 20;
    } else if (progress > end - fadeMargin) {
      const t = (end - progress) / fadeMargin;
      opacity = t;
      translateY = (1 - t) * -14;
    } else {
      opacity = 1;
      translateY = 0;
    }
  }

  return {
    opacity: Math.max(0, Math.min(1, opacity)),
    transform: `translate3d(0, ${translateY.toFixed(2)}px, 0)`,
    pointerEvents: opacity > 0.15 ? 'auto' : 'none',
  };
}

export default function ScrollShowcase({
  products = [],
  onAddToCart,
  onSelectProduct,
}) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const imagesRef = useRef(new Array(TOTAL_FRAMES).fill(null));
  const productImagesRef = useRef([]);
  const targetFrameRef = useRef(0);
  const currentFrameRef = useRef(0);
  const progressRef = useRef(0);
  const smoothedProgressRef = useRef(0);
  const rafRef = useRef(null);

  // 'fast' = scroll-driven product switching
  const [scrollMode] = useState('fast');
  const [activeProductIndex, setActiveProductIndex] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [loadState, setLoadState] = useState({
    loaded: 0,
    failed: 0,
    isReady: false,
    isFallback: false,
  });

  // Preload product images
  useEffect(() => {
    if (!products || products.length === 0) return;
    productImagesRef.current = products.map((p) => {
      const img = new Image();
      img.src = p.image;
      return img;
    });
  }, [products]);

  // Preload image sequence
  useEffect(() => {
    let isMounted = true;
    let loadedCount = 0;
    let failedCount = 0;
    const initialThreshold = 15;

    const loadFrame = (index) => {
      const img = new Image();
      img.src = FRAME_PATH(index + 1);

      img.onload = () => {
        if (!isMounted) return;
        imagesRef.current[index] = img;
        loadedCount += 1;

        setLoadState((prev) => ({
          ...prev,
          loaded: loadedCount,
          isReady: prev.isReady || loadedCount >= initialThreshold,
        }));
      };

      img.onerror = () => {
        if (!isMounted) return;
        failedCount += 1;
        const shouldFallback = failedCount >= 10 && loadedCount === 0;
        setLoadState((prev) => ({
          ...prev,
          failed: failedCount,
          isFallback: prev.isFallback || shouldFallback,
          isReady: prev.isReady || shouldFallback,
        }));
      };
    };

    const priorityIndices = [];
    const remainingIndices = [];
    for (let i = 0; i < TOTAL_FRAMES; i++) {
      if (i % 4 === 0 || i < 15) {
        priorityIndices.push(i);
      } else {
        remainingIndices.push(i);
      }
    }

    priorityIndices.forEach(loadFrame);
    const timer = setTimeout(() => {
      if (isMounted) remainingIndices.forEach(loadFrame);
    }, 150);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, []);

  // Draw current frame or clean modern product spotlight onto high-DPI canvas
  const renderCanvas = useCallback(
    (frameIndex, progress, isFallback, mode, stepIdx) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      if (!isFallback) {
        let img = imagesRef.current[frameIndex];
        if (!img) {
          for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
            if (imagesRef.current[frameIndex - offset]) {
              img = imagesRef.current[frameIndex - offset];
              break;
            }
            if (imagesRef.current[frameIndex + offset]) {
              img = imagesRef.current[frameIndex + offset];
              break;
            }
          }
        }

        if (img && img.complete && img.naturalWidth > 0) {
          const imgRatio = img.naturalWidth / img.naturalHeight;
          const canvasRatio = width / height;
          let drawWidth, drawHeight, offsetX, offsetY;

          if (canvasRatio > imgRatio) {
            drawWidth = width;
            drawHeight = width / imgRatio;
            offsetX = 0;
            offsetY = (height - drawHeight) / 2;
          } else {
            drawHeight = height;
            drawWidth = height * imgRatio;
            offsetX = (width - drawWidth) / 2;
            offsetY = 0;
          }

          ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
          ctx.restore();
          return;
        }
      }

      // Sleek dark-emerald studio backdrop
      const cx = width / 2;
      const cy = height / 2;

      const bgGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * 0.8);
      bgGrad.addColorStop(0, '#064e3b');
      bgGrad.addColorStop(0.5, '#022c22');
      bgGrad.addColorStop(1, '#020617');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      ctx.restore();
    },
    []
  );

  // Scroll listener & requestAnimationFrame loop
  useEffect(() => {
    const handleScroll = () => {
      const el = containerRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const scrollableDistance = el.offsetHeight - window.innerHeight;
      if (scrollableDistance <= 0) return;

      const rawProgress = -rect.top / scrollableDistance;
      const clamped = Math.max(0, Math.min(1, rawProgress));
      progressRef.current = clamped;
      targetFrameRef.current = Math.min(
        TOTAL_FRAMES - 1,
        Math.floor(clamped * (TOTAL_FRAMES - 1))
      );
      setScrollProgress(clamped);

      if (scrollMode === 'fast' && products.length > 0) {
        const idx = Math.min(
          products.length - 1,
          Math.round(clamped * (products.length - 1))
        );
        setActiveProductIndex(idx);
      }
    };

    const tick = () => {
      // Silky-smooth damped interpolation for scroll progress
      smoothedProgressRef.current += (progressRef.current - smoothedProgressRef.current) * 0.08;

      const lerpSpeed = 0.08;
      const diff = targetFrameRef.current - currentFrameRef.current;
      if (Math.abs(diff) > 0.02) {
        currentFrameRef.current += diff * lerpSpeed;
      } else {
        currentFrameRef.current = targetFrameRef.current;
      }

      const frameToDraw = Math.round(currentFrameRef.current);
      renderCanvas(
        frameToDraw,
        smoothedProgressRef.current,
        loadState.isFallback,
        scrollMode,
        activeProductIndex
      );
      rafRef.current = requestAnimationFrame(tick);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    handleScroll();
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [loadState.isFallback, renderCanvas, scrollMode, activeProductIndex, products.length]);

  const handleStep = (dir) => {
    if (products.length === 0) return;
    setActiveProductIndex((prev) => {
      const next = prev + dir;
      if (next < 0) return products.length - 1;
      if (next >= products.length) return 0;
      return next;
    });
  };

  const activeProduct = products[activeProductIndex];
  const beat1Style = getBeatStyle(scrollProgress, 0.0, 0.25);
  const beat2Style = getBeatStyle(scrollProgress, 0.35, 0.6);
  const beat3Style = getBeatStyle(scrollProgress, 0.7, 0.95);
  const loadPercent = Math.min(100, Math.round((loadState.loaded / 15) * 100));

  return (
    <section
      ref={containerRef}
      aria-label="3D Skincare Showcase"
      className={`relative w-full bg-slate-950 select-none ${
        scrollMode === 'fast' ? 'h-[600vh]' : 'h-screen'
      }`}
    >
      {/* Sticky Full-Screen Viewport */}
      <div className="sticky top-0 w-full h-screen overflow-hidden flex items-center justify-center">
        <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />

        {/* Subtle Vignette */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/60 via-transparent to-slate-950/80" />

        {/* Loading Overlay */}
        {!loadState.isReady && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-md text-white transition-opacity duration-500">
            <div className="w-10 h-10 rounded-full border-2 border-emerald-500/30 border-t-emerald-400 animate-spin mb-4" />
            <p className="text-[11px] font-semibold uppercase tracking-[0.25em] text-emerald-300">
              Loading {loadPercent}%
            </p>
          </div>
        )}



        {/* Clean Studio Product Card */}
        {activeProduct && loadState.isFallback && (
          <div className="relative z-10 flex items-center justify-center lg:mr-80 px-6">
            <div className="w-[74vw] max-w-[380px] h-[46vh] max-h-[420px] rounded-3xl bg-white p-6 sm:p-8 shadow-2xl flex items-center justify-center transition-all duration-300">
              <img
                key={activeProduct.id}
                src={activeProduct.image}
                alt={activeProduct.name}
                className="w-full h-full object-contain mix-blend-multiply transition-transform duration-300"
                onError={(e) => {
                  e.currentTarget.src = 'https://placehold.co/400x400/f8fafc/64748b?text=Product';
                }}
              />
            </div>
          </div>
        )}

        {/* Product Detail Panel Beside the Product (Desktop) */}
        {activeProduct && (
          <div className="hidden lg:block absolute right-10 top-1/2 -translate-y-1/2 w-80 z-20">
            <div className="p-6 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 shadow-2xl text-white">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[10px] font-semibold uppercase tracking-wider">
                  {activeProduct.category || 'Skincare'}
                </span>
                <span
                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                    activeProduct.stock > 0 ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {activeProduct.stock > 0 ? `In Stock (${activeProduct.stock})` : 'Out of Stock'}
                </span>
              </div>

              <p className="text-[11px] uppercase tracking-[0.18em] text-slate-300 font-semibold">
                {activeProduct.brand || 'WellyandCarey'}
              </p>
              <h2 className="text-xl font-bold tracking-tight leading-snug mt-1">
                {activeProduct.name}
              </h2>

              {activeProduct.size && (
                <p className="text-xs text-slate-300 mt-1">{activeProduct.size}</p>
              )}

              {activeProduct.description && (
                <p className="text-xs text-slate-200/85 mt-3 leading-relaxed line-clamp-4">
                  {activeProduct.description}
                </p>
              )}

              <div className="mt-5 pt-4 border-t border-white/15 flex items-center justify-between gap-3">
                <div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                    Price
                  </span>
                  <span className="text-lg font-bold text-emerald-300">
                    {formatRiel(activeProduct.price)}
                  </span>
                </div>

                {onAddToCart && (
                  <button
                    onClick={() => onAddToCart(activeProduct)}
                    disabled={activeProduct.stock <= 0}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 text-xs font-bold transition shadow-lg active:scale-95 cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>{activeProduct.stock <= 0 ? 'Sold Out' : 'Order'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Minimal Navigation Arrows & Counter */}
        {activeProduct && (
          <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3">
            <button
              onClick={() => handleStep(-1)}
              aria-label="Previous product"
              className="p-3 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-xl border border-white/15 text-white transition active:scale-95 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-semibold text-white/80 tracking-widest px-2">
              {activeProductIndex + 1} / {products.length}
            </span>
            <button
              onClick={() => handleStep(1)}
              aria-label="Next product"
              className="p-3 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-xl border border-white/15 text-white transition active:scale-95 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Story Beat 1: Headline (0% - 25%) */}
        {scrollMode === 'fast' && (
          <div
            style={beat1Style}
            className="hidden md:block absolute left-10 bottom-20 max-w-sm z-10 transition-opacity duration-150"
          >
            <div className="p-6 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 shadow-2xl text-white">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300 mb-2">
                <Sparkles className="w-3.5 h-3.5" /> WellyandCarey
              </span>
              <h1 className="text-3xl font-bold tracking-tight leading-tight">
                Pure Botanical Science.
              </h1>
              <p className="text-xs text-slate-200/90 mt-2 leading-relaxed">
                Curated skincare engineered for barrier repair, deep hydration, and effortless daily radiance.
              </p>
            </div>
          </div>
        )}

        {/* Story Beat 2: Key Benefit / Ingredients (35% - 60%) */}
        {scrollMode === 'fast' && (
          <div
            style={beat2Style}
            className="hidden md:block absolute right-10 top-1/2 -translate-y-1/2 max-w-xs z-10 transition-opacity duration-150"
          >
            <div className="p-6 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 shadow-2xl text-white">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300 mb-2">
                <Droplets className="w-3.5 h-3.5" /> Clinical Actives
              </span>
              <h2 className="text-2xl font-bold tracking-tight leading-tight">
                Better Ingredients, Visible Results.
              </h2>
              <p className="text-xs text-slate-200/90 mt-2 leading-relaxed">
                Centella Asiatica, Niacinamide, and c-PDRN complexes formulated clean and lab-tested.
              </p>
            </div>
          </div>
        )}

        {/* Story Beat 3: Call-to-Action (70% - 95%) */}
        {scrollMode === 'fast' && (
          <div
            style={beat3Style}
            className="hidden md:block absolute left-10 bottom-20 max-w-sm z-10 transition-opacity duration-150"
          >
            <div className="p-6 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 shadow-2xl text-white">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300 mb-2">
                <ShoppingBag className="w-3.5 h-3.5" /> Ready to Glow
              </span>
              <h2 className="text-2xl font-bold tracking-tight leading-tight">
                Build Your Ritual.
              </h2>
              <p className="text-xs text-slate-200/90 mt-2 leading-relaxed">
                Add your favorite skincare directly to your cart and order together in one message.
              </p>
            </div>
          </div>
        )}

        {/* Minimal Scroll Progress Bar */}
        <div className="pointer-events-none absolute bottom-0 left-0 right-0 h-0.5 bg-white/10">
          <div
            className="h-full bg-emerald-400 transition-all duration-75"
            style={{ width: `${(scrollProgress * 100).toFixed(1)}%` }}
          />
        </div>
      </div>
    </section>
  );
}
