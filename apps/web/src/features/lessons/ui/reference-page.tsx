import { Link, useParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowLeft, FileText } from 'lucide-react';
import { LABEL } from '../../../shared/copy/copy';
import { errorMessage, isApiError } from '../../../shared/api/client';
import { Button } from '../../../shared/ui/button';
import { AlertPanel } from '../../../shared/ui/alert-panel';
import { Skeleton } from '../../../shared/ui/skeleton';
import { ErrorPanel } from '../../../shared/ui/states';
import { useReferenceFile } from '../hooks/useReferenceFile';

function decodeSplat(splat: string): string {
  try {
    return decodeURIComponent(splat);
  } catch {
    return splat;
  }
}

export function ReferencePage() {
  const params = useParams();
  const workspaceId = params.workspaceId ?? '';
  const rawPath = decodeSplat(params['*'] ?? '').replace(/^\/+/, '');
  const referenceQuery = useReferenceFile(workspaceId, rawPath);
  const isHtml = /\.html?$/i.test(rawPath);
  const displayName = rawPath.split('/').pop() ?? rawPath;

  return (
    <div className="mx-auto w-full max-w-[740px]">
      <div className="mb-4">
        <Button variant="link" render={<Link to={`/w/${workspaceId}/lessons`} />}>
          <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          {LABEL.lessonsBack}
        </Button>
        <h1 tabIndex={-1} className="type-h1 m-0 mt-2 flex items-center gap-2 break-words">
          <FileText size={20} strokeWidth={1.75} aria-hidden="true" />
          <span className="break-words">{displayName}</span>
        </h1>
        <p className="type-mono m-0 mt-1 text-muted">{rawPath}</p>
      </div>

      {referenceQuery.isPending ? (
        <div className="card flex flex-col gap-3 p-4">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : referenceQuery.isError ? (
        isApiError(referenceQuery.error, 'FILE_NOT_FOUND') ? (
          <AlertPanel
            tone="warning"
            action={
              <Button variant="secondary" render={<Link to={`/w/${workspaceId}/lessons`} />}>
                {LABEL.referenceBack}
              </Button>
            }
          >
            {LABEL.referenceNotFound}
          </AlertPanel>
        ) : (
          <ErrorPanel
            message={errorMessage(referenceQuery.error, 'Could not load that reference file. Try again.')}
            onRetry={() => {
              void referenceQuery.refetch();
            }}
          />
        )
      ) : isHtml ? (
        <div className="card overflow-hidden">
          <iframe
            srcDoc={referenceQuery.data.content}
            sandbox=""
            title="Reference content"
            className="block h-[calc(100vh-280px)] min-h-[420px] w-full border-0 bg-raised"
          />
        </div>
      ) : (
        <article className="card p-4 md:p-6">
          <div className="prose-lesson">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{referenceQuery.data.content}</ReactMarkdown>
          </div>
        </article>
      )}
    </div>
  );
}
