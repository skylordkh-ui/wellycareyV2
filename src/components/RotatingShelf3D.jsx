import React, { useEffect, useRef, useState } from 'react';
import { formatRiel } from '../utils.js';

function getCleanImageSrc(product) {
  const raw = product.frontImage || product.image || '';
  if (raw.startsWith('/image/')) {
    const filename = raw.slice('/image/'.length);
    const stem = filename.replace(/\.[^/.]+$/, '');
    return `/clean_products/${stem}.png`;
  }
  return raw;
}

export default function RotatingShelf3D({ products = [], onSelectProduct }) {
  const containerRef = useRef(null);
  const ringRef = useRef(null);
  const itemRefs = useRef([]);
  const rotationRef = useRef(0);
  const targetRotationRef = useRef(0);
  const isDraggingRef = useRef(false);
  const lastXRef = useRef(0);
  const dragDeltaRef = useRef(0);
  const lastWheelStepRef = useRef(0);
  const rafRef = useRef(null);
  const lastFrontIndexRef = useRef(0);

  const [frontIndex, setFrontIndex] = useState(0);
  const [hoveredId, setHoveredId] = useState(null);

  const count = products.length || 1;
  const radius = Math.max(620, count * 28);

  // Direct-DOM 60fps animation loop (zero React re-renders during scroll/spin)
  useEffect(() => {
    const updateTransforms = () => {
      const rot = rotationRef.current;
      if (ringRef.current) {
        ringRef.current.style.transform = `rotateY(${rot}deg)`;
      }

      let bestCos = -2;
      let bestIdx = 0;

      for (let i = 0; i < count; i++) {
        const el = itemRefs.current[i];
        const baseAngle = (i / count) * 360;
        const totalAngle = baseAngle + rot;
        const rad = (totalAngle * Math.PI) / 180;
        const depthFactor = Math.cos(rad);

        if (depthFactor > bestCos) {
          bestCos = depthFactor;
          bestIdx = i;
        }

        if (el) {
          const scale = 0.78 + ((depthFactor + 1) / 2) * 0.28;
          // Fade out rear products smoothly so only the front arc is visible (no messy overlap)
          const opacity = depthFactor < 0.15 ? 0 : Math.min(1, (depthFactor - 0.15) / 0.45);
          const zIndex = Math.round((depthFactor + 1) * 50);

          el.style.transform = `rotateY(${baseAngle}deg) translateZ(${radius}px) rotateY(${-totalAngle}deg) scale(${scale})`;
          el.style.opacity = opacity.toFixed(3);
          el.style.pointerEvents = opacity > 0.2 ? 'auto' : 'none';
          el.style.zIndex = String(zIndex);
        }
      }

      if (bestIdx !== lastFrontIndexRef.current) {
        lastFrontIndexRef.current = bestIdx;
        setFrontIndex(bestIdx);
      }
    };

    const tick = () => {
      let needsUpdate = isDraggingRef.current;
      if (!isDraggingRef.current) {
        const diff = targetRotationRef.current - rotationRef.current;
        if (Math.abs(diff) > 0.02) {
          rotationRef.current += diff * 0.14;
          needsUpdate = true;
        } else if (rotationRef.current !== targetRotationRef.current) {
          rotationRef.current = targetRotationRef.current;
          needsUpdate = true;
        }
      }
      if (needsUpdate) {
        updateTransforms();
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    updateTransforms();
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [count, radius]);

  // Step one product at a time on wheel scroll
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const stepAngle = 360 / count;

    const handleWheel = (e) => {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 8) return;
      e.preventDefault();

      const now = performance.now();
      if (now - lastWheelStepRef.current < 260) return;
      lastWheelStepRef.current = now;

      const dir = delta > 0 ? -1 : 1;
      targetRotationRef.current += dir * stepAngle;
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [count]);

  const snapToNearest = () => {
    const stepAngle = 360 / count;
    if (Math.abs(dragDeltaRef.current) > 30) {
      const dir = dragDeltaRef.current > 0 ? 1 : -1;
      targetRotationRef.current += dir * stepAngle;
    } else {
      targetRotationRef.current = Math.round(rotationRef.current / stepAngle) * stepAngle;
    }
    dragDeltaRef.current = 0;
  };

  const handleTouchStart = (e) => {
    isDraggingRef.current = true;
    lastXRef.current = e.touches[0].clientX;
    dragDeltaRef.current = 0;
  };

  const handleTouchMove = (e) => {
    if (!isDraggingRef.current) return;
    const x = e.touches[0].clientX;
    const dx = x - lastXRef.current;
    lastXRef.current = x;
    dragDeltaRef.current += dx;
    rotationRef.current += dx * 0.14;
  };

  const handleTouchEnd = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    snapToNearest();
  };

  const handleMouseDown = (e) => {
    isDraggingRef.current = true;
    lastXRef.current = e.clientX;
    dragDeltaRef.current = 0;
  };

  const handleMouseMove = (e) => {
    if (!isDraggingRef.current) return;
    const dx = e.clientX - lastXRef.current;
    lastXRef.current = e.clientX;
    dragDeltaRef.current += dx;
    rotationRef.current += dx * 0.12;
  };

  const handleMouseUp = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    snapToNearest();
  };

  const activeProduct =
    products.find((p) => p.id === hoveredId) || products[frontIndex] || null;

  return (
    <section
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      aria-label="360 Degree Rotating Vanity Shelf"
      className="relative w-full h-screen min-h-[620px] bg-gradient-to-b from-slate-950 via-emerald-950/80 to-slate-950 overflow-hidden flex flex-col items-center justify-center select-none cursor-grab active:cursor-grabbing"
    >
      {/* Subtle Ambient Glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(16,185,129,0.16),transparent_65%)]" />

      {/* 3D Perspective Stage */}
      <div
        className="relative w-full h-[520px] flex items-center justify-center"
        style={{ perspective: '1400px' }}
      >
        {/* Floating Glass / Acrylic Ring Platform */}
        <div
          className="pointer-events-none absolute rounded-full border border-white/20 bg-white/5 backdrop-blur-md shadow-[0_25px_80px_rgba(16,185,129,0.2)]"
          style={{
            width: `${radius * 2.15}px`,
            height: `${radius * 2.15}px`,
            transform: 'rotateX(78deg) translateZ(-165px)',
          }}
        />

        {/* 360° Rotating Carousel Ring */}
        <div
          ref={ringRef}
          className="relative w-0 h-0 will-change-transform"
          style={{ transformStyle: 'preserve-3d' }}
        >
          {products.map((product, index) => {
            const isHovered = hoveredId === product.id;
            const cleanSrc = getCleanImageSrc(product);

            return (
              <div
                key={product.id}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                onMouseEnter={() => setHoveredId(product.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onSelectProduct) onSelectProduct(product);
                }}
                style={{
                  position: 'absolute',
                  left: '-105px',
                  top: '-140px',
                  width: '210px',
                  height: '280px',
                  transformStyle: 'preserve-3d',
                  willChange: 'transform, opacity',
                  cursor: 'pointer',
                  zIndex: isHovered ? 200 : undefined,
                }}
                className="flex flex-col items-center justify-end"
              >
                {/* Product Bottle / Jar with Clean Glass Card (no per-card backdrop-blur for 60fps) */}
                <div
                  style={{
                    transition: 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
                    transform: isHovered
                      ? 'translateY(-18px) translateZ(45px) scale(1.12)'
                      : 'translateY(0px) translateZ(0px) scale(1)',
                    backfaceVisibility: 'hidden',
                  }}
                  className="relative w-48 h-64 p-4 rounded-3xl bg-gradient-to-br from-white/18 via-emerald-400/10 to-white/5 border border-white/20 shadow-[0_16px_40px_rgba(0,0,0,0.35)] flex items-center justify-center"
                >
                  <img
                    src={cleanSrc}
                    alt={product.name}
                    draggable={false}
                    className="w-full h-full object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.45)]"
                    onError={(e) => {
                      if (e.currentTarget.src !== product.image && product.image) {
                        e.currentTarget.src = product.image;
                      } else {
                        e.currentTarget.src =
                          'https://placehold.co/300x400/0f172a/94a3b8?text=Product';
                      }
                    }}
                  />
                </div>

                {/* Contact Shadow on Shelf */}
                <div
                  style={{
                    transition: 'all 0.45s cubic-bezier(0.22, 1, 0.36, 1)',
                    transform: isHovered ? 'scale(1.35)' : 'scale(1)',
                    opacity: isHovered ? 0.55 : 0.35,
                  }}
                  className="w-32 h-4 rounded-full bg-black/70 blur-md -mt-2"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating Label Below Shelf */}
      {activeProduct && (
        <div className="mt-6 z-20 px-6 py-3 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 shadow-2xl text-center text-white transition-all duration-300">
          <p className="text-[10px] uppercase tracking-[0.2em] text-emerald-300 font-semibold">
            {activeProduct.brand || 'Welly & Carey'}
          </p>
          <p className="text-sm sm:text-base font-bold tracking-tight mt-0.5">
            {activeProduct.name}
          </p>
          <p className="text-xs sm:text-sm font-semibold text-emerald-300 mt-0.5">
            {formatRiel(activeProduct.price)}
          </p>
        </div>
      )}

      {/* Subtle Interaction Hint */}
      <p className="mt-4 text-[11px] uppercase tracking-[0.22em] text-white/45 font-medium">
        Swipe or scroll to rotate • Click to inspect
      </p>
    </section>
  );
}
