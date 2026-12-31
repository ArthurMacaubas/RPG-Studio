import { redirect } from 'next/navigation';
import { libraryHref } from '@/lib/campaignNavigation';

export default function LocaisPage({ params }: { params: { id: string } }) {
  redirect(libraryHref(params.id, 'LOCATION'));
}
