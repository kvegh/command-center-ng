// Native provenance flags, rather than message wording, identify internal inputs.
export function isVisibleMessage(message) {
  return message.type !== 'user' || !(message.internalReport === true || message.internalReportControl === true || message.internalCoordinatorEvent === true || message.internalTaskPing === true);
}

export function isDisplayedMessage(message, showSubagentMessages = true) {
  return isVisibleMessage(message) && (showSubagentMessages || !message.subagent?.id
    || !!message.nativeQuestions?.length || !!message.nativeQuestionsTruncated || !!message.nativeQuestionTranscript);
}
