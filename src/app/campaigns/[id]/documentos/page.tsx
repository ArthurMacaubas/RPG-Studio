import { redirect } from 'next/navigation';
import { libraryHref } from '@/lib/campaignNavigation';

export default function DocumentosPage({ params }: { params: { id: string } }) {
  redirect(libraryHref(params.id, 'DOCUMENT'));
}
