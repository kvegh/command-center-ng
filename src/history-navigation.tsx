import React, { useEffect, useRef, useState } from 'react';

type HistoryResult = {
  pagesRead: number; addedMessages: number; addedConversationMessages: number;
  hasMore: boolean; limitReached: boolean;
};
type Props = {
  cursor: string | null;
  load: (cursor: string) => Promise<{ history: HistoryResult }>;
};

export function HistoryNavigation({ cursor, load }: Props) {
  const [loading, setLoading] = useState(false);
  const [read, setRead] = useState<{ cursor: string; history: HistoryResult } | null>(null);
  const [error, setError] = useState('');
  const waiting = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const completed = read?.cursor === cursor;
  const loadEarlier = async () => {
    if (!cursor || waiting.current || completed) return;
    waiting.current = true; setLoading(true); setError('');
    try {
      const { history } = await load(cursor);
      if (mounted.current) setRead({ cursor, history });
    } catch (problem) {
      if (mounted.current) setError((problem as Error).message);
    } finally {
      waiting.current = false;
      if (mounted.current) setLoading(false);
    }
  };
  let notice = '';
  if (loading) notice = 'Loading earlier history…';
  else if (read) {
    const result = read.history;
    notice = result.addedConversationMessages
      ? `Loaded ${result.addedConversationMessages} earlier conversation ${result.addedConversationMessages === 1 ? 'message' : 'messages'}.`
      : result.limitReached
        ? `Checked ${result.pagesRead} history pages containing no earlier conversation messages. Load earlier again to continue.`
        : 'Reached the beginning of available history.';
    if (result.addedConversationMessages && !result.hasMore) notice += ' Reached the beginning of available history.';
  }
  if (!cursor && !notice && !error) return null;
  return <div className="history-navigation">
    {cursor && !(completed && !read?.history.hasMore) && <button type="button" className="older-button" disabled={loading || completed} onClick={() => void loadEarlier()}>{loading ? 'Loading earlier messages…' : 'Load earlier messages'}</button>}
    {notice && <p className="field-note" role="status">{notice}</p>}
    {error && <p className="error-text" role="alert">{error}</p>}
  </div>;
}
