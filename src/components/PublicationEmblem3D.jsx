import { useState, useRef } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { RotateCw, Sparkles, ShieldCheck, Box } from "lucide-react";

/**
 * Interactive 3D Publication Emblem / Seal for The Binary Bulletin.
 * Supports pointer-driven 3D perspective tilt, auto-spin mode, and
 * optional Tripo 3D `.glb` model rendering via `<model-viewer>` when `glbUrl` is supplied.
 */
export default function PublicationEmblem3D({
  glbUrl = "",
  compact = false,
  className = "",
}) {
  const cardRef = useRef(null);
  const [autoSpin, setAutoSpin] = useState(false);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [16, -16]), {
    stiffness: 180,
    damping: 20,
  });
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-18, 18]), {
    stiffness: 180,
    damping: 20,
  });

  const handleMouseMove = (e) => {
    if (!cardRef.current || autoSpin) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(px);
    mouseY.set(py);
  };

  const handleMouseLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const sealSize = compact ? "w-44 h-44 sm:w-48 sm:h-48" : "w-56 h-56 sm:w-64 sm:h-64";

  return (
    <div
      className={`relative border border-[#E5E2DC] dark:border-[#2A2A2A] bg-white/85 dark:bg-[#18181B]/85 backdrop-blur-md rounded-xl overflow-hidden ${
        compact ? "p-5" : "p-6 sm:p-8"
      } ${className}`}
    >
      {/* Ambient Editorial Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-[#7A1324]/[0.08] dark:bg-[#7A1324]/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-12 -bottom-12 h-36 w-36 rounded-full bg-[#B48A3E]/[0.10] dark:bg-[#B48A3E]/15 blur-3xl"
      />

      {/* Top Metadata Strip */}
      <div className="relative z-10 flex items-center justify-between gap-3 mb-4">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[#7A1324] dark:text-[#E06C75]">
          <Box size={12} />
          {glbUrl ? "3D Model • Interactive" : "Interactive 3D Crest"}
        </span>
        {!glbUrl && (
          <button
            type="button"
            onClick={() => setAutoSpin((s) => !s)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded font-mono text-[10px] font-bold uppercase tracking-wider border transition-colors ${
              autoSpin
                ? "bg-[#7A1324] text-white border-[#7A1324]"
                : "bg-[#FAF9F6] dark:bg-[#121212] text-[#55524C] dark:text-[#A3A3A3] border-[#E5E2DC] dark:border-[#2A2A2A] hover:border-[#7A1324]/50"
            }`}
          >
            <RotateCw size={11} className={autoSpin ? "animate-spin" : ""} />
            {autoSpin ? "Spinning" : "Spin"}
          </button>
        )}
      </div>

      {/* 3D Interactive Stage */}
      {glbUrl ? (
        <div className="relative z-10 aspect-[4/3] w-full rounded-lg bg-[#FAF9F6] dark:bg-[#121212] border border-[#E5E2DC] dark:border-[#2A2A2A] overflow-hidden flex items-center justify-center">
          <model-viewer
            src={glbUrl}
            alt="The Binary Bulletin 3D Publication Emblem"
            auto-rotate
            camera-controls
            shadow-intensity="1"
            style={{ width: "100%", height: "100%" }}
          />
        </div>
      ) : (
        <div
          ref={cardRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          style={{ perspective: 1100 }}
          className="relative z-10 flex items-center justify-center py-4 select-none cursor-grab active:cursor-grabbing"
        >
          <motion.div
            style={
              autoSpin
                ? { transformStyle: "preserve-3d" }
                : { rotateX, rotateY, transformStyle: "preserve-3d" }
            }
            animate={
              autoSpin
                ? { rotateY: [0, 360], rotateX: [6, -6, 6] }
                : { y: [0, -4, 0] }
            }
            transition={
              autoSpin
                ? {
                    rotateY: { repeat: Infinity, duration: 8, ease: "linear" },
                    rotateX: { repeat: Infinity, duration: 4, ease: "easeInOut" },
                  }
                : { y: { repeat: Infinity, duration: 4.5, ease: "easeInOut" } }
            }
            className={`relative ${sealSize} flex items-center justify-center`}
          >
            {/* Base Shadow Layer (Z: -20px) */}
            <div
              style={{ transform: "translateZ(-22px)" }}
              className="absolute inset-3 rounded-full bg-[#7A1324]/20 dark:bg-black/60 blur-xl"
            />

            {/* Outer Brushed Gold / Parchment Bezel (Z: 0px) */}
            <div
              style={{ transform: "translateZ(0px)" }}
              className="absolute inset-0 rounded-full bg-gradient-to-br from-[#D4AF37] via-[#F3E5AB] to-[#8C6D1F] p-[3px] shadow-xl"
            >
              <div className="w-full h-full rounded-full bg-[#1A1A1A] flex items-center justify-center border border-[#D4AF37]/40">
                {/* Inner Dashed Ring */}
                <div className="w-[88%] h-[88%] rounded-full border border-dashed border-[#D4AF37]/50 flex items-center justify-center" />
              </div>
            </div>

            {/* Deep Maroon Enamel Core (Z: 16px) */}
            <div
              style={{ transform: "translateZ(16px)" }}
              className="relative w-[74%] h-[74%] rounded-full bg-gradient-to-br from-[#9B1B30] via-[#7A1324] to-[#4A0914] border-2 border-[#D4AF37]/70 shadow-inner flex flex-col items-center justify-center text-center px-3"
            >
              {/* Binary Matrix Accent */}
              <span className="font-mono text-[8px] tracking-[0.25em] text-[#F3E5AB]/75 mb-1">
                01000010 • 01000010
              </span>

              {/* Raised Serif Monogram (Z: 32px) */}
              <div
                style={{ transform: "translateZ(18px)" }}
                className="font-serif font-black text-3xl sm:text-4xl tracking-tighter text-white drop-shadow-[0_3px_6px_rgba(0,0,0,0.45)]"
              >
                BB
              </div>

              <div className="w-10 h-[1px] bg-[#D4AF37]/70 my-1.5" />

              <span className="font-mono text-[8px] font-bold uppercase tracking-[0.18em] text-[#F3E5AB]">
                EST. 2025 • LIPA
              </span>
            </div>

            {/* Floating Top Specular Badge (Z: 36px) */}
            <div
              style={{ transform: "translateZ(36px)" }}
              className="absolute -bottom-1.5 px-3 py-1 rounded-full bg-[#FAF9F6] dark:bg-[#18181B] border border-[#D4AF37]/70 shadow-md flex items-center gap-1.5"
            >
              <ShieldCheck size={11} className="text-[#7A1324] dark:text-[#E06C75]" />
              <span className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#1A1A1A] dark:text-white">
                Official Seal
              </span>
            </div>
          </motion.div>
        </div>
      )}

      {/* Footer Caption */}
      <div className="relative z-10 mt-4 pt-3 border-t border-[#E5E2DC] dark:border-[#2A2A2A] flex items-center justify-between gap-2">
        <p className="font-sans text-xs text-[#55524C] dark:text-[#A3A3A3]">
          Move cursor to inspect 3D crest
        </p>
        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#7A1324] dark:text-[#E06C75] font-bold uppercase">
          <Sparkles size={11} />
          Vol. XII
        </span>
      </div>
    </div>
  );
}
