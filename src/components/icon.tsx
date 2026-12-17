import {
  ArrowRight, ArrowSquareOut, ArrowsClockwise, CaretRight, Cards, ClockCounterClockwise, CheckCircle, Coffee, Copy,
  Eye, LinkSimple, Moon, Plus, Question, ShareNetwork, SignOut, SpeakerHigh,
  Keyboard, SpeakerSlash, Spade, Sun, User, UsersThree, WarningCircle, WifiSlash, X,
} from "@phosphor-icons/react"

export const icons = {
  copy: Copy, eye: Eye, refresh: ArrowsClockwise, moon: Moon, sun: Sun, coffee: Coffee,
  link: LinkSimple, "arrow-right": ArrowRight, users: UsersThree,
  "arrow-square-out": ArrowSquareOut,
  check: CheckCircle, spade: Spade, "sign-out": SignOut, plus: Plus,
  question: Question, share: ShareNetwork, speaker: SpeakerHigh,
  "speaker-slash": SpeakerSlash, history: ClockCounterClockwise, "wifi-slash": WifiSlash,
  warning: WarningCircle, cards: Cards, user: User, keyboard: Keyboard, "caret-right": CaretRight, x: X,
}

export function Icon({ name = "eye", className, weight = "bold" }: {
  name?: keyof typeof icons
  className?: string
  weight?: "bold" | "fill"
}) {
  const Glyph = icons[name]
  return <Glyph aria-hidden="true" size="1em" weight={weight} className={className} />
}
