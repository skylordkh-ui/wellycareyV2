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
  const itemRefs = useRef([]);
  const rotationRef = useRef(0);
  const targetRotationRef = useRef(0);
  const isDraggingRef = useRef(false);
  const lastXRef = useRef(0);
  const dragDeltaRef = useRef(0);
  const wheelAccumRef = useRef(0);
  const rafRef = useRef(null);
  const lastFrontIndexRef = useRef(0);

  const [frontIndex, setFrontIndex] = useState(0);
  const [hoveredId, setHoveredId] = useState(null);

  const count = products.length || 1;
  const radiusX = 540; // horizontal arc spread

  // Crisp 2D-projected 3D arc (zero preserve-3d rasterization blur, 60fps)
  useEffect(() => {
    const updatePositions = () => {
      const rot = rotationRef.current;
      let bestCos = -2;
      let bestIdx = 0;

      for (let i = 0; i < count; i++) {
        const el = itemRefs.current[i];
        const baseAngle = (i / count) * 360;
        const totalAngle = baseAngle + rot;
        const rad = (totalAngle * Math.PI) / 180;
        const cos = Math.cos(rad); // 1 = front, -1 = back
        const sin = Math.sin(rad); // -1 = left, 1 = right

        if (cos > bestCos) {
          bestCos = cos;
          bestIdx = i;
        }

        if (el) {
          const x = sin * radiusX;
          const y = (1 - cos) * 28; // subtle arc depth
          const scale = 0.78 + ((cos + 1) / 2) * 0.28;
          const opacity = cos < 0.2 ? 0 : Math.min(1, (cos - 0.2) / 0.45);
          const zIndex = Math.round((cos + 1) * 50);

          el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)})`;
          el.style.opacity = opacity.toFixed(3);
          el.style.pointerEvents = opacity > 0.25 ? 'auto' : 'none';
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
        updatePositions();
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    updatePositions();
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [count]);

  // Responsive wheel accumulator: steps smoothly one product at a time
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const stepAngle = 360 / count;

    const handleWheel = (e) => {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(delta) < 2) return;
      e.preventDefault();

      wheelAccumRef.current += delta;
      const threshold = 45;
      if (Math.abs(wheelAccumRef.current) >= threshold) {
        const dir = wheelAccumRef.current > 0 ? -1 : 1;
        targetRotationRef.current += dir * stepAngle;
        wheelAccumRef.current = 0;
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [count]);

  const snapToNearest = () => {
    const stepAngle = 360 / count;
    if (Math.abs(dragDeltaRef.current) > 25) {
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
    rotationRef.current += dx * 0.16;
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
    rotationRef.current += dx * 0.14;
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

      {/* Crisp 2D-Projected Stage */}
      <div className="relative w-full h-[540px] flex items-center justify-center">
        {/* Floating Glass / Acrylic Platform */}
        <div
          className="pointer-events-none absolute bottom-10 w-[760px] max-w-[90vw] h-24 rounded-full border border-white/15 bg-white/5 shadow-[0_25px_80px_rgba(16,185,129,0.2)]"
          style={{ transform: 'perspective(900px) rotateX(72deg)' }}
        />

        {/* Products */}
        <div className="relative w-0 h-0">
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
                  left: '-130px',
                  top: '-170px',
                  width: '260px',
                  height: '340px',
                  willChange: 'transform, opacity',
                  cursor: 'pointer',
                  zIndex: isHovered ? 200 : undefined,
                }}
                className="flex flex-col items-center justify-end"
              >
                {/* Crisp Product Card */}
                <div
                  style={{
                    transition: 'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                    transform: isHovered ? 'translateY(-18px) scale(1.1)' : 'translateY(0px) scale(1)',
                  }}
                  className="relative w-60 h-80 p-5 rounded-3xl bg-gradient-to-br from-white/18 via-emerald-400/10 to-white/5 border border-white/20 shadow-[0_16px_40px_rgba(0,0,0,0.35)] flex items-center justify-center"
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

                {/* Contact Shadow */}
                <div
                  style={{
                    transition: 'all 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                    transform: isHovered ? 'scale(1.35)' : 'scale(1)',
                    opacity: isHovered ? 0.55 : 0.35,
                  }}
                  className="w-40 h-4 rounded-full bg-black/70 blur-md -mt-2"
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating Label Below Shelf */}
      {activeProduct && (
        <div className="mt-4 z-20 px-6 py-3 rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 shadow-2xl text-center text-white transition-all duration-300">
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
        Scroll or swipe to rotate • Click to inspect
      </p>
    </section>
  );
}
