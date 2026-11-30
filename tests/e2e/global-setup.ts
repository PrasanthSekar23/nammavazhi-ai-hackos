import { writeAudioFixtures } from "./audio-fixtures";

/** Runs once before any browser starts: writes the synthetic fake-microphone audio. */
export default function globalSetup(): void {
  writeAudioFixtures();
}
