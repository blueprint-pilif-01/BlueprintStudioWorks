/** Full virtual-scroll process story, including final CTA. */
export const PROCESS_STORY_MAX = 13.05

/** Discovery hero peaks here; editorial beat runs from this → 1 */
export const DISCOVERY_EDITORIAL_START = 0.68

/** Blueprint segment begins at this scroll progress (Chapter 02). */
export const BLUEPRINT_SEGMENT_START = 2.55

/** Within the blueprint segment, editorial begins at this local progress (0–1). */
export const BLUEPRINT_EDITORIAL_START = 0.68

export type ProcessChapter = {
  number: string
  label: string
  title: string | null
}

export const PROCESS_CHAPTERS: ProcessChapter[] = [
  { number: "00", label: "Ch. 00", title: null },
  { number: "01", label: "Ch. 01", title: "The Discovery" },
  { number: "02", label: "Ch. 02", title: "The Blueprint" },
  { number: "03", label: "Ch. 03", title: "The Direction" },
  { number: "04", label: "Ch. 04", title: "The Build" },
  { number: "05", label: "Ch. 05", title: "The Refinement" },
  { number: "06", label: "Ch. 06", title: "The Launch" },
]
