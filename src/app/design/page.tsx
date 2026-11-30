import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { contrastRatio, formatRatio } from "@/core/design/contrast";
import {
  color,
  contrastRequirements,
  fontSize,
  motion,
  radius,
  scriptTypography,
  size,
  space,
  type ColorToken,
} from "@/core/design/tokens";
import { LOCALES, LOCALE_INFO, TRANSLATION_REVIEW } from "@/core/i18n";
import { VERDICTS } from "@/core/teachback/types";
import { VOICE_ERRORS, type VoiceState } from "@/core/voice/states";
import { SAMPLE_PACK } from "@/prototype/sample-content";
import { Journey, SCREENS, screenHref, voiceLabels, type ScreenId } from "@/prototype/shared";
import { KolamMark } from "@/ui/brand/KolamMark";
import { KolamPattern } from "@/ui/brand/KolamPattern";
import { Badge } from "@/ui/primitives/Badge";
import { Button } from "@/ui/primitives/Button";
import { Icon, ICON_NAMES } from "@/ui/primitives/Icon";
import { Notice } from "@/ui/primitives/Notice";
import { VerdictGlyph } from "@/ui/journey/VerdictPanel";
import { KolamRing, type RingState } from "@/ui/voice/KolamRing";
import { VoiceBar } from "@/ui/voice/VoiceBar";
import { requireDesignPreview } from "./guard";
import styles from "./design.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Design preview | NammaVazhi AI" };

const SCREEN_NAMES: Readonly<Record<ScreenId, string>> = {
  welcome: "1. Welcome and language",
  conversation: "2. Voice conversation",
  "teach-back": "3. Teach-back",
  summary: "4. Action summary",
};

const BAR_STATES: readonly VoiceState[] = ["idle", "recording", "tooQuiet", "processing", "speaking", "error"];
const RING_STATES: readonly RingState[] = ["idle", "recording", "tooQuiet", "processing", "speaking", "error", "disabled"];

const SPECIMEN = {
  ta: {
    display: "புரிந்துகொள்ளுங்கள்.",
    heading: "உங்கள் அடுத்த படிகள்",
    body: SAMPLE_PACK.facts[1]?.text.ta ?? "",
  },
  hi: {
    display: "अपने शब्दों में बताइए।",
    heading: "आपके अगले कदम",
    body: SAMPLE_PACK.facts[1]?.text.hi ?? "",
  },
  en: {
    display: "Say it back.",
    heading: "Your next steps",
    body: SAMPLE_PACK.facts[1]?.text.en ?? "",
  },
} as const;

function Swatch({ token }: { token: ColorToken }) {
  const hex = color[token];
  return (
    <li className={styles.swatch}>
      <span className={styles.chip} style={{ background: hex }} aria-hidden="true" />
      <span className={styles.swatchName}>{token}</span>
      <code className={styles.code}>{hex}</code>
    </li>
  );
}

