// Native provenance flags, rather than message wording, identify internal inputs.
export function isVisibleMessage(message) {
  return message.type !== 'user' || !(message.internalReport === true || message.internalReportControl === true || message.internalCoordinatorEvent === true || message.internalTaskPing === true);
}

export function isDisplayedMessage(message, showSubagentMessages = true) {
  return isVisibleMessage(message) && (showSubagentMessages || !message.subagent?.id
    || !!message.nativeQuestions?.length || !!message.nativeQuestionsTruncated || !!message.nativeQuestionTranscript);
}


// Silence only successful check-only turns in the loaded native projection.
// This is contextual display, not proof that any command was read-only. Keep
// unknown status, useful output and work/question evidence in ordinary history.
export function displayedMessages(messages, showSubagentMessages = true) {
  const quietTurns = new Map();
  const quietRecord = message => message.nativeTurnStatus === 'completed'
    && message.subagent === undefined && message.nativeQuestions === undefined
    && message.nativeQuestionsTruncated === undefined && message.nativeQuestionTranscript === undefined
    && message.nativeQuestionReplies === undefined && message.nativeQuestionRepliesTruncated === undefined
    && !message.images?.length
    && (message.type === 'user' ? message.internalTaskPing === true
      && message.internalReport !== true && message.internalReportControl !== true && message.internalCoordinatorEvent !== true
      : message.type === 'activity' && message.nativeToolOutcome === 'succeeded' && ['commandExecution', 'mcpToolCall', 'dynamicToolCall'].includes(message.nativeType)
        && typeof message.state === 'string' && ['completed', 'succeeded', 'success'].includes(message.state.replace(/[ _-]/g, '').toLowerCase()));
  for (const message of messages) {
    if (typeof message.turnId !== 'string' || !message.turnId.trim()) continue;
    if (!quietTurns.has(message.turnId)) quietTurns.set(message.turnId, message.type === 'user' && message.internalTaskPing === true);
    if (!quietRecord(message)) quietTurns.set(message.turnId, false);
  }
  return messages.filter(message => isDisplayedMessage(message, showSubagentMessages)
    && !(message.type === 'activity' && quietTurns.get(message.turnId) === true));
}
