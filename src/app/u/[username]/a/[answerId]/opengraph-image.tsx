import { renderAnswerCard, CARD_FORMATS } from "@/lib/share/answer-card";
import { type AnswerParams, resolveAnswer } from "./resolve";

export const alt = "A question and answer on ASKLY";
export const size = CARD_FORMATS.og;
export const contentType = "image/png";

export default async function Image({ params }: { params: AnswerParams }) {
  const answer = await resolveAnswer(params);
  if (!answer) {
    // Generic card: never echo unvalidated params into the image.
    return renderAnswerCard({ question: "Ask me anything, anonymously.", username: "askly" }, "og");
  }
  return renderAnswerCard({ question: answer.question, answer: answer.answer, username: answer.username }, "og");
}
