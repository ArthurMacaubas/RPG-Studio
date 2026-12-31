import { AuthForm } from '@/components/AuthForm';
import { safeNextPath } from '@/lib/safeNextPath';

export const dynamic = 'force-dynamic';

export default function LoginPage({ searchParams }: { searchParams: { next?: string | string[] } }) {
  return <AuthForm mode="login" next={safeNextPath(searchParams.next)} />;
}
