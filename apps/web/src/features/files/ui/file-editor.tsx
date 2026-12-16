import { useState } from 'react';
import type { ParseWarning, ReadFileResponse } from '@beez/contracts';
import { SquarePen, TriangleAlert } from 'lucide-react';
import { copy, LABEL } from '../../../shared/copy/copy';
import { errorMessage, isApiError } from '../../../shared/api/client';
import { formatBytes, formatDate } from '../../../shared/format';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Button } from '../../../shared/ui/button';
import { TextAreaField } from '../../../shared/ui/field';
import { StatusChip } from '../../../shared/ui/status-chip';
import { useToast } from '../../../shared/ui/toast';
import { MAX_FILE_BYTES } from '../domain/files-labels';
import { useSaveFile } from '../hooks/useSaveFile';

type SaveError = { kind: 'size' } | { kind: 'load'; detail: string } | null;

interface FileEditorProps {
  workspaceId: string;
  file: ReadFileResponse;
  onDirtyChange: (dirty: boolean) => void;
}

export function FileEditor({ workspaceId, file, onDirtyChange }: FileEditorProps) {
  const { pushToast } = useToast();
  const saveMutation = useSaveFile();

  const [draft, setDraft] = useState(file.content);
  const [baseline, setBaseline] = useState(file.content);
  const [sizeBytes, setSizeBytes] = useState(file.sizeBytes);
  const [mtimeIso, setMtimeIso] = useState(file.mtimeIso);
  const [parseWarnings, setParseWarnings] = useState<ParseWarning[]>([]);
  const [saveError, setSaveError] = useState<SaveError>(null);

  const dirty = draft !== baseline;
  const pending = saveMutation.isPending;

  const changeDraft = (next: string) => {
    setDraft(next);
    onDirtyChange(next !== baseline);
  };

  const save = () => {
    if (pending) return;
    setSaveError(null);
    const bytes = new TextEncoder().encode(draft).length;
    if (bytes > MAX_FILE_BYTES) {
      setSaveError({ kind: 'size' });
      return;
    }
    saveMutation.mutate(
      { workspaceId, body: { path: file.path, content: draft } },
      {
        onSuccess: (response) => {
          setBaseline(draft);
          setSizeBytes(response.sizeBytes);
          setMtimeIso(response.mtimeIso);
          setParseWarnings(response.parseWarnings);
          onDirtyChange(false);
          pushToast({ message: copy('files.toast.saved', { filename: file.name }), tone: 'success' });
        },
        onError: (error) => {
          if (isApiError(error, 'PAYLOAD_TOO_LARGE')) {
            setSaveError({ kind: 'size' });
            return;
          }
          setSaveError({ kind: 'load', detail: errorMessage(error, '') });
        },
      },
    );
  };

  const reset = () => {
    if (pending) return;
    changeDraft(baseline);
    setSaveError(null);
  };

  return (
    <div className="card flex min-w-0 flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-subtle/45 px-4 py-3.5 md:px-5">
        <div className="min-w-0">
          <p className="type-mono m-0 break-all text-ink">{file.path}</p>
          <p className="type-label tabular m-0 mt-1 text-muted">
            {formatBytes(sizeBytes)} · {formatDate(mtimeIso)}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {dirty ? (
            <StatusChip tone="warning" icon={SquarePen} label={LABEL.unsavedBadge} strong />
          ) : (
            <StatusChip tone="neutral" icon={SquarePen} label={LABEL.savedBadge} />
          )}
          <Button variant="secondary" onClick={reset} disabled={!dirty || pending}>
            {LABEL.reset}
          </Button>
          <Button onClick={save} loading={pending} disabled={!dirty}>
            {copy('files.action.save')}
          </Button>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3 p-4 md:p-5">
        {parseWarnings.length > 0 ? (
          <AlertPanel tone="warning" icon={TriangleAlert}>
            <p className="m-0">{copy('files.warning.parse', { line: parseWarnings[0]?.line ?? '' })}</p>
            {parseWarnings.length > 1 ? (
              <ul className="m-0 mt-2 list-disc pl-5">
                {parseWarnings.map((warning, index) => (
                  <li key={`${warning.line}-${index}`}>{warning.message}</li>
                ))}
              </ul>
            ) : null}
          </AlertPanel>
        ) : null}

        {saveError?.kind === 'size' ? <AlertPanel tone="danger">{copy('files.error.size')}</AlertPanel> : null}

        {saveError?.kind === 'load' ? (
          <AlertPanel
            tone="danger"
            action={
              <Button variant="secondary" onClick={save} disabled={pending}>
                {LABEL.tryAgain}
              </Button>
            }
          >
            <p className="m-0">{copy('files.error.load')}</p>
            {saveError.detail ? <p className="type-label m-0 mt-1">{saveError.detail}</p> : null}
          </AlertPanel>
        ) : null}

        <TextAreaField
          label={LABEL.fileContentLabel}
          value={draft}
          onChange={(event) => changeDraft(event.target.value)}
          className="type-mono min-h-[460px] whitespace-pre-wrap rounded-[var(--radius-md)] leading-[1.65]"
          rows={20}
          spellCheck={false}
          disabled={pending}
        />
      </div>
    </div>
  );
}
