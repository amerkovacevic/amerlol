"use client"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { Trophy } from "lucide-react"
export type AchievementData = { key: string; title: string; detail?: string }
export function Achievement({ achievement }: { achievement: AchievementData | null }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence>
      {achievement && (
        <motion.div
          key={achievement.key}
          role="status"
          aria-live="polite"
          initial={reduced ? false : { opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }}
          className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-[100] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 overflow-hidden rounded-2xl bg-deep p-4 text-deep-foreground md:left-auto md:right-5 md:translate-x-0"
        >
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
              <Trophy size={20} />
            </span>
            <div>
              <p className="text-sm">Achievement unlocked</p>
              <p className="display font-extrabold">{achievement.title}</p>
              {achievement.detail && <p className="text-sm">{achievement.detail}</p>}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
