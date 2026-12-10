import styles from "./DocumentScreen.css?inline";

export default function DocumentScreenStyles() {
  // Keep the stylesheet in the recorded DOM when a document opens.
  return <style href="word2you-document" precedence="screen">{styles}</style>;
}
