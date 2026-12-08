"use client";

import { motion, AnimatePresence } from "framer-motion";

interface Props {
  text: string;
  isStreaming: boolean;
}

export function CommentaryOverlay({ text, isStreaming }: Props) {
  return (
    <div className="relative w-full min-h-[120px] flex items-center">
      {/* Broadcast chyron bar */}
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-red-600" />

      <AnimatePresence mode="wait">
        {text ? (
          <motion.p
            key={text.slice(0, 20)}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeOut" }}
            className="text-2xl font-bold text-white leading-tight tracking-tight pr-8"
          >
            {text}
            {isStreaming && (
              <span className="inline-block w-0.5 h-6 bg-red-500 ml-1 animate-pulse align-middle" />
            )}
          </motion.p>
        ) : (
          <motion.p
            key="waiting"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-zinc-600 text-lg italic"
          >
            Waiting for the action to begin...
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