export default function DesignPreviewPage() {
  requireDesignPreview();
  const labels = voiceLabels("en");

  return (
    <div className={styles.page} lang="en">
      <a href="#main" className={styles.skip}>
        Skip to main content
      </a>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <KolamMark size="2.25rem" />
          <div>
            <p className={styles.kicker}>NammaVazhi AI</p>
            <h1 className={styles.h1}>Design preview</h1>
          </div>
          <Badge tone="draft">Phase 1b-A prototype</Badge>
        </div>
      </header>

      <main id="main" className={styles.main}>
        <section className={styles.intro}>
          <p>
            Direction A′ <strong>Kolam: Margazhi Dawn</strong>, approved at the Phase 1b-A gate. Phase 1b-B Voice Lab: on
            the conversation, teach-back and summary screens the voice bar uses your real microphone (only while you
            record) and this app&rsquo;s mock speech service, so transcripts are simulated and playback is a demo sound, not
            speech. The sample topic is fictional, and the Tamil and Hindi text are drafts awaiting native-speaker review (
            {LOCALES.map((code) => `${LOCALE_INFO[code].englishName}: ${TRANSLATION_REVIEW[code].status}`).join(", ")}
            ).
          </p>
        </section>

        <section aria-labelledby="screens" className={styles.section}>
          <h2 id="screens" className={styles.h2}>
            Screens
          </h2>
          <p className={styles.note}>Each screen in each language. Change the language from the top bar on any screen.</p>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Screen</th>
                  {LOCALES.map((code) => (
                    <th scope="col" key={code}>
                      {LOCALE_INFO[code].englishName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SCREENS.map((screen) => (
                  <tr key={screen}>
                    <th scope="row">{SCREEN_NAMES[screen]}</th>
                    {LOCALES.map((code) => (
                      <td key={code}>
                        <Link href={screenHref(screen, { locale: code })} lang={code} className={styles.cellLink}>
                          {LOCALE_INFO[code].nativeName}
                        </Link>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className={styles.stateGrid}>
            <div>
              <h3 className={styles.h3}>Microphone states (voice conversation)</h3>
              <ul role="list" className={styles.linkList}>
                {(["idle", "recording", "tooQuiet", "processing", "review", "speaking"] as const).map((state) => (
                  <li key={state}>
                    <Link href={screenHref("conversation", { locale: "en", state })}>{labels.status[state]}</Link>
                  </li>
                ))}
                <li>
                  <Link href={screenHref("conversation", { locale: "en", mode: "compose" })}>Typing (keyboard open)</Link>
                </li>
              </ul>
            </div>
            <div>
              <h3 className={styles.h3}>Errors and recovery</h3>
              <ul role="list" className={styles.linkList}>
                {VOICE_ERRORS.map((error) => (
                  <li key={error}>
                    <Link href={screenHref("conversation", { locale: "en", state: "error", error })}>
                      {labels.errorTitles[error]}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className={styles.h3}>Teach-back verdicts</h3>
              <ul role="list" className={styles.linkList}>
                {VERDICTS.map((verdict) => (
                  <li key={verdict}>
                    <Link href={screenHref("teach-back", { locale: "en", verdict })}>{verdict.toLowerCase()}</Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section aria-labelledby="voice" className={styles.section}>
          <h2 id="voice" className={styles.h2}>
            Kolam voice ring and voice bar
          </h2>
          <p className={styles.note}>
            Twelve dots with two woven strands, generated mathematically. Recording lights the ring in turmeric and the
            dots ripple with the voice level; processing traces one strand; speaking turns mango-leaf green; errors are a
            static kumkum ring. With reduced motion, the ring becomes a level meter and processing shows a dotted strand.
          </p>
          <ul role="list" className={styles.ringRow} data-surface="dawn">
            {RING_STATES.map((state) => (
              <li key={state} className={styles.ringItem}>
                <span className={styles.ringBox} style={{ "--nv-level": 0.6 } as CSSProperties}>
                  <KolamRing state={state} />
                </span>
                <span className={styles.ringLabel}>{state}</span>
              </li>
            ))}
          </ul>

          <h3 className={styles.h3}>Voice bar: standard (104 px) and compact (64 px)</h3>
          <div className={styles.barGrid}>
            {BAR_STATES.map((state) => (
              <figure key={state} className={styles.barFigure}>
                <VoiceBar
                  state={state}
                  error={state === "error" ? "micDenied" : null}
                  elapsedSeconds={7}
                  level={0.6}
                  canReplay
                  labels={labels}
                />
                <VoiceBar
                  state={state}
                  error={state === "error" ? "micDenied" : null}
                  elapsedSeconds={7}
                  level={0.6}
                  canReplay
                  compact
                  labels={labels}
                />
                <figcaption className={styles.caption}>{labels.status[state]}</figcaption>
              </figure>
            ))}
            <figure className={styles.barFigure}>
              <VoiceBar state="idle" mode="compose" labels={labels} />
              <figcaption className={styles.caption}>Typing (compose mode)</figcaption>
            </figure>
          </div>
        </section>

        <section aria-labelledby="colour" className={styles.section}>
          <h2 id="colour" className={styles.h2}>
            Colour
          </h2>
          <ul role="list" className={styles.swatches}>
            {(Object.keys(color) as ColorToken[]).map((token) => (
              <Swatch key={token} token={token} />
            ))}
          </ul>
          <h3 className={styles.h3}>Approved pairings (WCAG 2.x, computed)</h3>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Foreground</th>
                  <th scope="col">Background</th>
                  <th scope="col">Use</th>
                  <th scope="col">Ratio</th>
                  <th scope="col">Minimum</th>
                </tr>
              </thead>
              <tbody>
                {contrastRequirements.map((pair) => {
                  const ratio = contrastRatio(color[pair.foreground], color[pair.background]);
                  return (
                    <tr key={`${pair.foreground}-${pair.background}-${pair.use}`}>
                      <td>
                        {pair.minimum === 4.5 ? (
                          <span
                            className={styles.pairSample}
                            style={{ color: color[pair.foreground], background: color[pair.background] }}
                          >
                            Aa
                          </span>
                        ) : (
                          // Graphic-only pairing (3:1): shown as a ring, never as text.
                          <span className={styles.pairSample} style={{ background: color[pair.background] }} aria-hidden="true">
                            <span className={styles.pairRing} style={{ borderColor: color[pair.foreground] }} />
                          </span>
                        )}{" "}
                        {pair.foreground}
                      </td>
                      <td>{pair.background}</td>
                      <td>{pair.use}</td>
                      <td>
                        <strong>{formatRatio(ratio)}</strong>
                      </td>
                      <td>{ratio >= pair.minimum ? `${pair.minimum}:1 met` : `FAILS ${pair.minimum}:1`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="type" className={styles.section}>
          <h2 id="type" className={styles.h2}>
            Typography
          </h2>
          <p className={styles.note}>
            Display and labels: Anek (Latin, Tamil, Devanagari), weight 600. Body: Mukta and Mukta Malar, weight 400. All SIL
            OFL, self-hosted. Line height and display size are set per script.
          </p>
          <div className={styles.specimens}>
            {LOCALES.map((code) => {
              const script = scriptTypography[LOCALE_INFO[code].script];
              return (
                <article key={code} className={styles.specimen} lang={code}>
                  <p className={styles.specimenMeta} lang="en">
                    {LOCALE_INFO[code].englishName}: body leading {script.leadingBody}, heading {script.leadingHeading},
                    display scale {script.displayScale}
                  </p>
                  <p className={styles.specimenDisplay}>{SPECIMEN[code].display}</p>
                  <p className={styles.specimenHeading}>{SPECIMEN[code].heading}</p>
                  <p className={styles.specimenBody}>{SPECIMEN[code].body}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="components" className={styles.section}>
          <h2 id="components" className={styles.h2}>
            Components
          </h2>
          <h3 className={styles.h3}>Buttons</h3>
          <div className={styles.row}>
            <Button variant="primary">Primary</Button>
            <Button variant="accent" icon="mic">
              Start speaking
            </Button>
            <Button variant="secondary" icon="keyboard">
              Secondary
            </Button>
            <Button variant="quiet" icon="play">
              Quiet
            </Button>
            <Button variant="danger" icon="erase">
              Danger
            </Button>
          </div>
          <div className={styles.row} data-surface="dawn" style={{ background: color.dawn, padding: space["4"], borderRadius: radius.lg }}>
            <Button variant="onDawn" icon="keyboard">
              On the dawn band
            </Button>
          </div>

          <h3 className={styles.h3}>Badges and notices</h3>
          <div className={styles.row}>
            <Badge tone="sample">Sample data</Badge>
            <Badge tone="mock">Mock</Badge>
            <Badge tone="live">Live</Badge>
            <Badge tone="draft">Draft</Badge>
          </div>
          <div className={styles.notices}>
            <Notice tone="error" level={3} title="Microphone access is blocked" actions={<Button icon="mic">Try again</Button>}>
              <p>Allow microphone access in your browser settings, or type your question instead.</p>
            </Notice>
            <Notice tone="caution" level={3} title="Stay safe">
              <p>Never share an OTP or PIN with anyone who calls you.</p>
            </Notice>
            <Notice tone="info" level={3} title="Demo mode">
              <p>No speech service is connected yet: transcripts are simulated.</p>
            </Notice>
          </div>

          <h3 className={styles.h3}>Teach-back verdict glyphs</h3>
          <ul role="list" className={styles.glyphRow}>
            {VERDICTS.map((verdict) => (
              <li key={verdict} className={styles.glyphItem} data-verdict-sample={verdict}>
                <VerdictGlyph verdict={verdict} />
                <span>{verdict.toLowerCase()}</span>
              </li>
            ))}
          </ul>

          <h3 className={styles.h3}>Journey path</h3>
          <div className={styles.journeys}>
            <Journey locale="en" current={1} orientation="horizontal" />
            <Journey locale="en" current={1} orientation="vertical" />
          </div>

          <h3 className={styles.h3}>Icons (original, 24 px grid)</h3>
          <ul role="list" className={styles.icons}>
            {ICON_NAMES.map((name) => (
              <li key={name} className={styles.iconItem}>
                <Icon name={name} />
                <span>{name}</span>
              </li>
            ))}
          </ul>

          <h3 className={styles.h3}>Welcome lattice</h3>
          <div className={styles.lattice} data-surface="dawn">
            <KolamPattern />
          </div>
        </section>

        <section aria-labelledby="scales" className={styles.section}>
          <h2 id="scales" className={styles.h2}>
            Scales
          </h2>
          <div className={styles.scaleGrid}>
            {(
              [
                ["Font size", fontSize],
                ["Spacing", space],
                ["Radius", radius],
                ["Motion", motion],
                ["Sizes", size],
              ] as const
            ).map(([title, values]) => (
              <div key={title}>
                <h3 className={styles.h3}>{title}</h3>
                <dl className={styles.scale}>
                  {Object.entries(values).map(([name, value]) => (
                    <div key={name} className={styles.scaleRow}>
                      <dt>{name}</dt>
                      <dd>
                        <code className={styles.code}>{value}</code>
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
