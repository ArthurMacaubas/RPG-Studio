import { redirect } from 'next/navigation';
import { libraryHref } from '@/lib/campaignNavigation';

export default function EventosPage({ params }: { params: { id: string } }) {
  redirect(libraryHref(params.id, 'EVENT'));
}
