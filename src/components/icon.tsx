import {
  ArrowRight, ArrowsClockwise, CheckCircle, Coffee, Copy,
  Eye, LinkSimple, Moon, Plus, Question, ShareNetwork, SignOut, SpeakerHigh,
  SpeakerSlash, Spade, Sun, UsersThree, WifiSlash,
} from "@phosphor-icons/react"

export const icons = {
  copy: Copy, eye: Eye, refresh: ArrowsClockwise, moon: Moon, sun: Sun, coffee: Coffee,
  link: LinkSimple, "arrow-right": ArrowRight, users: UsersThree,
  check: CheckCircle, spade: Spade, "sign-out": SignOut, plus: Plus,
  question: Question, share: ShareNetwork, speaker: SpeakerHigh,
  "speaker-slash": SpeakerSlash, "wifi-slash": WifiSlash,
}

export function Icon({ name = "eye", className }: { name?: keyof typeof icons; className?: string }) {
  const Glyph = icons[name]
  return <Glyph aria-hidden="true" size="1em" weight="bold" className={className} />
}
