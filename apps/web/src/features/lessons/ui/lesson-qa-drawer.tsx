import { useState, type FormEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MessageSquare, TriangleAlert } from 'lucide-react';
import { ARIA, copy, LABEL, fill } from '../../../shared/copy/copy';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { SideDrawer } from '../../../shared/ui/dialog';
import { TextAreaField } from '../../../shared/ui/field';

export interface QaMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  citedSources?: string[];
}

interface LessonQaDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lessonId: string;
  messages: QaMessage[];
  pending: boolean;
  error: string | null;
  offline: boolean;
  onAsk: (question: string) => Promise<boolean>;
}

const MAX_QUESTION_LENGTH = 2000;

export function LessonQaDrawer({
  open,
  onOpenChange,
  lessonId,
  messages,
  pending,
  error,
  offline,
  onAsk,
}: LessonQaDrawerProps) {
  const [question, setQuestion] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || offline) return;
    const trimmed = question.trim();
    if (!trimmed) {
      setValidationError(LABEL.enterQuestion);
      return;
    }
    if (trimmed.length > MAX_QUESTION_LENGTH) {
      setValidationError(LABEL.questionTooLong);
      return;
    }
    setValidationError(null);
    const accepted = await onAsk(trimmed);
    if (accepted) setQuestion('');
  };

  return (
    <SideDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={copy('reader.qa.title')}
      side="right"
      closeLabel={ARIA.drawerClose}
      className="md:w-[560px] md:max-w-[92vw]"
    >
      <div className="flex h-full min-h-0 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
          <p className="type-label m-0 text-muted">
            {fill(LABEL.groundedIn, { lessonId })}
          </p>

          {offline ? (
            <AlertPanel tone="warning" icon={TriangleAlert} className="mt-3">
              {copy('reader.qa.offline')}
            </AlertPanel>
          ) : null}

          {messages.length > 0 ? (
            <ol className="m-0 mt-4 flex list-none flex-col gap-4 p-0" aria-live="polite">
              {messages.map((message) =>
                message.role === 'user' ? (
                  <li
                    key={message.id}
                    className="ml-auto max-w-[88%] rounded-[20px] rounded-br-[7px] bg-accent px-4 py-2.5 text-accent-contrast"
                  >
                    <p className="type-label m-0 mb-0.5 font-semibold opacity-70">{LABEL.youLabel}</p>
                    <p className="type-body m-0 break-words whitespace-pre-wrap">{message.text}</p>
                  </li>
                ) : (
                  <li
                    key={message.id}
                    className="mr-auto max-w-[94%] rounded-[20px] rounded-bl-[7px] bg-fill px-4 py-3 text-ink"
                  >
                    <p className="type-label m-0 mb-1 text-muted">{LABEL.teacherLabel}</p>
                    <div className="prose-lesson">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.text}</ReactMarkdown>
                    </div>
                    {message.citedSources && message.citedSources.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5" aria-label={LABEL.citedSources}>
                        <span className="type-label text-muted">{LABEL.citedSources}:</span>
                        {message.citedSources.map((source) => (
                          <span key={source} className="type-mono break-all rounded-full bg-raised px-2.5 py-0.5 text-muted">
                            {source}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </li>
                ),
              )}
            </ol>
          ) : null}
        </div>

        <form onSubmit={handleSubmit} noValidate className="shrink-0 border-t border-line px-5 py-4">
          {error ? (
            <AlertPanel tone={offline ? 'warning' : 'danger'} className="mb-3">
              {error}
            </AlertPanel>
          ) : null}
          <TextAreaField
            label={LABEL.answerLabel}
            value={question}
            rows={3}
            maxLength={MAX_QUESTION_LENGTH + 200}
            disabled={offline || pending}
            error={validationError ?? undefined}
            onChange={(event) => {
              setQuestion(event.target.value);
              if (validationError) setValidationError(null);
            }}
          />
          <div className="mt-2 flex justify-end">
            <Button type="submit" loading={pending} disabled={offline}>
              <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />
              {LABEL.ask}
            </Button>
          </div>
        </form>
      </div>
    </SideDrawer>
  );
}
