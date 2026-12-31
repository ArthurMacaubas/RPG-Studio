import { redirect } from 'next/navigation';
import { libraryHref } from '@/lib/campaignNavigation';

export default function AmeacasPage({ params }: { params: { id: string } }) {
  redirect(libraryHref(params.id, 'THREAT'));
}
