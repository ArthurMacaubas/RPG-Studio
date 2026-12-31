import { redirect } from 'next/navigation';
import { libraryHref } from '@/lib/campaignNavigation';

export default function PersonagensPage({ params }: { params: { id: string } }) {
  redirect(libraryHref(params.id, 'CHARACTER'));
}
