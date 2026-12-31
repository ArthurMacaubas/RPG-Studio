import { redirect } from 'next/navigation';
import { libraryHref } from '@/lib/campaignNavigation';

export default function ObjetosPage({ params }: { params: { id: string } }) {
  redirect(libraryHref(params.id, 'OBJECT'));
}
