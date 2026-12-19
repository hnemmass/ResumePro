/**
 * The one resume template: a single column of real text in reading order, which
 * applicant tracking systems can follow. Sizes match the on-screen preview.
 */

import {
  Document,
  Page,
  renderToBuffer,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import type {
  ResumeContent,
  ResumeEntry,
  ResumeSection,
} from "@/lib/profile/resume";
import { FONT_FAMILY } from "./fonts";

/** Keeps a heading off the foot of a page, away from what it heads. */
const ROOM_AFTER_HEADING = 40;
/** A block up to this long moves to the next page whole. */
const WHOLE_CHARACTERS = 600;
const WHOLE_LINES = 8;

const whole = (text: string) =>
  text.length <= WHOLE_CHARACTERS && text.split("\n").length <= WHOLE_LINES;

// The spacing is the preview's, so that lines and pages break alike.
const styles = StyleSheet.create({
  page: { padding: 48, fontFamily: FONT_FAMILY, fontSize: 11, lineHeight: 1.45 },
  // Its own line height, or it takes the body's and runs into the next line.
  name: { fontSize: 20, fontWeight: 700, lineHeight: 1.45 },
  heading: {
    marginTop: 12,
    marginBottom: 4,
    borderBottomWidth: 0.75,
    fontWeight: 700,
    letterSpacing: 0.275,
    textTransform: "uppercase",
  },
  entry: { marginTop: 4 },
  bold: { fontWeight: 700 },
  dates: { fontStyle: "italic" },
  bullet: { flexDirection: "row" },
  marker: { width: 16 },
  line: { flex: 1 },
});

function Bullet({ text }: { text: string }) {
  return (
    <View style={styles.bullet} wrap={!whole(text)}>
      <Text style={styles.marker}>•</Text>
      <Text style={styles.line}>{text}</Text>
    </View>
  );
}

/** An entry's title and dates, with its first bullet so neither is left alone. */
function EntryStart({ heading, detail, dates, bullets }: ResumeEntry) {
  const [first] = bullets;
  return (
    <>
      {heading || detail ? (
        <Text>
          <Text style={styles.bold}>
            {heading}
            {heading && detail ? "," : ""}
          </Text>
          {heading && detail ? " " : ""}
          {detail}
        </Text>
      ) : null}
      {dates ? <Text style={styles.dates}>{dates}</Text> : null}
      {first && whole(first.text) ? <Bullet text={first.text} /> : null}
    </>
  );
}

/** The bullets `EntryStart` has not drawn. */
function EntryRest({ bullets }: ResumeEntry) {
  const [first] = bullets;
  return bullets
    .slice(first && whole(first.text) ? 1 : 0)
    .map((bullet) => <Bullet key={bullet.id} text={bullet.text} />);
}

function Section({ title, text, entries }: ResumeSection) {
  const [first, ...rest] = entries;
  const short = text !== "" && whole(text);

  return (
    <>
      {/* The heading moves with what it heads. */}
      <View wrap={false} minPresenceAhead={short || first ? 0 : ROOM_AFTER_HEADING}>
        <Text style={styles.heading}>{title}</Text>
        {short ? <Text>{text}</Text> : null}
        {first ? (
          <View style={styles.entry}>
            <EntryStart {...first} />
          </View>
        ) : null}
      </View>
      {text && !short ? <Text>{text}</Text> : null}
      {first ? <EntryRest {...first} /> : null}
      {rest.map((entry) => (
        <View key={entry.id} style={styles.entry}>
          <View wrap={false}>
            <EntryStart {...entry} />
          </View>
          <EntryRest {...entry} />
        </View>
      ))}
    </>
  );
}

function ClassicResume({ name, contact, sections }: ResumeContent) {
  return (
    <Document title={name ? `${name} – Resume` : "Resume"} author={name}>
      <Page size="A4" style={styles.page}>
        {name ? <Text style={styles.name}>{name}</Text> : null}
        {contact.length ? <Text>{contact.join(" · ")}</Text> : null}
        {sections.map((section) => (
          <Section key={section.title} {...section} />
        ))}
      </Page>
    </Document>
  );
}

export function renderClassic(content: ResumeContent): Promise<Buffer> {
  return renderToBuffer(<ClassicResume {...content} />);
}
