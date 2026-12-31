import { redirect } from 'next/navigation';
import { libraryHref } from '@/lib/campaignNavigation';

export default function PistasPage({ params }: { params: { id: string } }) {
  redirect(libraryHref(params.id, 'CLUE'));
}
