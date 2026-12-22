export interface BuildLogEntry {
  date: string
  title: string
  description: string
}

/** Build log dates are calendar days in St. Louis, so format them there. */
export function formatBuildDate(date: string) {
  return new Date(`${date}T12:00:00-06:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Chicago",
  })
}

export const buildLog: BuildLogEntry[] = [
  {
    date: "2026-12-22",
    title: "Who's In",
    description:
      "Send one link to the group chat and people tap in or out. There's a waitlist for when someone bails, and it draws the teams so nobody can blame me.",
  },
  {
    date: "2026-12-22",
    title: "Cleaned house",
    description:
      "Took down the apps I wasn't happy with and kept three. Rebuilt the site around the logo while I was at it.",
  },
  {
    date: "2026-01-15",
    title: "Let Me Google That",
    description:
      "Made a funny tool for when someone asks you a question they could easily Google. You generate a shareable link that plays a sarcastic animation before redirecting them to Google with their question. It's the passive-aggressive way to help people help themselves.",
  },
  {
    date: "2026-01-13",
    title: "Secret Santa",
    description:
      "Built a platform to organize Secret Santa exchanges. Handles the random drawing, lets people join and leave, and keeps everything organized. Much easier than trying to coordinate this stuff in a group chat.",
  },
  {
    date: "2026-01-12",
    title: "UI/UX Improvements & Build Log System",
    description:
      "Spent some time polishing the site – added the logo everywhere, cleaned up the build log system, and standardized the settings UI. Sometimes the boring work makes everything feel more cohesive.",
  },
  {
    date: "2026-01-12",
    title: "Firebase Integration",
    description:
      "Set up Firebase auth and database to handle user accounts and settings. The foundation for everything else that followed.",
  },
]
