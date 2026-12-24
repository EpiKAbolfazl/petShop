import { adminCopy } from '../../../../content/fa';
import { adminCommentFilters } from '../../../../features/admin/comment-filters';
import { CommentModerationPanel } from '../../../../features/admin/comment-moderation';

export const metadata = { title: adminCopy.comments };

export default async function AdminCommentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <CommentModerationPanel filters={adminCommentFilters(await searchParams)} />
  );
}
