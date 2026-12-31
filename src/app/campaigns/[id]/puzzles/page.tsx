import { redirect } from 'next/navigation';
import { libraryHref } from '@/lib/campaignNavigation';

export default function PuzzlesPage({ params }: { params: { id: string } }) {
  redirect(libraryHref(params.id, 'PUZZLE'));
}
