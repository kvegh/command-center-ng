type MessageVisibility = {
  type: string;
  internalReport?: unknown; internalReportControl?: unknown;
  internalCoordinatorEvent?: unknown; internalTaskPing?: unknown;
  subagent?: { id?: string }; nativeQuestions?: unknown[];
  nativeQuestionsTruncated?: boolean; nativeQuestionTranscript?: unknown;
};
export function isVisibleMessage(message: MessageVisibility): boolean;
export function isDisplayedMessage(message: MessageVisibility, showSubagentMessages?: boolean): boolean;
