import { AuthForm } from '@/components/AuthForm';
import { safeNextPath } from '@/lib/safeNextPath';

export const dynamic = 'force-dynamic';

export default function RegistroPage({ searchParams }: { searchParams: { next?: string | string[] } }) {
  return <AuthForm mode="register" next={safeNextPath(searchParams.next)} />;
}
