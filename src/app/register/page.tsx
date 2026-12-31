import { redirect } from 'next/navigation';
import { safeNextPath, withNext } from '@/lib/safeNextPath';

/** Endereço antigo do cadastro, mantido para links já compartilhados. */
export default function RegisterPage({ searchParams }: { searchParams: { next?: string | string[] } }) {
  redirect(withNext('/registro', safeNextPath(searchParams.next)) as never);
}
