type MessageVisibility = {
  type: string; turnId?: string; nativeType?: string; nativeTurnStatus?: string; nativeToolOutcome?: 'succeeded' | 'failed' | 'unknown'; state?: string; images?: unknown[];
  internalReport?: unknown; internalReportControl?: unknown;
  internalCoordinatorEvent?: unknown; internalTaskPing?: unknown;
  subagent?: { id?: string }; nativeQuestions?: unknown[];
  nativeQuestionsTruncated?: boolean; nativeQuestionTranscript?: unknown;
  nativeQuestionReplies?: unknown[]; nativeQuestionRepliesTruncated?: boolean;
};
export function isVisibleMessage(message: MessageVisibility): boolean;
export function isDisplayedMessage(message: MessageVisibility, showSubagentMessages?: boolean): boolean;
export function displayedMessages<T extends MessageVisibility>(messages: T[], showSubagentMessages?: boolean): T[];
